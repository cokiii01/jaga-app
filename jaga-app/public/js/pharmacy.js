/* Pharmacy portal: scan or type a prescription code, verify the doctor's signature, check allergies
   (only if the patient allows), check stock, then verified → preparing → ready → collected.
   Single-use: a collected prescription cannot be dispensed again. */
(() => {
  const LABEL = { issued: 'Issued', reserved: 'Pickup booked', verified: 'Verified', preparing: 'Preparing', ready: 'Ready for pickup', collected: 'Collected' };
  let me = null, ph = null, list = [], stock = [], tab = 'scan', current = null, stream = null, raf = null, lastPayload = '';

  async function api(url, opts) {
    const r = await fetch(url, opts);
    if (r.status === 401) { location.href = '/login'; throw new Error('auth'); }
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(d.error || 'Request failed'); e.data = d; throw e; }
    return d;
  }
  const json = (method, body) => ({ method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

  async function load() {
    const [m, l] = await Promise.all([api('/api/me'), api('/api/prescriptions')]);
    me = m.user; if (me.role !== 'pharmacy') { location.href = '/'; return; }
    list = l.prescriptions || [];
    if (!ph) { const all = (await api('/api/pharmacies')).pharmacies; ph = all.find((p) => p.id === me.pharmacyId) || { name: me.name }; }
    $('ph-name').textContent = ph.name;
    $('ph-meta').textContent = `${ph.type === 'panel' ? 'Panel pharmacy' : 'Participating pharmacy'} · ${ph.area || ''} · ${me.loginId.toUpperCase()}`;
  }
  function stats() {
    const t = new Date().toISOString().slice(0, 10);
    $('stats').innerHTML = [
      ['Pickups booked', list.filter((r) => r.status === 'reserved').length, 'clock'],
      ['Preparing', list.filter((r) => r.status === 'preparing' || r.status === 'verified').length, 'rx'],
      ['Ready', list.filter((r) => r.status === 'ready').length, 'check'],
      ['Dispensed today', list.filter((r) => r.status === 'collected' && (r.history || []).some((h) => h.s === 'collected' && h.at.slice(0, 10) === t)).length, 'store']
    ].map(([l, v, i]) => `<div class="metric"><div class="row between"><span class="s12 muted">${l}</span><span class="mini-ic">${ic(i)}</span></div><p class="mv mt8">${v}</p></div>`).join('');
  }
  function render() {
    if (tab !== 'scan') stopCam();
    qsa('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === tab));
    stats();
    ({ scan, queue, stock: stockTab, history })[tab]();
  }

  /* ---------------- scan & verify ---------------- */
  function scan() {
    $('body').innerHTML = `<div class="ws"><div class="card"><div class="card-head"><h2>Scan prescription QR</h2></div>
        <div class="scanner" id="scanner"><p class="s13" style="color:#F7F6F2;padding:20px;text-align:center">Camera is off</p></div>
        <div class="row gap8 mt12 wrap"><button class="primary-btn" id="cam">${ic('qr')}${stream ? 'Stop camera' : 'Start camera'}</button><label class="ghost-btn" for="qr-file" style="cursor:pointer">${ic('upload')}Scan from image</label><input type="file" id="qr-file" accept="image/*" hidden></div>
        <p class="s11 muted2 mt8">The camera feed stays in this browser. Nothing is recorded.</p>
        <div class="divider"></div>
        <label class="lbl" for="code">Or type the code shown under the QR</label>
        <div class="row gap8"><input class="field mono grow" id="code" placeholder="RX1A2B3C4D-9F8E7D6C" maxlength="40" autocomplete="off"><button class="primary-btn" id="verify">Verify</button></div>
        <p class="err" id="v-err" hidden></p></div>
      <div id="result">${current ? '' : `<div class="card"><div class="empty"><span class="mini-ic">${ic('rx')}</span><p class="s15 w6 mt8">Ready to verify</p><p class="s13 muted mt4">Scan the patient's QR or type the code. JAGA checks the doctor's digital signature, expiry, previous dispensing, allergies and your stock.</p></div></div>`}</div></div>`;
    $('cam').onclick = () => (stream ? stopCam(true) : startCam());
    $('verify').onclick = () => verify($('code').value);
    $('code').onkeydown = (e) => { if (e.key === 'Enter') verify($('code').value); };
    $('qr-file').onchange = (e) => fromImage(e.target.files[0]);
    if (stream) attachVideo();
    if (current) showResult(current);
  }
  async function startCam() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return toast('Camera is not available in this browser. Type the code or upload an image instead.', 'warn');
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }); }
    catch (e) { stream = null; return toast('Camera blocked. Allow camera access or type the code.', 'warn'); }
    scan();
  }
  function attachVideo() {
    $('scanner').innerHTML = '<video playsinline muted autoplay></video><div class="frame"></div><div class="scanline"></div>';
    const v = $('scanner').querySelector('video'); v.srcObject = stream;
    const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
    const tick = () => {
      if (!stream) return;
      if (v.readyState >= 2 && v.videoWidth) {
        c.width = Math.min(640, v.videoWidth); c.height = Math.round(c.width * v.videoHeight / v.videoWidth);
        x.drawImage(v, 0, 0, c.width, c.height);
        const code = jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'dontInvert' });
        if (code && code.data && code.data !== lastPayload) { lastPayload = code.data; toast('QR detected', 'ok'); verify(code.data); setTimeout(() => { lastPayload = ''; }, 4000); }
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
  }
  function stopCam(redraw) {
    if (stream) stream.getTracks().forEach((t) => t.stop());
    stream = null; cancelAnimationFrame(raf);
    if (redraw && tab === 'scan') scan();
  }
  function fromImage(file) {
    if (!file) return;
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const c = document.createElement('canvas'), s = Math.min(1, 1200 / Math.max(img.width, img.height));
      c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      const x = c.getContext('2d'); x.drawImage(img, 0, 0, c.width, c.height);
      const code = jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
      URL.revokeObjectURL(url);
      if (code && code.data) verify(code.data); else toast('No QR code found in that image.', 'warn');
    };
    img.src = url;
  }
  async function verify(payload) {
    payload = String(payload || '').trim();
    const err = $('v-err'); if (err) err.hidden = true;
    if (!payload) { if (err) { err.textContent = 'Enter or scan a code.'; err.hidden = false; } return; }
    try { current = await api('/api/pharmacy/verify', json('POST', { payload })); showResult(current); }
    catch (e) {
      current = null;
      $('result').innerHTML = `<div class="card verify bad"><div class="row gap12">${ic('alert', 'red')}<div><p class="s15 w6 red">Do not dispense</p><p class="s13 mt4">${esc(e.message)}</p></div></div></div>`;
    }
  }

  function showResult(v) {
    const r = v.prescription, a = v.allergies, short = v.stock.filter((s) => s.have < s.need);
    const closed = r.status === 'collected' || v.expired;
    const next = { issued: 'verified', reserved: 'verified', verified: 'preparing', preparing: 'ready', ready: 'collected' }[r.status];
    const btn = { verified: 'Confirm verification', preparing: 'Start preparing', ready: 'Mark ready for pickup', collected: 'Confirm collection' }[next];
    $('result').innerHTML = `<div class="card verify ${closed || v.reservedElsewhere ? 'bad' : ''}">
      <div class="row between wrap gap8"><div><p class="caps ${closed ? 'red' : 'teal'}">${r.status === 'collected' ? 'Already dispensed' : v.expired ? 'Expired' : 'Valid · signature verified'}</p><p class="s20 w6 mt4">${esc(r.patientName)}</p><p class="s12 muted">Member ${esc(r.memberId || '—')} · ${esc(r.id)}</p></div><span class="tag st-${r.status}">${LABEL[r.status]}</span></div>
      <dl class="kv mt12"><dt>Prescriber</dt><dd>${esc(r.doctorName)} (JAGA demo doctor)</dd><dt>Issued</dt><dd>${new Date(r.issuedAt).toLocaleString('en-MY', { dateStyle: 'medium', timeStyle: 'short' })}</dd><dt>Valid until</dt><dd>${fmtDate(r.expiresAt.slice(0, 10))}</dd>${r.pickupAt ? `<dt>Pickup</dt><dd>${r.pickupAt.replace('T', ' ')}${r.pharmacyName ? ' · ' + esc(r.pharmacyName) : ''}</dd>` : ''}</dl>
      ${v.reservedElsewhere ? `<div class="notice mt12">${ic('alert')}<p class="s12">The patient booked pickup at <b>${esc(r.pharmacyName)}</b>. You can still dispense if the patient is at your counter.</p></div>` : ''}
      <p class="caps muted mt16">Medicines</p>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>Medicine</th><th>Directions</th><th>Qty</th><th>In stock</th></tr></thead><tbody>${r.items.map((i) => { const s = v.stock.find((x) => x.key === i.key) || { have: 0 }; return `<tr><td><b>${esc(i.name)}</b><br><span class="s12 muted">${esc(i.strength)}</span></td><td>${esc(i.dose)}${i.days ? `<br><span class="s12 muted">${i.days} days</span>` : ''}</td><td>${i.qty}</td><td class="${s.have < i.qty ? 'stock-low w6' : ''}">${s.have}</td></tr>`; }).join('')}</tbody></table></div>
      ${short.length ? `<p class="s12 red mt8">Not enough stock: ${short.map((s) => esc(s.name)).join(', ')}. Update stock or ask the patient to choose another pharmacy.</p>` : ''}
      <p class="caps muted mt16">Allergies</p>
      ${!a.shared ? '<p class="s13 muted mt4">The patient has not shared allergy information with pharmacies. Ask the patient directly before dispensing.</p>'
        : a.conflicts.length ? `<div class="notice danger mt8">${ic('alert')}<p class="s13">Recorded allergy <b>${esc(a.text)}</b> may conflict with <b>${a.conflicts.map(esc).join(', ')}</b>. Contact the prescriber before dispensing.</p></div>`
        : `<p class="s13 mt4">${a.text ? esc(a.text) + ' – no conflict found with these items.' : 'No allergies recorded.'}</p>`}
      ${r.notes ? `<p class="s12 muted lh mt12"><b>Doctor's note:</b> ${esc(r.notes)}</p>` : ''}
      ${!closed && next ? `<div class="divider"></div>
        ${next === 'preparing' ? `<label class="lbl" for="prep">Preparation time (minutes)</label><input class="field" id="prep" type="number" min="5" max="240" value="${ph.prepMins || 20}" style="max-width:140px">` : ''}
        ${next === 'collected' ? `<label class="check"><input type="checkbox" id="idok"> I checked the patient's identity (or their authorised collector) and counselled them on the medicines.</label>` : ''}
        <p class="err" id="act-err" hidden></p>
        <button class="primary-btn mt12" id="act" ${next === 'collected' && short.length ? 'disabled' : ''}>${ic(next === 'collected' ? 'check' : 'rx')}${btn}</button>` : ''}
      <div class="timeline-v mt16">${(r.history || []).map((h) => `<div class="tv-item"><p class="s12 w5">${LABEL[h.s] || h.s}</p><p class="s11 muted">${new Date(h.at).toLocaleString('en-MY', { dateStyle: 'short', timeStyle: 'short' })} · ${esc(h.by || '')}${h.note ? ' · ' + esc(h.note) : ''}</p></div>`).join('')}</div>
    </div>`;
    const act = $('act');
    if (act) act.onclick = async () => {
      const e = $('act-err'); e.hidden = true;
      if (next === 'collected' && !$('idok').checked) { e.textContent = 'Confirm the identity check first.'; e.hidden = false; return; }
      const go = async () => {
        try {
          await api('/api/prescriptions/' + r.id + '/status', json('POST', { status: next, prepMins: $('prep') ? Number($('prep').value) : undefined }));
          toast(next === 'collected' ? 'Dispensed. Stock updated and the patient record is marked collected.' : 'Status updated: ' + LABEL[next], 'ok');
          await load(); current = await api('/api/pharmacy/verify', json('POST', { payload: r.qr || (r.id + '-' + r.code) })); stats(); showResult(current);
        } catch (er) { e.textContent = er.message; e.hidden = false; }
      };
      if (a.conflicts && a.conflicts.length && next === 'verified') confirmBox('An allergy conflict is flagged. Continue only after checking with the prescriber.', 'Continue', go); else go();
    };
  }

  /* ---------------- queue ---------------- */
  function queue() {
    const q = list.filter((r) => r.status !== 'collected').sort((a, b) => String(a.pickupAt).localeCompare(String(b.pickupAt)));
    $('body').innerHTML = `<div class="card"><div class="card-head"><h2>Pickup queue</h2><span class="s11 muted2">Prescriptions booked to this pharmacy</span></div>
      ${q.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Pickup</th><th>Patient</th><th>Medicines</th><th>Status</th><th></th></tr></thead><tbody>${q.map((r) => `<tr><td>${r.pickupAt ? r.pickupAt.replace('T', ' ') : 'Walk-in'}</td><td>${esc(r.patientName)}</td><td>${r.items.map((i) => esc(i.name) + ' ×' + i.qty).join('<br>')}</td><td><span class="tag st-${r.status}">${LABEL[r.status]}</span></td><td><button class="ghost-btn sm" data-open="${r.id}">Open</button></td></tr>`).join('')}</tbody></table></div>`
        : '<div class="empty"><p class="s13 muted">No pickups booked yet. When a patient chooses this pharmacy in the JAGA app, it appears here.</p></div>'}</div>`;
    qsa('[data-open]').forEach((b) => { b.onclick = async () => { const r = list.find((x) => x.id === b.dataset.open); tab = 'scan'; render(); await verify(r.qr || r.id + '-' + r.code); }; });
  }

  /* ---------------- stock ---------------- */
  async function stockTab() {
    $('body').innerHTML = '<div class="card"><p class="s13 muted">Loading stock…</p></div>';
    try { stock = (await api('/api/pharmacy/stock')).stock; } catch (e) { $('body').innerHTML = `<div class="card"><p class="s13 red">${esc(e.message)}</p></div>`; return; }
    $('body').innerHTML = `<div class="card"><div class="card-head"><h2>Stock levels</h2><span class="s11 muted2">Prototype formulary</span></div>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>Medicine</th><th>Strength</th><th>Quantity</th></tr></thead><tbody>${stock.map((s) => `<tr><td>${esc(s.name)}</td><td class="muted">${esc(s.strength)}</td><td><input class="field ${s.qty < 10 ? 'stock-low' : ''}" type="number" min="0" max="9999" data-k="${s.key}" value="${s.qty}" style="max-width:110px" aria-label="${esc(s.name)} quantity"></td></tr>`).join('')}</tbody></table></div>
      <button class="primary-btn mt16" id="st-save">Save stock</button></div>`;
    $('st-save').onclick = async () => {
      const o = {}; let bad = false;
      qsa('[data-k]').forEach((el) => { const v = Number(el.value); if (!(v >= 0 && v <= 9999) || el.value === '') bad = true; o[el.dataset.k] = v; });
      if (bad) return toast('Quantities must be 0 to 9999.', 'warn');
      try { await api('/api/pharmacy/stock', json('PUT', { stock: o })); toast('Stock saved', 'ok'); } catch (e) { toast(e.message, 'warn'); }
    };
  }

  function history() {
    const h = list.filter((r) => r.status === 'collected');
    $('body').innerHTML = `<div class="card"><div class="card-head"><h2>Dispensing history</h2><button class="ghost-btn sm" id="csv">${ic('download')}CSV</button></div>
      ${h.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Collected</th><th>Prescription</th><th>Patient</th><th>Medicines</th><th>Prescriber</th></tr></thead><tbody>${h.map((r) => { const c = (r.history || []).find((x) => x.s === 'collected'); return `<tr><td>${c ? new Date(c.at).toLocaleString('en-MY', { dateStyle: 'short', timeStyle: 'short' }) : '—'}</td><td class="mono">${esc(r.id)}</td><td>${esc(r.patientName)}</td><td>${r.items.map((i) => esc(i.name) + ' ×' + i.qty).join(', ')}</td><td>${esc(r.doctorName)}</td></tr>`; }).join('')}</tbody></table></div>` : '<p class="s13 muted">Nothing dispensed yet.</p>'}</div>`;
    $('csv').onclick = () => downloadFile('jaga-dispensing.csv', 'collected,prescription,patient,medicines,prescriber\n' + h.map((r) => { const c = (r.history || []).find((x) => x.s === 'collected'); return [c ? c.at : '', r.id, r.patientName, r.items.map((i) => i.name + ' x' + i.qty).join('; '), r.doctorName].map((x) => '"' + String(x).replace(/"/g, '""') + '"').join(','); }).join('\n'), 'text/csv');
  }

  $('tabs').onclick = (e) => { const b = e.target.closest('button'); if (b) { tab = b.dataset.t; render(); } };
  $('theme').onclick = () => Theme.toggle();
  $('logout').onclick = async () => { stopCam(); await fetch('/api/logout', { method: 'POST' }).catch(() => {}); location.href = '/login'; };
  load().then(render).catch((e) => { if (e.message !== 'auth') $('body').innerHTML = `<div class="card"><p class="s13 red">Could not load the portal: ${esc(e.message)}</p></div>`; });
  setInterval(async () => { if (!$('modal').hidden || stream || (document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName))) return; try { const n = list.length + list.map((r) => r.status).join(); await load(); stats(); if (tab === 'queue' && n !== list.length + list.map((r) => r.status).join()) queue(); } catch (e) {} }, 10000);
})();
