/* Telehealth (patient side): doctor directory, live availability, booking via the server,
   cancel, history, and REAL video consultations (WebRTC) with the doctor portal.
   Doctors are fictional demo accounts. */
const Tele = (() => {
  let doctors = [], booked = [], appts = [], tab = 'doctors', spec = 'All', q = '', poll = null, loaded = false;
  const lastStatus = {};
  const ago = (iso) => { const m = Math.round((Date.now() - new Date(iso)) / 60000); return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; };
  const FALLBACK = { name: 'Doctor', spec: '' };
  const doctor = (id) => doctors.find((d) => d.id === id) || FALLBACK;

  let rxs = [];
  const rxFor = (id) => rxs.filter((r) => r.apptId === id);
  async function load() {
    fetch('/api/prescriptions').then((r) => r.json()).then((o) => { rxs = o.prescriptions || []; }).catch(() => {});
    try {
      const [d, a] = await Promise.all([fetch('/api/doctors').then((r) => r.json()), fetch('/api/appointments').then((r) => r.json())]);
      doctors = d.doctors || []; booked = d.booked || []; appts = a.appointments || [];
      // tell the participant when a doctor accepts or declines a request
      appts.forEach((x) => {
        const before = lastStatus[x.id];
        if (loaded && before === 'requested' && x.status === 'upcoming') toast(`${x.doctorName} accepted your request for ${fmtShort(x.date)}, ${x.time}`, 'ok');
        if (loaded && before === 'requested' && x.status === 'declined') toast(`${x.doctorName} could not take your request. Please choose another time or doctor.`, 'warn');
        lastStatus[x.id] = x.status;
      });
      loaded = true;
      Store.update((s) => { s.tele.appointments = appts.map((x) => ({ id: x.id, doctorId: x.doctorId, doctorName: x.doctorName, date: x.date, time: x.time, status: x.status, reason: x.reason, notes: x.notes, patient: x.patientName, declineReason: x.declineReason, inCall: x.inCall })); });
    } catch (e) { if (!loaded) $('tele-body').innerHTML = '<div class="card"><p class="s13 red">Could not load doctors. Check that the JAGA server is running.</p></div>'; }
  }
  function slotsFor(d, date) {
    const nowHM = new Date().toTimeString().slice(0, 5);
    return (d.times || []).map((t) => ({ t, free: !booked.some((b) => b.doctorId === d.id && b.date === date && b.time === t) && !(date === Store.today() && t <= nowHM) }));
  }

  async function render(skipLoad) {
    qsa('#tele-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === tab));
    if (!loaded) $('tele-body').innerHTML = '<div class="card"><p class="s13 muted">Loading doctors…</p></div>';
    if (!skipLoad) await load();
    if (!loaded) return;
    tab === 'doctors' ? renderDoctors() : renderAppts();
    clearInterval(poll);
    poll = setInterval(async () => { if (App.current() !== 'tele' || Call.active()) return; await load(); if (tab === 'appts') renderAppts(); }, 15000);
  }

  function renderDoctors() {
    const specs = ['All'].concat([...new Set(doctors.map((d) => d.spec))]);
    const term = q.toLowerCase();
    const list = doctors.filter((d) => (spec === 'All' || d.spec === spec) && (!term || (d.name + ' ' + d.spec + ' ' + d.langs + ' ' + d.bio).toLowerCase().includes(term)));
    $('tele-body').innerHTML = `
      <div class="row gap8 wrap"><div class="searchbox grow">${ic('search')}<input id="doc-search" placeholder="Search doctor, specialty or language" value="${esc(q)}" aria-label="Search doctors"></div></div>
      <div class="chips mt12" id="spec-chips">${specs.map((s) => `<button type="button" class="chip ${s === spec ? 'on' : ''}" data-s="${esc(s)}">${esc(s)}</button>`).join('')}</div>
      <div class="doc-grid mt16">${list.map((d) => {
        const next = slotsFor(d, Store.today()).find((s) => s.free) ? 'Today ' + slotsFor(d, Store.today()).find((s) => s.free).t : (slotsFor(d, Store.daysAgo(-1)).find((s) => s.free) ? 'Tomorrow ' + slotsFor(d, Store.daysAgo(-1)).find((s) => s.free).t : 'Fully booked');
        return `<article class="doc-card">
          <div class="doc-card-photo">${photo(d.photo, { w: 520, alt: 'Stock photo representing the fictional ' + d.name })}<span class="doc-next ${next === 'Fully booked' ? 'off' : ''}">${ic('clock')} ${next}</span></div>
          <div class="doc-card-body">
            <p class="s16 w6 head">${esc(d.name)}</p><p class="s13 muted">${esc(d.spec)} · ${d.years} yrs · ${esc(d.langs)}</p>
            <p class="s12 muted lh mt8">${esc(d.bio)}</p>
            <div class="row between mt12 s12"><span class="num">${ic('star', 'star-ic')} ${d.rating.toFixed(1)} <span class="muted">(${d.reviews})</span></span><span class="num">RM${d.fee} <span class="muted">consult fee</span></span></div>
            <button class="primary-btn full mt12" data-doc="${d.id}">View profile & request</button>
          </div></article>`;
      }).join('') || '<div class="card"><p class="s13 muted">No doctor matches your search.</p></div>'}</div>
      <p class="s11 muted2 mt12">Doctors are fictional demo accounts; photos are stock images of models. Ratings and fees are simulated for the prototype — no payment is taken. Each doctor can sign in (e.g. nurul.huda@jagahealth.my) to review your request and take the call.</p>`;
    const si = $('doc-search');
    si.oninput = () => { q = si.value; const pos = si.selectionStart; renderDoctors(); const n = $('doc-search'); n.focus(); n.setSelectionRange(pos, pos); };
    $('spec-chips').onclick = (e) => { const b = e.target.closest('.chip'); if (b) { spec = b.dataset.s; renderDoctors(); } };
    qsa('[data-doc]').forEach((b) => { b.onclick = () => profile(b.dataset.doc); });
  }

  function profile(id, pre) {
    pre = pre || {};
    const d = doctor(id);
    const days = [0, 1, 2, 3].map((n) => Store.daysAgo(-n));
    let day = days[0], slot = null;
    const draw = (b) => {
      const sl = slotsFor(d, day);
      b.querySelector('#day-tabs').innerHTML = days.map((x, i) => `<button type="button" class="${x === day ? 'on' : ''}" data-day="${x}">${i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : new Date(x + 'T00:00:00').toLocaleDateString('en-MY', { weekday: 'short', day: 'numeric' })}</button>`).join('');
      b.querySelector('#slots').innerHTML = sl.length ? sl.map((s) => `<button type="button" class="slot ${slot === s.t ? 'on' : ''}" data-t="${s.t}" ${s.free ? '' : 'disabled'}>${s.t}</button>`).join('') : '<p class="s13 muted">This doctor has no slots that day.</p>';
    };
    const lastTriage = Store.get().triage.sessions[0];
    openModal(d.name, `
      <div class="row gap16">${photo(d.photo, { w: 200, cls: 'avatar-ph xl' })}<div><p class="s14 w6 head">${esc(d.spec)}</p><p class="s12 muted mt4">${d.years} years · ${esc(d.langs)}</p><p class="s12 mt8 num">${ic('star', 'star-ic')} ${d.rating.toFixed(1)} (${d.reviews} reviews) · RM${d.fee} consult fee</p><p class="s11 muted2 mt4">Rating and fee simulated</p></div></div>
      <p class="s13 lh mt12">${esc(d.bio)}</p>
      <div class="notice info mt12 s12">${ic('info')} <span>This sends a <b>request</b>. ${esc(d.name.split(' ').slice(0, 2).join(' '))} reviews it and accepts or declines; the video call opens only after it is accepted.</span></div>
      <p class="s13 w5 mt16 mb8">Choose a time</p><div class="seg small" id="day-tabs"></div><div class="slots mt12" id="slots"></div>
      <label class="lbl">Patient</label><select class="field" name="patient">${Store.get().family.map((f) => `<option ${pre.patient === f.name ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select>
      <label class="lbl">Reason for visit</label><input class="field" name="reason" maxlength="280" placeholder="Fever and headache for 2 days" value="${esc(pre.reason || (lastTriage ? lastTriage.summary : ''))}">
      <p class="lbl">Share with this doctor</p>
      <div class="list plain">
        ${lastTriage ? `<div class="perm-row"><div class="grow"><p class="s13 w5">Latest care check</p><p class="s11 muted">${fmtShort(lastTriage.date)} · ${esc(JagaAI.PATHWAYS[lastTriage.route].en)}</p></div><label class="switch"><input type="checkbox" name="share" checked aria-label="Share latest care check"><span></span></label></div>` : ''}
        <div class="perm-row"><div class="grow"><p class="s13 w5">Wearable readings</p><p class="s11 muted">${Store.get().wearable && Store.get().wearable.readings ? 'Only the metrics you allow on the Wearable page' : 'No device connected'}</p></div><label class="switch"><input type="checkbox" name="shareWearable" ${Store.get().wearable && Store.get().wearable.readings ? 'checked' : 'disabled'} aria-label="Share wearable readings"><span></span></label></div>
        <div class="perm-row"><div class="grow"><p class="s13 w5">Medical history & past consultations</p><p class="s11 muted">Conditions, allergies, medicines, past notes</p></div><label class="switch"><input type="checkbox" name="shareHistory" checked aria-label="Share medical history"><span></span></label></div>
      </div>
      <p class="err" id="book-err" hidden></p>
      <button class="primary-btn full mt16" id="book">Send consultation request</button>`, (b) => {
      draw(b);
      b.querySelector('#day-tabs').onclick = (e) => { const x = e.target.closest('button'); if (x) { day = x.dataset.day; slot = null; draw(b); } };
      b.querySelector('#slots').onclick = (e) => { const x = e.target.closest('.slot'); if (x && !x.disabled) { slot = x.dataset.t; draw(b); } };
      b.querySelector('#book').onclick = async () => {
        const f = formData(b); const err = b.querySelector('#book-err'); err.hidden = true;
        if (!slot) { err.textContent = 'Pick a time slot.'; err.hidden = false; return; }
        if (!f.reason) return fieldError(b, 'reason', 'Tell the doctor briefly why');
        const triage = f.share && lastTriage ? `AI check (${fmtDate(lastTriage.date)}): ${lastTriage.summary} → ${JagaAI.PATHWAYS[lastTriage.route].en}. ${lastTriage.reasons.join('; ')}` : '';
        const btn = b.querySelector('#book'); btn.disabled = true; btn.textContent = 'Sending request…';
        try {
          const r = await fetch('/api/appointments', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ doctorId: d.id, date: day, time: slot, reason: f.reason, patientName: f.patient, triage, shareWearable: !!f.shareWearable, shareHistory: !!f.shareHistory }) });
          const out = await r.json();
          if (!r.ok) throw new Error(out.error || 'Booking failed');
          Store.update(() => Store.log(f.patient, `Requested a video consultation with ${d.name}`));
          closeModal(); tab = 'appts'; await render(); toast(`Request sent for ${fmtShort(day)}, ${slot}. Waiting for ${d.name} to accept.`, 'ok');
        } catch (e) { err.textContent = e.message; err.hidden = false; btn.disabled = false; btn.textContent = 'Send consultation request'; await load(); draw(b); }
      };
    });
  }

  const ST = {
    requested: ['Waiting for doctor', 'review'], upcoming: ['Confirmed', 'approved'], completed: ['Completed', 'collected'],
    cancelled: ['Cancelled', 'rejected'], declined: ['Declined', 'rejected']
  };
  function renderAppts() {
    const byTime = (a, b) => (a.date + a.time).localeCompare(b.date + b.time);
    const pending = appts.filter((a) => a.status === 'requested').sort(byTime);
    const up = appts.filter((a) => a.status === 'upcoming').sort(byTime);
    const past = appts.filter((a) => !['upcoming', 'requested'].includes(a.status));
    const row = (a) => {
      const d = doctor(a.doctorId);
      const st = a.status === 'upcoming' && a.inCall ? ['Doctor is waiting', 'ready'] : (ST[a.status] || [a.status, 'review']);
      return `<div class="card appt"><div class="row gap12 wrap">${photo(d.photo, { w: 120, cls: 'avatar-ph' })}<div class="grow"><p class="s14 w6">${esc(a.doctorName)}</p><p class="s12 muted">${esc(d.spec)} · ${fmtDate(a.date)}, ${a.time} · for ${esc(a.patientName)}</p><p class="s12 mt4">${esc(a.reason)}</p></div>
        <span class="tag st-${st[1]}">${st[0]}</span></div>
        ${a.status === 'requested' ? `<div class="notice info mt12 s12">${ic('clock')} Request sent${a.created ? ' ' + ago(a.created) : ''}. The doctor will accept or decline it; you will be notified here.</div><div class="row gap8 mt12"><button class="ghost-btn sm" data-cancel="${a.id}">Withdraw request</button></div>` : ''}
        ${a.status === 'declined' ? `<div class="notice mt12 s12">${ic('info')} ${esc(a.declineReason || 'The doctor is not available at this time.')} <button class="link s12" data-rebook="${a.doctorId}">Choose another time</button></div>` : ''}
        ${a.notes || a.plan ? `<div class="card flat mt12"><p class="caps muted">Doctor's notes</p><p class="s13 lh mt4">${esc(a.notes || '—')}</p>${a.plan ? `<p class="caps muted mt12">Treatment plan</p><p class="s13 lh mt4">${esc(a.plan)}</p>` : ''}${a.mcDays ? `<p class="s12 muted mt8">MC ${a.mcDays} day(s) (demo)</p>` : ''}</div>` : ''}
        ${a.referral ? `<div class="notice info mt8">${ic('refer')}<p class="s12 lh"><b>Referral – ${esc(a.referral.type)}</b>${a.referral.to ? ': ' + esc(a.referral.to) : ''}${a.referral.reason ? '. ' + esc(a.referral.reason) : ''}</p></div>` : ''}
        ${rxFor(a.id).map((r) => `<a href="#pharmacy" class="list-row mt8">${ic('rx', 'teal')}<div class="grow"><p class="s13 w5">Digital prescription ${esc(r.id)}</p><p class="s11 muted">${r.items.map((i) => esc(i.name)).join(', ')}</p></div><span class="tag st-${r.status}">${Rx.label(r.status)}</span></a>`).join('')}
        ${a.status === 'upcoming' ? `<div class="row gap8 mt12 wrap"><button class="primary-btn grow" data-join="${a.id}">${ic('video')}Join video call</button><button class="ghost-btn" data-cancel="${a.id}">Cancel</button></div><p class="s11 muted2 mt8">Your doctor joins from the JAGA doctor workspace. Allow camera and microphone when asked.</p>` : ''}
        ${a.status === 'completed' && a.mcDays ? `<button class="ghost-btn sm mt8" data-mc="${a.id}">${ic('download')}Download MC (demo)</button>` : ''}</div>`;
    };
    $('tele-body').innerHTML = `${pending.length ? `<p class="s13 w6 mb8">Waiting for the doctor</p>${pending.map(row).join('')}<div class="mt20"></div>` : ''}<div class="row between"><p class="s13 w6">Confirmed</p><button class="ghost-btn sm" id="tele-refresh">${ic('history')}Refresh</button></div><div class="mt8">${up.map(row).join('') || `<div class="card"><p class="s13 muted">No confirmed appointments${pending.length ? ' yet' : ''}. <button class="link" id="go-docs">Find a doctor</button></p></div>`}</div>
      <p class="s13 w5 mt20 mb8">History</p>${past.map(row).join('') || '<p class="s13 muted">No past consultations yet.</p>'}`;
    const g = $('go-docs'); if (g) g.onclick = () => { tab = 'doctors'; render(true); };
    $('tele-refresh').onclick = async () => { await load(); renderAppts(); toast('Updated'); };
    qsa('[data-join]').forEach((b) => { b.onclick = () => join(appts.find((x) => x.id === b.dataset.join)); });
    qsa('[data-mc]').forEach((b) => { b.onclick = () => { const a = appts.find((x) => x.id === b.dataset.mc); downloadFile('JAGA-MC-' + a.id + '.txt', `JAGA e-MC (DEMONSTRATION ONLY – NOT A VALID MEDICAL CERTIFICATE)\nPatient: ${a.patientName}\nDoctor: ${a.doctorName} (fictional demo doctor)\nDate: ${a.date}\nDays: ${a.mcDays}\nNotes: ${a.notes}`); }; });
    qsa('[data-rebook]').forEach((b) => { b.onclick = () => profile(b.dataset.rebook); });
    qsa('[data-cancel]').forEach((b) => { b.onclick = () => confirmBox('Cancel this appointment or request? The doctor will see it as cancelled.', 'Cancel it', async () => {
      const r = await fetch('/api/appointments/' + b.dataset.cancel, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ status: 'cancelled' }) });
      if (r.ok) { toast('Appointment cancelled'); await load(); renderAppts(); } else toast((await r.json()).error || 'Could not cancel', 'warn');
    }); });
  }

  function join(a) {
    const d = doctor(a.doctorId);
    Call.open({ room: a.id, role: 'patient', me: Store.get().user.name, other: a.doctorName, subtitle: d.spec + ' · JAGA Telehealth', onEnd: async (sec, connected) => {
      await load(); tab = 'appts'; renderAppts();
      const done = appts.find((x) => x.id === a.id);
      if (connected) {
        Store.update((s) => { s.wallet.savings += JagaAI.estSaving('teleconsult'); Store.addTx('spend', `Online consultation – ${a.doctorName} (covered)`, 0); Store.log(a.patientName, `Video consultation with ${a.doctorName} (${Math.max(1, Math.round(sec / 60))} min)`); });
        toast(done && done.status === 'completed' ? 'Consultation finished. Notes are below.' : 'Call ended. You can rejoin while the appointment is open.', 'ok');
      }
    } });
  }

  async function quickBook(pre) {
    if (!loaded) await load();
    const pick = doctors.filter((d) => d.spec === pre.spec).concat(doctors.filter((d) => d.spec === 'General Practitioner'), doctors)
      .find((d) => slotsFor(d, Store.today()).some((s) => s.free) || slotsFor(d, Store.daysAgo(-1)).some((s) => s.free));
    tab = 'doctors'; location.hash = '#tele';
    if (!pick) { toast('No doctor has a free slot in the next two days. Please pick another date.', 'warn'); return; }
    setTimeout(() => profile(pick.id, pre), 200);
  }

  $('tele-tabs').onclick = (e) => { const b = e.target.closest('button'); if (b) { tab = b.dataset.t; render(true); } };
  App.register('tele', { render: () => render() });
  load();
  // light background check so accept/decline notices also reach the participant on other pages
  setInterval(() => { if (document.hidden || Call.active() || App.current() === 'tele') return; if (appts.some((x) => x.status === 'requested' || (x.status === 'upcoming' && x.date === Store.today()))) load(); }, 20000);
  return { render, doctor, doctors: () => doctors, quickBook, profile };
})();
