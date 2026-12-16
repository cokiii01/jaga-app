/* JAGA Voice: calm orb + speech-to-text + spoken replies, English and Bahasa Melayu */
const JagaVoice = (() => {
  const el = $('voice');
  let level = 0, rec = null, listening = false, orbStarted = false;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const TXT = {
    en: { start: 'Tap the mic to start', listen: 'Listening…', think: 'Thinking…', speak: 'JAGA is speaking…', again: 'Tap the mic to answer', hint: 'Say something like:<br><span class="ink">"I have had a fever and headache for two days."</span>', none: 'I did not hear anything. Tap the mic and try again.', blocked: 'Microphone is blocked. Allow mic access in your browser, then try again.', nosr: 'Voice input is not supported here. Please use <span class="ink">Chrome</span> or <span class="ink">Edge</span>.', see: 'See recommendation', sos: 'Open emergency guidance' },
    ms: { start: 'Tekan mic untuk mula', listen: 'Sedang mendengar…', think: 'Sedang berfikir…', speak: 'JAGA sedang bercakap…', again: 'Tekan mic untuk menjawab', hint: 'Cuba sebut:<br><span class="ink">"Saya demam dan sakit kepala sejak dua hari."</span>', none: 'Saya tidak dengar apa-apa. Tekan mic dan cuba lagi.', blocked: 'Mikrofon disekat. Benarkan akses mic dalam browser, kemudian cuba lagi.', nosr: 'Input suara tidak disokong di sini. Sila guna <span class="ink">Chrome</span> atau <span class="ink">Edge</span>.', see: 'Lihat cadangan', sos: 'Buka panduan kecemasan' }
  };
  const lang = () => Assistant.lang();
  const T = () => TXT[lang()];
  const setState = (s) => { $('voice-state').textContent = s; };
  const show = (h) => { $('voice-text').innerHTML = h; };

  /* calm CSS orb (no 3D): the orb scales gently with the voice level */
  function startOrb() {
    if (orbStarted) return; orbStarted = true;
    const orb = el.querySelector('.calm-orb'); let s = 1;
    (function loop() {
      requestAnimationFrame(loop);
      if (el.hidden || !orb) return;
      s += (1 + level * 0.08 - s) * 0.12;
      orb.style.transform = 'scale(' + s.toFixed(3) + ')';
    })();
  }

  function say(text, l) {
    if (!('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const code = (l || lang()) === 'ms' ? 'ms-MY' : 'en-US';
    u.lang = code;
    const v = speechSynthesis.getVoices().find((x) => x.lang && x.lang.toLowerCase().startsWith(code.slice(0, 2)));
    if (v) u.voice = v;
    u.onstart = () => { level = 0.6; if (!el.hidden) setState(T().speak); };
    u.onend = () => { level = 0; if (!el.hidden) setState(T().again); };
    speechSynthesis.speak(u);
  }

  function listen() {
    if (!SR) { show('<p class="muted">' + T().nosr + '</p>'); return; }
    if (listening) { rec.stop(); return; }
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    rec = new SR(); rec.lang = lang() === 'ms' ? 'ms-MY' : 'en-MY'; rec.interimResults = true; rec.continuous = false;
    let finalText = '';
    rec.onstart = () => { listening = true; level = 1; el.classList.add('listening'); setState(T().listen); show('<p class="muted">' + T().listen + '</p>'); $('voice-result').hidden = true; };
    rec.onresult = (e) => { let t = ''; for (const r of e.results) t += r[0].transcript; finalText = t; show('<p class="ink">' + esc(t) + '</p>'); };
    rec.onerror = (e) => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') show('<p class="muted">' + T().blocked + '</p>'); if (e.error === 'no-speech') show('<p class="muted">' + T().none + '</p>'); };
    rec.onend = async () => {
      listening = false; level = 0; el.classList.remove('listening');
      if (!finalText.trim()) { setState(T().start); return; }
      setState(T().think); level = 0.3;
      const r = await Assistant.send(finalText);
      level = 0;
      if (!r) return;
      const reply = r.followUp ? r.reply + ' ' + r.followUp : r.reply;
      show('<p class="muted">' + esc(finalText) + '</p><p class="ai">' + esc(reply) + '</p>');
      if (r.final) {
        $('voice-result').hidden = false;
        $('voice-result').href = r.route === 'emergency' ? '#emergency' : '#assistant';
        $('voice-result').textContent = r.route === 'emergency' ? T().sos : T().see;
      }
      say(reply);
    };
    rec.start();
  }

  function open(auto) {
    el.hidden = false; window.voiceActive = true; document.body.classList.add('noscroll');
    $('voice-lang').textContent = lang() === 'ms' ? 'BM' : 'EN';
    setState(T().start); show('<p class="muted">' + T().hint + '</p>'); $('voice-result').hidden = true;
    startOrb();
    if (auto) setTimeout(listen, 300);
  }
  function close() {
    if (rec && listening) rec.stop();
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    el.hidden = true; window.voiceActive = false; level = 0; document.body.classList.remove('noscroll');
  }
  $('voice-mic').onclick = listen;
  $('voice-close').onclick = close;
  $('voice-result').addEventListener('click', close);
  $('voice-lang').onclick = () => { Assistant.setLang(lang() === 'en' ? 'ms' : 'en'); $('voice-lang').textContent = lang() === 'ms' ? 'BM' : 'EN'; setState(T().start); show('<p class="muted">' + T().hint + '</p>'); };
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !el.hidden) close(); });
  if ('speechSynthesis' in window) speechSynthesis.getVoices();
  return { open, close, say };
})();
