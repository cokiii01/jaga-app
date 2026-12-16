// JAGA V2 server — zero dependencies (Node 18+).
// One unified login (role comes from the account), per-user data, shared appointments with doctor accept/decline,
// WebRTC signaling for real video calls, and an AI proxy that keeps API keys on the server.
// Run: node server.js   then open http://localhost:3000

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

/* ---------------- config ---------------- */
const ROOT = __dirname;
const envPath = path.join(ROOT, '.env');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
const PORT = Number(process.env.PORT || 3000);
const PUBLIC = path.join(ROOT, 'public');
const DATA_DIR = path.join(ROOT, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const ANTHROPIC_KEY = process.env.ANTHROPIC_API_KEY || '';
const GEMINI_KEY = process.env.GEMINI_API_KEY || '';
const CLAUDE_MODEL = process.env.CLAUDE_MODEL || 'claude-haiku-5-5';
let GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-flash-latest';
const SESSION_DAYS = 7;

/* ---------------- tiny JSON database ---------------- */
function hash(pw, salt) { return crypto.scryptSync(pw, salt, 32).toString('hex'); }
function mkUser(role, loginId, name, pw, extra) {
  const salt = crypto.randomBytes(16).toString('hex');
  return Object.assign({ id: 'U' + crypto.randomBytes(5).toString('hex'), role, loginId: loginId.toLowerCase(), name, salt, pass: hash(pw, salt), created: new Date().toISOString() }, extra || {});
}
const DOCTORS = [
  { id: 'd1', loginId: 'DR1001', email: 'nurul.huda@jagahealth.my', name: 'Dr. Nurul Huda Ismail', spec: 'General Practitioner', langs: 'BM, English', years: 9, fee: 35, rating: 4.8, reviews: 214, photo: 'doc1', bio: 'Family medicine, fever, flu, minor injuries and chronic disease follow-up.' },
  { id: 'd2', loginId: 'DR1002', email: 'arjun.menon@jagahealth.my', name: 'Dr. Arjun Menon', spec: 'General Practitioner', langs: 'English, BM, Tamil', years: 12, fee: 35, rating: 4.7, reviews: 188, photo: 'doc2', bio: 'Adult and elderly care, blood pressure and diabetes reviews.' },
  { id: 'd3', loginId: 'DR1003', email: 'lim.weiling@jagahealth.my', name: 'Dr. Lim Wei Ling', spec: 'Paediatrics', langs: 'English, Mandarin, BM', years: 11, fee: 50, rating: 4.9, reviews: 241, photo: 'doc3', bio: "Children's health, fever in kids, rashes and vaccination advice." },
  { id: 'd4', loginId: 'DR1004', email: 'farah.zulkifli@jagahealth.my', name: 'Dr. Farah Zulkifli', spec: "Women's Health", langs: 'BM, English', years: 8, fee: 50, rating: 4.8, reviews: 156, photo: 'doc4', bio: "Pregnancy questions, period problems and women's screening." },
  { id: 'd5', loginId: 'DR1005', email: 'haziq.rahman@jagahealth.my', name: 'Dr. Haziq Rahman', spec: 'Dermatology', langs: 'BM, English', years: 7, fee: 60, rating: 4.6, reviews: 97, photo: 'doc5', bio: 'Skin rashes, eczema, acne and allergy reactions.' },
  { id: 'd6', loginId: 'DR1006', email: 'priya.raman@jagahealth.my', name: 'Dr. Priya Raman', spec: 'Mental Health', langs: 'English, BM', years: 10, fee: 60, rating: 4.9, reviews: 132, photo: 'doc6', bio: 'Stress, low mood, sleep problems and anxiety. Safe, private conversations.' }
];
const DEFAULT_TIMES = ['09:00', '10:30', '12:00', '14:30', '16:00', '20:30', '21:30'];
// Fictional pharmacies for the prototype
const PHARMACIES = [
  { id: 'p1', loginId: 'PH2001', email: 'serimutiara@jagahealth.my', name: 'Farmasi Seri Mutiara', type: 'panel', area: 'Shah Alam, Seksyen 7', hours: '9:00–22:00', prepMins: 15 },
  { id: 'p2', loginId: 'PH2002', email: 'damaibangi@jagahealth.my', name: 'Farmasi Damai Bangi', type: 'panel', area: 'Bandar Baru Bangi', hours: '8:30–21:00', prepMins: 20 },
  { id: 'p3', loginId: 'PH2003', email: 'apotekbestari@jagahealth.my', name: 'Apotek Bestari', type: 'participating', area: 'Petaling Jaya, SS2', hours: '10:00–22:00', prepMins: 25 }
];
// Small illustrative formulary (doctor chooses; AI never prescribes)
const MEDS = [
  { key: 'pcm500', name: 'Paracetamol', strength: '500 mg tablet', allergyGroup: 'paracetamol' },
  { key: 'ibu400', name: 'Ibuprofen', strength: '400 mg tablet', allergyGroup: 'nsaid' },
  { key: 'cpm4', name: 'Chlorphenamine', strength: '4 mg tablet', allergyGroup: 'antihistamine' },
  { key: 'lora10', name: 'Loratadine', strength: '10 mg tablet', allergyGroup: 'antihistamine' },
  { key: 'amox500', name: 'Amoxicillin', strength: '500 mg capsule', allergyGroup: 'penicillin' },
  { key: 'azi250', name: 'Azithromycin', strength: '250 mg tablet', allergyGroup: 'macrolide' },
  { key: 'ors', name: 'Oral rehydration salts', strength: 'sachet', allergyGroup: '' },
  { key: 'ome20', name: 'Omeprazole', strength: '20 mg capsule', allergyGroup: '' },
  { key: 'dxm', name: 'Dextromethorphan', strength: '15 mg/5 ml syrup', allergyGroup: '' },
  { key: 'salb', name: 'Salbutamol inhaler', strength: '100 mcg/dose', allergyGroup: '' },
  { key: 'diclo', name: 'Diclofenac gel', strength: '1% topical', allergyGroup: 'nsaid' },
  { key: 'hydro', name: 'Hydrocortisone cream', strength: '1% topical', allergyGroup: '' }
];
const pharmacyById = (id) => PHARMACIES.find((p) => p.id === id);
const medByKey = (k) => MEDS.find((m) => m.key === k);
function seedStock() {
  const st = {};
  PHARMACIES.forEach((p, i) => { st[p.id] = {}; MEDS.forEach((m, j) => { st[p.id][m.key] = [40, 25, 12, 0, 60, 8][(i + j) % 6]; }); });
  return st;
}

function seedDb() {
  const users = [
    mkUser('patient', 'aiman@jaga.my', 'Aiman Azri', 'demo1234', { memberId: 'JG-2026-04821' }),
    mkUser('patient', 'siti@jaga.my', 'Siti Aminah', 'demo1234', { memberId: 'JG-2026-04822' }),
    mkUser('operator', 'OP001', 'JAGA Takaful Operations', 'operator123')
  ];
  DOCTORS.forEach((d) => users.push(mkUser('doctor', d.loginId, d.name, 'doctor123', { doctorId: d.id })));
  const availability = {};
  DOCTORS.forEach((d) => { availability[d.id] = DEFAULT_TIMES.slice(); });
  return { version: 1, users, sessions: {}, appointments: [], userData: {}, availability };
}
let db;
try { db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); } catch (e) { db = null; }
if (!db || db.version !== 1) { db = seedDb(); }
// migrations for JAGA 4 (keep existing accounts and data)
if (!db.prescriptions) db.prescriptions = [];
if (!db.stock) db.stock = seedStock();
if (!db.secret) db.secret = crypto.randomBytes(32).toString('hex');
PHARMACIES.forEach((p) => { if (!db.users.some((u) => u.loginId === p.loginId.toLowerCase())) db.users.push(mkUser('pharmacy', p.loginId, p.name, 'pharmacy123', { pharmacyId: p.id })); });
// JAGA V2: every account can sign in with an email; the role always comes from the stored account
const EMAILS = { 'op001': 'operations@jagahealth.my' };
DOCTORS.forEach((d) => { EMAILS[d.loginId.toLowerCase()] = d.email; });
PHARMACIES.forEach((p) => { EMAILS[p.loginId.toLowerCase()] = p.email; });
db.users.forEach((u) => { if (!u.email) u.email = EMAILS[u.loginId] || (u.loginId.includes('@') ? u.loginId : null); });
if (!db.resets) db.resets = {};
const SECRET = process.env.JAGA_SECRET || db.secret;
const sign = (id, code) => crypto.createHmac('sha256', SECRET).update(id + '.' + code).digest('base64url').slice(0, 12);
let saveTimer = null;
function saveDb() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmp = DB_FILE + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(db));
      fs.renameSync(tmp, DB_FILE);
    } catch (e) { console.error('DB save failed:', e.message); }
  }, 200);
}
saveDb();

