/* Doctor portal: patient queue, week calendar, shared patient summary (with the patient's permission),
   wearable readings, history, real video calls, notes, treatment plan, referral and digital prescriptions.
   The doctor keeps full clinical authority – nothing here prescribes or diagnoses automatically. */
(() => {
  const ALL_TIMES = ['08:00', '09:00', '10:30', '12:00', '14:30', '16:00', '17:30', '20:30', '21:30', '22:30'];
  const RX_LABEL = { issued: 'Issued', reserved: 'Pickup booked', verified: 'Verified', preparing: 'Preparing', ready: 'Ready', collected: 'Collected' };
  const PATH = { selfcare: 'Self-care', teleconsult: 'Online doctor', clinic: 'Physical clinic', hospital: 'Physical care today', emergency: 'Emergency' };
  const MET = [['hr', 'Resting HR', 'bpm'], ['spo2', 'SpO2', '%'], ['sleep', 'Sleep', 'h'], ['steps', 'Steps', ''], ['hrv', 'HRV', 'ms'], ['temp', 'Skin temp Δ', '°C']];
  const nf = (k, v) => (typeof v !== 'number' ? v : k === 'sleep' || k === 'temp' ? v.toFixed(1) : Math.round(v).toLocaleString());
  let me = null, doc = null, appts = [], times = [], rxs = [], meds = [], tab = 'queue', known = null, sel = null, summary = null, draft = null;
  const todayISO = () => { const x = new Date(); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10); };
  const dayISO = (n) => { const x = new Date(); x.setDate(x.getDate() + n); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10); };

  async function api(url, opts) {
    const r = await fetch(url, opts);
    if (r.status === 401) { location.href = '/login'; throw new Error('auth'); }
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'Request failed');
    return d;
  }
  const json = (method, body) => ({ method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

  async function load(silent) {
    const [m, d, a, r] = await Promise.all([api('/api/me'), api('/api/doctors'), api('/api/appointments'), api('/api/prescriptions')]);
    me = m.user;
    if (me.role !== 'doctor') { location.href = '/'; return; }
    doc = d.doctors.find((x) => x.id === me.doctorId);
    times = doc.times.slice();
    const before = known;
    appts = a.appointments; rxs = r.prescriptions || [];
    known = new Set(appts.map((x) => x.id));
    if (before && silent) appts.filter((x) => !before.has(x.id) && x.status === 'requested').forEach((x) => toast(`New consultation request: ${x.patientName}, ${fmtShort(x.date)} ${x.time}`, 'ok'));
    $('doc-name').textContent = doc.name;
    $('doc-meta').textContent = `${doc.spec} · ${me.email || me.loginId}`;
    const h = new Date().getHours();
    $('doc-greet').textContent = (h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening') + ' · clinical workspace';
    $('doc-sub').textContent = `${doc.spec} · ${doc.years} years · ${doc.langs}`;
    if (!$('doc-photo').firstChild) $('doc-photo').innerHTML = photo(doc.photo, { w: 240, alt: 'Stock photo representing ' + doc.name, eager: true });
    $('doc-avail').innerHTML = `<p class="s11 muted caps">Video slots each day</p><p class="s14 w6 mt4 num">${times.length ? times.join(' · ') : 'None set'}</p><p class="s11 muted2 mt4">Rating ${doc.rating.toFixed(1)} · fee RM${doc.fee} (simulated)</p>`;
    const n = appts.filter((x) => x.status === 'requested').length;
    $('req-count').textContent = n; $('req-count').hidden = !n;
  }

  function stats() {
    const t = todayISO(), up = appts.filter((a) => a.status === 'upcoming');
    $('stats').innerHTML = [
      ['New requests', appts.filter((a) => a.status === 'requested').length, 'inbox'],
      ["Today's consultations", up.filter((a) => a.date === t).length, 'cal'],
      ['In waiting room', up.filter((a) => a.waiting).length, 'clock'],
      ['Prescriptions issued', rxs.length, 'rx']
    ].map(([l, v, i]) => `<div class="metric"><div class="row between"><span class="s12 muted">${l}</span><span class="mini-ic">${ic(i)}</span></div><p class="mv mt8">${v}</p></div>`).join('');
  }

  function render() {
    qsa('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === tab));
    stats();
    if (tab === 'requests') requests(); else if (tab === 'queue') queue(); else if (tab === 'calendar') calendar(); else if (tab === 'history') history(); else availability();
  }

  /* ---------------- incoming requests: review, then accept or decline ---------------- */
  function requests() {
    const list = appts.filter((a) => a.status === 'requested').sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    $('body').innerHTML = list.length ? `<div class="req-list">${list.map((a) => {
      const clash = appts.some((x) => x.id !== a.id && x.status === 'upcoming' && x.date === a.date && x.time === a.time);
      return `<article class="card req">
        <div class="row between wrap gap12"><div class="row gap12"><span class="time-chip"><span class="s14 w6">${a.time}</span><span class="s10 muted">${a.date === todayISO() ? 'Today' : fmtShort(a.date)}</span></span>
          <div><p class="s16 w6 head">${esc(a.patientName)}</p><p class="s12 muted">Member ${esc(a.memberId || '—')}${a.bookedBy && a.bookedBy !== a.patientName ? ' · requested by ' + esc(a.bookedBy) : ''} · sent ${new Date(a.created).toLocaleString('en-MY', { dateStyle: 'medium', timeStyle: 'short' })}</p></div></div>
          <span class="tag st-review">Awaiting your review</span></div>
        <p class="caps muted mt16">Reason for visit</p><p class="s14 lh mt4">${esc(a.reason)}</p>
        ${a.triage ? `<div class="notice info mt12">${ic('pulse')}<p class="s12 lh"><b>Shared care check:</b> ${esc(a.triage)}</p></div>` : '<p class="s12 muted mt8">No care check shared.</p>'}
        <p class="s12 muted mt8">Sharing: health history ${a.shareHistory ? 'yes' : 'no'} · wearable readings ${a.shareWearable ? 'yes' : 'no'}</p>
        ${clash ? `<div class="notice mt12">${ic('alert')}<p class="s12">You already have a confirmed patient at this time. Decline or ask the patient to pick another slot.</p></div>` : ''}
        <div class="row gap8 mt16 wrap"><button class="primary-btn forest" data-accept="${a.id}" ${clash ? 'disabled' : ''}>${ic('user-check')}Accept request</button><button class="ghost-btn" data-decline="${a.id}">${ic('user-x')}Decline</button><button class="ghost-btn" data-preview="${a.id}">${ic('records')}Preview shared summary</button></div>
      </article>`;
    }).join('')}</div>` : `<div class="empty-state"><span class="mini-ic">${ic('inbox')}</span><p class="s15 w6 mt12">No requests waiting</p><p class="s13 muted mt4">New consultation requests from participants appear here. This page checks for new requests every few seconds.</p></div>`;
    qsa('[data-accept]').forEach((b) => { b.onclick = async () => {
      b.disabled = true;
      try { await api('/api/appointments/' + b.dataset.accept, json('PATCH', { status: 'accepted' })); toast('Request accepted. The patient has been notified.', 'ok'); sel = b.dataset.accept; draft = null; await load(); tab = 'queue'; render(); }
      catch (e) { toast(e.message, 'warn'); b.disabled = false; }
    }; });
    qsa('[data-decline]').forEach((b) => { b.onclick = () => {
      const a = appts.find((x) => x.id === b.dataset.decline);
      openModal('Decline request', `<p class="s13 lh">${esc(a.patientName)} · ${fmtShort(a.date)}, ${a.time}</p>
        <label class="lbl" for="dec-r">Message to the patient</label>
        <select class="field" id="dec-r"><option>I am not available at this time. Please choose another slot.</option><option>This concern needs an in-person examination. Please visit a panel clinic.</option><option>Another specialty would suit this concern better. Please choose a different doctor.</option></select>
        <p class="s11 muted2 mt8">If the reason sounds urgent, advise emergency care (999) rather than only declining.</p>
        <div class="row gap8 mt20"><button class="ghost-btn grow" data-close>Back</button><button class="danger-solid grow" id="dec-ok">Decline request</button></div>`, (m) => {
        m.querySelector('#dec-ok').onclick = async () => {
          try { await api('/api/appointments/' + a.id, json('PATCH', { status: 'declined', reason: m.querySelector('#dec-r').value })); closeModal(); toast('Request declined. The patient has been told.'); await load(); render(); }
          catch (e) { toast(e.message, 'warn'); }
        };
      });
    }; });
    qsa('[data-preview]').forEach((b) => { b.onclick = async () => {
      try { const s = await api('/api/appointments/' + b.dataset.preview + '/summary'); openModal('Shared summary', summaryPanel(s)); } catch (e) { toast(e.message, 'warn'); }
    }; });
  }

  /* ---------------- queue + workspace ---------------- */
  function qItem(a) {
    return `<button type="button" class="queue-item ${a.waiting ? 'waiting' : ''} ${sel === a.id ? 'on' : ''}" data-sel="${a.id}">
      <span class="time-chip"><span class="s14 w6">${a.time}</span><span class="s10 muted">${a.date === todayISO() ? 'Today' : fmtShort(a.date)}</span></span>
      <span class="grow t-left"><span class="s14 w6 block">${esc(a.patientName)}</span><span class="s12 muted">${esc(a.reason.slice(0, 60))}</span></span>
      ${a.waiting ? '<span class="tag low"><span class="dot live"></span> In waiting room</span>' : a.status === 'completed' ? '<span class="tag st-collected">Done</span>' : ''}</button>`;
  }
  function queue() {
    const up = appts.filter((a) => a.status === 'upcoming').sort((a, b) => (b.waiting ? 1 : 0) - (a.waiting ? 1 : 0) || (a.date + a.time).localeCompare(b.date + b.time));
    if (!sel && up[0]) sel = up[0].id;
    const a = appts.find((x) => x.id === sel);
    $('body').innerHTML = `<div class="ws" style="grid-template-columns:minmax(260px,.7fr) minmax(0,2fr)">
      <div class="card"><div class="card-head"><h2>Patient queue</h2><span class="s11 muted2">${up.length} upcoming</span></div>
        <div class="list plain">${up.map(qItem).join('') || `<div class="empty"><p class="s13 muted">No confirmed patients yet. Accepted requests appear here. To try it, sign in as <b>aiman@jaga.my</b> in another browser and request ${esc(doc.name)}.</p></div>`}</div></div>
      <div id="ws">${a ? '<div class="card"><p class="s13 muted">Loading patient summary…</p></div>' : '<div class="card"><p class="s13 muted">Select a patient to open their consultation workspace.</p></div>'}</div></div>`;
    qsa('[data-sel]').forEach((b) => { b.onclick = () => { if (sel !== b.dataset.sel) { sel = b.dataset.sel; draft = null; } queue(); }; });
    if (a) openWorkspace(a);
  }

  async function openWorkspace(a) {
    try { summary = await api('/api/appointments/' + a.id + '/summary'); } catch (e) { summary = { error: e.message }; }
    if (sel !== a.id) return;
    if (!draft || draft.id !== a.id) draft = { id: a.id, notes: a.notes || '', plan: a.plan || '', refType: (a.referral && a.referral.type) || '', refTo: (a.referral && a.referral.to) || '', refReason: (a.referral && a.referral.reason) || '', mc: a.mcDays || 0, lines: [] };
    drawWorkspace(a);
  }

  function summaryPanel(s) {
    if (s.error) return `<div class="card"><p class="s13 red">${esc(s.error)}</p></div>`;
    const m = s.medical;
    let h = `<div class="card"><div class="card-head"><h2>Shared health summary</h2><span class="s11 muted2">Shared by the patient</span></div>`;
    if (!s.sharing.summary) h += `<p class="s13 muted">The patient chose not to share their health summary.</p>`;
    else {
      h += `<dl class="kv"><dt>Age</dt><dd>${s.age !== undefined ? esc(String(s.age)) : '—'}</dd><dt>Blood type</dt><dd>${esc(m.blood || '—')}</dd>
        <dt>Allergies</dt><dd class="${m.allergies ? 'red w6' : ''}">${esc(m.allergies || 'None recorded')}</dd><dt>Conditions</dt><dd>${esc(m.conditions || 'None recorded')}</dd><dt>Medicines</dt><dd>${esc(m.medications || 'None recorded')}</dd></dl>`;
      if (s.triage && s.triage.length) h += `<p class="caps muted mt16">JAGA care checks</p>${s.triage.map((t) => `<div class="card flat mt8"><p class="s13">${esc(t.summary)}</p><p class="s12 muted mt4">${fmtShort(t.date)} · AI suggested: ${PATH[t.route] || t.route} (${esc(t.risk)})</p>${t.reasons && t.reasons.length ? `<p class="s11 muted2 mt4">${t.reasons.map(esc).join(' · ')}</p>` : ''}</div>`).join('')}<p class="s11 muted2 mt6">AI navigation guidance only – not a diagnosis.</p>`;
    }
    h += '</div>';
    h += `<div class="card mt12"><div class="card-head"><h2>Wearable readings</h2>${s.wearable ? `<span class="tag">${s.wearable.simulated ? 'Simulated data' : 'Patient entered'}</span>` : ''}</div>`;
    if (!s.wearable) h += `<p class="s13 muted">${s.sharing.wearable ? 'No wearable data available.' : 'Not shared by the patient for this visit.'}</p>`;
    else {
      const w = s.wearable;
      h += `<p class="s12 muted">${esc(w.device || '')} · last sync ${w.lastSync ? new Date(w.lastSync).toLocaleString('en-MY', { dateStyle: 'medium', timeStyle: 'short' }) : '—'}</p><div class="grid3 mt12">${MET.filter(([k]) => w.readings[k] !== undefined).map(([k, l, u]) => {
        const v = w.readings[k], b = w.baseline[k], out = b && (v > b.hi || v < b.lo);
        return `<div class="card soft"><p class="s11 muted">${l}</p><p class="s17 w6 num ${out ? 'red' : ''}">${nf(k, v)} <span class="s11 muted">${u}</span></p><p class="s11 muted2">${b ? `usual ${nf(k, b.lo)}–${nf(k, b.hi)}` : 'no baseline'}</p>${Chart.spark(w.trend.map((x) => x[k]).filter((x) => typeof x === 'number'), { w: 140, h: 26, band: b ? [b.lo, b.hi] : null })}</div>`;
      }).join('')}</div><p class="s11 muted2 mt8">Consumer wearable data. Supportive context only; not diagnostic.</p>`;
    }
    h += '</div>';
    h += `<div class="card mt12"><div class="card-head"><h2>Previous JAGA care</h2></div>`;
    if (!s.history) h += `<p class="s13 muted">History not shared for this visit.</p>`;
    else h += (s.history.length ? `<div class="timeline-v">${s.history.map((x) => `<div class="tv-item"><p class="s13 w5">${fmtShort(x.date)} · ${esc(x.doctorName)}</p><p class="s12 muted">${esc(x.reason)}</p>${x.notes ? `<p class="s12 lh mt4">${esc(x.notes)}</p>` : ''}</div>`).join('')}</div>` : '<p class="s13 muted">No previous consultations.</p>') +
      (s.prescriptions && s.prescriptions.length ? `<p class="caps muted mt12">Prescriptions</p>${s.prescriptions.map((r) => `<p class="s12 mt4">${fmtShort(r.issuedAt.slice(0, 10))} · ${r.items.map(esc).join(', ')} <span class="muted">(${RX_LABEL[r.status] || r.status})</span></p>`).join('')}` : '');
    return h + '</div>';
  }

  function drawWorkspace(a) {
    const s = summary || {}, done = a.status === 'completed', myRx = rxs.filter((r) => r.apptId === a.id);
    const allergy = ((s.medical && s.medical.allergies) || '').toLowerCase();
    $('ws').innerHTML = `
      <div class="card"><div class="row between wrap gap12"><div><p class="s20 w6">${esc(a.patientName)}</p><p class="s12 muted">Member ${esc(a.memberId || '—')} · ${fmtDate(a.date)}, ${a.time}${a.bookedBy && a.bookedBy !== a.patientName ? ' · booked by ' + esc(a.bookedBy) : ''}</p><p class="s13 mt8"><b>Reason:</b> ${esc(a.reason)}</p></div>
        <div class="row gap8 wrap">${done ? '<span class="tag st-collected">Completed</span>' : `<button class="primary-btn" id="w-call">${ic('video')}${a.waiting ? 'Join – patient waiting' : 'Start video call'}</button><button class="ghost-btn" id="w-cancel">Cancel</button>`}</div></div>
        ${a.triage ? `<div class="notice info mt12">${ic('pulse')}<p class="s12 lh"><b>Shared at booking:</b> ${esc(a.triage)}</p></div>` : ''}</div>
      <div class="ws mt12"><div>${summaryPanel(s)}</div><div>
        <div class="card"><div class="card-head"><h2>Consultation</h2>${done ? '<span class="s11 muted2">Saved</span>' : ''}</div>
          <label class="lbl" for="c-notes">Clinical notes (shared with the patient)</label><textarea class="field" id="c-notes" rows="4" maxlength="1500" ${done ? 'disabled' : ''} placeholder="History, findings, impression">${esc(draft.notes)}</textarea>
          <label class="lbl" for="c-plan">Treatment plan</label><textarea class="field" id="c-plan" rows="3" maxlength="1500" ${done ? 'disabled' : ''} placeholder="Rest, fluids, medicines below, return if…">${esc(draft.plan)}</textarea>
          <div class="form-grid"><div><label class="lbl" for="c-ref">Referral</label><select class="field" id="c-ref" ${done ? 'disabled' : ''}>${[['', 'No referral'], ['clinic', 'Physical clinic'], ['hospital', 'Hospital'], ['specialist', 'Specialist']].map(([v, l]) => `<option value="${v}" ${draft.refType === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
            <div><label class="lbl" for="c-mc">MC days (demo)</label><input class="field" id="c-mc" type="number" min="0" max="14" value="${draft.mc}" ${done ? 'disabled' : ''}></div></div>
          <div id="ref-fields" ${draft.refType ? '' : 'hidden'}><div class="form-grid"><div><label class="lbl" for="c-refto">Refer to</label><input class="field" id="c-refto" maxlength="120" value="${esc(draft.refTo)}" placeholder="Hospital Seri Harapan, ED" ${done ? 'disabled' : ''}></div><div><label class="lbl" for="c-refr">Reason</label><input class="field" id="c-refr" maxlength="300" value="${esc(draft.refReason)}" ${done ? 'disabled' : ''}></div></div></div>
          <p class="err" id="c-err" hidden></p>
          ${done ? '' : `<button class="primary-btn full mt16" id="c-done">${ic('check')}Complete consultation</button>`}
        </div>
        <div class="card mt12"><div class="card-head"><h2>Digital prescription</h2><span class="s11 muted2">Doctor-selected · AI never prescribes</span></div>
          ${myRx.map((r) => `<div class="card flat mt8"><div class="row between"><p class="s13 w6">${esc(r.id)}</p><span class="tag st-${r.status}">${RX_LABEL[r.status] || r.status}</span></div>${r.items.map((i) => `<p class="s12 mt4">${esc(i.name)} ${esc(i.strength)} – ${esc(i.dose)} · qty ${i.qty}</p>`).join('')}${r.pharmacyName ? `<p class="s11 muted mt4">${esc(r.pharmacyName)}</p>` : ''}</div>`).join('')}
          <div id="rx-lines">${draft.lines.map((l, i) => {
            const md = meds.find((x) => x.key === l.key), clash = md && md.allergyGroup && allergy && allergy.includes(md.allergyGroup);
            return `<div class="rx-line"><select class="field rx-med" data-i="${i}" data-f="key" aria-label="Medicine"><option value="">Choose medicine…</option>${meds.map((x) => `<option value="${x.key}" ${x.key === l.key ? 'selected' : ''}>${esc(x.name)} ${esc(x.strength)}</option>`).join('')}</select>
              <input class="field rx-dose" data-i="${i}" data-f="dose" maxlength="120" placeholder="Directions, e.g. 1 tab 3x daily after food" value="${esc(l.dose)}" aria-label="Dose instructions">
              <label class="s11 muted">Days<input class="field" data-i="${i}" data-f="days" type="number" min="0" max="90" value="${l.days}"></label><label class="s11 muted">Qty<input class="field" data-i="${i}" data-f="qty" type="number" min="1" max="200" value="${l.qty}"></label><button class="icon-btn sm" data-rm="${i}" aria-label="Remove line">${ic('trash')}</button></div>
              ${clash ? `<div class="notice danger mt6">${ic('alert')}<p class="s12">Recorded allergy: <b>${esc(s.medical.allergies)}</b>. ${esc(md.name)} may conflict. Review before issuing.</p></div>` : ''}`;
          }).join('')}</div>
          <div class="row gap8 mt12 wrap"><button class="ghost-btn sm" id="rx-add">${ic('plus')}Add medicine</button>${draft.lines.length ? `<button class="primary-btn sm" id="rx-issue">${ic('rx')}Issue prescription</button>` : ''}</div>
          <p class="s11 muted2 mt8">Valid 7 days, single use. The patient gets a signed QR code to collect at a JAGA pharmacy (prototype network).</p>
        </div></div></div>`;
    const keep = () => { const g = (id) => $(id) ? $(id).value : ''; if (done) return; Object.assign(draft, { notes: g('c-notes'), plan: g('c-plan'), refType: g('c-ref'), refTo: g('c-refto'), refReason: g('c-refr'), mc: g('c-mc') }); };
    ['c-notes', 'c-plan', 'c-refto', 'c-refr', 'c-mc'].forEach((id) => { if ($(id)) $(id).oninput = keep; });
    if ($('c-ref')) $('c-ref').onchange = () => { keep(); $('ref-fields').hidden = !draft.refType; };
    qsa('#rx-lines [data-f]').forEach((el) => { el.onchange = el.oninput = () => { const l = draft.lines[Number(el.dataset.i)]; l[el.dataset.f] = el.value; if (el.dataset.f === 'key') { keep(); drawWorkspace(a); } }; });
    qsa('[data-rm]').forEach((b) => { b.onclick = () => { keep(); draft.lines.splice(Number(b.dataset.rm), 1); drawWorkspace(a); }; });
    $('rx-add').onclick = async () => { keep(); if (!meds.length) { try { meds = (await api('/api/meds')).meds; } catch (e) { return toast(e.message, 'warn'); } } draft.lines.push({ key: '', dose: '', days: 5, qty: 10 }); drawWorkspace(a); };
    const iss = $('rx-issue'); if (iss) iss.onclick = () => issue(a);
    const cb = $('w-call'); if (cb) cb.onclick = () => join(a);
    const cc = $('w-cancel'); if (cc) cc.onclick = () => confirmBox('Cancel this appointment? The patient will see it as cancelled.', 'Cancel appointment', async () => {
      try { await api('/api/appointments/' + a.id, json('PATCH', { status: 'cancelled' })); toast('Appointment cancelled'); sel = null; await load(); render(); } catch (e) { toast(e.message, 'warn'); }
    });
    const cd = $('c-done'); if (cd) cd.onclick = () => complete(a);
  }

  async function issue(a) {
    const bad = draft.lines.findIndex((l) => !l.key || !String(l.dose).trim() || !(Number(l.qty) >= 1));
    if (bad >= 0) return toast(`Line ${bad + 1}: choose a medicine, write dose instructions and a quantity.`, 'warn');
    const allergy = ((summary && summary.medical && summary.medical.allergies) || '').toLowerCase();
    const clash = draft.lines.map((l) => meds.find((m) => m.key === l.key)).filter((m) => m && m.allergyGroup && allergy && allergy.includes(m.allergyGroup));
    const go = async () => {
      try {
        await api('/api/prescriptions', json('POST', { apptId: a.id, items: draft.lines.map((l) => ({ key: l.key, dose: l.dose, days: Number(l.days) || 0, qty: Number(l.qty) })), notes: draft.plan.slice(0, 400) }));
        draft.lines = []; toast('Prescription issued. The patient can now choose a pharmacy.', 'ok'); await load(); drawWorkspace(appts.find((x) => x.id === a.id) || a);
      } catch (e) { toast(e.message, 'warn'); }
    };
    if (clash.length) confirmBox(`Allergy alert: the patient recorded "${summary.medical.allergies}". ${clash.map((m) => m.name).join(', ')} may conflict. Issue anyway using your clinical judgement?`, 'Issue anyway', go); else go();
  }

  async function complete(a) {
    const err = $('c-err'); err.hidden = true;
    const mc = Number(draft.mc);
    if (draft.notes.trim().length < 10) { err.textContent = 'Write at least a short clinical note for the patient.'; err.hidden = false; return; }
    if (!(mc >= 0 && mc <= 14)) { err.textContent = 'MC must be 0 to 14 days.'; err.hidden = false; return; }
    if (draft.refType && !draft.refTo.trim()) { err.textContent = 'Say where you are referring the patient.'; err.hidden = false; return; }
    try {
      await api('/api/appointments/' + a.id, json('PATCH', { status: 'completed', notes: draft.notes.trim(), plan: draft.plan.trim(), mcDays: mc, referralType: draft.refType, referralTo: draft.refTo.trim(), referralReason: draft.refReason.trim() }));
      toast('Consultation completed. The patient can see your notes.', 'ok'); await load(); render();
    } catch (e) { err.textContent = e.message; err.hidden = false; }
  }

  async function join(a) {
    try { await api('/api/appointments/' + a.id, json('PATCH', { status: 'in-call' })); } catch (e) {}
    Call.open({ room: a.id, role: 'doctor', me: doc.name, other: a.patientName, subtitle: 'Reason: ' + a.reason, endLabel: 'End call', onEnd: async (sec, connected) => {
      if (!connected) toast('Call closed. The patient never connected.', 'warn');
      else toast(`Call ended (${Math.max(1, Math.round(sec / 60))} min). Finish your notes and prescription.`, 'ok');
      tab = 'queue'; sel = a.id; await load(); render();
    } });
  }

  /* ---------------- calendar ---------------- */
  function calendar() {
    const days = [...Array(7)].map((_, i) => dayISO(i));
    $('body').innerHTML = `<div class="card"><div class="card-head"><h2>Next 7 days</h2><span class="s11 muted2">Video consultations</span></div><div class="week">${days.map((d) => {
      const list = appts.filter((a) => a.date === d && a.status !== 'cancelled' && a.status !== 'declined').sort((x, y) => x.time.localeCompare(y.time));
      return `<div class="day ${d === todayISO() ? 'today' : ''}"><p class="s11 muted">${new Date(d + 'T00:00:00').toLocaleDateString('en-MY', { weekday: 'short', day: 'numeric' })}</p>${list.map((a) => `<button class="ev ${a.status}" data-go="${a.id}"><b>${a.time}</b> ${esc(a.patientName.split(' ')[0])}</button>`).join('') || '<span class="s11 muted2">—</span>'}</div>`;
    }).join('')}</div></div>`;
    qsa('[data-go]').forEach((b) => { b.onclick = () => { sel = b.dataset.go; draft = null; tab = 'queue'; const a = appts.find((x) => x.id === sel); if (a && a.status === 'requested') tab = 'requests'; else if (a && a.status !== 'upcoming') tab = 'history'; render(); }; });
  }

  function history() {
    const past = appts.filter((a) => a.status !== 'upcoming' && a.status !== 'requested').sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
    $('body').innerHTML = `<div class="card"><div class="table-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Patient</th><th>Reason</th><th>Outcome</th><th></th></tr></thead><tbody>${past.map((a) => `<tr><td>${fmtShort(a.date)} ${a.time}</td><td>${esc(a.patientName)}</td><td>${esc(a.reason.slice(0, 50))}</td><td>${a.status === 'cancelled' ? '<span class="tag st-cancelled">Cancelled</span>' : `<span class="tag st-collected">Completed</span>${a.referral ? ' <span class="tag">Referral</span>' : ''}${rxs.some((r) => r.apptId === a.id) ? ' <span class="tag">Rx</span>' : ''}`}</td><td>${a.status === 'completed' ? `<button class="ghost-btn sm" data-open="${a.id}">Open</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">No past consultations yet.</td></tr>'}</tbody></table></div></div><div id="ws" class="mt12"></div>`;
    qsa('[data-open]').forEach((b) => { b.onclick = () => { sel = b.dataset.open; draft = null; const a = appts.find((x) => x.id === sel); openWorkspace(a).then(() => $('ws').scrollIntoView({ behavior: 'smooth' })); }; });
    if (sel && past.some((a) => a.id === sel && a.status === 'completed')) openWorkspace(appts.find((x) => x.id === sel));
  }

  function availability() {
    const s = new Set(times);
    const draw = () => {
      $('body').innerHTML = `<div class="card"><div class="card-head"><h2>Daily video slots</h2><span class="s11 muted2">Patients can book these times</span></div>
        <div class="avail" id="avail">${ALL_TIMES.map((t) => `<button type="button" class="${s.has(t) ? 'on' : ''}" data-t="${t}" aria-pressed="${s.has(t)}">${t}</button>`).join('')}</div>
        <p class="err" id="av-err" hidden></p><button class="primary-btn mt16" id="av-save">Save availability</button><p class="s11 muted2 mt8">Existing bookings are kept even if you remove a time.</p></div>`;
      $('avail').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; s.has(b.dataset.t) ? s.delete(b.dataset.t) : s.add(b.dataset.t); draw(); };
      $('av-save').onclick = async () => {
        if (!s.size) { $('av-err').textContent = 'Keep at least one slot, or patients cannot book you.'; $('av-err').hidden = false; return; }
        try { const r = await api('/api/availability', json('PUT', { times: [...s] })); times = r.times; toast('Availability saved', 'ok'); } catch (e) { toast(e.message, 'warn'); }
      };
    };
    draw();
  }

  const busy = () => Call.active() || !$('modal').hidden || (document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName));
  $('tabs').onclick = (e) => { const b = e.target.closest('button'); if (b) { tab = b.dataset.t; render(); } };
  $('refresh').onclick = async () => { await load(); render(); toast('Updated'); };
  $('theme').onclick = () => Theme.toggle();
  $('logout').onclick = async () => { await fetch('/api/logout', { method: 'POST' }).catch(() => {}); location.href = '/login'; };
  api('/api/meds').then((r) => { meds = r.meds; }).catch(() => {});
  load().then(() => { if (appts.some((a) => a.status === 'requested')) tab = 'requests'; render(); }).catch((e) => { if (e.message !== 'auth') $('body').innerHTML = `<div class="card"><p class="s13 red">Could not load the portal: ${esc(e.message)}</p></div>`; });
  setInterval(async () => {
    if (busy()) return;
    try {
      const was = JSON.stringify(appts.map((a) => [a.id, a.status, a.waiting])) + rxs.map((r) => r.status).join();
      await load(true);
      const now = JSON.stringify(appts.map((a) => [a.id, a.status, a.waiting])) + rxs.map((r) => r.status).join();
      if (now === was) { stats(); return; }
      if (tab === 'queue') { stats(); queue(); } else if (tab !== 'availability') render();
    } catch (e) {}
  }, 8000);
})();
