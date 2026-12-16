/* JAGA AI engines.
   offline : built-in rule-based triage in the browser (free, no internet)
   online  : Claude or Gemini through the JAGA server (/api/ai). API keys stay on the server (.env).
   Safety red flags are checked first, before any engine, and always win. */
const JagaAI = (() => {
  const SETTINGS_KEY = 'jaga-ai-settings';
  const DEF = { engine: 'auto' };
  function load() { try { return Object.assign({}, DEF, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')); } catch (e) { return Object.assign({}, DEF); } }
  function save(s) { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch (e) {} }

  /* ---------------- pathways + illustrative costs ---------------- */
  const PATHWAYS = {
    selfcare:    { order: 1, icon: 'self',     en: 'Self-care guidance',           ms: 'Panduan rawatan kendiri',        cost: [0, 20],    note: { en: 'Pharmacy items, paid from Health Wallet', ms: 'Ubat farmasi, dibayar dari Dompet Kesihatan' } },
    teleconsult: { order: 2, icon: 'video',    en: 'Online doctor consultation',   ms: 'Konsultasi doktor dalam talian',  cost: [0, 0],     note: { en: 'Covered by JAGA (usually RM25–50)', ms: 'Ditanggung JAGA (biasanya RM25–50)' } },
    clinic:      { order: 3, icon: 'clinic',   en: 'Physical clinic visit',        ms: 'Lawatan ke klinik',         cost: [40, 90],   note: { en: 'Paid from Health Wallet', ms: 'Dibayar dari Dompet Kesihatan' } },
    hospital:    { order: 4, icon: 'hospital', en: 'Physical care today (hospital referral)', ms: 'Rawatan bersemuka hari ini (rujukan hospital)',             cost: [300, 3000], note: { en: 'Tabarru\' fund pays, co-pay 0% with referral', ms: 'Dana Tabarru\' bayar, co-pay 0% dengan rujukan' } },
    emergency:   { order: 5, icon: 'alert',    en: 'Emergency care (999)',         ms: 'Rawatan kecemasan (999)',    cost: null,       note: { en: 'Cost is never a reason to delay emergency care', ms: 'Kos tidak sepatutnya melambatkan rawatan kecemasan' } }
  };
  const PRIVATE_WALKIN = [250, 600]; // illustrative private hospital walk-in (outpatient) without triage
  function estSaving(route) {
    if (!['selfcare', 'teleconsult', 'clinic'].includes(route)) return 0;
    const p = PATHWAYS[route].cost;
    return Math.round((PRIVATE_WALKIN[0] + PRIVATE_WALKIN[1]) / 2 - (p[0] + p[1]) / 2);
  }

  /* ---------------- safety ---------------- */
  const RED_FLAGS = [
    'chest pain', 'sakit dada', 'dada sakit', 'dada sesak', "can't breathe", 'cannot breathe', 'hard to breathe', 'shortness of breath', 'sesak nafas', 'susah nafas', 'tak boleh bernafas',
    'unconscious', 'pengsan', 'fainted', 'not waking', 'tak sedar', 'seizure', 'fits', 'sawan', 'stroke', 'face drooping', 'slurred speech', 'mulut herot', 'lumpuh', 'cakap pelat tiba-tiba',
    'heavy bleeding', 'bleeding a lot', 'pendarahan teruk', 'darah banyak', 'vomiting blood', 'muntah darah', 'blood in stool', 'berak darah',
    'suicide', 'bunuh diri', 'kill myself', 'self harm', 'self-harm', 'cederakan diri', 'severe allergic', 'lips swelling', 'bibir bengkak', 'throat closing', 'tekak tertutup',
    'stiff neck', 'leher keras', 'baby not breathing', 'bayi tak bernafas', 'pregnant and bleeding', 'mengandung berdarah', 'severe burn', 'melecur teruk', 'poison', 'keracunan', 'overdose', 'terlebih makan ubat'
  ];
  function redFlag(text) { const t = (text || '').toLowerCase(); return RED_FLAGS.find((f) => t.includes(f)) || null; }

  /* ---------------- offline engine ---------------- */
  const has = (t, words) => words.some((w) => t.includes(w));
  const W = {
    fever: ['fever', 'demam', 'panas badan'],
    highFever: ['39', '40', '41', 'very high fever', 'demam tinggi', 'panas sangat'],
    mild: ['runny nose', 'selsema', 'sneez', 'bersin', 'mild cough', 'batuk sikit', 'tired', 'penat', 'hidung', 'flu', 'sore throat', 'sakit tekak'],
    stomach: ['stomach', 'perut', 'gastric', 'gastrik', 'diarrh', 'cirit', 'nausea', 'loya', 'muntah', 'vomit'],
    dehydrate: ['cannot drink', "can't drink", 'tak boleh minum', 'very weak', 'lemah sangat', 'no urine', 'tak kencing', 'dizzy when standing', 'pening bila bangun'],
    rash: ['rash', 'ruam', 'red spots', 'bintik merah', 'bleeding gums', 'gusi berdarah'],
    injury: ['sprain', 'terseliuh', 'fall', 'jatuh', 'cut', 'luka', 'swollen', 'bengkak', 'broken', 'patah'],
    risky: ['pregnant', 'mengandung', 'diabetes', 'kencing manis', 'heart', 'jantung', 'baby', 'bayi', 'elderly', 'warga emas', 'over 65', 'cancer', 'kanser', 'kidney', 'buah pinggang', 'asthma', 'asma'],
    yes: ['yes', 'ya', 'ye', 'betul', 'ada', 'yup', 'yeah', 'sometimes', 'kadang'],
    no: ['no', 'tak', 'tidak', 'takde', 'tiada', 'nope', 'not', 'bukan', 'none']
  };
  const T = {
    en: {
      ask1: 'Thanks. One quick question so I can guide you better.',
      ask2: 'Got it. One more question.',
      qFever: 'Is your temperature 39°C or higher, or do you see red spots, a rash or bleeding gums?',
      qStomach: 'Can you still drink water and keep it down? Any blood in vomit or stool?',
      qInjury: 'Can you move it and put weight on it? Is it very swollen or bent?',
      qGeneral: 'Is the pain getting worse, or does it stop you from doing normal daily things?',
      qRisk: 'Do you have a long-term illness (like diabetes, heart or kidney disease, asthma), are you pregnant, or is this for a baby or someone over 65?',
      selfcare: 'This sounds mild and may get better with home care. Rest, drink plenty of water and use simple pharmacy products. If it is not better in 2–3 days, or you feel worse, check again or book an online doctor.',
      teleconsult: 'A free online doctor consultation is the best first step. The doctor can advise you, give an e-MC if needed, and refer you if something needs a closer look.',
      clinic: 'This may need a physical check. Please visit a panel clinic today or tomorrow. The cost is paid from your Health Wallet.',
      hospital: 'This needs a doctor to see you in person today. We suggest going to hospital with a JAGA referral. Your co-pay stays 0% because you checked with JAGA first.',
      emergency: 'Some of what you said can be a danger sign. Please call 999 or go to the nearest emergency department now. Do not wait and do not worry about cost.'
    },
    ms: {
      ask1: 'Terima kasih. Satu soalan ringkas supaya saya boleh bantu dengan lebih baik.',
      ask2: 'Baik. Satu soalan lagi.',
      qFever: 'Adakah suhu badan anda 39°C atau lebih, atau ada bintik merah, ruam atau gusi berdarah?',
      qStomach: 'Adakah anda masih boleh minum air tanpa muntah? Ada darah dalam muntah atau najis?',
      qInjury: 'Boleh gerakkan dan tampung berat badan? Adakah ia sangat bengkak atau bengkok?',
      qGeneral: 'Adakah sakit itu makin teruk, atau menghalang aktiviti harian anda?',
      qRisk: 'Adakah anda ada penyakit kronik (kencing manis, jantung, buah pinggang, asma), sedang mengandung, atau ini untuk bayi atau warga emas lebih 65 tahun?',
      selfcare: 'Ini kedengaran ringan dan mungkin pulih dengan rawatan di rumah. Rehat, minum banyak air dan guna ubat farmasi yang mudah. Jika tidak baik dalam 2–3 hari atau makin teruk, semak semula atau tempah doktor dalam talian.',
      teleconsult: 'Konsultasi doktor dalam talian secara percuma ialah langkah pertama terbaik. Doktor boleh memberi nasihat, e-MC jika perlu, dan merujuk anda jika perlu pemeriksaan lanjut.',
      clinic: 'Ini mungkin perlu pemeriksaan fizikal. Sila ke klinik panel hari ini atau esok. Kos dibayar dari Dompet Kesihatan anda.',
      hospital: 'Ini perlu doktor periksa anda secara bersemuka hari ini. Kami cadangkan ke hospital dengan rujukan JAGA. Co-pay anda kekal 0% kerana anda semak dengan JAGA dahulu.',
      emergency: 'Sebahagian yang anda sebut boleh jadi tanda bahaya. Sila hubungi 999 atau pergi ke jabatan kecemasan terdekat sekarang. Jangan tunggu dan jangan risau tentang kos.'
    }
  };
  const R = {
    en: { pain8: 'Very strong pain (8+/10)', pain6: 'Quite strong pain (6–7/10)', long: 'Symptoms for a week or more', high: 'High fever', dehyd: 'Possible dehydration', rash: 'Fever with rash or bleeding (dengue check needed)', injury: 'Injury that needs a physical check', risky: 'Higher-risk group', worse: 'Pain is getting worse or stops daily activities', followRisk: 'Answer to follow-up raised the risk', mild: 'Mild, short-term symptoms', ok: 'No danger signs reported' },
    ms: { pain8: 'Sakit sangat kuat (8+/10)', pain6: 'Sakit agak kuat (6–7/10)', long: 'Simptom seminggu atau lebih', high: 'Demam tinggi', dehyd: 'Kemungkinan dehidrasi', rash: 'Demam dengan ruam atau pendarahan (perlu semak denggi)', injury: 'Kecederaan perlu diperiksa', risky: 'Kumpulan berisiko tinggi', worse: 'Sakit makin teruk atau ganggu aktiviti harian', followRisk: 'Jawapan susulan menaikkan risiko', mild: 'Simptom ringan dan baru', ok: 'Tiada tanda bahaya dilaporkan' }
  };

  function offline(messages, ctx, lang) {
    const L = T[lang] || T.en, RS = R[lang] || R.en;
    const users = messages.filter((m) => m.role === 'user').map((m) => m.content.toLowerCase());
    const all = [users.join(' '), (ctx.symptoms || []).join(' ').toLowerCase(), (ctx.area || '').toLowerCase()].join(' ');
    const turn = users.length;
    const pain = Number(ctx.pain || 0);
    const long = ['1 week', 'more than a week'].includes(ctx.duration);
    const short = ['today', '2 days'].includes(ctx.duration);

    let score = 0; const reasons = [];
    if (pain >= 8) { score += 4; reasons.push(RS.pain8); } else if (pain >= 6) { score += 2; reasons.push(RS.pain6); }
    if (long) { score += 2; reasons.push(RS.long); }
    if (has(all, W.highFever)) { score += 2; reasons.push(RS.high); }
    if (has(all, W.dehydrate)) { score += 3; reasons.push(RS.dehyd); }
    if (has(all, W.rash) && has(all, W.fever)) { score += 3; reasons.push(RS.rash); }
    if (has(all, W.injury) && pain >= 5) { score += 2; reasons.push(RS.injury); }
    if (has(all, W.risky)) { score += 2; reasons.push(RS.risky); }

    // answers to follow-ups
    const ans = users.slice(1);
    ans.forEach((a) => {
      const yes = has(' ' + a + ' ', W.yes.map((w) => ' ' + w + ' ')) || has(a, W.highFever) || has(a, W.rash) || has(a, W.risky) || has(a, ["can't", 'cannot', 'tak boleh', 'tidak boleh', 'worse', 'teruk']);
      if (yes) { score += 2; if (!reasons.includes(RS.followRisk)) reasons.push(RS.followRisk); }
    });

    // follow-up questions (max 2)
    if (turn === 1 && score < 4) {
      let q = L.qGeneral;
      if (has(all, W.fever)) q = L.qFever; else if (has(all, W.stomach)) q = L.qStomach; else if (has(all, W.injury)) q = L.qInjury;
      return { reply: L.ask1, followUp: q, risk: 'pending', route: null, reasons, final: false };
    }
    if (turn === 2 && score < 4) return { reply: L.ask2, followUp: L.qRisk, risk: 'pending', route: null, reasons, final: false };

    let route, risk;
    if (score >= 6) { route = 'hospital'; risk = 'high'; }
    else if (score >= 3) { route = 'clinic'; risk = 'medium'; }
    else if (score === 0 && pain <= 3 && short && has(all, W.mild)) { route = 'selfcare'; risk = 'low'; }
    else { route = 'teleconsult'; risk = 'low'; }
    if (!reasons.length) reasons.push(RS.ok, RS.mild);
    return { reply: L[route], followUp: '', risk, route, reasons, final: true };
  }

  /* ---------------- online engines ---------------- */
  function system(lang) {
    return `You are the triage assistant inside JAGA, a prototype family takaful (Islamic insurance) health app in Malaysia.
You are NOT a doctor and you never diagnose. Guide the user to the right level of care so people avoid unnecessary private hospital visits, but NEVER let cost-saving discourage someone who needs care.
Routes: "selfcare" (very mild, home care), "teleconsult" (free online doctor), "clinic" (panel GP, physical check), "hospital" (hospital referral soon, co-pay 0% after triage), "emergency" (danger signs, call 999).
Rules: choose "emergency" for any danger sign. When unsure, choose the safer (higher) level. Ask up to TWO short follow-up questions (one at a time) before a final route; while still asking, set "final": false and "route": null. Simple language, under 70 words, say "may be" instead of naming a disease, no medicine doses.
Reply language: ${lang === 'ms' ? 'Bahasa Melayu (simple)' : 'simple English'}, whatever language the user writes in.
Return ONLY JSON: {"reply":"...","followUp":"question or empty","final":true|false,"route":"selfcare|teleconsult|clinic|hospital|emergency|null","risk":"low|medium|high|emergency|pending","reasons":["short reason"]}`;
  }
  const ctxLine = (ctx) => `App context: symptoms = ${(ctx.symptoms || []).join(', ') || 'none'}; pain = ${ctx.pain ?? '?'}/10; duration = ${ctx.duration || '?'}; body area = ${ctx.area || 'not given'}; patient = ${ctx.patient || 'self'}.`;
  function parse(text, source) {
    const m = (text || '').match(/\{[\s\S]*\}/);
    if (!m) throw new Error('AI did not return JSON');
    const o = JSON.parse(m[0]);
    if (!PATHWAYS[o.route]) o.route = null;
    o.final = o.final !== false && !!o.route;
    if (o.final && !['low', 'medium', 'high', 'emergency'].includes(o.risk)) o.risk = 'medium';
    if (!o.final) o.risk = 'pending';
    o.followUp = o.followUp || ''; o.reasons = Array.isArray(o.reasons) ? o.reasons : [];
    o.source = source;
    return o;
  }
  const STATUS = (window.__BOOT && window.__BOOT.ai) || { online: false };
  async function server(messages, ctx, lang) {
    const msgs = messages.map((m, i) => ({ role: m.role, content: i === 0 ? ctxLine(ctx) + '\nUser: ' + m.content : m.content }));
    const r = await fetch('/api/ai', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ system: system(lang), messages: msgs }) });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || 'AI error');
    return parse(d.text, d.engine);
  }

  /* ---------------- entry ---------------- */
  async function triage(messages, ctx, lang) {
    lang = lang === 'ms' ? 'ms' : 'en';
    const text = messages.filter((m) => m.role === 'user').map((m) => m.content).join(' ') + ' ' + (ctx.symptoms || []).join(' ');
    const flag = redFlag(text);
    if (flag) return { reply: T[lang].emergency, followUp: '', risk: 'emergency', route: 'emergency', final: true, reasons: [(lang === 'ms' ? 'Tanda bahaya dikesan: ' : 'Danger sign detected: ') + '"' + flag + '"'], source: 'safety rule' };
    const s = load();
    try {
      if (STATUS.online && s.engine !== 'offline') { const r = await server(messages, ctx, lang); if (r.route === 'emergency') r.risk = 'emergency'; return r; }
    } catch (e) {
      console.warn(e);
      const r = offline(messages, ctx, lang);
      r.source = 'offline AI (online AI unavailable)';
      return r;
    }
    const r = offline(messages, ctx, lang);
    r.source = 'offline AI';
    return r;
  }
  /* guided check: all answers collected up front, so ask for a final route */
  async function assess(intake, lang) {
    lang = lang === 'ms' ? 'ms' : 'en';
    const ctx = { symptoms: intake.symptoms, pain: intake.pain, duration: intake.duration, area: intake.area, patient: intake.patient };
    const warnTxt = intake.warnings.length ? (lang === 'ms' ? 'ya ' : 'yes ') + intake.warnings.join(', ') + (intake.temp ? ', ' + intake.temp + '°C' : '') : (intake.temp && intake.temp >= 39 ? 'yes ' + intake.temp : (lang === 'ms' ? 'tidak' : 'no'));
    const histTxt = intake.risks.length ? (lang === 'ms' ? 'ya ' : 'yes ') + intake.risks.join(', ') : (lang === 'ms' ? 'tidak' : 'no');
    const all = [intake.text, intake.symptoms.join(' '), intake.warnings.join(' ')].join(' ');
    const flag = redFlag(all);
    if (flag) return { reply: T[lang].emergency, followUp: '', risk: 'emergency', route: 'emergency', final: true, reasons: [(lang === 'ms' ? 'Tanda bahaya dikesan: ' : 'Danger sign detected: ') + '"' + flag + '"'], source: 'safety rule' };
    const s = load();
    if (STATUS.online && s.engine !== 'offline') {
      try {
        const msg = `${intake.text}\nWarning signs: ${warnTxt}. Getting worse: ${intake.worse}. Medical history / risk factors: ${histTxt}. Conditions: ${intake.conditions || 'none given'}. Allergies: ${intake.allergies || 'none given'}. Medicines: ${intake.medications || 'none given'}.${intake.wearableText ? ' Wearable (not diagnostic): ' + intake.wearableText + '.' : ''}\nAll information is collected. Give a FINAL route now with "final": true and no follow-up question.`;
        const r = await server([{ role: 'user', content: msg }], ctx, lang);
        if (r.route) { r.final = true; r.followUp = ''; if (r.route === 'emergency') r.risk = 'emergency'; return r; }
      } catch (e) { console.warn(e); }
    }
    const msgs = [{ role: 'user', content: intake.text + ' ' + (intake.worse === 'yes' ? (lang === 'ms' ? 'makin teruk' : 'getting worse') : '') }, { role: 'assistant', content: '-' }, { role: 'user', content: warnTxt }, { role: 'assistant', content: '-' }, { role: 'user', content: histTxt }];
    const r = offline(msgs, ctx, lang);
    r.source = STATUS.online && s.engine !== 'offline' ? 'offline AI (online AI unavailable)' : 'offline AI';
    return r;
  }

  function label() { return STATUS.online && load().engine !== 'offline' ? STATUS.engine : 'Offline AI'; }
  return { triage, assess, load, save, label, status: () => STATUS, PATHWAYS, PRIVATE_WALKIN, estSaving, redFlag };
})();