/* ---------------- helpers ---------------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.ico': 'image/x-icon', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' };
function send(res, code, obj, headers) {
  res.writeHead(code, Object.assign({ 'content-type': 'application/json', 'cache-control': 'no-store' }, headers || {}));
  res.end(JSON.stringify(obj));
}
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > (limit || 1e6)) { reject(new Error('too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch (e) { reject(new Error('bad json')); } });
    req.on('error', reject);
  });
}
function cookies(req) {
  const out = {};
  (req.headers.cookie || '').split(';').forEach((p) => { const i = p.indexOf('='); if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); });
  return out;
}
function currentUser(req) {
  const t = cookies(req).jaga_session;
  if (!t || !db.sessions[t]) return null;
  const s = db.sessions[t];
  if (Date.now() > s.exp) { delete db.sessions[t]; saveDb(); return null; }
  return db.users.find((u) => u.id === s.uid) || null;
}
const publicUser = (u) => u && ({ id: u.id, role: u.role, loginId: u.loginId, email: u.email, name: u.name, memberId: u.memberId, doctorId: u.doctorId, pharmacyId: u.pharmacyId });
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max || 200) : '');
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const isTime = (s) => /^\d{2}:\d{2}$/.test(s);
const doctorById = (id) => DOCTORS.find((d) => d.id === id);
const HOME = { patient: '/app', doctor: '/doctor', operator: '/operator', pharmacy: '/pharmacy' };
function startSession(res, user, remember, extra) {
  const token = crypto.randomBytes(32).toString('hex');
  db.sessions[token] = { uid: user.id, exp: Date.now() + (remember ? SESSION_DAYS * 864e5 : 12 * 3600e3) };
  saveDb();
  const cookie = `jaga_session=${token}; HttpOnly; Path=/; SameSite=Lax` + (remember ? `; Max-Age=${SESSION_DAYS * 86400}` : '');
  return send(res, 200, Object.assign({ user: publicUser(user), home: HOME[user.role] }, extra || {}), { 'set-cookie': cookie });
}

// simple login rate limit
const attempts = {};
function limited(ip) {
  const now = Date.now(); const a = attempts[ip] = (attempts[ip] || []).filter((t) => now - t < 60000);
  return a.length >= 10;
}

/* ---------------- WebRTC signaling (Server-Sent Events) ---------------- */
const rooms = {}; // roomId -> { peers: { peerId: { res, uid, role, name } } }
function sse(res, event, data) { try { res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); } catch (e) {} }
function canJoinRoom(u, roomId) {
  const a = db.appointments.find((x) => x.id === roomId);
  if (!a) return false;
  if (a.status !== 'upcoming') return false; // only confirmed appointments open a video room
  if (u.role === 'patient') return a.patientUid === u.id;
  if (u.role === 'doctor') return a.doctorId === u.doctorId;
  return false;
}

