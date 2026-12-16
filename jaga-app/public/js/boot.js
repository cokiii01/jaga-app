/* Boot loader: checks the login, loads this user's data from the server, then loads the app modules in order. */
(async () => {
  const fail = (msg) => {
    document.body.insertAdjacentHTML('beforeend', `<div class="boot-msg"><p class="s15 w6">JAGA could not start</p><p class="s13 muted mt8">${msg}</p><a class="primary-btn mt16" href="/login">Go to sign in</a></div>`);
  };
  if (location.protocol === 'file:') { fail('Open JAGA through the server: run <b>node server.js</b> and go to http://localhost:3000'); return; }
  try {
    const me = await fetch('/api/me', { cache: 'no-store' });
    if (me.status === 401) { location.href = '/login'; return; }
    const user = (await me.json()).user;
    if (user.role !== 'patient') { location.href = { doctor: '/doctor', operator: '/operator', pharmacy: '/pharmacy' }[user.role] || '/login'; return; }
    const dr = await fetch('/api/data', { cache: 'no-store' });
    const data = dr.ok ? (await dr.json()).data : null;
    const ai = await fetch('/api/ai/status').then((r) => r.json()).catch(() => ({ online: false }));
    window.__BOOT = { user, data, ai };
  } catch (e) { fail('Cannot reach the JAGA server. Make sure <b>node server.js</b> is running.'); return; }

  const scripts = ['vendor/qrcode.js', 'js/store.js', 'js/ui.js', 'js/ai.js', 'js/app.js', 'js/call.js', 'js/assistant.js', 'js/wearable.js', 'js/triage.js', 'js/body.js', 'js/wallet.js', 'js/claims.js', 'js/family.js', 'js/prevent.js', 'js/tele.js', 'js/rx.js', 'js/records.js', 'js/membership.js', 'js/voice.js', 'js/extras.js'];
  for (const src of scripts) {
    await new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error(src)); document.body.appendChild(s); })
      .catch((e) => { fail('A file failed to load: ' + e.message); throw e; });
  }
  App.start();
  document.body.classList.add('ready');
})();
