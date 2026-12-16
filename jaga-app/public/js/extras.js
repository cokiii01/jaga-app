/* Global search, personal AI health insights, and the emergency medical profile */
const Extras = (() => {
  /* ---------------- personal insights (rule-based, explained) ---------------- */
  function insights() {
    const d = Store.get(), out = [];
    const sess = d.triage.sessions;
    if (sess.length) {
      const away = sess.filter((s) => ['selfcare', 'teleconsult', 'clinic'].includes(s.route));
      const saved = away.reduce((a, s) => a + JagaAI.estSaving(s.route), 0);
      out.push({ icon: 'shield', tone: 'good', title: `${away.length} of ${sess.length} care checks were guided away from walk-in hospital care`, text: `Estimated saving ${rm0(saved)} compared with a private hospital walk-in (illustrative prices).`, why: `Counted from your AI check history. Each check routed to self-care, an online doctor or a panel clinic is compared with the illustrative private walk-in cost (RM250–600). Emergency and hospital routes are never counted as savings.` });
    } else out.push({ icon: 'pulse', tone: 'info', title: 'Try a care check before your next clinic visit', text: 'It takes about a minute and tells you the right place to go.', why: 'You have no AI checks yet. Members who check first can use covered online consultations instead of paying for walk-ins.' });

    const sum = (from, to) => -d.wallet.tx.filter((t) => t.amount < 0 && t.date > Store.daysAgo(from) && t.date <= Store.daysAgo(to)).reduce((a, t) => a + t.amount, 0);
    const recent = sum(30, 0), before = sum(60, 30);
    if (recent || before) {
      const up = recent > before;
      out.push({ icon: 'wallet', tone: up ? 'warn' : 'good', title: up ? 'Medical spending went up this month' : 'Medical spending is steady or lower', text: `${rm(recent)} in the last 30 days vs ${rm(before)} the 30 days before.`, why: 'Calculated from Health Wallet spending records (simulated). A rise is not bad by itself; it may reflect a genuine illness. It is shown so you can plan, not to discourage care.' });
    }
    const p = d.prevent, week = p.week;
    const avgSleep = week.length ? week.reduce((a, w) => a + w.sleep, 0) / week.length : p.sleep;
    const avgWater = week.length ? week.reduce((a, w) => a + w.water, 0) / week.length : p.water;
    const overdue = p.checkups.filter((c) => !c.done && c.due < Store.today());
    const soon = p.checkups.filter((c) => !c.done && c.due >= Store.today() && c.due <= Store.daysAgo(-14));
    if (overdue.length || soon.length) out.push({ icon: 'cal', tone: overdue.length ? 'warn' : 'info', title: overdue.length ? `${overdue.length} check-up overdue` : `${soon.length} check-up due in 2 weeks`, text: (overdue[0] || soon[0]).name + ' · ' + fmtDate((overdue[0] || soon[0]).due), why: 'From your check-up reminders. Early screening finds problems when they are cheaper and easier to treat (preventive care, Hifz al-Nafs).' });
    if (avgSleep < 7 || avgWater < 6) out.push({ icon: avgSleep < 7 ? 'moon' : 'drop', tone: 'info', title: avgSleep < 7 ? 'Sleep is below 7 hours on average' : 'Water intake is below goal', text: avgSleep < 7 ? `Average ${avgSleep.toFixed(1)} h over the last ${week.length} days.` : `Average ${avgWater.toFixed(1)} glasses a day.`, why: 'Averaged from your manually entered daily logs in Prevent. This is a general wellbeing tip, not a medical finding.' });
    const noRef = d.claims.filter((c) => c.providerType === 'hospital' && !c.referral && c.status === 'approved');
    if (noRef.length) out.push({ icon: 'file', tone: 'warn', title: 'Hospital claim without a JAGA referral', text: `${noRef.length} claim(s) had a 10% co-pay that a referral would have avoided.`, why: 'From your claims history. Using an AI check first gives a referral letter, so the co-pay is 0%. Emergencies never need a referral.' });
    const rej = d.claims.filter((c) => c.status === 'rejected');
    if (rej.length) out.push({ icon: 'alert', tone: 'info', title: `${rej.length} claim(s) rejected`, text: 'Most common reasons: missing documents or exclusions.', why: 'Read from your claim decisions (simulated). Upload the itemised bill and medical report to avoid delays.' });
    return out;
  }
  function renderInsights() {
    const box = $('home-insights'); if (!box) return;
    box.innerHTML = insights().map((x) => `<details class="insight ${x.tone}"><summary><span class="mini-ic">${ic(x.icon)}</span><div class="grow"><p class="s13 w5">${esc(x.title)}</p><p class="s12 muted">${esc(x.text)}</p></div><span class="s11 teal">Why?</span></summary><p class="s12 muted lh">${esc(x.why)}</p></details>`).join('');
  }

  /* ---------------- emergency medical profile ---------------- */
  function renderMedical() {
    const m = Store.get().medical;
    const row = (k, v, cls) => `<div class="med-row"><p class="s11 muted">${k}</p><p class="s13 w5 ${cls || ''}">${v ? esc(v) : '<span class="muted2">Not added</span>'}</p></div>`;
    $('sos-medical').innerHTML = `<div class="med-grid">${row('Name', Store.get().user.name)}${row('Blood type', m.blood)}${row('Allergies', m.allergies, m.allergies ? 'red' : '')}${row('Medical conditions', m.conditions)}${row('Current medicines', m.medications)}${row('Notes for responders', m.notes)}</div>
      <p class="s11 muted2 mt8">${m.updated ? 'Updated ' + fmtDate(m.updated) + ' · ' : ''}Entered by you. Show this screen to paramedics or hospital staff.</p>`;
  }
  function editMedical() {
    const m = Store.get().medical;
    openModal('Medical profile', `<p class="s12 muted lh">Kept in your JAGA account and shown on the emergency screen. Only add what you are comfortable sharing.</p>
      <div class="form-grid">
        <div><label class="lbl">Blood type</label><select class="field" name="blood">${['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown'].map((b) => `<option ${b === m.blood ? 'selected' : ''} value="${b}">${b || 'Select'}</option>`).join('')}</select></div>
        <div><label class="lbl">Allergies</label><input class="field" name="allergies" maxlength="120" value="${esc(m.allergies)}" placeholder="Penicillin, peanuts"></div>
        <div class="span2"><label class="lbl">Medical conditions</label><input class="field" name="conditions" maxlength="160" value="${esc(m.conditions)}" placeholder="Asthma"></div>
        <div class="span2"><label class="lbl">Current medicines</label><input class="field" name="medications" maxlength="160" value="${esc(m.medications)}" placeholder="Salbutamol inhaler"></div>
        <div class="span2"><label class="lbl">Notes for responders</label><textarea class="field" name="notes" rows="2" maxlength="240">${esc(m.notes)}</textarea></div>
      </div><button class="primary-btn full mt20" id="med-save">Save profile</button>`, (b) => {
      b.querySelector('#med-save').onclick = () => {
        const f = formData(b);
        Store.update((d) => { d.medical = { blood: f.blood, allergies: f.allergies, conditions: f.conditions, medications: f.medications, notes: f.notes, updated: Store.today() }; });
        closeModal(); renderMedical(); toast('Medical profile saved', 'ok');
      };
    });
  }

  /* ---------------- global search ---------------- */
  const FEATURES = [['I\'m not feeling well', '#assistant', 'symptom check triage care navigator chat voice sick'], ['Pharmacy', '#pharmacy', 'prescription medicine qr pickup'], ['Medical records', '#records', 'allergy condition report history sharing permission'], ['Membership', '#membership', 'card benefits panel provider clinic hospital'], ['Body map', '#body', 'pain where hurt'], ['Consultations', '#tele', 'doctor video consultation appointment'], ['Health Wallet', '#wallet', 'balance statement transaction mudharabah'], ['Claims', '#claims', 'claim submit document'], ['Family', '#family', 'member coverage emergency contact'], ['Wellbeing', '#prevent', 'water steps sleep bmi medication check-up'], ['Wearable', '#wearable', 'heart rate oxygen watch vitals'], ['Takaful model', '#takaful', 'tabarru wakalah maqasid shariah'], ['Emergency', '#emergency', '999 allergy medical profile']];
  function search(q) {
    const t = q.toLowerCase().trim(); if (t.length < 2) return [];
    const d = Store.get(), res = [];
    const hit = (s) => String(s || '').toLowerCase().includes(t);
    FEATURES.forEach(([n, h, k]) => { if (hit(n) || hit(k)) res.push({ g: 'Features', icon: 'next', title: n, sub: 'Open', href: h }); });
    Tele.doctors().forEach((x) => { if (hit(x.name) || hit(x.spec) || hit(x.langs)) res.push({ g: 'Doctors', icon: 'video', title: x.name, sub: x.spec, href: '#tele' }); });
    d.family.forEach((f) => { if (hit(f.name) || hit(f.relation)) res.push({ g: 'Family', icon: 'users', title: f.name, sub: f.relation + ' · ' + f.coverage, href: '#family' }); });
    d.claims.forEach((c) => { if (hit(c.id) || hit(c.treatment) || hit(c.provider) || hit(c.patient)) res.push({ g: 'Claims', icon: 'file', title: c.id + ' · ' + c.treatment, sub: Claims.statusLabel(c.status) + ' · ' + rm0(c.amount), href: '#claims' }); });
    d.wallet.tx.forEach((x) => { if (hit(x.label)) res.push({ g: 'Transactions', icon: 'wallet', title: x.label, sub: fmtDate(x.date) + ' · ' + rm(x.amount), href: '#wallet' }); });
    d.tele.appointments.forEach((a) => { if (hit(a.doctorName) || hit(a.reason)) res.push({ g: 'Appointments', icon: 'cal', title: (a.doctorName || 'Doctor') + ' · ' + fmtShort(a.date) + ' ' + a.time, sub: a.status, href: '#tele' }); });
    (d.rxCache || []).forEach((r) => { if (hit(r.id) || r.items.some(hit) || hit(r.doctorName)) res.push({ g: 'Prescriptions', icon: 'rx', title: r.items.join(', '), sub: r.id + ' · ' + Rx.label(r.status), href: '#pharmacy' }); });
    (d.reports || []).forEach((r) => { if (hit(r.title) || hit(r.type)) res.push({ g: 'Records', icon: 'records', title: r.title, sub: r.type + ' · ' + fmtShort(r.date), href: '#records' }); });
    if (hit(d.medical.allergies) || hit(d.medical.conditions)) res.push({ g: 'Records', icon: 'records', title: 'Health profile', sub: [d.medical.allergies, d.medical.conditions].filter(Boolean).join(' · '), href: '#records' });
    d.triage.sessions.forEach((s) => { if (hit(s.summary)) res.push({ g: 'Care checks', icon: 'pulse', title: s.summary, sub: fmtDate(s.date) + ' · ' + JagaAI.PATHWAYS[s.route].en, href: '#assistant' }); });
    return res.slice(0, 24);
  }
  function renderSearch() {
    const q = $('gsearch').value, box = $('gsearch-results');
    if (q.trim().length < 2) { box.hidden = true; return; }
    const r = search(q);
    let g = '', html = '';
    r.forEach((x, i) => { if (x.g !== g) { g = x.g; html += `<p class="s11 muted caps sr-g">${g}</p>`; } html += `<a href="${x.href}" class="list-row" data-i="${i}">${ic(x.icon, 'lav')}<div class="grow"><p class="s13 w5">${esc(x.title)}</p><p class="s11 muted">${esc(x.sub)}</p></div></a>`; });
    box.innerHTML = html || `<p class="s13 muted">No results for "${esc(q)}".</p>`;
    box.hidden = false;
  }
  $('gsearch').addEventListener('input', renderSearch);
  $('gsearch').addEventListener('focus', renderSearch);
  $('gsearch').addEventListener('keydown', (e) => { if (e.key === 'Escape') { $('gsearch').value = ''; $('gsearch-results').hidden = true; } if (e.key === 'Enter') { const f = qs('#gsearch-results a'); if (f) { location.hash = f.getAttribute('href'); $('gsearch-results').hidden = true; } } });
  $('gsearch-results').addEventListener('click', (e) => { if (e.target.closest('a')) { $('gsearch-results').hidden = true; $('gsearch').value = ''; } });
  document.addEventListener('click', (e) => { if (!e.target.closest('#gsearch-box')) $('gsearch-results').hidden = true; });

  $('med-edit').onclick = editMedical;
  if (typeof Records !== 'undefined') {}
  App.register('home', { render: renderInsights });
  App.register('emergency', { render: renderMedical });
  App.register('takaful', { render() {} });
  Store.on(() => { if (App.current() === 'home') renderInsights(); });
  return { insights, search };
})();