/* ---------------- AI proxy ---------------- */
async function callAI(body) {
  const system = str(body.system, 6000);
  const messages = Array.isArray(body.messages) ? body.messages.slice(-12).map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: str(m.content, 2000) })) : [];
  if (!messages.length) throw new Error('No messages');
  if (ANTHROPIC_KEY) {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': ANTHROPIC_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: CLAUDE_MODEL, max_tokens: 600, system, messages })
    });
    if (!r.ok) throw new Error('Claude ' + r.status);
    const d = await r.json();
    return { text: (d.content || []).filter((b) => b.type === 'text').map((b) => b.text).join(''), engine: 'Claude' };
  }
  if (GEMINI_KEY) {
    const contents = messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }));
    const call = (model) => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(GEMINI_KEY)}`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents, generationConfig: { temperature: 0.2, responseMimeType: 'application/json' } })
    });
    let r = await call(GEMINI_MODEL);
    if (r.status === 404 || r.status === 400) {
      const l = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=${encodeURIComponent(GEMINI_KEY)}`);
      const d = await l.json();
      const ok = (d.models || []).filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'));
      const pick = ok.find((m) => /flash/.test(m.name) && !/image|tts|audio|live|embedding|exp/.test(m.name)) || ok[0];
      if (!pick) throw new Error('No Gemini model');
      GEMINI_MODEL = pick.name.replace('models/', '');
      r = await call(GEMINI_MODEL);
    }
    if (!r.ok) throw new Error('Gemini ' + r.status);
    const d = await r.json();
    return { text: (d.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join(''), engine: 'Gemini' };
  }
  throw new Error('No AI key configured');
}

/* ---------------- operator stats from real app data ---------------- */
function operatorStats() {
  const patients = db.users.filter((u) => u.role === 'patient');
  const claims = [], sessions = [];
  patients.forEach((u) => {
    const d = db.userData[u.id];
    if (!d) return;
    (d.claims || []).forEach((c) => claims.push({ status: c.status, amount: c.amount, providerType: c.providerType, referral: !!c.referral, date: c.date }));
    ((d.triage && d.triage.sessions) || []).forEach((s) => sessions.push({ route: s.route, risk: s.risk, date: s.date }));
  });
  const appts = db.appointments.map((a) => ({ status: a.status, date: a.date, doctorId: a.doctorId, referral: a.referral ? a.referral.type : null }));
  const rx = db.prescriptions.map((r) => ({ status: r.status, pharmacyId: r.pharmacyId, items: r.items.length }));
  return { patients: patients.length, doctors: DOCTORS.length, pharmacies: PHARMACIES.length, claims, sessions, appointments: appts, prescriptions: rx };
}

