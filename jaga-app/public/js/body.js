/* Body map: hologram figure (muscle / X-ray), pain area picker, vitals panels */
const Body = (() => {
  const PARTS = {
    Head: ['Head', 'Headache? The AI checks for danger signs (sudden worst headache, stiff neck, weakness) first.'],
    Chest: ['Chest', 'Chest pain can be serious. If it is strong, spreading or with breathlessness, go to emergency now.'],
    Stomach: ['Stomach', 'Stomach pain is often gastric or food related. The AI asks about fluids and blood before suggesting a clinic.'],
    Leg: ['Leg / knee', 'Sprain or joint pain? A panel clinic or physio is usually the right first step.']
  };
  let part = 'Stomach', mode = 'muscle';

  function vitals() {
    const w = Store.get().wearable;
    return w.readings;
  }
  function panel(icon, cls, val, lab, extra) {
    return `<div class="holo-panel"><span class="hp-ic ${cls}">${ic(icon)}</span><div class="grow"><p class="hp-val">${val}</p><p class="hp-lab">${lab}</p>${extra || ''}</div></div>`;
  }
  const ECG = '<svg class="ecg" viewBox="0 0 200 30" preserveAspectRatio="none" aria-hidden="true"><path d="M0 16h28l5-12 6 24 5-12h30l5-12 6 24 5-12h30l5-12 6 24 5-12h44"/></svg>';
  function renderPanels() {
    const v = vitals();
    const dash = '—';
    $('holo-left').innerHTML = [
      panel('heart', 'hc-red', v ? `<span class="live-bpm">${v.hr}</span> <small>BPM</small>` : dash, 'Heart rate', v ? ECG : ''),
      panel('drop', 'hc-blue', v ? v.spo2 + '<small>%</small>' : dash, 'Blood oxygen'),
      panel('steps', 'hc-vio', v ? v.steps.toLocaleString() + ' <small>steps</small>' : dash, 'Today')
    ].join('');
    $('holo-right').innerHTML = [
      panel('moon', 'hc-blue', v ? v.sleep + '<small>h</small>' : dash, 'Sleep'),
      panel('pulse', 'hc-teal', v ? v.activity : dash, 'Activity level'),
      panel('shield', 'hc-vio', v ? (v.hr > 100 || v.spo2 < 94 ? 'Check' : 'Normal') : dash, 'Vitals status')
    ].join('');
    const w = Store.get().wearable;
    $('holo-source').innerHTML = v ? `Readings: ${w.source === 'demo' ? 'demonstration data' : 'entered manually'} · not from a connected smartwatch · <a class="teal" href="#wearable">change</a>` : 'No readings yet · <a class="teal" href="#wearable">load demo data or enter readings</a>';
  }
  function renderParts() {
    $('parts').innerHTML = Object.keys(PARTS).map((k) => `<button type="button" class="chip ${k === part ? 'on' : ''}" data-p="${k}">${PARTS[k][0]}</button>`).join('');
    qsa('#body .hot').forEach((g) => g.classList.toggle('on', g.dataset.part === part));
    $('part-title').textContent = PARTS[part][0];
    $('part-hint').textContent = PARTS[part][1];
  }
  function setMode(m) {
    mode = m;
    qsa('#body-mode button').forEach((b) => b.classList.toggle('on', b.dataset.m === m));
    const svg = qs('#body .bodysvg');
    svg.classList.toggle('mode-xray', m === 'xray');
  }
  $('parts').addEventListener('click', (e) => { const b = e.target.closest('.chip'); if (b) { part = b.dataset.p; renderParts(); } });
  $('body-mode').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) setMode(b.dataset.m); });
  $('part-go').onclick = () => {
    Assistant.setArea(PARTS[part][0]);
    if (part === 'Chest') toast('If chest pain is strong or with breathlessness, call 999 now.', 'warn');
  };
  App.register('body', { render() { renderParts(); renderPanels(); setMode(mode); } });
  return { renderPanels };
})();
