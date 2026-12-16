/* "I'm not feeling well" – guided care navigation.
   Steps: symptoms → duration & warning signs → medical history → wearable (with permission) → AI → pathway.
   Danger signs stop the flow immediately and show emergency guidance. */
const Triage = (() => {
  const SYM = { en: ['Fever', 'Headache', 'Cough', 'Sore throat', 'Runny nose', 'Body aches', 'Stomach pain', 'Diarrhoea', 'Vomiting', 'Rash', 'Dizziness', 'Tiredness'], ms: ['Demam', 'Sakit kepala', 'Batuk', 'Sakit tekak', 'Selsema', 'Sakit badan', 'Sakit perut', 'Cirit-birit', 'Muntah', 'Ruam', 'Pening', 'Keletihan'] };
  const DANGER = { en: ['Chest pain', 'Difficulty breathing', 'Fainting', 'Heavy bleeding', 'Sudden weakness / face drooping'], ms: ['Sakit dada', 'Sesak nafas', 'Pengsan', 'Pendarahan teruk', 'Lemah tiba-tiba / muka herot'] };
  const DANGER_KEYS = ['chest pain', 'shortness of breath', 'fainted', 'heavy bleeding', 'face drooping'];
  const WARN = { en: ['Temperature 39°C or higher', 'Rash, red spots or bleeding gums', "Can't keep fluids down", 'Very drowsy or confused', 'Severe headache with stiff neck'], ms: ['Suhu 39°C atau lebih', 'Ruam, bintik merah atau gusi berdarah', 'Tidak boleh minum tanpa muntah', 'Sangat mengantuk atau keliru', 'Sakit kepala teruk dengan leher keras'] };
  const WARN_KEYS = ['39', 'rash', "can't keep fluids down", 'confused', 'stiff neck'];
  const RISKS = { en: ['Long-term illness (diabetes, heart, kidney, lung)', 'Pregnant', 'Weak immune system', 'Under 2 or over 65 years old'], ms: ['Penyakit kronik (kencing manis, jantung, buah pinggang, paru-paru)', 'Mengandung', 'Sistem imun lemah', 'Bawah 2 atau lebih 65 tahun'] };
  const RISK_KEYS = ['diabetes heart kidney long-term', 'pregnant', 'weak immune', 'elderly over 65'];
  const STEPS = { en: ['Symptoms', 'Duration', 'History', 'Wearable', 'Result'], ms: ['Simptom', 'Tempoh', 'Sejarah', 'Wearable', 'Keputusan'] };
  const SELFCARE = { en: ['Rest and drink plenty of fluids.', 'Use simple pharmacy products only as the label says.', 'Check your temperature twice a day.', 'Get help if you have trouble breathing, a rash, cannot drink, or feel worse.'], ms: ['Rehat dan minum banyak air.', 'Guna ubat farmasi mudah mengikut label sahaja.', 'Semak suhu dua kali sehari.', 'Dapatkan bantuan jika sukar bernafas, ada ruam, tidak boleh minum, atau makin teruk.'] };

  let s;
  const L = () => Assistant.lang();
  function reset(prefill) {
    const fam = Store.get().family;
    s = { step: 0, patient: fam[0] ? fam[0].name : '', text: prefill || '', symptoms: new Set(), danger: new Set(), area: '', duration: '2 days', pain: 4, worse: 'no', temp: '', warnings: new Set(), risks: new Set(), conditions: '', allergies: '', medications: '', shareWear: true, result: null };
    loadHistory();
  }
  function loadHistory() {
    const d = Store.get(), me = d.family.find((f) => f.relation === 'Self');
    if (me && s.patient === me.name) { s.conditions = d.medical.conditions || ''; s.allergies = d.medical.allergies || ''; s.medications = d.medical.medications || ''; }
    else { s.conditions = ''; s.allergies = ''; s.medications = ''; }
    const f = d.family.find((x) => x.name === s.patient);
    if (f && (f.age < 2 || f.age > 65)) s.risks.add(3);
  }

  function stepper() {
    return `<div class="stepper">${STEPS[L()].map((n, i) => `<div class="st ${i === s.step ? 'on' : i < s.step ? 'done' : ''}"><i></i><span>${n}</span></div>`).join('')}</div>`;
  }
  function nav(back, nextLabel) {
    return `<div class="row between mt20">${back ? `<button class="ghost-btn" id="t-back">${ic('back')}${L() === 'ms' ? 'Kembali' : 'Back'}</button>` : '<span></span>'}<button class="primary-btn" id="t-next">${nextLabel}${ic('next')}</button></div>`;
  }

  function render() {
    const box = $('guided'); if (!box) return;
    const ms = L() === 'ms';
    let body = '';
    if (s.step === 0) {
      const fam = Store.get().family;
      body = `<div class="card"><div class="row between wrap gap8"><h2>${ms ? 'Apa yang anda rasa?' : 'What are you feeling?'}</h2><label class="row gap8 s12 muted">${ms ? 'Untuk' : 'For'} <select class="select-sm" id="t-patient">${fam.map((f) => `<option ${f.name === s.patient ? 'selected' : ''} value="${esc(f.name)}">${esc(f.name)} · ${esc(f.relation)}</option>`).join('')}</select></label></div>
        <p class="caps muted mt16">${ms ? 'Tanda bahaya – pilih jika ada' : 'Danger signs – tap if present'}</p>
        <div class="chips mt8" id="t-danger">${DANGER[L()].map((x, i) => `<button type="button" class="chip ${s.danger.has(i) ? 'on' : ''}" data-i="${i}" style="${s.danger.has(i) ? 'background:var(--danger-soft);color:var(--danger);border-color:var(--danger)' : ''}">${x}</button>`).join('')}</div>
        <p class="caps muted mt16">${ms ? 'Simptom' : 'Symptoms'}</p>
        <div class="chips mt8" id="t-sym">${SYM[L()].map((x, i) => `<button type="button" class="chip ${s.symptoms.has(SYM.en[i]) ? 'on' : ''}" data-s="${SYM.en[i]}">${x}</button>`).join('')}</div>
        <label class="lbl" for="t-text">${ms ? 'Terangkan dengan perkataan anda (pilihan)' : 'Describe it in your own words (optional)'}</label>
        <div class="composer" style="margin-top:0"><input id="t-text" value="${esc(s.text)}" maxlength="400" placeholder="${ms ? 'Contoh: demam dan sakit kepala sejak semalam' : 'e.g. fever and headache since yesterday'}"><button class="mic" id="t-voice" type="button" aria-label="Speak">${ic('mic')}</button></div>
        <a href="#body" class="list-row mt12">${ic('body', 'teal')}<div class="grow"><p class="s13 w5">${s.area ? (ms ? 'Kawasan: ' : 'Area: ') + esc(s.area) : (ms ? 'Tunjuk tempat sakit pada peta badan' : 'Show where it hurts on the body map')}</p></div>${ic('next')}</a>
        <p class="err" id="t-err" hidden></p>
        ${nav(false, ms ? 'Seterusnya' : 'Continue')}</div>`;
    } else if (s.step === 1) {
      body = `<div class="card"><h2>${ms ? 'Berapa lama dan seberapa teruk?' : 'How long, and how bad?'}</h2>
        <p class="lbl">${ms ? 'Tempoh' : 'Duration'}</p><div class="seg block" id="t-dur">${[['today', ms ? 'Hari ini' : 'Today'], ['2 days', ms ? '1–2 hari' : '1–2 days'], ['1 week', ms ? 'Seminggu' : 'About a week'], ['more than a week', ms ? 'Lebih' : 'Longer']].map(([v, l]) => `<button type="button" data-v="${v}" class="${s.duration === v ? 'on' : ''}">${l}</button>`).join('')}</div>
        <div class="row between mt16"><p class="lbl" style="margin:0">${ms ? 'Tahap sakit' : 'Discomfort'}</p><p class="pain-num" id="t-painv">${s.pain}</p></div>
        <input type="range" id="t-pain" min="0" max="10" value="${s.pain}" aria-label="Pain from 0 to 10"><div class="row between s11 muted2"><span>${ms ? 'Tiada' : 'None'}</span><span>${ms ? 'Paling teruk' : 'Worst'}</span></div>
        <p class="lbl">${ms ? 'Makin teruk?' : 'Getting worse?'}</p><div class="seg" id="t-worse">${[['no', ms ? 'Tidak' : 'No'], ['yes', ms ? 'Ya' : 'Yes'], ['unsure', ms ? 'Tak pasti' : 'Not sure']].map(([v, l]) => `<button type="button" data-v="${v}" class="${s.worse === v ? 'on' : ''}">${l}</button>`).join('')}</div>
        <label class="lbl" for="t-temp">${ms ? 'Suhu badan jika diukur (°C, pilihan)' : 'Temperature if measured (°C, optional)'}</label><input class="field" id="t-temp" type="number" step="0.1" min="34" max="43" value="${esc(s.temp)}" style="max-width:160px">
        <p class="lbl">${ms ? 'Ada mana-mana ini?' : 'Any of these?'}</p>
        <div class="list" id="t-warn">${WARN[L()].map((x, i) => `<label class="choice ${s.warnings.has(i) ? 'on' : ''}"><input type="checkbox" data-i="${i}" ${s.warnings.has(i) ? 'checked' : ''} hidden><span class="box ${s.warnings.has(i) ? 'on' : ''}">${s.warnings.has(i) ? '✓' : ''}</span><span class="s13">${x}</span></label>`).join('')}</div>
        <p class="err" id="t-err" hidden></p>
        ${nav(true, ms ? 'Seterusnya' : 'Continue')}</div>`;
    } else if (s.step === 2) {
      body = `<div class="card"><div class="row between wrap gap8"><h2>${ms ? 'Sejarah perubatan' : 'Relevant medical history'}</h2><span class="pill">${ic('lock', 'tiny')} ${ms ? 'Diisi dari rekod anda' : 'Pre-filled from your records'}</span></div>
        <div class="form-grid mt8"><div class="span2"><label class="lbl" for="t-cond">${ms ? 'Penyakit sedia ada' : 'Existing conditions'}</label><input class="field" id="t-cond" maxlength="160" value="${esc(s.conditions)}" placeholder="${ms ? 'Tiada' : 'None'}"></div>
        <div><label class="lbl" for="t-all">${ms ? 'Alahan' : 'Allergies'}</label><input class="field" id="t-all" maxlength="120" value="${esc(s.allergies)}" placeholder="${ms ? 'Tiada' : 'None'}"></div>
        <div><label class="lbl" for="t-med">${ms ? 'Ubat semasa' : 'Current medicines'}</label><input class="field" id="t-med" maxlength="160" value="${esc(s.medications)}" placeholder="${ms ? 'Tiada' : 'None'}"></div></div>
        <p class="lbl">${ms ? 'Faktor risiko' : 'Risk factors'}</p>
        <div class="list" id="t-risk">${RISKS[L()].map((x, i) => `<label class="choice ${s.risks.has(i) ? 'on' : ''}"><input type="checkbox" data-i="${i}" ${s.risks.has(i) ? 'checked' : ''} hidden><span class="box ${s.risks.has(i) ? 'on' : ''}">${s.risks.has(i) ? '✓' : ''}</span><span class="s13">${x}</span></label>`).join('')}</div>
        ${nav(true, ms ? 'Seterusnya' : 'Continue')}</div>`;
    } else if (s.step === 3) {
      const w = Wearable.summary();
      body = `<div class="card"><h2>${ms ? 'Data wearable' : 'Wearable readings'}</h2>`;
      if (!w) body += `<p class="s13 muted lh mt8">${ms ? 'Tiada peranti disambung. Anda boleh teruskan tanpa data ini.' : 'No device is connected. You can continue without this data.'}</p><a href="#wearable" class="link mt8" style="display:inline-block">${ms ? 'Sambung peranti' : 'Connect a device'}</a>`;
      else {
        const sel = Wearable.METRICS.filter((m) => Wearable.shared(w.share, m.k) && w.readings[m.k] !== undefined);
        body += `<p class="s12 muted mt4">${esc(w.source)} · ${esc(w.device || '')} · ${ms ? 'segerak' : 'synced'} ${Wearable.ago(w.lastSync)}</p>
          <div class="grid3 mt12">${sel.map((m) => { const c = w.compare(w.readings[m.k], w.baseline[m.k]); return `<div class="card soft"><p class="s11 muted">${m.label}</p><p class="s17 w6 num">${m.fmt(w.readings[m.k])} <span class="s11 muted">${m.unit.split(' ')[0]}</span></p><p class="s11 ${c.cls}">${c.txt}</p></div>`; }).join('')}</div>
          <div class="perm-row mt12"><div class="grow"><p class="s13 w5">${ms ? 'Kongsi bacaan ini dengan JAGA AI dan doktor saya' : 'Share these readings with JAGA AI and my doctor'}</p><p class="s12 muted">${ms ? 'Bukan diagnosis. Anda boleh tutup bila-bila masa.' : 'Not a diagnosis. You can turn this off.'}</p></div><label class="switch"><input type="checkbox" id="t-share" ${s.shareWear ? 'checked' : ''}><span></span></label></div>`;
      }
      body += nav(true, ms ? 'Semak sekarang' : 'Check now') + '</div>';
    } else if (s.step === 4) {
      body = `<div class="card processing"><div class="pulse-ring"></div><p class="s15 w6">${ms ? 'Menyemak maklumat anda…' : 'Reviewing your information…'}</p>
        <div class="proc-steps" id="t-proc">${(ms ? ['Menyemak tanda bahaya', 'Menilai sejarah perubatan', 'Membaca data wearable', 'Memilih laluan penjagaan'] : ['Checking for danger signs', 'Considering your medical history', 'Reading wearable data', 'Choosing a care pathway']).map((x) => `<span>○ ${x}</span>`).join('')}</div></div>`;
    } else body = '<div id="t-result"></div>';
    box.innerHTML = stepper() + body;
    bind();
    if (s.step === 5) CareResult.render($('t-result'), s.result, { patient: s.patient, summary: s.summaryText, intake: s.intake, guided: true });
  }

  function emergencyNow(reason) {
    s.result = { reply: (L() === 'ms' ? 'Ini boleh jadi kecemasan. Hubungi 999 atau pergi ke jabatan kecemasan sekarang. Jangan tunggu tempahan atau semakan AI.' : 'This can be an emergency. Call 999 or go to the nearest emergency department now. Do not wait for a booking or an AI check.'), route: 'emergency', risk: 'emergency', final: true, reasons: [reason], source: 'safety rule' };
    s.summaryText = reason; s.step = 5;
    saveSession();
    render();
    if (!window.voiceActive) JagaVoice.say(s.result.reply, L());
  }

  function bind() {
    const ms = L() === 'ms';
    const back = $('t-back'); if (back) back.onclick = () => { s.step--; render(); };
    const err = (m) => { const e = $('t-err'); if (e) { e.textContent = m; e.hidden = false; } };
    if (s.step === 0) {
      $('t-patient').onchange = (e) => { s.patient = e.target.value; s.risks.clear(); loadHistory(); };
      $('t-danger').onclick = (e) => { const b = e.target.closest('.chip'); if (!b) return; const i = Number(b.dataset.i); s.danger.has(i) ? s.danger.delete(i) : s.danger.add(i); if (s.danger.size) { emergencyNow((ms ? 'Tanda bahaya dipilih: ' : 'Danger sign selected: ') + DANGER[L()][i]); } else render(); };
      $('t-sym').onclick = (e) => { const b = e.target.closest('.chip'); if (!b) return; const k = b.dataset.s; s.symptoms.has(k) ? s.symptoms.delete(k) : s.symptoms.add(k); b.classList.toggle('on'); };
      $('t-text').oninput = (e) => { s.text = e.target.value; };
      $('t-voice').onclick = () => JagaVoice.open(true);
      $('t-next').onclick = () => {
        s.text = $('t-text').value.trim();
        if (!s.text && !s.symptoms.size) return err(ms ? 'Pilih sekurang-kurangnya satu simptom atau terangkan.' : 'Choose at least one symptom or describe how you feel.');
        const flag = JagaAI.redFlag(s.text);
        if (flag) return emergencyNow((ms ? 'Tanda bahaya dikesan: ' : 'Danger sign detected: ') + '"' + flag + '"');
        s.step = 1; render();
      };
    } else if (s.step === 1) {
      $('t-dur').onclick = (e) => { const b = e.target.closest('button'); if (b) { s.duration = b.dataset.v; qsa('#t-dur button').forEach((x) => x.classList.toggle('on', x === b)); } };
      $('t-pain').oninput = (e) => { s.pain = Number(e.target.value); $('t-painv').textContent = s.pain; };
      $('t-worse').onclick = (e) => { const b = e.target.closest('button'); if (b) { s.worse = b.dataset.v; qsa('#t-worse button').forEach((x) => x.classList.toggle('on', x === b)); } };
      $('t-warn').onclick = (e) => { const l = e.target.closest('label'); if (!l) return; e.preventDefault(); const i = Number(l.querySelector('input').dataset.i); s.warnings.has(i) ? s.warnings.delete(i) : s.warnings.add(i); s.temp = $('t-temp').value; render(); };
      $('t-next').onclick = () => {
        s.temp = $('t-temp').value;
        const t = Number(s.temp);
        if (s.temp && (t < 34 || t > 43)) return err(ms ? 'Masukkan suhu antara 34 dan 43°C.' : 'Enter a temperature between 34 and 43°C.');
        if (s.warnings.has(3) || s.warnings.has(4)) return emergencyNow((ms ? 'Tanda bahaya: ' : 'Danger sign: ') + WARN[L()][s.warnings.has(3) ? 3 : 4]);
        if (t >= 41) return emergencyNow(ms ? 'Suhu sangat tinggi (41°C atau lebih)' : 'Very high temperature (41°C or more)');
        if (t >= 39) s.warnings.add(0);
        s.step = 2; render();
      };
    } else if (s.step === 2) {
      $('t-risk').onclick = (e) => { const l = e.target.closest('label'); if (!l) return; e.preventDefault(); const i = Number(l.querySelector('input').dataset.i); s.risks.has(i) ? s.risks.delete(i) : s.risks.add(i); s.conditions = $('t-cond').value; s.allergies = $('t-all').value; s.medications = $('t-med').value; render(); };
      $('t-next').onclick = () => { s.conditions = $('t-cond').value.trim(); s.allergies = $('t-all').value.trim(); s.medications = $('t-med').value.trim(); s.step = 3; render(); };
    } else if (s.step === 3) {
      const sh = $('t-share'); if (sh) sh.onchange = (e) => { s.shareWear = e.target.checked; };
      $('t-next').onclick = run;
    }
  }

  async function run() {
    s.step = 4; render();
    const ms = L() === 'ms';
    const tick = (i) => { const el = qsa('#t-proc span')[i]; if (el) { el.className = 'ok'; el.textContent = '✓ ' + el.textContent.slice(2); } };
    const w = s.shareWear ? Wearable.summary() : null;
    let wearableText = '';
    if (w) wearableText = Wearable.METRICS.filter((m) => Wearable.shared(w.share, m.k) && w.readings[m.k] !== undefined).map((m) => `${m.label} ${m.fmt(w.readings[m.k])} ${m.unit} (${w.compare(w.readings[m.k], w.baseline[m.k]).txt.toLowerCase()})`).join('; ');
    const symTxt = [...s.symptoms].join(', ').toLowerCase();
    const text = [s.text, symTxt ? (ms ? 'Simptom: ' : 'Symptoms: ') + symTxt : '', s.area ? (ms ? 'Kawasan: ' : 'Area: ') + s.area : ''].filter(Boolean).join('. ');
    const intake = { text, symptoms: [...s.symptoms], area: s.area, duration: s.duration, pain: s.pain, worse: s.worse, temp: s.temp ? Number(s.temp) : null, warnings: [...s.warnings].map((i) => WARN.en[i] + ' ' + WARN_KEYS[i]), risks: [...s.risks].map((i) => RISK_KEYS[i]), conditions: s.conditions, allergies: s.allergies, medications: s.medications, patient: s.patient, wearableText };
    const t0 = Date.now();
    setTimeout(() => tick(0), 350); setTimeout(() => tick(1), 750); setTimeout(() => tick(2), 1150);
    let r;
    try { r = await JagaAI.assess(intake, L()); } catch (e) { r = null; }
    await new Promise((res) => setTimeout(res, Math.max(0, 1600 - (Date.now() - t0))));
    tick(3);
    if (!r) { $('guided').insertAdjacentHTML('beforeend', '<p class="err">Something went wrong. Please try again.</p>'); s.step = 3; return; }
    // wearable can raise (never lower) the level of care; it is not a diagnosis
    if (w && r.route !== 'emergency') {
      const v = w.readings, b = w.baseline, order = ['selfcare', 'teleconsult', 'clinic', 'hospital'];
      let bump = 0; const why = [];
      if (Wearable.shared(w.share, 'spo2') && v.spo2 !== undefined && v.spo2 < 92) { bump = 3; why.push(ms ? 'Bacaan oksigen rendah dari peranti (bukan diagnosis)' : 'Low blood-oxygen reading from your device (not diagnostic)'); }
      else if (Wearable.shared(w.share, 'spo2') && v.spo2 !== undefined && v.spo2 < 95) { bump = Math.max(bump, 1); why.push(ms ? 'Oksigen di bawah biasa' : 'Blood oxygen below usual'); }
      if (Wearable.shared(w.share, 'hr') && b.hr && v.hr > b.hr.hi + 10) { bump = Math.max(bump, 1); why.push(ms ? 'Kadar jantung rehat lebih tinggi daripada biasa' : 'Resting heart rate higher than your usual range'); }
      if (Wearable.shared(w.share, 'temp') && v.temp !== undefined && v.temp >= 1) { bump = Math.max(bump, 1); why.push(ms ? 'Suhu kulit naik dari biasa' : 'Skin temperature above your usual'); }
      if (bump) { const i = Math.min(order.indexOf(r.route) + bump, 3); if (i > order.indexOf(r.route)) { r.route = order[i]; r.risk = i >= 3 ? 'high' : i === 2 ? 'medium' : r.risk; r.reply = (JagaAI.PATHWAYS[r.route][L()]) + ' – ' + (ms ? 'dinaikkan kerana data wearable.' : 'raised because of your wearable readings.'); } r.reasons = (r.reasons || []).concat(why); }
      else if (wearableText) r.reasons = (r.reasons || []).concat([ms ? 'Bacaan wearable dalam julat biasa anda' : 'Wearable readings within your usual range']);
    }
    s.result = r; s.intake = intake; s.summaryText = text;
    s.step = 5; saveSession(); render();
  }

  function saveSession() {
    const r = s.result, save = JagaAI.estSaving(r.route);
    Store.update((d) => {
      d.triage.sessions.unshift({ id: Store.uid('TR'), date: Store.today(), patient: s.patient, route: r.route, risk: r.risk, summary: (s.summaryText || '').slice(0, 120), messages: [{ role: 'user', content: s.summaryText || '' }, { role: 'assistant', content: r.reply }], reasons: r.reasons || [], lang: L(), guided: true, wearableShared: !!(s.shareWear && Wearable.summary()) });
      d.triage.sessions = d.triage.sessions.slice(0, 30);
      if (save > 0) d.wallet.savings += save;
      Store.log(s.patient, `Care check: ${JagaAI.PATHWAYS[r.route].en}${save ? ' (est. saving ' + rm0(save) + ')' : ''}`);
    });
  }

  App.register('assistant', { render() { if (!s) reset(); if (s.step !== 4) render(); } });
  return { reset, render, setArea(a) { if (!s) reset(); s.area = a; }, start(text) { reset(text); Assistant.mode('guided'); location.hash = '#assistant'; render(); }, state: () => s, SELFCARE };
})();

