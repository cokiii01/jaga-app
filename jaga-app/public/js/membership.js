/* Takaful membership: digital card, demo plan, illustrative benefits, eligible services,
   panel provider directory and claims summary.
   Everything here is a prototype illustration – NOT a real Takaful contract or real entitlement. */
const Membership = (() => {
  const CLINICS = [
    { name: 'Klinik Mutiara Seksyen 7', kind: 'Panel clinic', area: 'Shah Alam', hours: '8:00–23:00' },
    { name: 'Klinik Damai 24 Jam', kind: 'Panel clinic', area: 'Bandar Baru Bangi', hours: '24 hours' },
    { name: 'Poliklinik Bestari', kind: 'Panel clinic', area: 'Petaling Jaya', hours: '9:00–22:00' },
    { name: 'Hospital Seri Harapan', kind: 'Panel hospital', area: 'Shah Alam', hours: '24-hour emergency' },
    { name: 'Pusat Perubatan Nadi', kind: 'Panel hospital', area: 'Kuala Lumpur', hours: '24-hour emergency' }
  ];
  const BENEFITS = [
    { icon: 'video', t: 'Online doctor consultations', v: 'Covered · RM0 co-pay', n: 'Unlimited fair use (demo)' },
    { icon: 'clinic', t: 'Panel clinic visits', v: 'RM10 co-pay', n: 'Cashless at panel clinics' },
    { icon: 'hospital', t: 'Hospital admission with JAGA referral', v: '0% co-pay', n: 'Without referral: 10% co-pay (demo rule)' },
    { icon: 'rx', t: 'Prescribed medicine at panel pharmacies', v: 'Cashless', n: 'Participating non-panel: pay & claim' },
    { icon: 'alert', t: 'Emergency treatment', v: 'Always covered', n: 'No referral or AI check needed' },
    { icon: 'leaf', t: 'Preventive screening', v: '1 health screening / year', n: 'Wellness credit in Health wallet' }
  ];
  let tab = 'card', q = '', kind = 'All', phs = [];

  async function render() {
    if (!phs.length) { try { phs = (await fetch('/api/pharmacies').then((r) => r.json())).pharmacies || []; } catch (e) {} }
    draw();
  }

  function draw() {
    const d = Store.get(), u = d.user;
    const tabs = [['card', 'My card'], ['benefits', 'Benefits'], ['providers', 'Panel providers'], ['claims', 'Claims summary']];
    let h = `<div class="notice info">${ic('alert')}<p class="s12 lh">This is a <b>demonstration plan</b> for an INS510 prototype. Benefits, limits and providers are illustrative and are <b>not</b> contractual Takaful entitlements. Real coverage is set by the operator's certificate and Shariah committee.</p></div>
      <div class="tabs mt12" id="mem-tabs">${tabs.map(([k, l]) => `<button data-t="${k}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    if (tab === 'card') {
      h += `<div class="split mt16"><div>
        <div class="mcard"><div class="row between"><span class="brand-mark">JAGA</span><span class="s11" style="opacity:.7">DEMO</span></div>
          <p class="s11 mt20" style="opacity:.7">Participant</p><p class="s17 w6">${esc(u.name)}</p>
          <div class="row between mt16"><div><p class="s11" style="opacity:.7">Member ID</p><p class="mono s13">${esc(u.memberId)}</p></div><div><p class="s11" style="opacity:.7">Plan</p><p class="s13 w5">${esc(u.plan)}</p></div></div>
          <p class="s11 mt12" style="opacity:.6">Family Takaful · Wakalah model · prototype card</p></div>
        <div class="card mt12"><div class="list plain">
          <div class="list-row"><span class="s13 muted grow">Status</span><span class="tag low">Active (demo)</span></div>
          <div class="list-row"><span class="s13 muted grow">Model</span><span class="s13">Wakalah · Tabarru' risk fund</span></div>
          <div class="list-row"><span class="s13 muted grow">Covered family members</span><span class="s13">${d.family.length}</span></div>
          <div class="list-row"><span class="s13 muted grow">Health wallet</span><a class="s13 teal" href="#wallet">${rm(d.wallet.balance)}</a></div>
        </div></div></div>
        <div class="qr-box"><div class="qr-img">${qrSvg('JAGA-MEMBER:' + u.memberId + ':DEMO')}</div><p class="s12 muted mt8">Show at a panel clinic counter (demo)</p><p class="mono s12 mt4">${esc(u.memberId)}</p></div></div>`;
    } else if (tab === 'benefits') {
      h += `<div class="rec-grid mt16">${BENEFITS.map((b) => `<div class="card"><span class="mini-ic">${ic(b.icon)}</span><p class="s13 w6 mt8">${b.t}</p><p class="s15 teal w6 mt4">${b.v}</p><p class="s12 muted mt4">${b.n}</p></div>`).join('')}</div>
        <div class="card mt12"><h2>Eligible services through JAGA</h2><ul class="steps-list s13 lh mt8 muted"><li>AI care navigation (guidance, not diagnosis)</li><li>Video consultations with JAGA doctors</li><li>Digital prescriptions and pharmacy pickup</li><li>Referral letters to panel clinics and hospitals</li><li>Wellness programme and Health wallet credits</li></ul>
        <p class="s12 muted lh mt12">JAGA never blocks emergency care and never penalises members who genuinely need treatment. Its role is to guide members to the right level of care.</p></div>`;
    } else if (tab === 'providers') {
      const all = CLINICS.concat(phs.map((p) => ({ name: p.name, kind: p.type === 'panel' ? 'Panel pharmacy' : 'Participating pharmacy', area: p.area, hours: p.hours })));
      const kinds = ['All', 'Panel clinic', 'Panel hospital', 'Panel pharmacy', 'Participating pharmacy'];
      const t = q.toLowerCase();
      const list = all.filter((x) => (kind === 'All' || x.kind === kind) && (!t || (x.name + ' ' + x.area).toLowerCase().includes(t)));
      h += `<div class="searchbox mt16">${ic('search')}<input id="prov-q" placeholder="Search by name or area" value="${esc(q)}" aria-label="Search providers"></div>
        <div class="chips mt12" id="prov-k">${kinds.map((k) => `<button class="chip ${k === kind ? 'on' : ''}" data-k="${k}">${k}</button>`).join('')}</div>
        <div class="card mt12"><div class="list plain">${list.map((x) => `<div class="list-row"><span class="mini-ic">${ic(x.kind.includes('pharmacy') ? 'store' : x.kind.includes('hospital') ? 'hospital' : 'clinic')}</span><div class="grow"><p class="s13 w6">${esc(x.name)}</p><p class="s12 muted">${esc(x.area)} · ${esc(x.hours)}</p></div><span class="tag ${x.kind.startsWith('Panel') ? 'low' : ''}">${x.kind}</span></div>`).join('') || '<p class="s13 muted">No provider matches.</p>'}</div>
        <p class="s11 muted2 mt8">Fictional providers for the prototype. Not a real panel network.</p></div>`;
    } else {
      const c = d.claims, sum = (f) => c.filter(f).reduce((a, x) => a + (x.amount || 0), 0);
      h += `<div class="metric-grid mt16">
        <div class="metric"><p class="s12 muted">Claims submitted</p><p class="mv">${c.length}</p></div>
        <div class="metric"><p class="s12 muted">Approved</p><p class="mv">${c.filter((x) => x.status === 'approved').length}</p></div>
        <div class="metric"><p class="s12 muted">In progress</p><p class="mv">${c.filter((x) => x.status === 'submitted' || x.status === 'review').length}</p></div>
        <div class="metric"><p class="s12 muted">Approved value</p><p class="mv">${rm0(sum((x) => x.status === 'approved'))}</p></div></div>
        <div class="card mt12"><div class="card-head"><h2>Recent claims</h2><a href="#claims" class="link">All claims</a></div><div class="list plain">${c.slice(0, 5).map((x) => `<div class="list-row">${ic('file', 'teal')}<div class="grow"><p class="s13 w5">${esc(x.provider || x.id)}</p><p class="s11 muted">${fmtShort(x.date)} · ${esc(x.patient)}</p></div><span class="s13 num">${rm(x.amount)}</span><span class="tag st-${x.status}">${Claims.statusLabel(x.status)}</span></div>`).join('') || '<p class="s13 muted">No claims yet.</p>'}</div><p class="s11 muted2 mt8">Simulated claims workflow.</p></div>`;
    }
    $('membership-body').innerHTML = h;
    $('mem-tabs').onclick = (e) => { const b = e.target.closest('button'); if (b) { tab = b.dataset.t; draw(); } };
    const qi = $('prov-q'); if (qi) qi.oninput = () => { q = qi.value; const p = qi.selectionStart; draw(); const n = $('prov-q'); n.focus(); n.setSelectionRange(p, p); };
    const pk = $('prov-k'); if (pk) pk.onclick = (e) => { const b = e.target.closest('.chip'); if (b) { kind = b.dataset.k; draw(); } };
  }

  App.register('membership', { render });
  return { render, tab(t) { tab = t; if (App.current() === 'membership') draw(); }, BENEFITS };
})();
