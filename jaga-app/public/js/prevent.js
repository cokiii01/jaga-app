/* Preventive health centre: goals, water, steps, sleep, meds, check-ups, BMI, weekly chart, achievements */
const Prevent = (() => {
  function achievements(d) {
    const p = d.prevent;
    const week = p.week.concat([{ steps: p.steps, water: p.water, sleep: p.sleep }]);
    return [
      { id: 'hydra', icon: 'drop', name: 'Hydration Hero', desc: 'Drink 8 glasses in a day', ok: p.water >= 8 || week.some((w) => w.water >= 8) },
      { id: 'steps', icon: 'steps', name: 'Step Master', desc: 'Walk 8,000+ steps in a day', ok: week.some((w) => w.steps >= 8000) },
      { id: 'sleep', icon: 'moon', name: 'Well Rested', desc: '7+ hours sleep, 5 days', ok: week.filter((w) => w.sleep >= 7).length >= 5 },
      { id: 'smart', icon: 'pulse', name: 'Smart Patient', desc: 'Use AI triage before a visit', ok: d.triage.sessions.length > 0 || d.activity.some((a) => /triage|AI check/i.test(a.t)) },
      { id: 'check', icon: 'cal', name: 'Check-up Champ', desc: 'Complete a health check-up', ok: p.checkups.some((c) => c.done) },
      { id: 'meds', icon: 'pill', name: 'On Time', desc: 'Take all medicine today', ok: p.meds.length > 0 && p.meds.every((m) => m.taken) }
    ];
  }
  function bmiInfo(b) {
    if (b < 18.5) return ['Underweight', '#858B83'];
    if (b < 23) return ['Healthy range', '#C5D7C3'];
    if (b < 27.5) return ['Overweight', '#D9BBAA'];
    return ['Obese range', '#C9907E'];
  }

  function render() {
    const d = Store.get(), p = d.prevent;
    const ach = achievements(d);
    const goals = [
      { k: 'water', icon: 'drop', label: 'Water', val: `${p.water}/${p.waterGoal}`, unit: 'glasses', pct: p.water / p.waterGoal, color: '#A8BCA8' },
      { k: 'steps', icon: 'steps', label: 'Steps', val: p.steps.toLocaleString(), unit: 'of ' + p.stepGoal.toLocaleString(), pct: p.steps / p.stepGoal, color: '#7E9783' },
      { k: 'sleep', icon: 'moon', label: 'Sleep', val: p.sleep + 'h', unit: 'of ' + p.sleepGoal + 'h', pct: p.sleep / p.sleepGoal, color: '#C9907E' }
    ];
    const week = p.week.concat([{ d: Store.today(), steps: p.steps, water: p.water, sleep: p.sleep }]).slice(-7);
    const bmi = p.bmi;
    $('prevent-body').innerHTML = `
      <div class="goal-cards">${goals.map((g) => `<div class="card goal-card"><div class="ring-wrap">${Chart.ring(g.pct, 88, g.color, g.label + ' progress')}<span class="ring-txt">${ic(g.icon)}</span></div><div><p class="s12 muted">${g.label}</p><p class="s22 w6">${g.val}</p><p class="s11 muted2">${g.unit}</p></div></div>`).join('')}
        <div class="card goal-card"><div class="ring-wrap">${Chart.ring(ach.filter((a) => a.ok).length / ach.length, 88, '#D9BBAA', 'Achievements')}<span class="ring-txt">${ic('trophy')}</span></div><div><p class="s12 muted">Achievements</p><p class="s22 w6">${ach.filter((a) => a.ok).length}/${ach.length}</p><p class="s11 muted2">unlocked</p></div></div></div>
      <div class="cols mt16">
        <div class="col">
          <div class="card"><div class="card-head"><h2>Water intake</h2><span class="s11 muted2">Manual entry</span></div>
            <div class="glasses">${Array.from({ length: p.waterGoal }, (_, i) => `<span class="glass ${i < p.water ? 'full' : ''}">${ic('drop')}</span>`).join('')}</div>
            <div class="row gap8 mt12"><button class="ghost-btn" id="w-minus" aria-label="Remove a glass">−</button><button class="primary-btn grow" id="w-plus">+ 1 glass</button></div></div>
          <div class="card mt12"><div class="card-head"><h2>Steps and sleep today</h2><span class="s11 muted2">Manual entry</span></div>
            <div class="form-grid"><div><label class="lbl">Steps</label><input class="field" type="number" min="0" id="in-steps" value="${p.steps}"></div><div><label class="lbl">Sleep (hours)</label><input class="field" type="number" min="0" max="24" step="0.1" id="in-sleep" value="${p.sleep}"></div></div>
            <button class="ghost-btn full mt12" id="save-ss">Save today</button></div>
          <div class="card mt12"><div class="card-head"><h2>Weekly progress</h2><div class="seg small" id="week-metric"><button data-m="steps" class="on">Steps</button><button data-m="water">Water</button><button data-m="sleep">Sleep</button></div></div>
            <div id="week-chart"></div></div>
        </div>
        <div class="col">
          <div class="card"><div class="card-head"><h2>Medication reminders</h2><button class="ghost-btn sm" id="med-add">+ Add</button></div>
            <div class="list">${p.meds.map((m) => `<div class="list-row"><button class="box ${m.taken ? 'on' : ''}" data-med="${m.id}" aria-label="Mark ${esc(m.name)} as taken">${m.taken ? '✓' : ''}</button><div class="grow"><p class="s13 w5 ${m.taken ? 'done-txt' : ''}">${esc(m.name)}</p><p class="s11 muted">Daily at ${m.time}</p></div><button class="icon-btn sm" data-med-del="${m.id}" aria-label="Delete ${esc(m.name)}">${ic('trash')}</button></div>`).join('') || '<p class="s13 muted">No medicines added.</p>'}</div></div>
          <div class="card mt12"><div class="card-head"><h2>Check-up reminders</h2><button class="ghost-btn sm" id="ck-add">+ Add</button></div>
            <div class="list">${p.checkups.slice().sort((a, b) => a.done - b.done || a.due.localeCompare(b.due)).map((c) => { const over = !c.done && c.due < Store.today(); return `<div class="list-row"><button class="box ${c.done ? 'on' : ''}" data-ck="${c.id}" aria-label="Mark ${esc(c.name)} done">${c.done ? '✓' : ''}</button><div class="grow"><p class="s13 w5 ${c.done ? 'done-txt' : ''}">${esc(c.name)}</p><p class="s11 ${over ? 'red' : 'muted'}">${c.done ? 'Done' : (over ? 'Overdue · ' : 'Due ') + fmtDate(c.due)}</p></div><button class="icon-btn sm" data-ck-del="${c.id}" aria-label="Delete ${esc(c.name)}">${ic('trash')}</button></div>`; }).join('')}</div></div>
          <div class="card mt12"><div class="card-head"><h2>BMI calculator</h2></div>
            <div class="form-grid"><div><label class="lbl">Height (cm)</label><input class="field" type="number" id="bmi-h" min="50" max="250" value="${bmi ? bmi.h : ''}" placeholder="170"></div><div><label class="lbl">Weight (kg)</label><input class="field" type="number" id="bmi-w" min="10" max="300" value="${bmi ? bmi.w : ''}" placeholder="68"></div></div>
            <button class="ghost-btn full mt12" id="bmi-go">Calculate</button>
            <div id="bmi-out">${bmi ? bmiBlock(bmi) : ''}</div></div>
          <div class="card mt12"><div class="card-head"><h2>Achievements</h2><span class="s11 muted2">Hibah rewards (simulated)</span></div>
            <div class="badges">${ach.map((a) => `<div class="badge-item ${a.ok ? 'ok' : ''}"><span class="badge-ic">${ic(a.icon)}</span><p class="s12 w5">${a.name}</p><p class="s11 muted">${a.desc}</p></div>`).join('')}</div></div>
        </div>
      </div>`;
    weekChart('steps', week);
    bind(week);
  }
  function bmiBlock(b) {
    const v = b.w / ((b.h / 100) ** 2); const [lab, col] = bmiInfo(v);
    const pos = Math.max(0, Math.min(100, ((v - 15) / (35 - 15)) * 100));
    return `<div class="bmi mt12"><div class="row between"><p class="s28 w6">${v.toFixed(1)}</p><span class="tag" style="color:${col}">${lab}</span></div><div class="bmi-scale"><i style="left:${pos}%"></i></div><div class="row between s10 muted2"><span>15</span><span>18.5</span><span>23</span><span>27.5</span><span>35</span></div><p class="s11 muted2 mt6">Uses Malaysian adult cut-offs. A screening number only, not a diagnosis.</p></div>`;
  }
  function weekChart(metric, week) {
    const fmt = { steps: (v) => Math.round(v).toLocaleString() + ' steps', water: (v) => v + ' glasses', sleep: (v) => v + ' h' }[metric];
    const color = { steps: 'url(#gBarA)', water: 'url(#gBarC)', sleep: 'url(#gBarB)' }[metric];
    $('week-chart').innerHTML = Chart.bars(week.map((w, i) => ({ label: i === week.length - 1 ? 'Today' : new Date(w.d + 'T00:00:00').toLocaleDateString('en-MY', { weekday: 'short' }), value: w[metric] })), { h: 190, fmt, color, aria: 'Weekly ' + metric });
  }
  function bind(week) {
    const p = () => Store.get().prevent;
    $('w-plus').onclick = () => { Store.update((d) => { d.prevent.water = Math.min(d.prevent.water + 1, 20); if (d.prevent.water === d.prevent.waterGoal) { Store.addTx('hibah', 'Hibah: daily water goal', 1); Store.log(d.user.name, 'Hit daily water goal'); toast('Water goal reached! +RM1 hibah (simulated)', 'ok'); } }); render(); };
    $('w-minus').onclick = () => { Store.update((d) => { d.prevent.water = Math.max(d.prevent.water - 1, 0); }); render(); };
    $('save-ss').onclick = () => {
      const s = Math.max(0, Number($('in-steps').value) || 0), sl = Math.max(0, Math.min(24, Number($('in-sleep').value) || 0));
      Store.update((d) => { d.prevent.steps = s; d.prevent.sleep = sl; const me = d.family.find((f) => f.relation === 'Self'); if (me) me.steps = s; });
      render(); toast('Saved', 'ok');
    };
    $('week-metric').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; qsa('#week-metric button').forEach((x) => x.classList.toggle('on', x === b)); weekChart(b.dataset.m, week); };
    qsa('[data-med]').forEach((b) => { b.onclick = () => { Store.update((d) => { const m = d.prevent.meds.find((x) => x.id === b.dataset.med); m.taken = !m.taken; }); render(); }; });
    qsa('[data-med-del]').forEach((b) => { b.onclick = () => { Store.update((d) => { d.prevent.meds = d.prevent.meds.filter((x) => x.id !== b.dataset.medDel); }); render(); toast('Reminder deleted'); }; });
    qsa('[data-ck]').forEach((b) => { b.onclick = () => { Store.update((d) => { const c = d.prevent.checkups.find((x) => x.id === b.dataset.ck); c.done = !c.done; if (c.done) { Store.addTx('hibah', 'Hibah: ' + c.name, 15); Store.log(d.user.name, 'Completed ' + c.name); } }); render(); if (p().checkups.find((x) => x.id === b.dataset.ck).done) toast('Check-up done! +RM15 hibah (simulated)', 'ok'); }; });
    qsa('[data-ck-del]').forEach((b) => { b.onclick = () => { Store.update((d) => { d.prevent.checkups = d.prevent.checkups.filter((x) => x.id !== b.dataset.ckDel); }); render(); toast('Reminder deleted'); }; });
    $('med-add').onclick = () => openModal('Add medication reminder', `<label class="lbl">Medicine name</label><input class="field" name="name" placeholder="Metformin"><label class="lbl">Time</label><input class="field" type="time" name="time" value="08:00"><p class="s11 muted2 mt8">Follow your doctor's or pharmacist's instructions for dose.</p><button class="primary-btn full mt20" id="ok">Add reminder</button>`, (b) => {
      b.querySelector('#ok').onclick = () => { const f = formData(b); if (!f.name) return fieldError(b, 'name', 'Enter the medicine name'); Store.update((d) => d.prevent.meds.push({ id: Store.uid('MD'), name: f.name, time: f.time || '08:00', taken: false })); closeModal(); render(); toast('Reminder added', 'ok'); };
    });
    $('ck-add').onclick = () => openModal('Add check-up reminder', `<label class="lbl">Check-up</label><input class="field" name="name" placeholder="Eye check-up"><label class="lbl">Due date</label><input class="field" type="date" name="due" value="${Store.daysAgo(-30)}"><button class="primary-btn full mt20" id="ok">Add reminder</button>`, (b) => {
      b.querySelector('#ok').onclick = () => { const f = formData(b); if (!f.name) return fieldError(b, 'name', 'Enter a name'); if (!f.due) return fieldError(b, 'due', 'Pick a date'); Store.update((d) => d.prevent.checkups.push({ id: Store.uid('CK'), name: f.name, due: f.due, done: false })); closeModal(); render(); toast('Reminder added', 'ok'); };
    });
    $('bmi-go').onclick = () => {
      const h = Number($('bmi-h').value), w = Number($('bmi-w').value);
      if (!(h >= 50 && h <= 250)) { $('bmi-out').innerHTML = '<p class="err">Enter height between 50 and 250 cm</p>'; return; }
      if (!(w >= 10 && w <= 300)) { $('bmi-out').innerHTML = '<p class="err">Enter weight between 10 and 300 kg</p>'; return; }
      Store.update((d) => { d.prevent.bmi = { h, w }; });
      $('bmi-out').innerHTML = bmiBlock({ h, w });
    };
  }
  App.register('prevent', { render });
  return { render };
})();
