/* Smart pharmacy (patient side): digital prescriptions issued by a doctor, QR code,
   pharmacy choice with stock + preparation time, pickup booking and live status.
   Pharmacies are fictional prototype accounts – there is no connection to a real pharmacy network. */
const Rx = (() => {
  const LABEL = { issued: 'Issued', reserved: 'Pickup booked', verified: 'Verified by pharmacy', preparing: 'Being prepared', ready: 'Ready to collect', collected: 'Collected', cancelled: 'Cancelled' };
  const PIPE = ['issued', 'reserved', 'preparing', 'ready', 'collected'];
  let list = [], loaded = false, poll = null, openId = null;

  async function load() {
    try {
      const r = await fetch('/api/prescriptions');
      if (!r.ok) throw new Error();
      list = (await r.json()).prescriptions || []; loaded = true;
      Store.update((d) => { d.rxCache = list.map((x) => ({ id: x.id, status: x.status, items: x.items.map((i) => i.name), doctorName: x.doctorName, issuedAt: x.issuedAt, pharmacyName: x.pharmacyName, pickupAt: x.pickupAt })); });
    } catch (e) { if (!loaded) list = []; }
  }
  const stepOf = (s) => (s === 'verified' ? 2 : Math.max(0, PIPE.indexOf(s)));
  const expired = (x) => new Date(x.expiresAt) < new Date() && x.status !== 'collected';

  async function render() {
    if (!loaded) $('pharmacy-body').innerHTML = '<div class="card"><p class="s13 muted">Loading prescriptions…</p></div>';
    await load();
    draw();
    clearInterval(poll);
    poll = setInterval(async () => {
      if (App.current() !== 'pharmacy') return;
      const before = JSON.stringify(list.map((x) => x.status));
      await load();
      if (JSON.stringify(list.map((x) => x.status)) !== before) { draw(); const rd = list.find((x) => x.status === 'ready'); if (rd) toast('Your medicine is ready to collect', 'ok'); }
    }, 8000);
  }

  function draw() {
    const active = list.filter((x) => !['collected', 'cancelled'].includes(x.status) && !expired(x));
    const past = list.filter((x) => !active.includes(x));
    if (!openId && active[0]) openId = active[0].id;
    $('pharmacy-body').innerHTML = `
      <div class="notice info">${ic('lock')}<p class="s12 lh">Prescriptions are written only by your doctor after a consultation. JAGA's AI never prescribes. Pharmacies here are <b>fictional prototype partners</b>.</p></div>
      ${active.length ? '' : `<div class="card mt12"><div class="empty"><span class="mini-ic">${ic('rx')}</span><p class="s15 w6 mt8">No active prescriptions</p><p class="s13 muted mt4">When a doctor prescribes medicine during a consultation, it appears here with a QR code for the pharmacy.</p><a href="#tele" class="ghost-btn mt12">Find a doctor</a></div></div>`}
      ${active.map((x) => card(x, x.id === openId)).join('')}
      <p class="s13 w6 mt20 mb8">History</p>
      ${past.length ? `<div class="card"><div class="list plain">${past.map((x) => `<div class="list-row">${ic('rx', 'teal')}<div class="grow"><p class="s13 w5">${x.items.map((i) => esc(i.name)).join(', ')}</p><p class="s11 muted">${esc(x.id)} · ${esc(x.doctorName)} · ${fmtShort(x.issuedAt.slice(0, 10))}${x.pharmacyName ? ' · ' + esc(x.pharmacyName) : ''}</p></div><span class="tag st-${expired(x) ? 'cancelled' : x.status}">${expired(x) ? 'Expired' : LABEL[x.status]}</span></div>`).join('')}</div></div>` : '<p class="s13 muted">No past prescriptions.</p>'}`;
    qsa('[data-open]').forEach((b) => { b.onclick = () => { openId = openId === b.dataset.open ? null : b.dataset.open; draw(); }; });
    qsa('[data-pick]').forEach((b) => { b.onclick = () => pick(list.find((x) => x.id === b.dataset.pick)); });
    qsa('[data-qr]').forEach((b) => { b.onclick = () => bigQr(list.find((x) => x.id === b.dataset.qr)); });
  }

  function card(x, open) {
    const st = stepOf(x.status);
    return `<div class="card rx mt12">
      <button type="button" class="row between gap12 full as-row" data-open="${x.id}" aria-expanded="${open}">
        <span class="row gap12"><span class="mini-ic">${ic('rx')}</span><span class="t-left"><span class="s15 w6 block">${x.items.map((i) => esc(i.name)).join(', ')}</span><span class="s12 muted">${esc(x.doctorName)} · ${fmtShort(x.issuedAt.slice(0, 10))} · for ${esc(x.patientName)}</span></span></span>
        <span class="tag st-${x.status}">${LABEL[x.status]}</span></button>
      <div class="pipeline mt16">${PIPE.map((p, i) => `<div class="ps ${i < st ? 'done' : i === st ? 'on' : ''}"><i></i><span>${['Issued', 'Pharmacy chosen', 'Preparing', 'Ready', 'Collected'][i]}</span></div>`).join('')}</div>
      ${open ? `<div class="split mt16">
        <div>
          <p class="caps muted">Medicines</p>
          <div class="list plain mt8">${x.items.map((i) => `<div class="list-row"><span class="mini-ic">${ic('pill')}</span><div class="grow"><p class="s13 w6">${esc(i.name)} <span class="muted w4">${esc(i.strength)}</span></p><p class="s12 muted">${esc(i.dose)}${i.days ? ' · ' + i.days + ' days' : ''} · qty ${i.qty}</p></div></div>`).join('')}</div>
          ${x.notes ? `<p class="s12 muted lh mt8"><b>Doctor's note:</b> ${esc(x.notes)}</p>` : ''}
          <p class="s11 muted2 mt8">Valid until ${fmtDate(x.expiresAt.slice(0, 10))} · single use</p>
          ${x.pharmacyName ? `<div class="card flat mt12"><p class="s13 w6">${esc(x.pharmacyName)}</p><p class="s12 muted">Pickup ${x.pickupAt ? fmtShort(x.pickupAt.slice(0, 10)) + ', ' + x.pickupAt.slice(11, 16) : '—'}${x.readyBy && x.status === 'preparing' ? ' · ready by about ' + new Date(x.readyBy).toLocaleTimeString('en-MY', { hour: '2-digit', minute: '2-digit' }) : ''}</p></div>` : ''}
          ${['issued', 'reserved'].includes(x.status) ? `<button class="${x.status === 'issued' ? 'primary-btn' : 'ghost-btn'} mt12" data-pick="${x.id}">${ic('store')}${x.status === 'issued' ? 'Choose pharmacy & pickup time' : 'Change pharmacy or time'}</button>` : ''}
          ${x.status === 'ready' ? `<div class="notice ok mt12">${ic('check')}<p class="s13">Ready at ${esc(x.pharmacyName)}. Show the QR code at the counter.</p></div>` : ''}
          ${x.status === 'collected' ? `<div class="notice ok mt12">${ic('check')}<p class="s13">Collected. Saved to your medical records.</p></div>` : ''}
        </div>
        <div class="qr-box"><div class="qr-img">${qrSvg(x.qr)}</div><p class="s12 muted mt8">Show this QR to the pharmacist</p><p class="mono s12 mt4">${esc(x.id)}-${esc(x.code)}</p><button class="ghost-btn sm mt8" data-qr="${x.id}">Full screen</button></div>
      </div>` : ''}</div>`;
  }

  function bigQr(x) {
    openModal('Prescription QR', `<div class="qr-box big"><div class="qr-img">${qrSvg(x.qr)}</div><p class="s15 w6 mt12">${x.items.map((i) => esc(i.name)).join(', ')}</p><p class="mono s13 mt4">${esc(x.id)}-${esc(x.code)}</p><p class="s12 muted mt8">Only the pharmacist can open the details. Do not share this code publicly.</p></div>`);
  }

  async function pick(x) {
    openModal('Choose a pharmacy', '<p class="s13 muted">Checking stock…</p>', null, { wide: true });
    let phs = [];
    try { phs = (await fetch('/api/pharmacies?rx=' + encodeURIComponent(x.id)).then((r) => r.json())).pharmacies || []; } catch (e) {}
    let sel = x.pharmacyId || (phs.find((p) => p.allInStock) || phs[0] || {}).id, filter = 'all';
    const minTime = () => { const p = phs.find((q) => q.id === sel); const t = new Date(Date.now() + ((p && p.prepMins) || 30) * 60000); t.setMinutes(Math.ceil(t.getMinutes() / 15) * 15, 0, 0); return t; };
    const local = (t) => new Date(t.getTime() - t.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    const body = $('modal').querySelector('.modal-body') || $('modal');
    const drawPick = () => {
      const shown = phs.filter((p) => filter === 'all' || p.type === filter);
      body.innerHTML = `<div class="seg small" id="ph-filter"><button data-f="all" class="${filter === 'all' ? 'on' : ''}">All</button><button data-f="panel" class="${filter === 'panel' ? 'on' : ''}">Panel</button><button data-f="participating" class="${filter === 'participating' ? 'on' : ''}">Participating non-panel</button></div>
        <div class="list mt12">${shown.map((p) => `<label class="choice ${p.id === sel ? 'on' : ''}" data-ph="${p.id}"><span class="box round ${p.id === sel ? 'on' : ''}"></span><div class="grow"><p class="s13 w6">${esc(p.name)} <span class="tag ${p.type === 'panel' ? 'low' : ''}">${p.type === 'panel' ? 'Panel' : 'Participating'}</span></p><p class="s12 muted">${esc(p.area)} · ${esc(p.hours)}</p>
          <p class="s12 mt4 ${p.allInStock ? 'teal' : 'amber'}">${p.allInStock ? 'All items in stock' : 'Some items need restocking'} · ready in about ${p.prepMins} min</p>
          <p class="s11 muted2">${(p.availability || []).map((a) => `${esc(a.name)}: ${a.inStock >= a.qty ? 'available' : 'low'}`).join(' · ')}</p></div></label>`).join('') || '<p class="s13 muted">No pharmacy in this group.</p>'}</div>
        <label class="lbl" for="ph-time">Pickup time</label><input class="field" type="datetime-local" id="ph-time" min="${local(minTime())}" value="${local(minTime())}">
        <p class="s11 muted2 mt6">Participating non-panel pharmacies may need you to pay first and claim later (demo rule). Stock levels are prototype data.</p>
        <p class="err" id="ph-err" hidden></p>
        <button class="primary-btn full mt16" id="ph-ok">Book pickup</button>`;
      body.querySelector('#ph-filter').onclick = (e) => { const b = e.target.closest('button'); if (b) { filter = b.dataset.f; drawPick(); } };
      qsa('[data-ph]', body).forEach((l) => { l.onclick = () => { sel = l.dataset.ph; drawPick(); }; });
      body.querySelector('#ph-ok').onclick = async () => {
        const err = body.querySelector('#ph-err'); err.hidden = true;
        const v = body.querySelector('#ph-time').value;
        if (!sel) { err.textContent = 'Choose a pharmacy.'; err.hidden = false; return; }
        if (!v || new Date(v) < minTime() - 60000) { err.textContent = 'Pick a time after the preparation time.'; err.hidden = false; return; }
        const btn = body.querySelector('#ph-ok'); btn.disabled = true; btn.textContent = 'Booking…';
        try {
          const r = await fetch('/api/prescriptions/' + x.id + '/reserve', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pharmacyId: sel, pickupAt: v }) });
          const o = await r.json(); if (!r.ok) throw new Error(o.error || 'Could not book');
          Store.update(() => Store.log(x.patientName, 'Booked medicine pickup at ' + o.prescription.pharmacyName));
          closeModal(); toast('Pickup booked at ' + o.prescription.pharmacyName, 'ok'); openId = x.id; await load(); draw();
        } catch (e) { err.textContent = e.message; err.hidden = false; btn.disabled = false; btn.textContent = 'Book pickup'; }
      };
    };
    drawPick();
  }

  App.register('pharmacy', { render });
  load();
  return { render, label: (s) => LABEL[s] || s, list: () => list, load };
})();
