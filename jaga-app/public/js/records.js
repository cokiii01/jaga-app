/* Medical records: health profile, allergies, medication history, consultations, prescriptions,
   uploaded reports (metadata only), wearable trends, emergency summary and data-sharing permissions. */
const Records = (() => {
  const PERMS = [
    { k: 'doctorSummary', t: 'Doctors you book: health summary', s: 'Conditions, allergies, medicines and your recent care checks.' },
    { k: 'doctorWearable', t: 'Doctors you book: wearable readings', s: 'Only the metrics you allow on the Wearable page.' },
    { k: 'doctorHistory', t: 'Doctors you book: past consultations & prescriptions', s: 'Notes and treatment plans from earlier JAGA visits.' },
    { k: 'pharmacyAllergies', t: 'Pharmacist dispensing your prescription: allergies', s: 'Helps the pharmacist check for allergy conflicts.' },
    { k: 'operatorStats', t: 'Takaful operator: anonymous statistics', s: 'Counts only, never your name or medical details.' }
  ];
  let tab = 'overview', rxs = [], appts = [];

  async function load() {
    try {
      const [r, a] = await Promise.all([fetch('/api/prescriptions').then((x) => x.json()), fetch('/api/appointments').then((x) => x.json())]);
      rxs = r.prescriptions || []; appts = a.appointments || [];
    } catch (e) {}
  }

  async function render() { draw(); await load(); draw(); }

  function draw() {
    const d = Store.get(), med = d.medical;
    const tabs = [['overview', 'Overview'], ['consults', 'Consultations'], ['rx', 'Prescriptions'], ['reports', 'Reports'], ['sharing', 'Sharing']];
    let h = `<div class="tabs" id="rec-tabs">${tabs.map(([k, l]) => `<button data-t="${k}" class="${k === tab ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    if (tab === 'overview') {
      const w = Wearable.summary();
      const medsFromRx = rxs.filter((r) => r.status === 'collected').flatMap((r) => r.items.map((i) => ({ name: i.name + ' ' + i.strength, d: r.issuedAt.slice(0, 10), by: r.doctorName })));
      h += `<div class="rec-grid mt16">
        <div class="card"><p class="caps muted">Blood type</p><p class="s22 w6 mt4">${esc(med.blood || '—')}</p></div>
        <div class="card ${med.allergies ? 'warn-card' : ''}"><p class="caps muted">Allergies</p><p class="s15 w6 mt4">${esc(med.allergies || 'None recorded')}</p></div>
        <div class="card"><p class="caps muted">Conditions</p><p class="s15 w6 mt4">${esc(med.conditions || 'None recorded')}</p></div>
        <div class="card"><p class="caps muted">Current medicines</p><p class="s15 w6 mt4">${esc(med.medications || 'None recorded')}</p></div>
      </div>
      <div class="cols mt12">
        <div class="card"><div class="card-head"><h2>Medication history</h2></div>
          ${medsFromRx.length ? `<div class="timeline-v">${medsFromRx.map((m) => `<div class="tv-item"><p class="s13 w5">${esc(m.name)}</p><p class="s11 muted">${fmtShort(m.d)} · prescribed by ${esc(m.by)}</p></div>`).join('')}</div>` : '<p class="s13 muted">Medicines collected through JAGA prescriptions will appear here.</p>'}</div>
        <div class="card"><div class="card-head"><h2>Wearable trends</h2><a class="link" href="#wearable">Open</a></div>
          ${w ? Wearable.METRICS.slice(0, 4).map((m) => `<div class="row between gap12 mt8"><span class="s12 muted" style="min-width:120px">${m.label}</span>${Chart.spark(w.history.map((x) => x[m.k]).filter((v) => typeof v === 'number'), { w: 160, h: 28, band: w.baseline[m.k] ? [w.baseline[m.k].lo, w.baseline[m.k].hi] : null })}<span class="s13 w5 num">${w.readings[m.k] !== undefined ? m.fmt(w.readings[m.k]) : '—'}</span></div>`).join('') + `<p class="s11 muted2 mt8">${esc(w.source)} · not diagnostic</p>` : '<p class="s13 muted">No device connected.</p>'}</div>
      </div>
      <div class="card mt12"><div class="card-head"><h2>Emergency summary</h2><button class="ghost-btn sm" id="rec-sos">${ic('download')}Download</button></div>
        <p class="s13 lh">${esc(d.user.name)} · Member ${esc(d.user.memberId)} · Blood ${esc(med.blood || '—')} · Allergies: ${esc(med.allergies || 'none')} · Conditions: ${esc(med.conditions || 'none')} · Medicines: ${esc(med.medications || 'none')}</p>
        <p class="s12 muted mt4">Emergency contacts: ${d.family.filter((f) => f.emergency && f.phone).map((f) => esc(f.name + ' ' + f.phone)).join(', ') || 'none – add in Family'}</p></div>`;
    } else if (tab === 'consults') {
      const done = appts.filter((a) => a.status === 'completed');
      h += `<div class="card mt16">${done.length ? `<div class="timeline-v">${done.map((a) => `<div class="tv-item"><p class="s13 w6">${esc(a.doctorName)} · ${fmtDate(a.date)}</p><p class="s12 muted">For ${esc(a.patientName)} · ${esc(a.reason)}</p>${a.notes ? `<p class="s13 lh mt4">${esc(a.notes)}</p>` : ''}${a.plan ? `<p class="s12 muted lh mt4"><b>Plan:</b> ${esc(a.plan)}</p>` : ''}${a.referral ? `<p class="s12 teal mt4">Referral: ${esc(a.referral.type)} ${a.referral.to ? '– ' + esc(a.referral.to) : ''}</p>` : ''}</div>`).join('')}</div>` : '<p class="s13 muted">No completed consultations yet.</p>'}
        <p class="s13 w6 mt20">Care checks</p>${d.triage.sessions.length ? `<div class="list plain mt8">${d.triage.sessions.slice(0, 8).map((x) => `<div class="list-row">${ic(JagaAI.PATHWAYS[x.route].icon, 'teal')}<div class="grow"><p class="s13">${esc(x.summary)}</p><p class="s11 muted">${fmtShort(x.date)} · ${esc(x.patient)} · ${JagaAI.PATHWAYS[x.route].en}</p></div></div>`).join('')}</div>` : '<p class="s13 muted mt8">No care checks yet.</p>'}</div>`;
    } else if (tab === 'rx') {
      h += `<div class="card mt16">${rxs.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>ID</th><th>Date</th><th>Medicines</th><th>Doctor</th><th>Status</th></tr></thead><tbody>${rxs.map((r) => `<tr><td class="mono">${esc(r.id)}</td><td>${fmtShort(r.issuedAt.slice(0, 10))}</td><td>${r.items.map((i) => esc(i.name + ' ' + i.strength)).join('<br>')}</td><td>${esc(r.doctorName)}</td><td><span class="tag st-${r.status}">${Rx.label(r.status)}</span></td></tr>`).join('')}</tbody></table></div>` : '<p class="s13 muted">No prescriptions yet.</p>'}<a href="#pharmacy" class="link mt12" style="display:inline-block">Open pharmacy</a></div>`;
    } else if (tab === 'reports') {
      h += `<div class="card mt16"><div class="card-head"><h2>Reports & documents</h2><button class="primary-btn sm" id="rep-add">${ic('plus')}Add report</button></div>
        ${d.reports.length ? `<div class="list plain">${d.reports.map((r, i) => `<div class="list-row"><span class="mini-ic">${ic('file')}</span><div class="grow"><p class="s13 w5">${esc(r.title)}</p><p class="s11 muted">${fmtShort(r.date)} · ${esc(r.type)}${r.file ? ' · ' + esc(r.file) : ''}${r.demo ? ' · demo record' : ''}</p>${r.note ? `<p class="s12 muted mt4">${esc(r.note)}</p>` : ''}</div><button class="icon-btn sm" data-del="${i}" aria-label="Remove report">${ic('trash')}</button></div>`).join('')}</div>` : '<p class="s13 muted">No reports yet.</p>'}
        <p class="s11 muted2 mt8">Prototype: only the file name and your note are saved, not the file itself.</p></div>`;
    } else {
      h += `<div class="card mt16"><div class="card-head"><h2>Who can see my data</h2></div>
        ${PERMS.map((p) => `<div class="perm-row"><div class="grow"><p class="s13 w5">${p.t}</p><p class="s12 muted">${p.s}</p></div><label class="switch"><input type="checkbox" data-perm="${p.k}" ${d.sharing[p.k] ? 'checked' : ''} aria-label="${esc(p.t)}"><span></span></label></div>`).join('')}
        <p class="s12 muted lh mt12">Changes apply to new requests straight away. Doctors only see a summary for their own appointments; pharmacists only for the prescription they scan; operators only see totals.</p></div>`;
    }
    $('records-body').innerHTML = h;
    $('rec-tabs').onclick = (e) => { const b = e.target.closest('button'); if (b) { tab = b.dataset.t; draw(); } };
    qsa('[data-perm]').forEach((el) => { el.onchange = () => { Store.update((s) => { s.sharing[el.dataset.perm] = el.checked; }); toast('Sharing updated', 'ok'); }; });
    const sos = $('rec-sos'); if (sos) sos.onclick = () => { const s = Store.get(), m = s.medical; downloadFile('JAGA-emergency-summary.txt', `JAGA EMERGENCY SUMMARY\nName: ${s.user.name}\nMember ID: ${s.user.memberId}\nBlood: ${m.blood || '-'}\nAllergies: ${m.allergies || 'none'}\nConditions: ${m.conditions || 'none'}\nMedicines: ${m.medications || 'none'}\nContacts: ${s.family.filter((f) => f.emergency && f.phone).map((f) => f.name + ' ' + f.phone).join(', ') || '-'}\n\nPatient-entered information. Verify clinically.`); };
    const add = $('rep-add'); if (add) add.onclick = addReport;
    qsa('[data-del]').forEach((b) => { b.onclick = () => confirmBox('Remove this report from your records?', 'Remove', () => { Store.update((s) => { s.reports.splice(Number(b.dataset.del), 1); }); draw(); }); });
  }

  function addReport() {
    openModal('Add report', `<label class="lbl">Title</label><input class="field" name="title" maxlength="80" placeholder="Full blood count">
      <div class="form-grid"><div><label class="lbl">Type</label><select class="field" name="type"><option>Lab result</option><option>Imaging</option><option>Discharge summary</option><option>Vaccination</option><option>Other</option></select></div><div><label class="lbl">Date</label><input class="field" type="date" name="date" max="${Store.today()}" value="${Store.today()}"></div></div>
      <label class="lbl">File (optional)</label><input class="field" type="file" name="file" accept=".pdf,image/*">
      <label class="lbl">Note</label><input class="field" name="note" maxlength="160" placeholder="Results normal">
      <button class="primary-btn full mt16" id="ok">Save</button>`, (b) => {
      b.querySelector('#ok').onclick = () => {
        const f = formData(b);
        if (f.title.length < 2) return fieldError(b, 'title', 'Enter a title');
        if (!f.date) return fieldError(b, 'date', 'Pick a date');
        Store.update((s) => { s.reports.unshift({ title: f.title, type: f.type, date: f.date, note: f.note, file: f.file[0] ? f.file[0].name : '' }); });
        closeModal(); toast('Report added', 'ok'); draw();
      };
    });
  }

  function editProfile() {
    const m = Store.get().medical;
    openModal('Health profile', `<div class="form-grid"><div><label class="lbl">Blood type</label><select class="field" name="blood">${['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((x) => `<option ${x === m.blood ? 'selected' : ''} value="${x}">${x || 'Unknown'}</option>`).join('')}</select></div>
      <div><label class="lbl">Allergies</label><input class="field" name="allergies" maxlength="120" value="${esc(m.allergies || '')}" placeholder="e.g. Penicillin"></div></div>
      <label class="lbl">Conditions</label><input class="field" name="conditions" maxlength="160" value="${esc(m.conditions || '')}">
      <label class="lbl">Current medicines</label><input class="field" name="medications" maxlength="160" value="${esc(m.medications || '')}">
      <p class="s11 muted2 mt8">Self-reported. Doctors and pharmacists see this only when your sharing settings allow.</p>
      <button class="primary-btn full mt16" id="ok">Save</button>`, (b) => {
      b.querySelector('#ok').onclick = () => { const f = formData(b); Store.update((s) => { Object.assign(s.medical, { blood: f.blood, allergies: f.allergies, conditions: f.conditions, medications: f.medications }); }); closeModal(); toast('Health profile saved', 'ok'); draw(); };
    });
  }

  $('rec-edit').onclick = editProfile;
  App.register('records', { render });
  return { render, editProfile, PERMS };
})();
