/* App shell: navigation, routing, home dashboard, notifications, settings */
const App = (() => {
  const modules = {};
  const NAV = [
    { sec: 'Overview', id: 'home', label: 'Home', icon: 'home' },
    { sec: 'Care', id: 'assistant', label: 'Care navigator', icon: 'pulse' },
    { sec: 'Care', id: 'tele', label: 'Consultations', icon: 'video' },
    { sec: 'Care', id: 'pharmacy', label: 'Pharmacy', icon: 'rx' },
    { sec: 'Health', id: 'wearable', label: 'Wearable', icon: 'device' },
    { sec: 'Health', id: 'records', label: 'Medical records', icon: 'records' },
    { sec: 'Health', id: 'prevent', label: 'Wellbeing', icon: 'leaf' },
    { sec: 'Takaful', id: 'membership', label: 'Membership', icon: 'card' },
    { sec: 'Takaful', id: 'claims', label: 'Claims', icon: 'file' },
    { sec: 'Takaful', id: 'wallet', label: 'Health wallet', icon: 'wallet' },
    { sec: 'Takaful', id: 'family', label: 'Family', icon: 'users' },
    { sec: 'Takaful', id: 'takaful', label: 'How JAGA works', icon: 'shield' }
  ];
  const TABS = ['home', 'tele', 'assistant', 'pharmacy'];
  const PARENT = { body: 'assistant' };
  let current = null;

  function register(id, mod) { modules[id] = mod; }

  function renderNav() {
    let sec = '';
    $('nav-links').innerHTML = NAV.map((n) => { const h = n.sec !== sec ? `<p class="nav-label">${n.sec}</p>` : ''; sec = n.sec; return h + `<a href="#${n.id}" class="nav-item" data-tab="${n.id}">${ic(n.icon)}<span>${n.label}</span></a>`; }).join('');
    const short = { home: 'Home', tele: 'Consult', pharmacy: 'Pharmacy' };
    $('tabbar').innerHTML = TABS.map((id) => id === 'assistant'
      ? `<a href="#assistant" class="feel-tab" data-tab="assistant" aria-label="I'm not feeling well">${ic('pulse')}<span>Unwell?</span></a>`
      : `<a href="#${id}" data-tab="${id}">${ic(NAV.find((x) => x.id === id).icon)}<span>${short[id]}</span></a>`).join('') +
      `<button type="button" id="more-btn" data-tab="more">${ic('more')}<span>More</span></button>`;
    $('more-btn').onclick = () => {
      openModal('Menu', `<div class="more-grid">${NAV.filter((n) => !TABS.includes(n.id)).concat([{ id: 'emergency', label: 'Emergency', icon: 'alert' }]).map((n) => `<a href="#${n.id}" class="more-item" data-close>${ic(n.icon)}<span>${n.label}</span></a>`).join('')}<button type="button" class="more-item" id="more-theme">${ic('sun')}<span>${Theme.get() === 'light' ? 'Dark' : 'Light'} theme</span></button><button type="button" class="more-item" id="more-settings">${ic('cog')}<span>Settings</span></button></div>`, (b) => {
        b.querySelector('#more-settings').onclick = () => { closeModal(); openSettings(); };
        b.querySelector('#more-theme').onclick = () => { Theme.toggle(); closeModal(); };
      });
    };
  }

  function route() {
    let id = (location.hash || '#home').slice(1).split('?')[0];
    if (!$(id) || !$(id).classList.contains('screen')) id = 'home';
    const changed = id !== current;
    current = id;
    qsa('.screen').forEach((s) => s.classList.toggle('on', s.id === id));
    const tab = PARENT[id] || id;
    qsa('[data-tab]').forEach((a) => a.classList.toggle('on', a.dataset.tab === tab || (a.dataset.tab === 'more' && !TABS.includes(tab))));
    if (modules[id] && modules[id].render) modules[id].render();
    if (id === 'home') renderHome();
    if (id === 'emergency') renderEmergency();
    if (changed) window.scrollTo(0, 0);
    $('notif-panel').hidden = true;
  }

  /* ---------------- home ---------------- */
  function renderHome() {
    const d = Store.get(), u = d.user;
    $('hero-name').textContent = u.name.split(' ')[0];
    $('home-date').textContent = new Date().toLocaleDateString('en-MY', { weekday: 'long', day: 'numeric', month: 'long' });
    $('home-mcard').innerHTML = `<div class="row between"><span class="brand-mark">JAGA</span><span class="s11" style="opacity:.7">Takaful · demo</span></div>
      <p class="s11 mt16" style="opacity:.7">Member</p><p class="s15 w6">${esc(u.name)}</p>
      <div class="row between mt12"><span class="mono s12">${esc(u.memberId)}</span><span class="s12">${esc(u.plan)}</span></div>`;
    // wearable overview
    const w = Wearable.summary();
    $('wear-status').innerHTML = w ? `<span class="dot ${w.source === 'Simulation mode' ? 'live' : ''}"></span> ${esc(w.source)} · synced ${Wearable.ago(w.lastSync)}` : 'No device connected · Connect';
    if (w) {
      $('home-metrics').innerHTML = Wearable.METRICS.slice(0, 4).map((m) => {
        const v = w.readings[m.k], b = w.baseline[m.k], c = w.compare(v, b);
        const hist = w.history.map((x) => x[m.k]).filter((x) => typeof x === 'number');
        return `<a href="#wearable" class="metric"><div class="row between"><span class="s12 muted">${m.label}</span><span class="hp-ic ${m.cls}">${ic(m.icon)}</span></div>
          <p class="mv mt8">${v === undefined ? '—' : `<span class="${m.k === 'hr' ? 'w-hr' : ''}">${m.fmt(v)}</span>`} <small class="s12 muted">${m.unit}</small></p>
          ${Chart.spark(hist, { w: 200, h: 34, band: b ? [b.lo, b.hi] : null, color: c.cls === 'red' ? 'var(--danger)' : 'var(--accent)' })}
          <p class="s11 ${c.cls === 'red' ? 'red' : 'muted'} mt4">${c.txt}</p></a>`;
      }).join('');
    } else {
      $('home-metrics').innerHTML = `<div class="metric span-all"><p class="s13 w6">No health data yet</p><p class="s12 muted mt4">Connect simulation mode or enter readings manually to see heart rate, oxygen, sleep and activity here. JAGA never shows readings from a device that is not connected.</p><a href="#wearable" class="ghost-btn sm mt12">Set up wearable</a></div>`;
    }
    // upcoming
    const up = [];
    d.tele.appointments.filter((a) => a.status === 'upcoming' || a.status === 'requested').sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).slice(0, 3)
      .forEach((a) => up.push(`<a href="#tele" class="list-row">${ic('video', 'teal')}<div class="grow"><p class="s13 w5">${esc(a.doctorName || 'Doctor')}</p><p class="s11 muted">${fmtShort(a.date)}, ${a.time} · video consultation</p></div><span class="tag ${a.status === 'requested' ? 'st-review' : 'st-approved'}">${a.status === 'requested' ? 'Waiting for doctor' : a.date === Store.today() ? 'Confirmed · today' : 'Confirmed'}</span></a>`));
    (d.rxCache || []).filter((r) => ['issued', 'reserved', 'preparing', 'ready', 'verified'].includes(r.status)).slice(0, 2)
      .forEach((r) => up.push(`<a href="#pharmacy" class="list-row">${ic('rx', 'teal')}<div class="grow"><p class="s13 w5">${esc(r.items.join(', '))}</p><p class="s11 muted">${r.status === 'issued' ? 'Choose a pharmacy for pickup' : esc(r.pharmacyName || '')}${r.pickupAt ? ' · ' + r.pickupAt.replace('T', ' ') : ''}</p></div><span class="tag st-${r.status}">${Rx.label(r.status)}</span></a>`));
    d.claims.filter((c) => c.status === 'submitted' || c.status === 'review').slice(0, 1).forEach((c) => up.push(`<a href="#claims" class="list-row">${ic('file', 'teal')}<div class="grow"><p class="s13 w5">Claim ${c.id}</p><p class="s11 muted">${Claims.statusLabel(c.status)}</p></div></a>`));
    $('home-upcoming').innerHTML = up.join('') || '<p class="s13 muted">No appointments or prescriptions in progress.</p>';
    // recent consultations + activity
    const docPhoto = (id) => (typeof Tele !== 'undefined' && (Tele.doctors().find((x) => x.id === id) || {}).photo) || null;
    const past = d.tele.appointments.filter((a) => a.status === 'completed').sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time)).slice(0, 3);
    $('home-consults').innerHTML = past.map((a) => `<a href="#tele" class="list-row">${docPhoto(a.doctorId) ? photo(docPhoto(a.doctorId), { w: 96, cls: 'avatar-ph sm' }) : ic('video', 'teal')}<div class="grow"><p class="s13 w5">${esc(a.doctorName || 'Doctor')}</p><p class="s11 muted">${fmtShort(a.date)} · ${esc((a.reason || '').slice(0, 60))}</p></div><span class="tag st-collected">Completed</span></a>`).join('') || '<div class="empty-mini"><p class="s13 muted">No consultations yet.</p><a href="#tele" class="link s13">Request a doctor</a></div>';
    $('home-recent').innerHTML = d.activity.slice(0, 5).map((x) => `<div class="list-row"><span class="mini-ic">${ic('history')}</span><div class="grow"><p class="s13">${esc(x.t)}</p><p class="s11 muted">${fmtShort(x.d)} · ${esc(x.who)}</p></div></div>`).join('') || '<p class="s13 muted">Nothing yet. Your bookings, claims and check-ins will appear here.</p>';
    if (!$('home-photo').firstChild) $('home-photo').innerHTML = photo('review', { w: 700 });
    // meds
    const meds = d.prevent.meds;
    $('home-meds').innerHTML = meds.length ? meds.slice(0, 4).map((m) => `<div class="list-row"><span class="mini-ic">${ic('pill')}</span><div class="grow"><p class="s13 w5">${esc(m.name)}</p><p class="s11 muted">${m.time}</p></div>${m.taken ? '<span class="tag low">Taken</span>' : `<button class="ghost-btn sm" data-take="${esc(m.name)}">Mark taken</button>`}</div>`).join('') : '<p class="s13 muted">No medication reminders. <a href="#prevent" class="teal">Add one</a></p>';
    qsa('[data-take]').forEach((b) => { b.onclick = () => { Store.update((s) => { const m = s.prevent.meds.find((x) => x.name === b.dataset.take && !x.taken); if (m) m.taken = true; }); toast('Marked as taken', 'ok'); }; });
    // benefits (demo)
    $('home-benefits').innerHTML = Membership.BENEFITS.slice(0, 3).map((b) => `<div class="list-row"><span class="mini-ic">${ic(b.icon)}</span><div class="grow"><p class="s13 w5">${b.t}</p><p class="s11 muted">${b.v}</p></div></div>`).join('') + '<p class="s11 muted2 mt8">Demo plan · not a real contract</p>';
  }

  function renderEmergency() {
    const d = Store.get();
    const list = d.family.filter((f) => f.emergency && f.phone);
    $('sos-contacts').innerHTML = list.length ? list.map((f) => `<div class="list-row"><span class="mem sm" style="background:${Family.color(f.name)}">${esc(Family.initials(f.name))}</span><div class="grow"><p class="s13 w5">${esc(f.name)}</p><p class="s11 muted">${esc(f.relation)} · ${esc(f.phone)}</p></div><a class="ghost-btn sm" href="tel:${esc(f.phone.replace(/\s/g, ''))}">${ic('phone')}Call</a></div>`).join('') : '<p class="s13 muted">No emergency contacts yet. Add one in <a class="teal" href="#family">Family</a>.</p>';
    $('sos-card').textContent = d.user.plan + ' · Member ID ' + d.user.memberId + ' (demo)';
  }

  /* ---------------- notifications ---------------- */
  function notifications() {
    const d = Store.get(), n = [];
    d.prevent.meds.filter((m) => !m.taken).forEach((m) => n.push({ icon: 'pill', t: `Take ${m.name} at ${m.time}`, h: '#prevent' }));
    d.prevent.checkups.filter((c) => !c.done && c.due <= Store.daysAgo(-7)).forEach((c) => n.push({ icon: 'cal', t: `${c.name} due ${fmtShort(c.due)}`, h: '#prevent' }));
    d.tele.appointments.filter((a) => a.status === 'upcoming').forEach((a) => n.push({ icon: 'video', t: `Confirmed: video call with ${a.doctorName || 'doctor'} ${fmtShort(a.date)} ${a.time}`, h: '#tele' }));
    d.tele.appointments.filter((a) => a.status === 'requested').forEach((a) => n.push({ icon: 'clock', t: `Waiting for ${a.doctorName || 'doctor'} to accept (${fmtShort(a.date)} ${a.time})`, h: '#tele' }));
    d.tele.appointments.filter((a) => a.status === 'declined' && a.date >= Store.today()).forEach((a) => n.push({ icon: 'alert', t: `${a.doctorName || 'Doctor'} declined ${fmtShort(a.date)} ${a.time} – choose another time`, h: '#tele' }));
    (d.rxCache || []).forEach((r) => { if (r.status === 'issued') n.push({ icon: 'rx', t: 'New prescription – choose a pharmacy', h: '#pharmacy' }); if (r.status === 'ready') n.push({ icon: 'rx', t: 'Medicine ready at ' + (r.pharmacyName || 'pharmacy'), h: '#pharmacy' }); });
    d.claims.filter((c) => c.status !== 'approved' && c.status !== 'rejected').forEach((c) => n.push({ icon: 'file', t: `Claim ${c.id}: ${Claims.statusLabel(c.status)}`, h: '#claims' }));
    return n;
  }
  function renderBell() {
    const n = notifications();
    $('bell-badge').hidden = !n.length;
    $('bell-badge').textContent = n.length;
    $('notif-panel').innerHTML = `<p class="s13 w6 mb8">Notifications</p>` + (n.length ? n.map((x) => `<a href="${x.h}" class="list-row">${ic(x.icon, 'teal')}<span class="s13">${esc(x.t)}</span></a>`).join('') : '<p class="s13 muted">You are all caught up.</p>');
  }

  /* ---------------- settings ---------------- */
  function openSettings() {
    const s = JagaAI.load(), d = Store.get(), st = JagaAI.status();
    openModal('Settings', `
      <p class="s12 muted">Signed in as</p><p class="s15 w6">${esc(Store.account.name)}</p><p class="s12 muted">${esc(Store.account.loginId || '')} · Member ID ${esc(d.user.memberId)}</p>
      <label class="lbl" for="set-name">Display name</label><input class="field" id="set-name" value="${esc(d.user.name)}" maxlength="60">
      <label class="lbl">Assistant language</label><div class="seg small" id="set-lang"><button type="button" data-l="en" class="${(d.user.lang || 'en') === 'en' ? 'on' : ''}">English</button><button type="button" data-l="ms" class="${d.user.lang === 'ms' ? 'on' : ''}">Bahasa Melayu</button></div>
      <div class="divider"></div>
      <p class="s13 w5">AI engine</p>
      <div class="list-row mt8"><span class="gicon ${st.online ? 'g3' : 'g1'} sm">${ic('pulse')}</span><div class="grow"><p class="s13 w5">${st.online ? st.engine + ' connected on the server' : 'Offline AI (built in)'}</p><p class="s11 muted">${st.online ? 'API key is kept safely in the server .env file' : 'To use Claude or Gemini, add ANTHROPIC_API_KEY or GEMINI_API_KEY to the server .env file and restart.'}</p></div></div>
      ${st.online ? `<label class="check"><input type="checkbox" id="set-online" ${s.engine !== 'offline' ? 'checked' : ''}> Use ${esc(st.engine)} (falls back to offline AI on error)</label>` : ''}
      <p class="s12 mt8" id="ai-test-msg"></p>
      <div class="row gap8 mt12"><button class="ghost-btn" id="ai-test">Test AI</button><button class="primary-btn grow" id="settings-save">Save</button></div>
      <div class="divider"></div>
      <p class="s13 w5">Demo data</p><p class="s12 muted lh mt4">Your records are simulated and saved to your JAGA account. Reset to restart the pitch demo.</p>
      <div class="row gap8 mt8 wrap"><button class="danger-ghost" id="reset-demo">${ic('history')}Reset my demo data</button><button class="ghost-btn" id="set-logout">Sign out</button></div>`, (b) => {
      let lang = d.user.lang || 'en';
      b.querySelector('#set-lang').onclick = (e) => { const x = e.target.closest('button'); if (!x) return; lang = x.dataset.l; qsa('#set-lang button', b).forEach((y) => y.classList.toggle('on', y === x)); };
      b.querySelector('#ai-test').onclick = async () => {
        const on = b.querySelector('#set-online'); JagaAI.save({ engine: on && !on.checked ? 'offline' : 'auto' });
        const m = b.querySelector('#ai-test-msg'); m.className = 's12 mt8 muted'; m.textContent = 'Testing…';
        const r = await JagaAI.triage([{ role: 'user', content: 'mild runny nose since this morning' }], { symptoms: [], pain: 1, duration: 'today' }, 'en');
        const ok = !String(r.source).includes('unavailable');
        m.className = 's12 mt8 ' + (ok ? 'teal' : 'red'); m.textContent = ok ? 'Working. Answer came from ' + r.source + '.' : 'Online AI failed. Offline AI will be used.';
      };
      b.querySelector('#settings-save').onclick = () => {
        const on = b.querySelector('#set-online'); JagaAI.save({ engine: on && !on.checked ? 'offline' : 'auto' });
        const name = b.querySelector('#set-name').value.trim();
        if (name.length < 2) return fieldError(b, 'set-name', 'Enter a name');
        Store.update((d2) => { const old = d2.user.name; d2.user.name = name; const me = d2.family.find((f) => f.relation === 'Self'); if (me) me.name = name; d2.claims.forEach((c) => { if (c.patient === old) c.patient = name; }); });
        Assistant.setLang(lang);
        closeModal(); toast('Settings saved', 'ok'); refreshTop(); route();
      };
      b.querySelector('#reset-demo').onclick = () => confirmBox('Reset your demo data? Wallet, claims, family, goals and AI history go back to the start. Appointments stay.', 'Reset', () => { Store.reset(); toast('Demo data reset', 'ok'); refreshTop(); route(); });
      b.querySelector('#set-logout').onclick = logout;
    });
  }
  async function logout() {
    try { await fetch('/api/logout', { method: 'POST' }); } catch (e) {}
    location.href = '/login';
  }

  function refreshTop() {
    const d = Store.get();
    $('top-name').textContent = d.user.name;
    $('top-initials').textContent = Family.initials(d.user.name);
    const h = new Date().getHours();
    $('top-greet').textContent = 'Assalamualaikum · ' + (h < 12 ? 'Good morning' : h < 19 ? 'Good afternoon' : 'Good evening');
    $('ai-engine') && ($('ai-engine').textContent = 'AI: ' + JagaAI.label());
    renderBell();
  }

  function start() {
    renderNav();
    window.addEventListener('hashchange', route);
    $('bell').onclick = (e) => { e.stopPropagation(); renderBell(); $('notif-panel').hidden = !$('notif-panel').hidden; };
    document.addEventListener('click', (e) => { if (!e.target.closest('#notif-panel') && !e.target.closest('#bell')) $('notif-panel').hidden = true; });
    $('open-settings').onclick = openSettings;
    $('ai-engine').onclick = openSettings;
    $('logout').onclick = logout;
    const themeLbl = () => { $('theme-label').textContent = Theme.get() === 'light' ? 'Dark theme' : 'Light theme'; };
    $('theme-btn').onclick = Theme.toggle; themeLbl();
    document.addEventListener('themechange', () => { themeLbl(); if (current && modules[current] && modules[current].render) route(); });
    const feel = (e) => { e.preventDefault(); Triage.start(''); };
    $('feel-cta').onclick = feel; $('nav-feel').onclick = feel;
    $('tabbar').addEventListener('click', (e) => { if (e.target.closest('.feel-tab')) feel(e); });
    const ask = () => { const t = $('home-ask').value.trim(); $('home-ask').value = ''; if (t) Triage.start(t); else Triage.start(''); };
    $('home-ask-btn').onclick = ask;
    $('home-ask').addEventListener('keydown', (e) => { if (e.key === 'Enter') ask(); });
    $('home-voice').onclick = () => { location.hash = '#assistant'; Assistant.mode('chat'); setTimeout(() => JagaVoice.open(true), 150); };
    Store.on(() => { renderBell(); if (current === 'home') renderHome(); });
    refreshTop();
    route();
  }

  return { register, start, route, openSettings, refreshTop, current: () => current };
})();
