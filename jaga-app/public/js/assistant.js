/* AI Assistant: symptom intake, chat, follow-ups, smart routing, cost comparison, history */
const Assistant = (() => {
  const SYMPTOMS = {
    en: ['Fever', 'Headache', 'Cough', 'Sore throat', 'Runny nose', 'Stomach pain', 'Diarrhoea', 'Vomiting', 'Rash', 'Body aches', 'Dizziness', 'Tired'],
    ms: ['Demam', 'Sakit kepala', 'Batuk', 'Sakit tekak', 'Selsema', 'Sakit perut', 'Cirit-birit', 'Muntah', 'Ruam', 'Sakit badan', 'Pening', 'Penat']
  };
  const PAIN = { en: ['No pain', 'Very mild', 'Mild', 'Mild', 'Moderate', 'Moderate', 'Quite bad', 'Bad', 'Very bad', 'Severe', 'Worst ever'], ms: ['Tiada sakit', 'Sangat ringan', 'Ringan', 'Ringan', 'Sederhana', 'Sederhana', 'Agak teruk', 'Teruk', 'Sangat teruk', 'Amat teruk', 'Paling teruk'] };
  const UI = {
    en: { hello: 'Hi! Tell me what you feel, or tap the mic and speak. I will ask a few questions and suggest the safest, most suitable next step.', thinking: 'Thinking…', ready: 'Ready', placeholder: 'Describe your symptoms…', why: 'Why this recommendation', cost: 'Estimated cost comparison', illus: 'Illustrative prices for this prototype only. Not real provider quotes.', save: 'Estimated saving vs private hospital walk-in', act: { selfcare: 'See self-care tips', teleconsult: 'Book online doctor', clinic: 'Find panel clinic', hospital: 'Get hospital referral', emergency: 'Open emergency guidance' }, risk: { low: 'Low risk', medium: 'Medium risk', high: 'High risk', emergency: 'Emergency' } },
    ms: { hello: 'Hai! Beritahu apa yang anda rasa, atau tekan mic dan bercakap. Saya akan tanya beberapa soalan dan cadangkan langkah seterusnya yang paling selamat dan sesuai.', thinking: 'Sedang berfikir…', ready: 'Sedia', placeholder: 'Terangkan simptom anda…', why: 'Kenapa cadangan ini', cost: 'Perbandingan anggaran kos', illus: 'Harga ilustrasi untuk prototaip ini sahaja. Bukan sebut harga sebenar.', save: 'Anggaran jimat berbanding terus ke hospital swasta', act: { selfcare: 'Lihat tip rawatan kendiri', teleconsult: 'Tempah doktor dalam talian', clinic: 'Cari klinik panel', hospital: 'Dapatkan rujukan hospital', emergency: 'Buka panduan kecemasan' }, risk: { low: 'Risiko rendah', medium: 'Risiko sederhana', high: 'Risiko tinggi', emergency: 'Kecemasan' } }
  };
  const SELFCARE_UNUSED = {
    en: ['Rest and drink plenty of water (8+ glasses).', 'Use simple pharmacy products such as paracetamol as the label says.', 'Check your temperature twice a day.', 'Get help if you have trouble breathing, a rash, cannot drink, or feel worse.'],
    ms: ['Rehat dan minum banyak air (8+ gelas).', 'Guna ubat farmasi mudah seperti paracetamol mengikut label.', 'Semak suhu badan dua kali sehari.', 'Dapatkan bantuan jika sukar bernafas, ada ruam, tidak boleh minum, atau makin teruk.']
  };

  const st = { lang: 'en', symptoms: new Set(), pain: 4, duration: '2 days', area: '', patient: '', messages: [], result: null, sessionId: null, busy: false };

  const L = () => UI[st.lang];

  function setLang(l) {
    st.lang = l;
    qsa('#lang-seg button').forEach((b) => b.classList.toggle('on', b.dataset.l === l));
    $('msg').placeholder = L().placeholder;
    if (!st.messages.length) resetChat();
    if (st.result && st.result.final) renderRoute(st.result);
    if (typeof Triage !== 'undefined' && Triage.state() && Triage.state().step !== 4) Triage.render();
    Store.update((d) => { d.user.lang = l; });
  }
  function bubble(role, text, speakable) {
    const d = document.createElement('div');
    d.className = 'msg ' + role;
    d.textContent = text;
    if (speakable && 'speechSynthesis' in window) {
      const b = document.createElement('button');
      b.className = 'speak'; b.type = 'button'; b.innerHTML = '▶ ' + (st.lang === 'ms' ? 'Dengar' : 'Read aloud');
      b.onclick = () => JagaVoice.say(text, st.lang);
      d.appendChild(document.createElement('br')); d.appendChild(b);
    }
    $('chat').appendChild(d);
    $('chat').scrollTop = $('chat').scrollHeight;
    return d;
  }
  function resetChat() {
    st.messages = []; st.result = null; st.sessionId = null;
    $('chat').innerHTML = '';
    bubble('ai', L().hello);
    $('route-panel').innerHTML = '';
    $('chat-sub').textContent = L().ready;
  }

  function context() { const t = typeof Triage !== 'undefined' && Triage.state(); st.patient = (t && t.patient) || (Store.get().family[0] || {}).name || ''; return { symptoms: [], pain: 4, duration: '', area: st.area, patient: st.patient }; }

  async function send(override) {
    if (st.busy) return null;
    let text = (typeof override === 'string' ? override : $('msg').value).trim();
        if (!text) { $('msg').focus(); return null; }
    if (st.result && st.result.final) { st.messages = []; st.result = null; st.sessionId = null; $('route-panel').innerHTML = ''; }
    $('msg').value = '';
    bubble('user', text);
    st.messages.push({ role: 'user', content: text });
    const typing = document.createElement('div');
    typing.className = 'msg ai typing'; typing.innerHTML = '<span></span><span></span><span></span>';
    $('chat').appendChild(typing); $('chat').scrollTop = $('chat').scrollHeight;
    $('chat-sub').textContent = L().thinking; st.busy = true;
    let r;
    try { r = await JagaAI.triage(st.messages, context(), st.lang); }
    catch (e) { r = { reply: 'Something went wrong. Please try again.', followUp: '', final: false, reasons: [] }; }
    await new Promise((res) => setTimeout(res, 450));
    typing.remove(); st.busy = false;
    const full = r.followUp ? r.reply + ' ' + r.followUp : r.reply;
    bubble('ai', full, true);
    st.messages.push({ role: 'assistant', content: full });
    $('chat-sub').textContent = (r.source || 'AI') + ' · ' + (r.final ? (L().risk[r.risk] || '') : (st.lang === 'ms' ? 'menunggu jawapan' : 'waiting for your answer'));
    st.result = r;
    if (r.final) { renderRoute(r); saveSession(r); if (r.route === 'emergency' && !window.voiceActive) JagaVoice.say(r.reply, st.lang); }
    return r;
  }

  function renderRoute(r) {
    CareResult.render($('route-panel'), r, { patient: st.patient, summary: st.messages.filter((m) => m.role === 'user').map((m) => m.content).join(' / ').slice(0, 280) });
    if (window.innerWidth < 900) $('route-panel').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function saveSession(r) {
    const save = JagaAI.estSaving(r.route);
    Store.update((d) => {
      d.triage.sessions.unshift({ id: Store.uid('TR'), date: Store.today(), patient: st.patient, route: r.route, risk: r.risk, summary: st.messages.find((m) => m.role === 'user').content.slice(0, 90), messages: st.messages.slice(), reasons: r.reasons || [], lang: st.lang });
      d.triage.sessions = d.triage.sessions.slice(0, 30);
      if (save > 0) d.wallet.savings += save;
      Store.log(st.patient, `AI check: ${JagaAI.PATHWAYS[r.route].en}${save ? ' (est. saving ' + rm0(save) + ')' : ''}`);
    });
  }

  function openHistory() {
    const s = Store.get().triage.sessions;
    openModal('Symptom check history', s.length ? `<div class="list">${s.map((x, i) => `<button type="button" class="list-row selectable" data-i="${i}"><span class="gicon ${x.route === 'emergency' || x.route === 'hospital' ? 'g2' : 'g3'} sm">${ic(JagaAI.PATHWAYS[x.route].icon)}</span><div class="grow"><p class="s13 w5">${esc(x.summary)}</p><p class="s11 muted">${fmtDate(x.date)} · ${esc(x.patient)} · ${JagaAI.PATHWAYS[x.route].en}</p></div><span class="tag ${x.risk}">${UI.en.risk[x.risk] || ''}</span></button>`).join('')}</div>` : '<p class="s13 muted">No checks yet. Your completed AI checks will appear here.</p>', (b) => {
      qsa('[data-i]', b).forEach((el) => { el.onclick = () => {
        const x = s[Number(el.dataset.i)];
        b.innerHTML = `<button class="ghost-btn sm" id="hist-back">${ic('back')}Back</button><p class="s12 muted mt12">${fmtDate(x.date)} · ${esc(x.patient)}</p><div class="chat mt8 hist-chat">${x.messages.map((m) => `<div class="msg ${m.role === 'user' ? 'user' : 'ai'}">${esc(m.content)}</div>`).join('')}</div><p class="s13 w5 mt12">Result: ${JagaAI.PATHWAYS[x.route].en}</p><ul class="reasons">${x.reasons.map((y) => `<li>${esc(y)}</li>`).join('')}</ul>`;
        b.querySelector('#hist-back').onclick = openHistory;
      }; });
    }, { wide: true });
  }

  function mode(m) {
    qsa('#care-mode button').forEach((b) => b.classList.toggle('on', b.dataset.m === m));
    $('guided').hidden = m !== 'guided'; $('chatmode').hidden = m !== 'chat';
  }
  function init() {
    $('lang-seg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setLang(b.dataset.l); });
    $('care-mode').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) mode(b.dataset.m); });
    $('send').onclick = () => send();
    $('msg').addEventListener('keydown', (e) => { if (e.key === 'Enter') send(); });
    $('mic').onclick = () => JagaVoice.open(true);
    $('open-voice').onclick = () => JagaVoice.open(false);
    $('new-chat').onclick = resetChat;
    $('open-history').onclick = openHistory;
    st.lang = Store.get().user.lang || 'en';
    qsa('#lang-seg button').forEach((b) => b.classList.toggle('on', b.dataset.l === st.lang));
    $('msg').placeholder = L().placeholder;
    resetChat();
  }

  init();
  return { send(t) { mode('chat'); return send(t); }, mode, setArea(a) { st.area = a; $('area-text').textContent = a; $('area-line').hidden = !a; if (typeof Triage !== 'undefined') Triage.setArea(a); }, lang: () => st.lang, setLang };
})();