/* Shared result renderer (guided check + chat) */
const CareResult = (() => {
  function suggestSpec(info) {
    const t = ((info.summary || '') + ' ' + ((info.intake && info.intake.symptoms) || []).join(' ')).toLowerCase();
    const fam = Store.get().family.find((f) => f.name === info.patient);
    if (fam && fam.age < 13) return 'Paediatrics';
    if (/rash|ruam|eczema|itch|gatal|skin|kulit/.test(t)) return 'Dermatology';
    if (/stress|anxious|sad|sleep|tidur|cemas|murung/.test(t)) return 'Mental Health';
    return 'General Practitioner';
  }
  function render(el, r, info) {
    if (!el || !r) return;
    const P = JagaAI.PATHWAYS, l = Assistant.lang(), ms = l === 'ms', chosen = P[r.route];
    const tiles = [['selfcare', 'self', ms ? 'Rawatan kendiri' : 'Self-care'], ['teleconsult', 'video', ms ? 'Doktor dalam talian' : 'Online doctor'], ['clinic', 'clinic', ms ? 'Klinik / hospital' : 'Physical clinic'], ['emergency', 'alert', ms ? 'Kecemasan' : 'Emergency']];
    const onKey = r.route === 'hospital' ? 'clinic' : r.route;
    const risk = { low: ms ? 'Risiko rendah' : 'Low risk', medium: ms ? 'Risiko sederhana' : 'Medium risk', high: ms ? 'Risiko tinggi' : 'High risk', emergency: ms ? 'Kecemasan' : 'Emergency' }[r.risk] || '';
    let h = `<div class="card route-card ${r.risk}">
      <div class="row between wrap gap8"><p class="caps muted">${ms ? 'Cadangan laluan penjagaan' : 'Recommended care pathway'} · ${info.patient ? esc(info.patient) : ''}</p><span class="tag ${r.risk}">${risk}</span></div>
      <p class="s22 w6 mt8">${chosen[l]}</p><p class="s14 muted lh mt8">${esc(r.reply)}</p>
      <div class="pathway mt16">${tiles.map(([k, i, n]) => `<div class="path-step ${k === onKey ? 'on' : ''}"><span class="dotc">${ic(i)}</span><span>${n}</span></div>`).join('')}</div>
      <p class="s13 w6 mt16">${ms ? 'Kenapa cadangan ini' : 'Why this recommendation'}</p><ul class="reasons">${(r.reasons || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      <p class="s11 muted2 mt8">${ms ? 'Panduan awal sahaja, bukan diagnosis. Doktor membuat keputusan klinikal.' : 'Preliminary guidance only, not a diagnosis. Doctors make clinical decisions.'} · ${esc(r.source || '')}</p>`;
    if (r.route === 'emergency') {
      h += `<a href="tel:999" class="danger-solid big mt16">${ms ? 'Hubungi 999 sekarang' : 'Call 999 now'}</a><a href="#emergency" class="ghost-btn full mt8">${ms ? 'Panduan kecemasan & profil perubatan' : 'Emergency guidance & medical summary'}</a>`;
    } else {
      if (r.route === 'selfcare') h += `<div class="card flat mt16"><p class="s13 w6 mb8">${ms ? 'Panduan rawatan kendiri' : 'Self-care guidance'}</p><ul class="steps-list s13 lh muted">${Triage.SELFCARE[l].map((x) => `<li>${x}</li>`).join('')}</ul></div>`;
      const rows = [
        { k: 'walkin', name: ms ? 'Terus ke hospital swasta' : 'Private hospital walk-in', cost: JagaAI.PRIVATE_WALKIN, icon: 'hospital' },
        { k: 'clinic', name: ms ? 'Klinik panel' : 'Panel clinic', cost: P.clinic.cost, icon: 'clinic' },
        { k: 'teleconsult', name: ms ? 'Konsultasi dalam talian' : 'Online consultation', cost: P.teleconsult.cost, icon: 'video' },
        { k: 'selfcare', name: ms ? 'Rawatan kendiri' : 'Self-care guidance', cost: P.selfcare.cost, icon: 'self' }
      ];
      if (r.route === 'hospital') rows.splice(1, 0, { k: 'hospital', name: ms ? 'Hospital dengan rujukan JAGA' : 'Hospital with JAGA referral', cost: P.hospital.cost, icon: 'hospital' });
      h += `<p class="s13 w6 mt16">${ms ? 'Anggaran kos' : 'Estimated cost'}</p><div class="cost-table">${rows.map((x) => { const mid = (x.cost[0] + x.cost[1]) / 2; return `<div class="cost-row ${x.k === r.route ? 'on' : ''}"><span class="mini-ic">${ic(x.icon)}</span><span class="s12 grow">${x.name}</span><div class="cost-bar"><i style="width:${Math.max(3, Math.min(100, (mid / 600) * 100))}%"></i></div><span class="s12 w5 cost-val">${x.cost[1] === 0 ? 'RM0' : `RM${x.cost[0]}–${x.cost[1].toLocaleString()}`}</span></div>`; }).join('')}</div><p class="s11 muted2 mt6">${ms ? 'Harga ilustrasi untuk prototaip sahaja.' : 'Illustrative prices for the prototype, not real provider quotes.'}</p>`;
      const sv = JagaAI.estSaving(r.route);
      if (sv > 0) h += `<div class="saving mt12">${ic('shield')}<span class="s13">${ms ? 'Anggaran jimat berbanding terus ke hospital swasta' : 'Estimated saving vs private walk-in'}: <b>${rm0(sv)}</b></span></div>`;
      const act = r.route === 'teleconsult' ? [`<button class="primary-btn" data-act="book">${ic('video')}${ms ? 'Tempah doktor dalam talian' : 'Book an online doctor'}</button>`]
        : r.route === 'selfcare' ? [`<button class="ghost-btn" data-act="book">${ms ? 'Tetap mahu jumpa doktor' : 'Talk to a doctor anyway'}</button>`]
        : [`<a class="primary-btn" href="#membership" data-act="panel">${ic('clinic')}${ms ? 'Cari klinik / hospital panel' : 'Find a panel clinic or hospital'}</a>`, `<button class="ghost-btn" data-act="ref">${ic('file')}${ms ? 'Surat rujukan' : 'Referral letter'}</button>`, `<button class="ghost-btn" data-act="book">${ms ? 'Bincang dengan doktor dahulu' : 'Talk to a doctor first'}</button>`];
      h += `<div class="row gap8 wrap mt16">${act.join('')}<button class="ghost-btn" data-act="new">${ms ? 'Semakan baru' : 'New check'}</button></div>`;
    }
    h += '</div>';
    el.innerHTML = h;
    qsa('[data-act]', el).forEach((b) => { b.addEventListener('click', (e) => {
      const a = b.dataset.act;
      if (a === 'book') { e.preventDefault(); Tele.quickBook({ spec: suggestSpec(info), reason: (info.summary || '').slice(0, 280), patient: info.patient }); }
      if (a === 'ref') referral(r, info);
      if (a === 'panel') Membership.tab('providers');
      if (a === 'new') { Triage.reset(); location.hash = '#assistant'; Triage.render(); }
    }); });
  }
  function referral(r, info) {
    const d = Store.get(), code = 'REF-' + Math.random().toString(36).slice(2, 7).toUpperCase();
    const txt = `JAGA CARE NAVIGATION REFERRAL ${code}\nPatient: ${info.patient}\nMember ID: ${d.user.memberId}\nDate: ${Store.today()}\nSummary: ${info.summary}\nRecommended: ${JagaAI.PATHWAYS[r.route].en}\nReasons: ${(r.reasons || []).join('; ')}\n\nPreliminary guidance only, not a diagnosis. The treating clinician decides care.\nWith this referral the hospital co-pay is 0% (demo benefit). Simulated document – INS510 prototype.`;
    openModal('Referral letter (demo)', `<div class="letter"><p class="caps muted">JAGA · care navigation referral</p><p class="s17 w6 mt4 big-code">${code}</p><pre class="s12 lh mt12" style="white-space:pre-wrap;font-family:inherit">${esc(txt)}</pre></div><div class="row gap8 mt16"><button class="ghost-btn grow" id="ref-dl">${ic('download')}Download</button><button class="primary-btn grow" data-close>Done</button></div>`, (b) => { b.querySelector('#ref-dl').onclick = () => downloadFile(code + '.txt', txt); });
    Store.update(() => Store.log(info.patient, 'Got a care-navigation referral (' + JagaAI.PATHWAYS[r.route].en + ')'));
  }
  return { render };
})();
