/* Real video consultation with WebRTC.
   Signaling goes through the JAGA server (Server-Sent Events). Media flows browser-to-browser.
   The doctor always makes the offer; the patient answers. */
const Call = (() => {
  const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }];
  let s = null; // active call state

  const el = () => document.getElementById('call');
  const h = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const svg = (p) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
  const I = {
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    mute: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M3 3l18 18"/>',
    cam: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3"/>',
    camoff: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3M3 3l18 18"/>',
    chat: '<path d="M4 5h16v11H8l-4 4z"/>',
    end: '<path d="M3 15c5-5 13-5 18 0l-2 3-4-2v-3a10 10 0 0 0-6 0v3l-4 2z"/>',
    send: '<path d="M5 12h14M13 6l6 6-6 6"/>'
  };
  const initials = (n) => String(n || '?').replace(/^Dr\.?\s*/i, '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');

  function status(t, ok) { const x = document.getElementById('call-status'); if (x) { x.textContent = t; x.className = 's12 mt8 ' + (ok ? 'teal' : 'muted'); } }
  function chatLine(who, text, me) {
    const box = document.getElementById('call-msgs'); if (!box) return;
    const m = document.createElement('div'); m.className = 'msg ' + (me ? 'user' : 'ai');
    m.textContent = (me ? '' : who + ': ') + text; box.appendChild(m); box.scrollTop = box.scrollHeight;
  }
  async function signal(type, data) {
    if (!s) return;
    try { await fetch(`/api/signal/${s.room}/send`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ from: s.peer, type, data }) }); } catch (e) {}
  }

  function newPeer() {
    if (s.pc) { try { s.pc.close(); } catch (e) {} }
    const pc = new RTCPeerConnection({ iceServers: ICE });
    s.pc = pc; s.pending = []; s.remoteSet = false;
    if (s.local) s.local.getTracks().forEach((t) => pc.addTrack(t, s.local));
    else { pc.addTransceiver('audio', { direction: 'recvonly' }); pc.addTransceiver('video', { direction: 'recvonly' }); }
    pc.onicecandidate = (e) => { if (e.candidate) signal('ice', e.candidate); };
    pc.ontrack = (e) => {
      const v = document.getElementById('remote-video');
      if (v && v.srcObject !== e.streams[0]) { v.srcObject = e.streams[0]; el().classList.add('has-remote'); }
    };
    pc.onconnectionstatechange = () => {
      const st = pc.connectionState;
      if (st === 'connected') { status('Connected · secure peer-to-peer', true); if (!s.started) { s.started = Date.now(); } }
      else if (st === 'connecting') status('Connecting…');
      else if (st === 'disconnected') status('Connection unstable…');
      else if (st === 'failed') status('Could not connect. Both devices must be online; some networks need a TURN server.');
    };
    return pc;
  }
  async function makeOffer() {
    const pc = newPeer();
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    signal('offer', pc.localDescription);
    status('Calling ' + s.otherName + '…');
  }
  async function onSignal(m) {
    if (!s) return;
    if (m.type === 'offer' && s.role === 'patient') {
      const pc = newPeer();
      await pc.setRemoteDescription(m.data); s.remoteSet = true;
      for (const c of s.pending) await pc.addIceCandidate(c).catch(() => {});
      s.pending = [];
      const ans = await pc.createAnswer();
      await pc.setLocalDescription(ans);
      signal('answer', pc.localDescription);
    } else if (m.type === 'answer' && s.role === 'doctor' && s.pc) {
      await s.pc.setRemoteDescription(m.data); s.remoteSet = true;
      for (const c of s.pending) await s.pc.addIceCandidate(c).catch(() => {});
      s.pending = [];
    } else if (m.type === 'ice') {
      if (s.pc && s.remoteSet) s.pc.addIceCandidate(m.data).catch(() => {}); else s.pending.push(m.data);
    } else if (m.type === 'chat') chatLine(m.name, String(m.data || '').slice(0, 500), false);
    else if (m.type === 'state') { const b = document.getElementById('remote-badges'); if (b) b.textContent = (m.data && m.data.mic === false ? 'Muted ' : '') + (m.data && m.data.cam === false ? '· Camera off' : ''); }
    else if (m.type === 'bye') { status(s.otherName + ' left the call'); el().classList.remove('has-remote'); }
  }

  async function open(opts) {
    // opts: { room, role: 'doctor'|'patient', me, other, subtitle, onEnd(seconds), endLabel }
    if (s) return;
    s = { room: opts.room, role: opts.role, otherName: opts.other, peer: (crypto.randomUUID ? crypto.randomUUID() : String(Math.random())).replace(/-/g, '').slice(0, 16), onEnd: opts.onEnd, started: null, mic: true, cam: true };
    const c = el();
    c.innerHTML = `
      <div class="call-main">
        <video id="remote-video" class="remote-video" autoplay playsinline></video>
        <div class="call-doc"><div class="call-ring"></div><span class="mem xl" style="background:linear-gradient(135deg,#7E9783,#1FC2B4)">${h(initials(opts.other))}</span>
          <p class="s20 w6 mt16">${h(opts.other)}</p><p class="s12 muted">${h(opts.subtitle || '')}</p><p class="s12 mt8 muted" id="call-status">Starting camera…</p></div>
        <div class="call-top"><span class="pill ok">● Live video consultation</span><div class="row gap8"><span class="pill" id="remote-badges"></span><span class="pill" id="call-time">00:00</span></div></div>
        <div class="call-self"><video id="self-video" autoplay muted playsinline></video><p class="s11 muted" id="self-note">You</p></div>
        <div class="call-chat card" id="call-chat"><p class="s13 w6 mb8">Chat</p><div class="call-msgs" id="call-msgs"></div><div class="composer sm"><input id="call-in" placeholder="Type a message…" aria-label="Chat message" maxlength="500"><button class="roundbtn sm" id="call-send" aria-label="Send">${svg(I.send)}</button></div></div>
      </div>
      <div class="call-bar"><button class="call-btn" id="c-mic" aria-label="Mute microphone">${svg(I.mic)}</button><button class="call-btn" id="c-cam" aria-label="Turn camera off">${svg(I.cam)}</button><button class="call-btn" id="c-chat" aria-label="Show chat">${svg(I.chat)}</button><button class="call-btn end" id="c-end" aria-label="${h(opts.endLabel || 'End call')}">${svg(I.end)}</button></div>`;
    c.hidden = false; document.body.classList.add('noscroll');

    // media
    try { s.local = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch (e) {
      try { s.local = await navigator.mediaDevices.getUserMedia({ audio: true }); document.getElementById('self-note').textContent = 'Audio only (no camera)'; s.cam = false; }
      catch (e2) { s.local = null; document.getElementById('self-note').textContent = 'No camera or mic allowed – you can still see, hear and chat'; }
    }
    if (!s) return; // closed while waiting
    if (s.local) { document.getElementById('self-video').srcObject = s.local; c.classList.add('has-self'); }
    status('Waiting for ' + opts.other + ' to join…');

    // signaling
    s.es = new EventSource(`/api/signal/${s.room}/stream?peer=${s.peer}`);
    s.es.addEventListener('welcome', (e) => { const d = JSON.parse(e.data); if (s.role === 'doctor' && d.others.some((o) => o.role === 'patient')) makeOffer(); });
    s.es.addEventListener('peer-joined', (e) => { const d = JSON.parse(e.data); chatLine('JAGA', d.name + ' joined', false); if (s.role === 'doctor' && d.role === 'patient') makeOffer(); });
    s.es.addEventListener('peer-left', () => { status(s.otherName + ' left. Waiting for them to rejoin…'); c.classList.remove('has-remote'); if (s.pc) { try { s.pc.close(); } catch (e) {} s.pc = null; } });
    s.es.addEventListener('signal', (e) => onSignal(JSON.parse(e.data)));
    s.es.addEventListener('appt', (e) => { const d = JSON.parse(e.data); if (d.status === 'completed' && s.role === 'patient') { status('The doctor has finished the consultation.'); setTimeout(() => close(true), 1500); } });
    s.es.onerror = () => status('Reconnecting to the call server…');

    s.timer = setInterval(() => { const t = document.getElementById('call-time'); if (t && s && s.started) { const sec = Math.round((Date.now() - s.started) / 1000); t.textContent = String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0'); } }, 1000);

    const sendChat = () => { const i = document.getElementById('call-in'); const t = i.value.trim(); if (!t) return; i.value = ''; chatLine('You', t, true); signal('chat', t); };
    document.getElementById('call-send').onclick = sendChat;
    document.getElementById('call-in').addEventListener('keydown', (e) => { if (e.key === 'Enter') sendChat(); });
    document.getElementById('c-chat').onclick = () => document.getElementById('call-chat').classList.toggle('hide');
    document.getElementById('c-mic').onclick = () => {
      s.mic = !s.mic; if (s.local) s.local.getAudioTracks().forEach((t) => { t.enabled = s.mic; });
      const b = document.getElementById('c-mic'); b.classList.toggle('off', !s.mic); b.innerHTML = svg(s.mic ? I.mic : I.mute); signal('state', { mic: s.mic, cam: s.cam });
    };
    document.getElementById('c-cam').onclick = () => {
      if (!s.local || !s.local.getVideoTracks().length) return;
      s.cam = !s.cam; s.local.getVideoTracks().forEach((t) => { t.enabled = s.cam; });
      const b = document.getElementById('c-cam'); b.classList.toggle('off', !s.cam); b.innerHTML = svg(s.cam ? I.cam : I.camoff); signal('state', { mic: s.mic, cam: s.cam });
    };
    document.getElementById('c-end').onclick = () => close(false);
  }

  function close(remoteEnded) {
    if (!s) return;
    const st = s; s = null;
    if (!remoteEnded) fetch(`/api/signal/${st.room}/send`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ from: st.peer, type: 'bye' }) }).catch(() => {});
    clearInterval(st.timer);
    if (st.es) st.es.close();
    if (st.pc) { try { st.pc.close(); } catch (e) {} }
    if (st.local) st.local.getTracks().forEach((t) => t.stop());
    const c = el(); c.hidden = true; c.innerHTML = ''; c.classList.remove('has-remote', 'has-self');
    document.body.classList.remove('noscroll');
    const secs = st.started ? Math.round((Date.now() - st.started) / 1000) : 0;
    if (st.onEnd) st.onEnd(secs, !!st.started);
  }
  return { open, close, active: () => !!s };
})();
