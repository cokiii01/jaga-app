/* Wearable health data – integration-ready.
   Adapters describe each data source. Only "simulation" and "manual" work in this web prototype.
   HealthKit / Health Connect need a native JAGA app; they are listed honestly as not available here.
   Readings are never used as a diagnosis. */
const Wearable = (() => {
  const METRICS = [
    { k: 'hr', label: 'Resting heart rate', unit: 'bpm', icon: 'heart', cls: 'hc-red', fmt: (v) => Math.round(v), good: [50, 95] },
    { k: 'spo2', label: 'Blood oxygen (SpO2)', unit: '%', icon: 'drop', cls: 'hc-blue', fmt: (v) => Math.round(v), good: [95, 100] },
    { k: 'sleep', label: 'Sleep', unit: 'h', icon: 'moon', cls: 'hc-vio', fmt: (v) => Number(v).toFixed(1), good: [7, 10] },
    { k: 'steps', label: 'Activity', unit: 'steps', icon: 'steps', cls: 'hc-teal', fmt: (v) => Math.round(v).toLocaleString(), good: [7000, 99999] },
    { k: 'hrv', label: 'Heart rate variability', unit: 'ms', icon: 'hrv', cls: 'hc-teal', fmt: (v) => Math.round(v), good: null },
    { k: 'temp', label: 'Skin temperature', unit: '°C vs baseline', icon: 'temp', cls: 'hc-vio', fmt: (v) => (v > 0 ? '+' : '') + Number(v).toFixed(1), good: [-0.5, 0.5] }
  ];
  const ADAPTERS = [
    { id: 'simulation', name: 'Simulation mode', sub: 'Realistic demo data for the prototype. Clearly labelled as simulated.', available: true, icon: 'device' },
    { id: 'healthkit', name: 'Apple Health (HealthKit)', sub: 'Needs the native JAGA iOS app. Planned – not available in the web prototype.', available: false, icon: 'heart' },
    { id: 'healthconnect', name: 'Android Health Connect', sub: 'Needs the native JAGA Android app. Planned – not available in the web prototype.', available: false, icon: 'heart' },
    { id: 'ble', name: 'Bluetooth smartwatch', sub: 'Direct device pairing. Planned for the mobile apps.', available: false, icon: 'watch' }
  ];
  let trend = 'hr', live = null;
  const skey = (k) => (k === 'steps' ? 'activity' : k);
  const shared = (share, k) => (share || {})[skey(k)] !== false;

  function stats(hist, k) {
    const vals = (hist || []).slice(-31, -1).map((h) => h[k]).filter((v) => typeof v === 'number');
    if (vals.length < 5) return null;
    const mean = vals.reduce((a, v) => a + v, 0) / vals.length;
    const sd = Math.sqrt(vals.reduce((a, v) => a + (v - mean) ** 2, 0) / vals.length) || (k === 'temp' ? 0.2 : 1);
    return { mean, sd, lo: mean - sd * 1.5, hi: mean + sd * 1.5 };
  }
  function compare(v, b) {
    if (!b || v === undefined || v === null) return { txt: 'Building your baseline', cls: 'muted' };
    if (v > b.hi) return { txt: 'Above your usual range', cls: 'red' };
    if (v < b.lo) return { txt: 'Below your usual range', cls: 'red' };
    return { txt: 'Within your usual range', cls: 'teal' };
  }
  function baselines(w) { const o = {}; METRICS.forEach((m) => { const s = stats(w.history, m.k); if (s) o[m.k] = { mean: Math.round(s.mean * 10) / 10, lo: Math.round(s.lo * 10) / 10, hi: Math.round(s.hi * 10) / 10 }; }); return o; }
  const ago = (iso) => { if (!iso) return 'never'; const m = Math.round((Date.now() - new Date(iso)) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; };
  const sourceLabel = (w) => w.source === 'simulation' ? 'Simulation mode' : w.source === 'manual' ? 'Manual entry' : 'Not connected';

  function render() {
    const w = Store.get().wearable;
    $('wear-demo').textContent = w && w.readings ? 'Data sources' : 'Connect device';
    if (!w || !w.readings) { stopLive(); renderEmpty(); return; }
    w.baseline = baselines(w);
    const v = w.readings, sh = w.share || {}, docShare = Store.get().sharing.doctorWearable;
    const hist = w.history.slice(-30);
    $('wear-body').innerHTML = `
      <div class="card device-card">
        <span class="device-ic">${ic('device')}</span>
        <div class="grow"><p class="s15 w6">${esc(w.device || sourceLabel(w))}</p><p class="s12 muted"><span class="dot ${w.source === 'simulation' ? 'live' : ''}"></span> ${sourceLabel(w)} · last sync ${ago(w.lastSync || v.at)}</p></div>
        <div class="row gap8 wrap">${w.source === 'simulation' ? `<button class="ghost-btn sm" id="w-sync">${ic('history')}Sync now</button><button class="ghost-btn sm" id="w-live">${live ? 'Stop live demo' : 'Live demo'}</button>` : ''}<button class="ghost-btn sm" id="w-clear">Disconnect</button></div>
      </div>
      <div class="notice info mt12">${ic('alert')}<p class="s12 lh">${w.source === 'simulation' ? 'These readings are <b>simulated</b>. No real watch is connected to this web prototype.' : 'These readings were <b>typed in manually</b>.'} Wearable data supports conversations with your doctor; it is <b>not a diagnosis</b>.</p></div>
      <div class="wear-grid mt12">${METRICS.map((m) => {
        const val = v[m.k], b = w.baseline[m.k], c = compare(val, b);
        return `<div class="card metric-big"><div class="row between"><span class="row gap8 s12 muted"><span class="hp-ic ${m.cls}">${ic(m.icon)}</span>${m.label}</span><label class="row gap6 s11 muted" title="Share with doctor during consultations"><span class="switch"><input type="checkbox" data-share="${skey(m.k)}" ${shared(sh, m.k) ? 'checked' : ''} aria-label="Share ${m.label} with doctor"><span></span></span></label></div>
          <p class="mv mt12">${val === undefined || val === null ? '—' : m.fmt(val)} <small class="s12 muted">${m.unit}</small></p>
          <p class="s12 ${c.cls} mt4">${c.txt}</p>
          <p class="baseline-band mt4">${b ? `Your baseline ${m.fmt(b.mean)} ${m.unit.split(' ')[0]} · usual ${m.fmt(b.lo)}–${m.fmt(b.hi)}` : 'Needs about a week of data'}</p>
          ${Chart.spark(hist.slice(-14).map((h) => h[m.k]).filter((x) => typeof x === 'number'), { band: b ? [b.lo, b.hi] : null, color: c.cls === 'red' ? 'var(--danger)' : 'var(--accent)' })}</div>`;
      }).join('')}</div>
      <div class="cols mt12">
        <div class="card"><div class="card-head"><h2>30-day trend</h2><div class="seg small" id="w-trend">${METRICS.map((m) => `<button data-k="${m.k}" class="${m.k === trend ? 'on' : ''}">${m.k === 'steps' ? 'Steps' : m.k === 'temp' ? 'Temp' : m.k.toUpperCase()}</button>`).join('')}</div></div>
          <div id="w-trend-chart"></div><p class="s11 muted2 mt6">Shaded band = your personal usual range (30-day baseline).</p></div>
        <div class="card"><div class="card-head"><h2>Sharing with doctors</h2><a href="#records" class="link">All permissions</a></div>
          <div class="perm-row"><div class="grow"><p class="s13 w5">Share wearable data in consultations</p><p class="s12 muted">Doctors you book see the metrics switched on above.</p></div><label class="switch"><input type="checkbox" id="w-docshare" ${docShare ? 'checked' : ''} aria-label="Share wearable data with doctors"><span></span></label></div>
          <p class="s12 muted lh mt8">Currently shared: ${METRICS.filter((m) => shared(sh, m.k)).map((m) => m.label).join(', ') || 'nothing'}.</p>
          <div class="divider"></div>
          <h2>Integration roadmap</h2>
          <div class="list plain dev-list mt8">${ADAPTERS.map((a) => `<div class="list-row"><span class="mini-ic">${ic(a.icon)}</span><div class="grow"><p class="s13 w5">${a.name}</p><p class="s11 muted">${a.sub}</p></div><span class="tag ${a.available ? 'low' : ''}">${a.available ? 'Available' : 'Planned'}</span></div>`).join('')}</div>
        </div>
      </div>
      <div class="card mt12"><div class="card-head"><h2>Reading history</h2><span class="s11 muted2">${hist.length} days</span></div><div class="table-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Resting HR</th><th>SpO2</th><th>Sleep</th><th>Steps</th><th>HRV</th><th>Skin temp</th></tr></thead><tbody>${hist.slice().reverse().slice(0, 14).map((x) => `<tr><td>${fmtShort(x.d)}</td><td>${x.hr ?? '—'}</td><td>${x.spo2 ?? '—'}%</td><td>${x.sleep ?? '—'} h</td><td>${x.steps !== undefined ? x.steps.toLocaleString() : '—'}</td><td>${x.hrv ?? '—'} ms</td><td>${x.temp !== undefined ? (x.temp > 0 ? '+' : '') + x.temp : '—'}</td></tr>`).join('')}</tbody></table></div></div>`;
    drawTrend();
    qsa('[data-share]').forEach((el) => { el.onchange = () => { Store.update((d) => { d.wearable.share[el.dataset.share] = el.checked; }); toast(el.checked ? 'Will be shared with your doctor' : 'No longer shared', 'ok'); render(); }; });
    $('w-docshare').onchange = (e) => { Store.update((d) => { d.sharing.doctorWearable = e.target.checked; }); toast('Sharing updated', 'ok'); };
    $('w-trend').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; trend = b.dataset.k; qsa('#w-trend button').forEach((x) => x.classList.toggle('on', x === b)); drawTrend(); };
    $('w-clear').onclick = () => confirmBox('Disconnect this source and remove its readings from JAGA?', 'Disconnect', () => { stopLive(); Store.update((d) => { d.wearable = { source: null, readings: null, history: [], share: d.wearable.share }; }); render(); toast('Disconnected'); });
    const sy = $('w-sync'); if (sy) sy.onclick = sync;
    const lb = $('w-live'); if (lb) lb.onclick = () => { live ? stopLive() : startLive(); render(); };
  }
  function drawTrend() {
    const w = Store.get().wearable, m = METRICS.find((x) => x.k === trend);
    const vals = w.history.slice(-30).map((h) => h[trend]).filter((x) => typeof x === 'number');
    const b = w.baseline && w.baseline[trend];
    $('w-trend-chart').innerHTML = vals.length > 1 ? `<p class="s12 muted mb8">${m.label} (${m.unit})</p>` + Chart.spark(vals, { w: 400, h: 140, band: b ? [b.lo, b.hi] : null }).replace('class="spark"', 'class="spark" style="height:140px;color:var(--accent)"') : '<p class="s13 muted">Not enough data yet.</p>';
  }
  function renderEmpty() {
    $('wear-body').innerHTML = `<div class="card"><div class="card-head"><h2>Connect a data source</h2><span class="s11 muted2">Nothing is connected right now</span></div>
      <div class="list">${ADAPTERS.map((a) => `<div class="list-row"><span class="mini-ic">${ic(a.icon)}</span><div class="grow"><p class="s13 w6">${a.name}</p><p class="s12 muted">${a.sub}</p></div>${a.available ? `<button class="primary-btn sm" data-connect="${a.id}">Connect</button>` : '<span class="tag">Planned</span>'}</div>`).join('')}
      <div class="list-row"><span class="mini-ic">${ic('edit')}</span><div class="grow"><p class="s13 w6">Enter readings manually</p><p class="s12 muted">Type values from your own device.</p></div><button class="ghost-btn sm" id="e-manual">Enter</button></div></div>
      <p class="s12 muted lh mt12">Native apps would read data through Apple HealthKit or Android Health Connect with your permission and send it to JAGA using the same format as this prototype.</p></div>`;
    qsa('[data-connect]').forEach((b) => { b.onclick = connectSim; });
    $('e-manual').onclick = manual;
  }
  function connectSim() {
    Store.update((d) => { const share = (d.wearable && d.wearable.share) || null; d.wearable = Store.simWearable(); if (share) d.wearable.share = share; });
    toast('Simulation mode connected (demo data)', 'ok'); render();
  }
  function sync() {
    Store.update((d) => {
      const w = d.wearable, r = w.readings;
      r.hr = Math.max(55, Math.min(95, r.hr + Math.round((Math.random() - 0.5) * 4)));
      r.steps += Math.round(Math.random() * 400); r.at = new Date().toISOString(); w.lastSync = r.at;
      const t = w.history.find((h) => h.d === Store.today());
      if (t) Object.assign(t, { hr: r.hr, steps: r.steps }); else w.history.push({ d: Store.today(), hr: r.hr, spo2: r.spo2, steps: r.steps, sleep: r.sleep, hrv: r.hrv, temp: r.temp });
      w.history = w.history.slice(-45);
      d.prevent.steps = r.steps;
    });
    toast('Synced (simulated)', 'ok'); render();
  }
  function manual() {
    const v = (Store.get().wearable && Store.get().wearable.readings) || {};
    openModal('Enter readings', `<p class="s12 muted lh">Type readings from your own device. They are saved as manual entries, not device data.</p>
      <div class="form-grid mt8">
        <div><label class="lbl">Resting heart rate (bpm)</label><input class="field" type="number" name="hr" min="30" max="220" value="${v.hr || ''}" placeholder="68"></div>
        <div><label class="lbl">Blood oxygen (%)</label><input class="field" type="number" name="spo2" min="70" max="100" value="${v.spo2 || ''}" placeholder="98"></div>
        <div><label class="lbl">Sleep (hours)</label><input class="field" type="number" name="sleep" min="0" max="24" step="0.1" value="${v.sleep ?? ''}" placeholder="7.2"></div>
        <div><label class="lbl">Steps today</label><input class="field" type="number" name="steps" min="0" max="100000" value="${v.steps ?? ''}" placeholder="6500"></div>
        <div><label class="lbl">HRV (ms, optional)</label><input class="field" type="number" name="hrv" min="5" max="250" value="${v.hrv ?? ''}"></div>
        <div><label class="lbl">Skin temp vs usual (°C, optional)</label><input class="field" type="number" name="temp" min="-3" max="3" step="0.1" value="${v.temp ?? ''}"></div>
      </div><button class="primary-btn full mt20" id="ok">Save readings</button>`, (b) => {
      b.querySelector('#ok').onclick = () => {
        const f = formData(b), n = (k) => Number(f[k]);
        if (!(n('hr') >= 30 && n('hr') <= 220)) return fieldError(b, 'hr', 'Enter 30–220');
        if (!(n('spo2') >= 70 && n('spo2') <= 100)) return fieldError(b, 'spo2', 'Enter 70–100');
        if (f.sleep === '' || n('sleep') < 0 || n('sleep') > 24) return fieldError(b, 'sleep', 'Enter 0–24 hours');
        if (f.steps === '' || n('steps') < 0) return fieldError(b, 'steps', 'Enter steps (0 or more)');
        stopLive();
        Store.update((d) => {
          const rd = { hr: n('hr'), spo2: n('spo2'), sleep: n('sleep'), steps: n('steps'), hrv: f.hrv === '' ? undefined : n('hrv'), temp: f.temp === '' ? undefined : n('temp'), activity: n('steps') > 8000 ? 'Active' : n('steps') > 4000 ? 'Light' : 'Resting', at: new Date().toISOString() };
          const old = d.wearable && d.wearable.history ? d.wearable.history.filter((x) => x.d !== Store.today()) : [];
          old.push(Object.assign({ d: Store.today() }, rd));
          d.wearable = { source: 'manual', device: 'Manual entry', lastSync: rd.at, readings: rd, history: old.slice(-45), share: (d.wearable && d.wearable.share) || { hr: true, spo2: true, sleep: true, activity: true, hrv: true, temp: true } };
          d.prevent.steps = rd.steps; d.prevent.sleep = rd.sleep;
        });
        closeModal(); toast('Readings saved', 'ok'); render();
      };
    });
  }
  function startLive() {
    live = setInterval(() => {
      const d = Store.get(); if (!d.wearable.readings || !['wearable', 'body', 'home'].includes(App.current())) return;
      const r = d.wearable.readings; r.hr = Math.max(58, Math.min(90, r.hr + Math.round((Math.random() - 0.5) * 3)));
      qsa('.w-hr, .live-bpm').forEach((el) => { el.textContent = r.hr; });
    }, 1500);
  }
  function stopLive() { if (live) { clearInterval(live); live = null; Store.save(); } }

  /* summary used by home + triage */
  function summary() {
    const w = Store.get().wearable;
    if (!w || !w.readings) return null;
    const b = baselines(w);
    return { source: sourceLabel(w), device: w.device, lastSync: w.lastSync || w.readings.at, readings: w.readings, baseline: b, history: w.history.slice(-14), share: w.share || {}, metrics: METRICS, compare };
  }

  $('wear-demo').onclick = () => { const w = Store.get().wearable; if (w && w.readings) { $('wear-body').querySelector('.dev-list').scrollIntoView({ behavior: 'smooth', block: 'center' }); toast('Already connected: ' + sourceLabel(w) + '. Disconnect to switch source.'); } else { location.hash = '#wearable'; renderEmpty(); } };
  $('wear-manual').onclick = manual;
  App.register('wearable', { render });
  return { render, summary, METRICS, ago, shared };
})();
