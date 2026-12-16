/* JAGA data store — everything is saved in this browser (localStorage).
   All money and health values here are SIMULATED demo data for the INS510 prototype. */
const Store = (() => {
  const listeners = [];

  const localISO = (d) => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10); };
  const today = () => localISO(new Date());
  const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return localISO(d); };
  const uid = (p) => p + '-' + Math.random().toString(36).slice(2, 8).toUpperCase();

  function Store_simWearable() {
    const hist = []; let seedN = 11; const r = () => { seedN = (seedN * 9301 + 49297) % 233280; return seedN / 233280; };
    for (let i = 29; i >= 0; i--) hist.push({ d: daysAgo(i), hr: 64 + Math.round(r() * 8), spo2: 96 + Math.round(r() * 2), steps: 4200 + Math.round(r() * 5600), sleep: Math.round((6.2 + r() * 1.8) * 10) / 10, hrv: 48 + Math.round(r() * 14), temp: Math.round((r() - 0.5) * 0.6 * 10) / 10 });
    const last = hist[hist.length - 1];
    return { source: 'simulation', device: 'JAGA Simulator (demo)', lastSync: new Date().toISOString(), readings: { hr: last.hr, spo2: last.spo2, steps: last.steps, sleep: last.sleep, hrv: last.hrv, temp: last.temp, activity: 'Light', at: new Date().toISOString() }, history: hist, share: { hr: true, spo2: true, sleep: true, activity: true, hrv: true, temp: true } };
  }
  function seed() {
    return {
      version: 3,
      user: { name: 'Aiman Azri', memberId: 'JG-2026-04821', plan: 'JAGA Family Medical Takaful', contribution: 120, lang: 'en' },
      wallet: {
        balance: 842.6,
        savings: 186,
        tx: [
          { id: uid('TX'), date: daysAgo(2), type: 'spend', label: 'Panel Clinic Seksyen 7 – fever visit', amount: -35 },
          { id: uid('TX'), date: daysAgo(4), type: 'hibah', label: 'Hibah: yearly blood test goal', amount: 15 },
          { id: uid('TX'), date: daysAgo(8), type: 'profit', label: 'Mudharabah profit (November)', amount: 6.1 },
          { id: uid('TX'), date: daysAgo(10), type: 'spend', label: 'Panel pharmacy – medicine', amount: -22 },
          { id: uid('TX'), date: daysAgo(12), type: 'contribution', label: 'Monthly contribution (wallet portion)', amount: 48 },
          { id: uid('TX'), date: daysAgo(38), type: 'spend', label: 'Online consultation – sore throat', amount: 0 },
          { id: uid('TX'), date: daysAgo(42), type: 'contribution', label: 'Monthly contribution (wallet portion)', amount: 48 },
          { id: uid('TX'), date: daysAgo(55), type: 'spend', label: 'Panel Clinic Seksyen 7 – sprain', amount: -48 },
          { id: uid('TX'), date: daysAgo(72), type: 'contribution', label: 'Monthly contribution (wallet portion)', amount: 48 },
          { id: uid('TX'), date: daysAgo(90), type: 'spend', label: 'Panel dental clinic – scaling', amount: -60 },
          { id: uid('TX'), date: daysAgo(102), type: 'contribution', label: 'Monthly contribution (wallet portion)', amount: 48 },
          { id: uid('TX'), date: daysAgo(130), type: 'spend', label: 'Panel physiotherapy', amount: -70 },
          { id: uid('TX'), date: daysAgo(132), type: 'contribution', label: 'Monthly contribution (wallet portion)', amount: 48 }
        ]
      },
      claims: [
        { id: 'CLM-24871', patient: 'Aiman Azri', provider: 'Hospital Sentosa (panel, illustrative)', providerType: 'hospital', date: daysAgo(20), treatment: 'Dengue fever – 3 day admission (referred by JAGA triage)', amount: 3850, docs: ['discharge_summary.pdf', 'final_bill.pdf'], referral: true, status: 'approved', decision: 'Approved. Covered under Hospital & Surgical benefit. Co-pay 0% because the admission came through a JAGA triage referral.', history: [{ s: 'submitted', d: daysAgo(20) }, { s: 'review', d: daysAgo(19) }, { s: 'approved', d: daysAgo(17) }] },
        { id: 'CLM-25102', patient: 'Siti Aminah', provider: 'Klinik Pakar Mata (illustrative)', providerType: 'clinic', date: daysAgo(6), treatment: 'Eye check-up and new spectacles', amount: 680, docs: ['receipt.jpg'], referral: false, status: 'rejected', decision: 'Rejected. Spectacles are an exclusion under this medical certificate. The consultation part (RM120) can be paid from the Health Wallet.', history: [{ s: 'submitted', d: daysAgo(6) }, { s: 'review', d: daysAgo(5) }, { s: 'rejected', d: daysAgo(4) }] }
      ],
      family: [
        { id: uid('FM'), name: 'Aiman Azri', relation: 'Self', age: 31, phone: '012-345 6789', coverage: 'Active', emergency: false, stepGoal: 8000, steps: 6540 },
        { id: uid('FM'), name: 'Siti Aminah', relation: 'Spouse', age: 29, phone: '013-222 1188', coverage: 'Active', emergency: true, stepGoal: 7000, steps: 7420 },
        { id: uid('FM'), name: 'Adam Aiman', relation: 'Child', age: 5, phone: '', coverage: 'Active', emergency: false, stepGoal: 0, steps: 0 },
        { id: uid('FM'), name: 'Hajah Rokiah', relation: 'Parent', age: 63, phone: '019-876 5432', coverage: 'Pending', emergency: true, stepGoal: 5000, steps: 3120 }
      ],
      activity: [
        { d: daysAgo(0), who: 'Siti Aminah', t: 'Reached 7,000 steps goal' },
        { d: daysAgo(2), who: 'Aiman Azri', t: 'Used AI triage, then visited panel clinic (saved est. RM260)' },
        { d: daysAgo(4), who: 'Aiman Azri', t: 'Completed yearly blood test' },
        { d: daysAgo(6), who: 'Siti Aminah', t: 'Claim CLM-25102 submitted' }
      ],
      prevent: {
        date: today(), water: 5, waterGoal: 8, steps: 6540, stepGoal: 8000, sleep: 7.2, sleepGoal: 7.5,
        meds: [
          { id: uid('MD'), name: 'Vitamin D', time: '08:00', taken: true },
          { id: uid('MD'), name: 'Allergy tablet', time: '21:00', taken: false }
        ],
        checkups: [
          { id: uid('CK'), name: 'Dental check-up', due: daysAgo(-12), done: false },
          { id: uid('CK'), name: 'Blood pressure screening (Hajah Rokiah)', due: daysAgo(-3), done: false },
          { id: uid('CK'), name: 'Yearly blood test', due: daysAgo(4), done: true }
        ],
        week: [
          { d: daysAgo(6), steps: 5200, water: 6, sleep: 6.5 }, { d: daysAgo(5), steps: 7900, water: 8, sleep: 7.1 },
          { d: daysAgo(4), steps: 8600, water: 7, sleep: 7.8 }, { d: daysAgo(3), steps: 4300, water: 5, sleep: 6.2 },
          { d: daysAgo(2), steps: 9100, water: 8, sleep: 7.5 }, { d: daysAgo(1), steps: 7300, water: 6, sleep: 7.0 }
        ],
        bmi: null
      },
      wearable: Store_simWearable(),
      tele: { appointments: [
        { id: uid('AP'), doctorId: 'd2', date: daysAgo(38), time: '20:30', status: 'completed', reason: 'Sore throat', notes: 'Viral throat infection likely. Rest, fluids. e-MC 1 day (demo).' }
      ] },
      triage: { sessions: [] },
      notifSeen: 0,
      medical: { blood: 'O+', allergies: 'Penicillin', conditions: 'Mild asthma (childhood)', medications: 'Salbutamol inhaler when needed', notes: '', updated: daysAgo(30) },
      sharing: { doctorSummary: true, doctorWearable: true, doctorHistory: true, pharmacyAllergies: true, operatorStats: true },
      reports: [
        { id: uid('RP'), date: daysAgo(4), title: 'Full blood count', source: 'Klinik Panel Seksyen 7 (demo)', summary: 'Within normal range (demo report)' },
        { id: uid('RP'), date: daysAgo(160), title: 'Lipid profile', source: 'Health screening (demo)', summary: 'LDL slightly above target – recheck in 12 months (demo)' }
      ]
    };
  }

  const BOOT = window.__BOOT || {};
  const ACCOUNT = BOOT.user || { name: 'Aiman Azri', memberId: 'JG-2026-04821' };
  function personal(d) {
    // make the demo data belong to the signed-in account
    const old = d.user.name;
    d.user.name = ACCOUNT.name; d.user.memberId = ACCOUNT.memberId || d.user.memberId;
    const me = d.family.find((f) => f.relation === 'Self'); if (me) me.name = ACCOUNT.name;
    d.claims.forEach((c) => { if (c.patient === old) c.patient = ACCOUNT.name; });
    d.activity.forEach((a) => { if (a.who === old) a.who = ACCOUNT.name; });
    if (ACCOUNT.name !== 'Siti Aminah' && ACCOUNT.name !== 'Aiman Azri') { d.family = d.family.filter((f) => f.relation === 'Self'); d.activity = d.activity.filter((a) => a.who === ACCOUNT.name); d.claims = []; d.medical = { blood: '', allergies: '', conditions: '', medications: '', notes: '', updated: null }; d.reports = []; d.wearable = { source: null, readings: null, history: [], share: { hr: true, spo2: true, sleep: true, activity: true, hrv: true, temp: true } }; }
    if (ACCOUNT.name === 'Siti Aminah') { const sp = d.family.find((f) => f.relation === 'Spouse'); if (sp) sp.name = 'Aiman Azri'; d.medical = { blood: 'A+', allergies: '', conditions: '', medications: '', notes: '', updated: null }; }
    return d;
  }
  let data = BOOT.data && BOOT.data.version === 3 ? BOOT.data : null;
  const fresh = !data;
  if (!data) data = personal(seed());
  if (!data.medical) data.medical = { blood: '', allergies: '', conditions: '', medications: '', notes: '', updated: null };
  if (!data.sharing) data.sharing = { doctorSummary: true, doctorWearable: true, doctorHistory: true, pharmacyAllergies: true, operatorStats: true };
  if (!data.reports) data.reports = [];
  if (!data.wearable || !data.wearable.history || !data.wearable.history.length || data.wearable.history[0].hrv === undefined) { if (!data.wearable || data.wearable.source !== null) data.wearable = Store_simWearable(); }
  if (data.wearable && !data.wearable.share) data.wearable.share = { hr: true, spo2: true, sleep: true, activity: true, hrv: true, temp: true };

  // roll the daily tracker over to a new day
  if (data.prevent.date !== today()) {
    const p = data.prevent;
    p.week.push({ d: p.date, steps: p.steps, water: p.water, sleep: p.sleep });
    p.week = p.week.slice(-6);
    p.date = today(); p.water = 0; p.steps = 0;
    p.meds.forEach((m) => { m.taken = false; });
  }

  let timer = null, saving = false, dirty = false;
  async function push() {
    if (saving) { dirty = true; return; }
    saving = true;
    try {
      const r = await fetch('/api/data', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ data }) });
      if (r.status === 401) { location.href = '/login'; return; }
      if (!r.ok) throw new Error('save failed');
      document.body.classList.remove('offline');
    } catch (e) { document.body.classList.add('offline'); }
    saving = false;
    if (dirty) { dirty = false; push(); }
  }
  function save() {
    clearTimeout(timer); timer = setTimeout(push, 400);
    listeners.forEach((fn) => fn(data));
  }
  if (fresh) setTimeout(push, 50);
  function update(fn) { fn(data); save(); }
  function on(fn) { listeners.push(fn); }
  function reset() { data = personal(seed()); save(); }

  function addTx(type, label, amount) {
    data.wallet.tx.unshift({ id: uid('TX'), date: today(), type, label, amount });
    data.wallet.balance = Math.round((data.wallet.balance + amount) * 100) / 100;
  }
  function log(who, t) { data.activity.unshift({ d: today(), who, t }); data.activity = data.activity.slice(0, 40); }

  return { get: () => data, save, update, on, reset, uid, today, daysAgo, addTx, log, account: ACCOUNT, simWearable: Store_simWearable };
})();