/* ---------------- routes ---------------- */
async function api(req, res, url) {
  const p = url.pathname, m = req.method;
  const u = currentUser(req);

  if (p === '/api/login' && m === 'POST') {
    const ip = req.socket.remoteAddress || 'x';
    if (limited(ip)) return send(res, 429, { error: 'Too many attempts. Wait a minute and try again.' });
    const b = await readBody(req, 5000);
    const id = str(b.email || b.loginId, 80).toLowerCase(), pw = typeof b.password === 'string' ? b.password : '';
    if (!id || !pw) return send(res, 400, { error: 'Enter your email and password.' });
    const user = db.users.find((x) => x.email === id || x.loginId === id);
    if (!user || hash(pw, user.salt) !== user.pass) { attempts[ip].push(Date.now()); return send(res, 401, { error: 'That email and password do not match.' }); }
    return startSession(res, user, b.remember !== false);
  }
  if (p === '/api/password/forgot' && m === 'POST') {
    const b = await readBody(req, 2000);
    const email = str(b.email, 80).toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return send(res, 400, { error: 'Enter a valid email.' });
    const user = db.users.find((x) => x.email === email);
    if (user) {
      const t = crypto.randomBytes(24).toString('hex');
      db.resets[t] = { uid: user.id, exp: Date.now() + 30 * 60000 }; saveDb();
      console.log(`\n  [JAGA] Password reset link for ${email} (prototype has no email service):\n  http://localhost:${PORT}/reset?token=${t}\n`);
    }
    return send(res, 200, { ok: true, message: 'If that email has an account, a reset link has been created. This prototype has no email service: the link is printed in the server console.' });
  }
  if (p === '/api/password/reset' && m === 'POST') {
    const b = await readBody(req, 2000);
    const t = str(b.token, 80), pw = typeof b.password === 'string' ? b.password : '';
    const r = db.resets[t];
    if (!r || Date.now() > r.exp) return send(res, 400, { error: 'This reset link is invalid or has expired. Request a new one.' });
    if (pw.length < 8 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return send(res, 400, { error: 'Use at least 8 characters with letters and numbers.' });
    const user = db.users.find((x) => x.id === r.uid);
    if (!user) return send(res, 400, { error: 'Account not found.' });
    user.salt = crypto.randomBytes(16).toString('hex'); user.pass = hash(pw, user.salt);
    delete db.resets[t];
    Object.keys(db.sessions).forEach((k) => { if (db.sessions[k].uid === user.id) delete db.sessions[k]; });
    saveDb();
    return send(res, 200, { ok: true });
  }
  if (p === '/api/register' && m === 'POST') {
    const b = await readBody(req, 5000);
    const email = str(b.email, 80).toLowerCase(), name = str(b.name, 60), pw = typeof b.password === 'string' ? b.password : '';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return send(res, 400, { error: 'Enter a valid email.' });
    if (name.length < 2) return send(res, 400, { error: 'Enter your name.' });
    if (pw.length < 8 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return send(res, 400, { error: 'Use at least 8 characters with letters and numbers.' });
    if (db.users.some((x) => x.loginId === email || x.email === email)) return send(res, 409, { error: 'This email is already registered.' });
    // self-registration always creates a participant (patient) account; staff roles are issued by JAGA
    const user = mkUser('patient', email, name, pw, { email, memberId: 'JG-2026-' + String(Math.floor(10000 + Math.random() * 89999)) });
    db.users.push(user);
    return startSession(res, user, true, { fresh: true });
  }
  if (p === '/api/logout' && m === 'POST') {
    const t = cookies(req).jaga_session; if (t) { delete db.sessions[t]; saveDb(); }
    return send(res, 200, { ok: true }, { 'set-cookie': 'jaga_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0' });
  }
  if (p === '/api/ai/status' && m === 'GET') return send(res, 200, { online: Boolean(ANTHROPIC_KEY || GEMINI_KEY), engine: ANTHROPIC_KEY ? 'Claude' : GEMINI_KEY ? 'Gemini' : null });

  if (p === '/api/session' && m === 'GET') return send(res, 200, { user: u ? publicUser(u) : null, home: u ? HOME[u.role] : null });
  if (p === '/api/public/doctors' && m === 'GET') {
    // public directory for the landing page: no patient data, only the fictional doctor profiles
    return send(res, 200, { doctors: DOCTORS.map((d) => ({ name: d.name, spec: d.spec, langs: d.langs, years: d.years, fee: d.fee, rating: d.rating, reviews: d.reviews, photo: d.photo, bio: d.bio })) });
  }
  if (!u) return send(res, 401, { error: 'Please log in.' });

  if (p === '/api/me' && m === 'GET') return send(res, 200, { user: publicUser(u) });

  // per-user app data (patient)
  if (p === '/api/data') {
    if (u.role !== 'patient') return send(res, 403, { error: 'Patients only' });
    if (m === 'GET') return send(res, 200, { data: db.userData[u.id] || null });
    if (m === 'PUT') {
      const b = await readBody(req, 2e6);
      if (!b || typeof b.data !== 'object') return send(res, 400, { error: 'Bad data' });
      db.userData[u.id] = b.data; saveDb();
      return send(res, 200, { ok: true });
    }
  }

  // doctors + availability
  if (p === '/api/doctors' && m === 'GET') {
    return send(res, 200, { doctors: DOCTORS.map((d) => Object.assign({}, d, { times: db.availability[d.id] || [] })), booked: db.appointments.filter((a) => a.status === 'upcoming' || a.status === 'requested').map((a) => ({ doctorId: a.doctorId, date: a.date, time: a.time })) });
  }
  if (p === '/api/availability' && m === 'PUT') {
    if (u.role !== 'doctor') return send(res, 403, { error: 'Doctors only' });
    const b = await readBody(req, 5000);
    const times = Array.isArray(b.times) ? b.times.filter(isTime).slice(0, 24).sort() : null;
    if (!times) return send(res, 400, { error: 'Bad times' });
    db.availability[u.doctorId] = times; saveDb();
    return send(res, 200, { times });
  }

  // appointments
  if (p === '/api/appointments' && m === 'GET') {
    let list = [];
    if (u.role === 'patient') list = db.appointments.filter((a) => a.patientUid === u.id);
    else if (u.role === 'doctor') list = db.appointments.filter((a) => a.doctorId === u.doctorId);
    else list = db.appointments;
    const withLive = list.map((a) => Object.assign({}, a, { waiting: !!(rooms[a.id] && Object.values(rooms[a.id].peers).some((x) => x.role === 'patient')) }));
    return send(res, 200, { appointments: withLive.sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time)) });
  }
  if (p === '/api/appointments' && m === 'POST') {
    if (u.role !== 'patient') return send(res, 403, { error: 'Patients only' });
    const b = await readBody(req, 10000);
    const doc = doctorById(str(b.doctorId, 10));
    const date = str(b.date, 10), time = str(b.time, 5), reason = str(b.reason, 300), patientName = str(b.patientName, 60) || u.name;
    if (!doc) return send(res, 400, { error: 'Choose a doctor.' });
    if (!isDate(date) || !isTime(time)) return send(res, 400, { error: 'Choose a valid date and time.' });
    if (!reason) return send(res, 400, { error: 'Tell the doctor briefly why.' });
    if (!(db.availability[doc.id] || []).includes(time)) return send(res, 409, { error: 'That time is no longer offered.' });
    if (db.appointments.some((a) => a.doctorId === doc.id && a.date === date && a.time === time && (a.status === 'upcoming' || a.status === 'requested'))) return send(res, 409, { error: 'Sorry, that slot was just taken. Pick another time.' });
    const a = { id: 'AP' + crypto.randomBytes(4).toString('hex').toUpperCase(), patientUid: u.id, patientName, bookedBy: u.name, memberId: u.memberId, doctorId: doc.id, doctorName: doc.name, date, time, reason, triage: str(b.triage, 600), shareWearable: b.shareWearable !== false, shareHistory: b.shareHistory !== false, status: 'requested', notes: '', created: new Date().toISOString() };
    db.appointments.push(a); saveDb();
    return send(res, 200, { appointment: a });
  }
  const am = p.match(/^\/api\/appointments\/([A-Z0-9]+)$/);
  if (am && m === 'PATCH') {
    const a = db.appointments.find((x) => x.id === am[1]);
    if (!a) return send(res, 404, { error: 'Not found' });
    const mine = (u.role === 'patient' && a.patientUid === u.id) || (u.role === 'doctor' && a.doctorId === u.doctorId);
    if (!mine) return send(res, 403, { error: 'Not your appointment' });
    const b = await readBody(req, 10000);
    if (b.status === 'cancelled' && (a.status === 'upcoming' || a.status === 'requested')) { a.status = 'cancelled'; a.cancelledBy = u.role; }
    else if (b.status === 'accepted' && u.role === 'doctor' && a.status === 'requested') {
      if (db.appointments.some((x) => x.id !== a.id && x.doctorId === a.doctorId && x.date === a.date && x.time === a.time && x.status === 'upcoming')) return send(res, 409, { error: 'You already have a confirmed appointment at this time.' });
      a.status = 'upcoming'; a.confirmedAt = new Date().toISOString();
    } else if (b.status === 'declined' && u.role === 'doctor' && a.status === 'requested') {
      a.status = 'declined'; a.declineReason = str(b.reason, 200) || 'The doctor is not available at this time.'; a.declinedAt = new Date().toISOString();
    }
    else if (b.status === 'in-call' && u.role === 'doctor' && a.status === 'upcoming') { a.inCall = true; }
    else if (b.status === 'completed' && u.role === 'doctor' && a.status === 'upcoming') {
      a.status = 'completed'; a.inCall = false; a.notes = str(b.notes, 1500); a.plan = str(b.plan, 1500); a.mcDays = Math.max(0, Math.min(14, Number(b.mcDays) || 0)); a.completedAt = new Date().toISOString();
      const rt = str(b.referralType, 20);
      a.referral = ['clinic', 'hospital', 'specialist'].includes(rt) ? { type: rt, to: str(b.referralTo, 120), reason: str(b.referralReason, 300) } : null;
    } else return send(res, 400, { error: 'That change is not allowed.' });
    saveDb();
    broadcast(a.id, 'appt', { status: a.status });
    return send(res, 200, { appointment: a });
  }

  // signaling
  const sm = p.match(/^\/api\/signal\/([A-Z0-9]+)\/(stream|send)$/);
  if (sm) {
    const room = sm[1];
    if (!canJoinRoom(u, room)) return send(res, 403, { error: 'You cannot join this call.' });
    if (sm[2] === 'stream' && m === 'GET') {
      const peerId = str(url.searchParams.get('peer'), 40) || crypto.randomBytes(6).toString('hex');
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive', 'x-accel-buffering': 'no' });
      res.write('retry: 2000\n\n');
      const r = rooms[room] = rooms[room] || { peers: {} };
      const others = Object.entries(r.peers).map(([id, x]) => ({ peer: id, role: x.role, name: x.name }));
      r.peers[peerId] = { res, uid: u.id, role: u.role, name: u.name };
      sse(res, 'welcome', { peer: peerId, others });
      Object.entries(r.peers).forEach(([id, x]) => { if (id !== peerId) sse(x.res, 'peer-joined', { peer: peerId, role: u.role, name: u.name }); });
      const ping = setInterval(() => { try { res.write(': ping\n\n'); } catch (e) {} }, 20000);
      req.on('close', () => {
        clearInterval(ping);
        if (rooms[room]) {
          delete rooms[room].peers[peerId];
          Object.values(rooms[room].peers).forEach((x) => sse(x.res, 'peer-left', { peer: peerId, role: u.role }));
          if (!Object.keys(rooms[room].peers).length) delete rooms[room];
        }
      });
      return;
    }
    if (sm[2] === 'send' && m === 'POST') {
      const b = await readBody(req, 200000);
      const r = rooms[room];
      if (!r) return send(res, 409, { error: 'Call not active' });
      const from = str(b.from, 40), type = str(b.type, 20);
      if (!['offer', 'answer', 'ice', 'chat', 'bye', 'state'].includes(type)) return send(res, 400, { error: 'Bad type' });
      Object.entries(r.peers).forEach(([id, x]) => { if (id !== from) sse(x.res, 'signal', { from, type, data: b.data, name: u.name, role: u.role }); });
      return send(res, 200, { ok: true });
    }
  }

  // shared patient summary for the doctor of an appointment (respects the patient's sharing settings)
  const sumM = p.match(/^\/api\/appointments\/([A-Z0-9]+)\/summary$/);
  if (sumM && m === 'GET') {
    const a = db.appointments.find((x) => x.id === sumM[1]);
    if (!a) return send(res, 404, { error: 'Not found' });
    if (!(u.role === 'doctor' && a.doctorId === u.doctorId)) return send(res, 403, { error: 'Only the treating doctor can view this summary' });
    const blob = db.userData[a.patientUid] || {};
    const sh = Object.assign({ doctorSummary: true, doctorWearable: true, doctorHistory: true }, blob.sharing || {});
    const out = { patientName: a.patientName, memberId: a.memberId, sharing: { summary: sh.doctorSummary, wearable: sh.doctorWearable && a.shareWearable !== false, history: sh.doctorHistory && a.shareHistory !== false } };
    if (out.sharing.summary) {
      const med = blob.medical || {};
      out.medical = { blood: med.blood || '', allergies: med.allergies || '', conditions: med.conditions || '', medications: med.medications || '' };
      const fam = (blob.family || []).find((f) => f.name === a.patientName);
      if (fam) out.age = fam.age;
      out.triage = ((blob.triage && blob.triage.sessions) || []).filter((t) => t.patient === a.patientName).slice(0, 3).map((t) => ({ date: t.date, summary: t.summary, route: t.route, risk: t.risk, reasons: t.reasons }));
    }
    if (out.sharing.wearable && blob.wearable && blob.wearable.readings) {
      const w = blob.wearable, share = w.share || {}, keys = ['hr', 'spo2', 'sleep', 'steps', 'hrv', 'temp'].filter((k) => share[k === 'steps' ? 'activity' : k] !== false && share[k] !== false);
      const readings = {}, baseline = {}, hist = (w.history || []).slice(-31, -1);
      keys.forEach((k) => {
        if (typeof w.readings[k] === 'number') readings[k] = w.readings[k];
        const vals = hist.map((h) => h[k]).filter((v) => typeof v === 'number');
        if (vals.length >= 5) { const mean = vals.reduce((x, v) => x + v, 0) / vals.length; const sd = Math.sqrt(vals.reduce((x, v) => x + (v - mean) ** 2, 0) / vals.length) || 1; baseline[k] = { mean: Math.round(mean * 10) / 10, lo: Math.round((mean - sd * 1.5) * 10) / 10, hi: Math.round((mean + sd * 1.5) * 10) / 10 }; }
      });
      out.wearable = { source: w.source, simulated: w.source === 'simulation', device: w.device || null, readings, baseline, lastSync: w.lastSync || w.readings.at, trend: (w.history || []).slice(-14).map((h) => { const o = { d: h.d }; keys.forEach((k) => { if (typeof h[k] === 'number') o[k] = h[k]; }); return o; }) };
    }
    if (out.sharing.history) {
      out.history = db.appointments.filter((x) => x.patientUid === a.patientUid && x.patientName === a.patientName && x.status === 'completed' && x.id !== a.id).slice(-5).map((x) => ({ date: x.date, doctorName: x.doctorName, reason: x.reason, notes: x.notes, plan: x.plan }));
      out.prescriptions = db.prescriptions.filter((r) => r.patientUid === a.patientUid && r.patientName === a.patientName).slice(-5).map((r) => ({ id: r.id, issuedAt: r.issuedAt, items: r.items.map((i) => i.name + ' ' + i.strength), status: r.status }));
    }
    return send(res, 200, out);
  }

  // formulary + pharmacies
  if (p === '/api/meds' && m === 'GET') return send(res, 200, { meds: MEDS });
  if (p === '/api/pharmacies' && m === 'GET') {
    const rx = db.prescriptions.find((r) => r.id === url.searchParams.get('rx'));
    if (rx && u.role === 'patient' && rx.patientUid !== u.id) return send(res, 403, { error: 'Not your prescription' });
    return send(res, 200, { pharmacies: PHARMACIES.map((ph) => {
      const o = Object.assign({}, ph);
      if (rx) {
        const lines = rx.items.map((i) => ({ name: i.name, qty: i.qty, inStock: (db.stock[ph.id] || {})[i.key] || 0 }));
        o.availability = lines; o.allInStock = lines.every((l) => l.inStock >= l.qty);
        o.prepMins = ph.prepMins + (o.allInStock ? 0 : 60);
      }
      return o;
    }) });
  }

  // prescriptions
  const rxView = (r, forRole) => {
    const o = Object.assign({}, r);
    if (forRole === 'patient' || forRole === 'pharmacy') o.qr = 'JAGA-RX:' + r.id + '.' + r.code + '.' + r.sig;
    o.pharmacyName = r.pharmacyId ? (pharmacyById(r.pharmacyId) || {}).name : null;
    delete o.patientUid; delete o.sig;
    if (forRole !== 'patient' && forRole !== 'pharmacy') delete o.code;
    return o;
  };
  if (p === '/api/prescriptions' && m === 'GET') {
    let list = [];
    if (u.role === 'patient') list = db.prescriptions.filter((r) => r.patientUid === u.id);
    else if (u.role === 'doctor') list = db.prescriptions.filter((r) => r.doctorId === u.doctorId);
    else if (u.role === 'pharmacy') list = db.prescriptions.filter((r) => r.pharmacyId === u.pharmacyId);
    else if (u.role === 'operator') return send(res, 403, { error: 'Operators see aggregate statistics only' });
    return send(res, 200, { prescriptions: list.slice().reverse().map((r) => rxView(r, u.role)) });
  }
  if (p === '/api/prescriptions' && m === 'POST') {
    if (u.role !== 'doctor') return send(res, 403, { error: 'Only doctors can issue prescriptions' });
    const b = await readBody(req, 20000);
    const a = db.appointments.find((x) => x.id === str(b.apptId, 20));
    if (!a || a.doctorId !== u.doctorId) return send(res, 403, { error: 'You can only prescribe for your own consultation' });
    if (a.status !== 'upcoming' && a.status !== 'completed') return send(res, 400, { error: 'Prescriptions need a confirmed or completed consultation.' });
    const items = (Array.isArray(b.items) ? b.items : []).slice(0, 8).map((i) => {
      const med = medByKey(str(i.key, 12));
      if (!med) return null;
      const qty = Math.max(1, Math.min(200, Math.round(Number(i.qty) || 0)));
      const dose = str(i.dose, 120);
      if (!dose) return null;
      return { key: med.key, name: med.name, strength: med.strength, allergyGroup: med.allergyGroup, dose, days: Math.max(0, Math.min(90, Math.round(Number(i.days) || 0))), qty };
    });
    if (!items.length || items.some((x) => !x)) return send(res, 400, { error: 'Each medicine needs a drug, dose instructions and quantity.' });
    const id = 'RX' + crypto.randomBytes(4).toString('hex').toUpperCase();
    const code = crypto.randomBytes(4).toString('hex').toUpperCase();
    const doc = doctorById(u.doctorId);
    const rx = { id, code, sig: sign(id, code), apptId: a.id, patientUid: a.patientUid, patientName: a.patientName, memberId: a.memberId, doctorId: doc.id, doctorName: doc.name, issuedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 7 * 864e5).toISOString(), items, notes: str(b.notes, 400), status: 'issued', pharmacyId: null, pickupAt: null, history: [{ s: 'issued', at: new Date().toISOString(), by: doc.name }] };
    db.prescriptions.push(rx); saveDb();
    return send(res, 200, { prescription: rxView(rx, 'doctor') });
  }
  const rxM = p.match(/^\/api\/prescriptions\/(RX[A-F0-9]+)\/(reserve|status)$/);
  if (rxM && m === 'POST') {
    const rx = db.prescriptions.find((r) => r.id === rxM[1]);
    if (!rx) return send(res, 404, { error: 'Prescription not found' });
    const b = await readBody(req, 5000);
    const now = new Date().toISOString();
    if (rxM[2] === 'reserve') {
      if (u.role !== 'patient' || rx.patientUid !== u.id) return send(res, 403, { error: 'Not your prescription' });
      if (!['issued', 'reserved'].includes(rx.status)) return send(res, 400, { error: 'This prescription is already being handled by a pharmacy.' });
      const ph = pharmacyById(str(b.pharmacyId, 5));
      if (!ph) return send(res, 400, { error: 'Choose a pharmacy' });
      const at = str(b.pickupAt, 16);
      if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(at)) return send(res, 400, { error: 'Choose a pickup time' });
      rx.pharmacyId = ph.id; rx.pickupAt = at; rx.status = 'reserved'; rx.history.push({ s: 'reserved', at: now, by: u.name, note: ph.name + ' · pickup ' + at.replace('T', ' ') });
      saveDb(); return send(res, 200, { prescription: rxView(rx, 'patient') });
    }
    // status changes by pharmacy
    if (u.role !== 'pharmacy') return send(res, 403, { error: 'Pharmacies only' });
    const next = str(b.status, 12);
    const order = ['issued', 'reserved', 'verified', 'preparing', 'ready', 'collected'];
    if (!['verified', 'preparing', 'ready', 'collected'].includes(next)) return send(res, 400, { error: 'Unknown status' });
    if (rx.status === 'collected') return send(res, 409, { error: 'Already collected – cannot dispense twice.' });
    if (new Date(rx.expiresAt) < new Date()) return send(res, 409, { error: 'Prescription expired' });
    if (rx.pharmacyId && rx.pharmacyId !== u.pharmacyId && rx.status !== 'reserved' && rx.status !== 'issued') return send(res, 409, { error: 'Another pharmacy is already dispensing this prescription.' });
    if (order.indexOf(next) <= order.indexOf(rx.status) && !(next === 'verified' && rx.status === 'reserved')) return send(res, 400, { error: 'Status can only move forward' });
    if (next === 'collected') {
      const st = db.stock[u.pharmacyId];
      const short = rx.items.find((i) => (st[i.key] || 0) < i.qty);
      if (short) return send(res, 409, { error: `Not enough ${short.name} in stock to dispense.` });
      rx.items.forEach((i) => { st[i.key] -= i.qty; });
    }
    if (rx.pharmacyId !== u.pharmacyId) rx.history.push({ s: 'transferred', at: now, by: u.name });
    rx.pharmacyId = u.pharmacyId; rx.status = next;
    if (next === 'preparing') rx.readyBy = new Date(Date.now() + (Number(b.prepMins) || pharmacyById(u.pharmacyId).prepMins) * 60000).toISOString();
    rx.history.push({ s: next, at: now, by: u.name });
    saveDb(); return send(res, 200, { prescription: rxView(rx, 'pharmacy') });
  }
  if (p === '/api/pharmacy/verify' && m === 'POST') {
    if (u.role !== 'pharmacy') return send(res, 403, { error: 'Pharmacies only' });
    const b = await readBody(req, 5000);
    const raw = str(b.payload, 200).replace(/\s+/g, '');
    let rx = null;
    const qm = raw.match(/^JAGA-RX:(RX[A-F0-9]+)\.([A-F0-9]+)\.([\w-]+)$/i);
    if (qm) {
      rx = db.prescriptions.find((r) => r.id === qm[1].toUpperCase());
      if (!rx || rx.code !== qm[2].toUpperCase() || rx.sig !== qm[3]) return send(res, 400, { error: 'Invalid or tampered QR code. Do not dispense.', valid: false });
    } else {
      const mm = raw.toUpperCase().match(/^(RX[A-F0-9]+)[-.:]?([A-F0-9]{8})$/);
      if (!mm) return send(res, 400, { error: 'Scan the QR or type the code as RXXXXXXXXX-XXXXXXXX.', valid: false });
      rx = db.prescriptions.find((r) => r.id === mm[1] && r.code === mm[2]);
      if (!rx) return send(res, 404, { error: 'No prescription matches that code.', valid: false });
    }
    const blob = db.userData[rx.patientUid] || {};
    const sh = Object.assign({ pharmacyAllergies: true }, blob.sharing || {});
    const st = db.stock[u.pharmacyId] || {};
    const allergyText = sh.pharmacyAllergies ? ((blob.medical || {}).allergies || '') : null;
    const conflicts = allergyText ? rx.items.filter((i) => i.allergyGroup && allergyText.toLowerCase().includes(i.allergyGroup)) .map((i) => i.name) : [];
    const ph = pharmacyById(u.pharmacyId);
    return send(res, 200, {
      valid: true, expired: new Date(rx.expiresAt) < new Date(),
      prescription: rxView(rx, 'pharmacy'),
      allergies: { shared: sh.pharmacyAllergies, text: allergyText, conflicts },
      stock: rx.items.map((i) => ({ key: i.key, name: i.name, need: i.qty, have: st[i.key] || 0 })),
      pharmacy: ph, reservedElsewhere: !!(rx.pharmacyId && rx.pharmacyId !== u.pharmacyId)
    });
  }
  if (p === '/api/pharmacy/stock') {
    if (u.role !== 'pharmacy') return send(res, 403, { error: 'Pharmacies only' });
    const st = db.stock[u.pharmacyId];
    if (m === 'GET') return send(res, 200, { stock: MEDS.map((md) => Object.assign({}, md, { qty: st[md.key] || 0 })) });
    if (m === 'PUT') {
      const b = await readBody(req, 10000);
      Object.entries(b.stock || {}).forEach(([k, v]) => { if (medByKey(k)) st[k] = Math.max(0, Math.min(9999, Math.round(Number(v) || 0))); });
      saveDb(); return send(res, 200, { ok: true });
    }
  }

  // AI proxy
  if (p === '/api/ai' && m === 'POST') {
    const b = await readBody(req, 50000);
    try { return send(res, 200, await callAI(b)); }
    catch (e) { return send(res, 503, { error: e.message }); }
  }

  // operator
  if (p === '/api/operator/stats' && m === 'GET') {
    if (u.role !== 'operator') return send(res, 403, { error: 'Operators only' });
    return send(res, 200, operatorStats());
  }

  return send(res, 404, { error: 'Not found' });
}
function broadcast(room, event, data) { const r = rooms[room]; if (r) Object.values(r.peers).forEach((x) => sse(x.res, event, data)); }

