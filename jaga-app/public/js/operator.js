/* Takaful operator analytics + AI insights.
   Portfolio figures are SIMULATED (deterministic generator). Live panel uses real prototype records. */
(() => {
  const COST = { hospital: 4200, hospOut: 1500, clinic: 65, tele: 30, self: 12 }; // illustrative RM per case
  const LAUNCH = 12; // month index (0..23) where JAGA starts
  let range = '12', cat = 'all', from = null, to = null, live = null;

  // deterministic pseudo-random
  let seed = 7;
  const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };

  // build 24 months ending this month
  const DATA = (() => {
    const out = [], now = new Date(); now.setDate(1);
    for (let i = 0; i < 24; i++) {
      const d = new Date(now); d.setMonth(now.getMonth() - (23 - i));
      const after = i >= LAUNCH, k = after ? Math.min(1, (i - LAUNCH + 1) / 4) : 0; // adoption ramps over 4 months
      const members = Math.round(8000 + i * 170 + rnd() * 60);
      const season = 1 + 0.12 * Math.sin((d.getMonth() / 12) * Math.PI * 2); // illness seasonality
      const per = members / 1000;
      const needed = Math.round(per * 5.2 * season * (0.95 + rnd() * 0.1));        // necessary admissions: unchanged by JAGA
      const avoidBase = per * 4.6 * season * (0.92 + rnd() * 0.16);                 // minor cases that went to hospital
      const avoidable = Math.round(avoidBase * (1 - 0.46 * k));
      const clinic = Math.round(per * 38 * season * (1 + 0.14 * k) * (0.95 + rnd() * 0.1));
      const tele = Math.round(per * (4 + 18 * k) * season * (0.92 + rnd() * 0.16));
      const self = Math.round(per * (0 + 12 * k) * season * (0.9 + rnd() * 0.2));
      const emergency = Math.round(per * 1.1 * season * (0.9 + rnd() * 0.2));       // emergencies: unchanged
      out.push({ key: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'), label: d.toLocaleDateString('en-MY', { month: 'short' }), year: i < 12 ? 1 : 2, i, after, members, needed, avoidable, clinic, tele, self, emergency });
    }
    out.forEach((m) => {
      m.hospital = m.needed + m.avoidable + m.emergency;
      m.cost = { hospital: (m.needed + m.emergency) * COST.hospital + m.avoidable * COST.hospOut, clinic: m.clinic * COST.clinic, tele: m.tele * COST.tele, self: m.self * COST.self };
      m.totalCost = m.cost.hospital + m.cost.clinic + m.cost.tele + m.cost.self;
      m.claims = m.needed + m.emergency + Math.round(m.avoidable * 0.9) + Math.round(m.clinic * 0.3);
    });
    return out;
  })();

  function slice() {
    if (range === 'custom' && from && to) return DATA.filter((m) => m.key >= from && m.key <= to);
    return DATA.slice(-Number(range === 'custom' ? 12 : range));
  }
  const sum = (arr, f) => arr.reduce((a, m) => a + f(m), 0);
  const fmtN = (n) => Math.round(n).toLocaleString('en-MY');
  const rmK = (n) => n >= 1e6 ? 'RM' + (n / 1e6).toFixed(2) + 'm' : 'RM' + fmtN(n);
  const pct = (a, b) => (b ? ((a - b) / b) * 100 : 0);

  function savingsFor(arr) {
    // savings = avoided minor hospital visits moved to cheaper settings, vs a no-JAGA baseline
    return sum(arr.filter((m) => m.after), (m) => {
      const base = (m.members / 1000) * 4.6 * (1 + 0.12 * Math.sin(((m.i % 12) / 12) * Math.PI * 2));
      const avoided = Math.max(0, base - m.avoidable);
      return avoided * (COST.hospOut - (COST.tele * 0.5 + COST.clinic * 0.35 + COST.self * 0.15));
    });
  }

  function render() {
    const s = slice();
    if (!s.length) { $('kpis').innerHTML = '<div class="card"><p class="s13 red">No months in that range. Pick a valid from/to.</p></div>'; return; }
    $('range-label').textContent = `Showing ${s[0].label} ${s[0].key.slice(0, 4)} – ${s[s.length - 1].label} ${s[s.length - 1].key.slice(0, 4)} (${s.length} months) · category: ${({ all: 'All', hospital: 'Hospital', clinic: 'Clinic', tele: 'Telehealth', self: 'Self-care' })[cat]}`;
    const totalCases = sum(s, (m) => m.hospital + m.clinic + m.tele + m.self);
    const totalCost = sum(s, (m) => m.totalCost);
    const kp = [
      ['users', 'g4', 'Total members', fmtN(s[s.length - 1].members), 'latest month'],
      ['file', 'g1', 'Medical expenditure', rmK(totalCost), fmtN(sum(s, (m) => m.claims)) + ' claims'],
      ['hospital', 'g2', 'Hospital admissions', fmtN(sum(s, (m) => m.needed + m.emergency)), 'necessary + emergency'],
      ['alert', 'g2', 'Minor hospital visits', fmtN(sum(s, (m) => m.avoidable)), 'avoidable-utilisation indicator'],
      ['clinic', 'g4', 'Clinic utilisation', fmtN(sum(s, (m) => m.clinic)), 'panel GP visits'],
      ['video', 'g3', 'Telehealth utilisation', fmtN(sum(s, (m) => m.tele)), ((sum(s, (m) => m.tele) / Math.max(1, sum(s, (m) => m.tele + m.clinic))) * 100).toFixed(1) + '% of primary care'],
      ['wallet', 'g1', 'Avg treatment cost', 'RM' + fmtN(totalCost / Math.max(1, totalCases)), 'per case, all settings'],
      ['shield', 'g3', 'Modelled savings (simulation)', rmK(savingsFor(s)), 'vs modelled no-JAGA baseline – not actual savings'],
    ];
    $('kpis').innerHTML = kp.map(([i, g, l, v, sub]) => `<div class="metric"><div class="row between"><span class="s12 muted">${l}</span><span class="mini-ic">${ic(i)}</span></div><p class="mv mt8">${v}</p><p class="s11 muted2 mt4">${sub}</p></div>`).join('');
    fund(s); providers(s); engagement(s); risk(s);

    // trend
    const series = {
      all: [['Hospital', (m) => m.hospital, 'url(#gBarB)'], ['Telehealth', (m) => m.tele, 'url(#gBarC)']],
      hospital: [['Necessary + emergency', (m) => m.needed + m.emergency, 'url(#gBarA)'], ['Minor walk-ins', (m) => m.avoidable, 'url(#gBarB)']],
      clinic: [['Clinic visits', (m) => m.clinic, 'url(#gBarA)']],
      tele: [['Telehealth consults', (m) => m.tele, 'url(#gBarC)']],
      self: [['Self-care guided', (m) => m.self, 'url(#gBarA)']]
    }[cat];
    $('trend-title').textContent = { all: 'Hospital vs telehealth cases', hospital: 'Hospital: necessary vs minor walk-ins', clinic: 'Clinic utilisation', tele: 'Telehealth utilisation', self: 'Self-care guidance' }[cat];
    $('trend-legend').innerHTML = series.map(([n, , c]) => `<span><i style="background:${c.includes('BarA') ? '#A8BCA8' : c.includes('BarB') ? '#D9BBAA' : '#405748'}"></i>${n}</span>`).join('');
    let chart = Chart.bars(s.map((m) => ({ label: s.length > 12 ? m.label.slice(0, 1) : m.label, value: series[0][1](m), value2: series[1] ? series[1][1](m) : undefined })), { h: 220, color: series[0][2], color2: series[1] ? series[1][2] : undefined, fmt: fmtN, aria: 'Monthly trend' });
    const li = s.findIndex((m) => m.i === LAUNCH);
    if (li >= 0) chart = chart.replace('</svg>', `<line x1="${li * (600 / s.length)}" x2="${li * (600 / s.length)}" y1="0" y2="190" stroke="#858B83" stroke-dasharray="6 6" stroke-width="2"/><text x="${li * (600 / s.length) + 4}" y="14" fill="#6F756E" font-size="11" font-family="DM Sans">JAGA</text></svg>`);
    $('trend').innerHTML = chart;

    // mix
    const parts = [['Hospital', sum(s, (m) => m.hospital), '#B4705E'], ['Clinic', sum(s, (m) => m.clinic), '#858B83'], ['Telehealth', sum(s, (m) => m.tele), '#A8BCA8'], ['Self-care', sum(s, (m) => m.self), '#56705F']];
    const tot = parts.reduce((a, p) => a + p[1], 0) || 1;
    $('mix').innerHTML = Chart.donut(parts.map((p) => ({ value: p[1], color: p[2] })), 150) + `<div class="legend grow">${parts.map((p) => `<div><i style="background:${p[2]}"></i><span>${p[0]}</span><b>${fmtN(p[1])} · ${((p[1] / tot) * 100).toFixed(1)}%</b></div>`).join('')}</div>`;

    // before / after (fixed 12 vs 12, per 1,000 members)
    const B = DATA.slice(0, 12), A = DATA.slice(12);
    const per = (arr, f) => sum(arr, f) / (sum(arr, (m) => m.members) / 12 / 1000);
    const rows = [
      ['Minor hospital walk-ins', per(B, (m) => m.avoidable), per(A, (m) => m.avoidable), false, (v) => v.toFixed(1)],
      ['Telehealth consults', per(B, (m) => m.tele), per(A, (m) => m.tele), true, (v) => v.toFixed(1)],
      ['Claims cost per member', sum(B, (m) => m.totalCost) / (sum(B, (m) => m.members) / 12), sum(A, (m) => m.totalCost) / (sum(A, (m) => m.members) / 12), false, (v) => 'RM' + fmtN(v)],
      ['Necessary admissions', per(B, (m) => m.needed), per(A, (m) => m.needed), null, (v) => v.toFixed(1)],
      ['Emergency cases', per(B, (m) => m.emergency), per(A, (m) => m.emergency), null, (v) => v.toFixed(1)],
      ['Panel clinic visits', per(B, (m) => m.clinic), per(A, (m) => m.clinic), true, (v) => v.toFixed(0)],
      ['Self-care guided', per(B, (m) => m.self), per(A, (m) => m.self), true, (v) => v.toFixed(1)],
      ['Avg cost per case', sum(B, (m) => m.totalCost) / sum(B, (m) => m.hospital + m.clinic + m.tele + m.self), sum(A, (m) => m.totalCost) / sum(A, (m) => m.hospital + m.clinic + m.tele + m.self), false, (v) => 'RM' + fmtN(v)]
    ];
    $('ba').innerHTML = rows.map(([n, b, a, upGood, f]) => {
      const d = pct(a, b), good = upGood === null ? null : (upGood ? d > 0 : d < 0);
      return `<div class="card soft"><p class="s12 muted">${n}</p><div class="ba mt8"><div><p class="s11 muted2">Before</p><p class="s17 w6 before">${f(b)}</p></div><span class="delta ${good === false ? 'bad' : ''}">${d > 0 ? '+' : ''}${d.toFixed(0)}%</span><div class="right"><p class="s11 muted2">After</p><p class="s17 w6">${f(a)}</p></div></div>${upGood === null ? '<p class="s11 muted2 mt6">Stays stable: JAGA does not reduce needed care</p>' : ''}</div>`;
    }).join('');

    // costs
    const c = [['Private hospital admission', COST.hospital, '#B4705E'], ['Unnecessary short admission (minor case)', COST.hospOut, '#D9BBAA'], ['Panel clinic', COST.clinic, '#858B83'], ['Telehealth', COST.tele, '#A8BCA8'], ['Self-care guidance', COST.self, '#56705F']];
    const max = Math.log10(COST.hospital);
    $('costs').innerHTML = c.map(([n, v, col]) => `<div class="hbar"><span>${n}</span><div class="track"><i style="width:${(Math.log10(v) / max) * 100}%;background:${col}"></i></div><b class="right">RM${fmtN(v)}</b></div>`).join('') + '<p class="s11 muted2 mt6">Log scale. Illustrative prices for the prototype, not real provider quotes.</p>';

    // yearly
    const y1 = DATA.slice(0, 12), y2 = DATA.slice(12);
    $('yearly').innerHTML = Chart.bars([
      { label: 'Hospital', value: sum(y1, (m) => m.hospital), value2: sum(y2, (m) => m.hospital) },
      { label: 'Minor walk-in', value: sum(y1, (m) => m.avoidable), value2: sum(y2, (m) => m.avoidable) },
      { label: 'Clinic÷10', value: sum(y1, (m) => m.clinic) / 10, value2: sum(y2, (m) => m.clinic) / 10 },
      { label: 'Telehealth', value: sum(y1, (m) => m.tele), value2: sum(y2, (m) => m.tele) }
    ], { h: 220, fmt: fmtN, aria: 'Year 1 versus year 2' });

    insights(s);
  }


  /* Tabarru' fund (simulated): contributions per member per month, Wakalah fee, claims paid */
  const CONTRIB = 95, WAKALAH = 0.3;
  function fund(s) {
    const inflow = (m) => m.members * CONTRIB * (1 - WAKALAH), paid = (m) => m.cost.hospital + m.cost.clinic * 0.3 + m.cost.tele + m.cost.self * 0;
    const tin = sum(s, inflow), tout = sum(s, paid), lr = tout / Math.max(1, tin);
    let bal = 2.5e6; DATA.forEach((m) => { if (m.i < s[0].i) bal += inflow(m) - paid(m); });
    const start = bal; s.forEach((m) => { bal += inflow(m) - paid(m); });
    $('fund-kpis').innerHTML = [
      ["Tabarru' contributions", rmK(tin), 'after ' + WAKALAH * 100 + '% Wakalah fee'],
      ['Claims paid from fund', rmK(tout), 'medical benefits'],
      ['Claims ratio', (lr * 100).toFixed(1) + '%', lr > 0.85 ? 'High – monitor closely' : lr > 0.7 ? 'Within modelled range' : 'Comfortable'],
      ['Fund balance (end of range)', rmK(bal), (bal >= start ? '+' : '') + rmK(bal - start).replace('RM-', '-RM') + ' over range']
    ].map(([l, v, sub]) => `<div class="metric"><p class="s12 muted">${l}</p><p class="mv mt8">${v}</p><p class="s11 muted2 mt4">${sub}</p></div>`).join('');
    $('fund-chart').innerHTML = Chart.bars(s.map((m) => ({ label: s.length > 12 ? m.label.slice(0, 1) : m.label, value: inflow(m), value2: paid(m) })), { h: 220, w: 1100, color: 'url(#gBarC)', color2: 'url(#gBarB)', fmt: rmK, aria: 'Tabarru contributions versus claims paid' }) + '<div class="legend-inline mt6"><span><i style="background:#405748"></i>Contributions</span><span><i style="background:#D9BBAA"></i>Claims paid</span></div>';
  }

  /* provider performance (simulated, deterministic) */
  const PROVIDERS = [
    ['Klinik Mutiara Seksyen 7', 'Panel clinic', 0.24], ['Klinik Damai 24 Jam', 'Panel clinic', 0.2], ['Poliklinik Bestari', 'Panel clinic', 0.16],
    ['Hospital Seri Harapan', 'Panel hospital', 0.55], ['Pusat Perubatan Nadi', 'Panel hospital', 0.45],
    ['JAGA Telehealth (6 doctors)', 'Telehealth', 1],
    ['Farmasi Seri Mutiara', 'Panel pharmacy', 0.4], ['Farmasi Damai Bangi', 'Panel pharmacy', 0.35], ['Apotek Bestari', 'Participating pharmacy', 0.25]
  ];
  function engagement(s) {
    // simulated engagement: adoption ramps after launch; numbers derived from the simulated month data
    const act = (m) => (m.after ? Math.min(0.62, 0.18 + (m.i - LAUNCH) * 0.04) : 0.04) ;
    const last = s[s.length - 1], prev = s[s.length - 2] || last;
    const checks = (m) => m.self + Math.round(m.tele * 0.8);
    $('engage').innerHTML = [
      ['Active participants', Math.round(last.members * act(last)), `${(act(last) * 100).toFixed(0)}% of members`],
      ['Care checks', checks(last), `${fmtN(checks(last) - checks(prev))} vs previous month`],
      ['Video consultations', last.tele, 'telehealth sessions'],
      ['Avg rating of consults', last.after ? '4.7 / 5' : '—', 'simulated survey']
    ].map(([l, v, sub]) => `<div class="card soft"><p class="s11 muted">${l}</p><p class="s20 w6 num mt4">${typeof v === 'number' ? fmtN(v) : v}</p><p class="s11 muted2">${sub}</p></div>`).join('');
    $('engage-chart').innerHTML = Chart.bars(s.map((m) => ({ label: s.length > 12 ? m.label.slice(0, 1) : m.label, value: Math.round(act(m) * 100) })), { h: 150, color: 'url(#gBarA)', fmt: (v) => v + '%', aria: 'Active participant share by month' });
  }
  function risk(s) {
    const last = s[s.length - 1], first = s[0];
    const minorShare = last.avoidable / Math.max(1, last.avoidable + last.needed);
    const costTrend = pct(last.totalCost / last.members, first.totalCost / first.members);
    const flags = [
      [minorShare > 0.3 ? 'warn' : 'ok', 'Minor cases still reaching hospital', `${(minorShare * 100).toFixed(0)}% of hospital visits in ${last.label} were minor cases`, 'Review panel clinic hours and outreach in high-use areas.'],
      [costTrend > 5 ? 'warn' : 'ok', 'Medical cost per member', `${costTrend > 0 ? '+' : ''}${costTrend.toFixed(1)}% across the selected range`, 'Compare with medical inflation before drawing conclusions.'],
      ['ok', 'Emergency and necessary admissions', 'Stable before and after launch', 'Expected: JAGA should not reduce needed care.'],
      ['info', 'Seasonal illness peak', 'Higher demand expected mid-year (simulated seasonality)', 'Plan extra telehealth slots ahead of the peak.'],
      ['info', 'High-frequency users (simulated: 1.8% of members)', 'Members with 6+ claims in 12 months', 'Offer chronic-care follow-up and care coordination — never a penalty.']
    ];
    $('risk').innerHTML = flags.map(([t, title, d, act]) => `<div class="list-row"><span class="risk-dot ${t}"></span><div class="grow"><p class="s13 w6">${title}</p><p class="s12 muted">${d}</p><p class="s11 muted2 mt4">${act}</p></div><span class="tag ${t === 'warn' ? 'medium' : t === 'ok' ? 'low' : ''}">${t === 'warn' ? 'Watch' : t === 'ok' ? 'Stable' : 'Note'}</span></div>`).join('');
  }

  function providers(s) {
    const rows = PROVIDERS.map(([n, type, share], i) => {
      const base = type.includes('hospital') ? sum(s, (m) => m.hospital) : type.includes('clinic') ? sum(s, (m) => m.clinic) : type === 'Telehealth' ? sum(s, (m) => m.tele) : sum(s, (m) => m.tele * 0.6 + m.clinic * 0.15);
      const cases = Math.round(base * share);
      const cost = type.includes('hospital') ? COST.hospital * (0.9 + (i % 3) * 0.07) : type.includes('clinic') ? COST.clinic * (0.92 + (i % 3) * 0.06) : type === 'Telehealth' ? COST.tele : 38 + i * 3;
      const turn = type.includes('pharmacy') ? 15 + i * 2 + ' min prep' : type === 'Telehealth' ? '6 min wait' : type.includes('hospital') ? (2.4 + (i % 2) * 0.6).toFixed(1) + ' days claim' : 20 + i * 4 + ' min wait';
      const referral = type.includes('hospital') ? Math.round(62 + i * 4) + '% via JAGA referral' : '—';
      return `<tr><td>${esc(n)}</td><td><span class="tag">${type}</span></td><td class="num">${fmtN(cases)}</td><td class="num">RM${fmtN(cost)}</td><td>${turn}</td><td>${referral}</td></tr>`;
    });
    $('providers').innerHTML = `<table class="tbl"><thead><tr><th>Provider</th><th>Type</th><th>Cases</th><th>Avg cost / case</th><th>Service time</th><th>Referral share</th></tr></thead><tbody>${rows.join('')}</tbody></table><p class="s11 muted2 mt6">Fictional providers and simulated figures for the prototype.</p>`;
  }

  function insights(s) {
    const out = [];
    const adm = sum(s, (m) => m.hospital), minor = sum(s, (m) => m.avoidable);
    out.push({ icon: 'hospital', tone: minor / adm > 0.3 ? 'warn' : 'good', t: `Minor cases are ${((minor / adm) * 100).toFixed(0)}% of hospital visits in this range`, x: `${fmtN(minor)} minor walk-ins out of ${fmtN(adm)} hospital cases.`, why: 'Minor walk-in = a case the triage rules would have sent to self-care, telehealth or a clinic. Calculated as minor ÷ all hospital cases for the selected months (simulated data).' });
    const first = s.slice(0, Math.max(1, Math.floor(s.length / 3))), last = s.slice(-Math.max(1, Math.floor(s.length / 3)));
    const ch = pct(sum(last, (m) => m.totalCost / m.members), sum(first, (m) => m.totalCost / m.members));
    out.push({ icon: 'wallet', tone: ch > 0 ? 'warn' : 'good', t: `Cost per member ${ch > 0 ? 'rose' : 'fell'} ${Math.abs(ch).toFixed(1)}% across the range`, x: 'Compares the first third of the months with the last third.', why: 'Uses total simulated claims cost ÷ members for each month. Seasonal illness waves can move this number; it is not proof of cause.' });
    const teleShare = sum(s, (m) => m.tele) / Math.max(1, sum(s, (m) => m.tele + m.clinic));
    out.push({ icon: 'video', tone: teleShare < 0.25 ? 'info' : 'good', t: `Telehealth handles ${(teleShare * 100).toFixed(0)}% of primary consultations`, x: teleShare < 0.25 ? 'Room to grow: promote covered online consults.' : 'Good adoption of covered online consults.', why: 'Telehealth ÷ (telehealth + panel clinic) visits in range. Higher adoption usually means fewer minor hospital walk-ins.' });
    const remaining = minor * (COST.hospOut - COST.clinic);
    out.push({ icon: 'shield', tone: 'good', t: `Modelled further potential: ${rmK(remaining)}`, x: 'If the remaining minor walk-ins went to a panel clinic instead.', why: `Remaining minor walk-ins (${fmtN(minor)}) × (illustrative unnecessary short admission RM${COST.hospOut} − clinic RM${COST.clinic}). An estimate only; real cases vary.` });
    const emer = sum(s, (m) => m.emergency);
    out.push({ icon: 'alert', tone: 'info', t: 'Emergency and necessary admissions stay stable', x: `${fmtN(emer)} emergencies in range. JAGA does not reduce needed care.`, why: 'The simulation keeps emergencies and necessary admissions unchanged after launch, because JAGA bypasses triage for danger signs and never denies valid claims.' });
    if (live && live.sessions.length) {
      const sc = live.sessions.filter((x) => ['selfcare', 'teleconsult', 'clinic'].includes(x.route)).length;
      out.push({ icon: 'pulse', tone: 'good', t: `Prototype users: ${sc} of ${live.sessions.length} care checks pointed to non-hospital care`, x: 'From real AI checks saved on this demo server.', why: 'Counts completed AI checks by recommended route. Hospital and emergency routes are shown as needed care, never as failures.' });
    }
    out.push({ icon: 'leaf', tone: 'info', t: 'Preventive opportunity: seasonal peaks', x: `Highest illness month in range: ${s.reduce((a, m) => (m.hospital + m.clinic > a.hospital + a.clinic ? m : a), s[0]).label}.`, why: 'Peak month by total hospital + clinic cases. Campaigns (dengue clean-ups, flu reminders) before the peak can lower minor visits.' });
    $('insights').innerHTML = out.map((o) => `<details class="insight ${o.tone}"><summary><span class="mini-ic">${ic(o.icon)}</span><div class="grow"><p class="s13 w5">${esc(o.t)}</p><p class="s12 muted">${esc(o.x)}</p></div><span class="s11 teal">How?</span></summary><p class="s12 muted lh">${esc(o.why)}</p></details>`).join('');
  }

  function renderLive() {
    if (!live) return;
    const by = (arr, k) => arr.reduce((a, x) => { a[x[k]] = (a[x[k]] || 0) + 1; return a; }, {});
    const routes = by(live.sessions, 'route'), ap = by(live.appointments, 'status'), cl = by(live.claims, 'status');
    const line = (label, obj, names) => `<p class="s12 w5 mt12">${label}</p><div class="chips mt6">${Object.keys(names).map((k) => `<span class="pill">${names[k]}: <b>${obj[k] || 0}</b></span>`).join('')}</div>`;
    $('live').innerHTML = `<div class="grid3"><div class="card soft"><p class="s11 muted">Registered patients</p><p class="s22 w6">${live.patients}</p></div><div class="card soft"><p class="s11 muted">Doctor accounts</p><p class="s22 w6">${live.doctors}</p></div><div class="card soft"><p class="s11 muted">Pharmacy accounts</p><p class="s22 w6">${live.pharmacies || 0}</p></div></div>
      ${line('AI checks by route', routes, { selfcare: 'Self-care', teleconsult: 'Online doctor', clinic: 'Clinic', hospital: 'Hospital', emergency: 'Emergency' })}
      ${line('Video appointments', ap, { requested: 'Requested', upcoming: 'Confirmed', completed: 'Completed', declined: 'Declined', cancelled: 'Cancelled' })}
      ${line('Claims', cl, { submitted: 'Submitted', review: 'Under review', approved: 'Approved', rejected: 'Rejected' })}
      ${line('Digital prescriptions', by(live.prescriptions || [], 'status'), { issued: 'Issued', reserved: 'Pickup booked', preparing: 'Preparing', ready: 'Ready', collected: 'Collected' })}
      ${line('Doctor referrals', by((live.appointments || []).filter((a) => a.referral), 'referral'), { clinic: 'Clinic', hospital: 'Hospital', specialist: 'Specialist' })}
      <p class="s11 muted2 mt12">Updates every 20 seconds.</p>`;
  }
  async function loadLive() {
    try { const r = await fetch('/api/operator/stats'); if (r.status === 401) { location.href = '/login'; return; } if (r.ok) { live = await r.json(); renderLive(); insights(slice()); } } catch (e) { $('live').innerHTML = '<p class="s13 red">Server not reachable.</p>'; }
  }

  $('f-range').onchange = (e) => {
    range = e.target.value; $('custom-range').hidden = range !== 'custom';
    if (range === 'custom') { $('f-from').min = $('f-to').min = DATA[0].key; $('f-from').max = $('f-to').max = DATA[23].key; $('f-from').value = from = DATA[12].key; $('f-to').value = to = DATA[23].key; }
    render();
  };
  $('f-from').onchange = (e) => { from = e.target.value; render(); };
  $('f-to').onchange = (e) => { to = e.target.value; render(); };
  $('f-cat').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; cat = b.dataset.c; qsa('#f-cat button').forEach((x) => x.classList.toggle('on', x === b)); render(); };
  $('csv').onclick = () => {
    const rows = [['Month', 'Members', 'Hospital total', 'Necessary admissions', 'Emergency', 'Minor walk-ins', 'Clinic', 'Telehealth', 'Self-care', 'Total cost RM', 'With JAGA']].concat(slice().map((m) => [m.key, m.members, m.hospital, m.needed, m.emergency, m.avoidable, m.clinic, m.tele, m.self, Math.round(m.totalCost), m.after ? 'yes' : 'no']));
    downloadFile('JAGA-operator-simulated-data.csv', '# SIMULATED DEMONSTRATION DATA - NOT REAL INDUSTRY RESULTS\n' + rows.map((r) => r.join(',')).join('\n'), 'text/csv');
    toast('CSV downloaded', 'ok');
  };
  $('theme').onclick = () => Theme.toggle();
  $('logout').onclick = async () => { await fetch('/api/logout', { method: 'POST' }).catch(() => {}); location.href = '/login'; };
  render(); loadLive(); setInterval(loadLive, 20000);
})();