/* ---------------- pages + static ---------------- */
const PAGES = { '/app': ['patient', 'index.html'], '/doctor': ['doctor', 'doctor.html'], '/operator': ['operator', 'operator.html'], '/pharmacy': ['pharmacy', 'pharmacy.html'] };
function serveFile(res, file) {
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('Not found'); }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': path.extname(file) === '.html' ? 'no-store' : 'no-cache', 'x-content-type-options': 'nosniff' });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    const u = currentUser(req);
    if (url.pathname === '/') return serveFile(res, path.join(PUBLIC, 'landing.html'));
    if (url.pathname === '/login') {
      if (u) { res.writeHead(302, { location: HOME[u.role] }); return res.end(); }
      return serveFile(res, path.join(PUBLIC, 'login.html'));
    }
    if (url.pathname === '/reset') return serveFile(res, path.join(PUBLIC, 'reset.html'));
    const page = PAGES[url.pathname];
    if (page) {
      if (!u) { res.writeHead(302, { location: '/login' }); return res.end(); }
      if (u.role !== page[0]) { res.writeHead(302, { location: HOME[u.role] }); return res.end(); }
      return serveFile(res, path.join(PUBLIC, page[1]));
    }
    if (/\.html$/.test(url.pathname)) { res.writeHead(302, { location: '/' }); return res.end(); }
    const file = path.normalize(path.join(PUBLIC, decodeURIComponent(url.pathname)));
    if (!file.startsWith(PUBLIC + path.sep)) { res.writeHead(403); return res.end(); }
    return serveFile(res, file);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) send(res, e.message === 'too large' ? 413 : 400, { error: e.message === 'bad json' ? 'Bad request' : 'Request failed' });
  }
});

server.listen(PORT, () => {
  console.log(`\n  JAGA is running →  http://localhost:${PORT}`);
  console.log('  One login page for every role (role comes from the account):');
  console.log('    participant  aiman@jaga.my / demo1234');
  console.log('    doctor       nurul.huda@jagahealth.my / doctor123');
  console.log('    pharmacy     serimutiara@jagahealth.my / pharmacy123');
  console.log('    operator     operations@jagahealth.my / operator123');
  console.log(`  AI: ${ANTHROPIC_KEY ? 'Claude (server key)' : GEMINI_KEY ? 'Gemini (server key)' : 'Offline AI (no key in .env)'}\n`);
});
