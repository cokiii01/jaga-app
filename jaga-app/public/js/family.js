/* Family circle: members CRUD, coverage, goals, spending, activity, emergency contacts */
const Family = (() => {
  const GRADS = ['linear-gradient(135deg,#7E9783,#858B83)', 'linear-gradient(135deg,#2FD6C5,#858B83)', 'linear-gradient(135deg,#C9907E,#7E9783)', 'linear-gradient(135deg,#FF9F5A,#C9907E)', 'linear-gradient(135deg,#858B83,#2FD6C5)', 'linear-gradient(135deg,#B57BFF,#C9907E)'];
  const initials = (n) => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
  const color = (n) => { let h = 0; for (const c of String(n)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return GRADS[h % GRADS.length]; };
  let selected = null;

  function spending(name) {
    const d = Store.get();
    const claims = d.claims.filter((c) => c.patient === name && c.status === 'approved').reduce((a, c) => a + c.amount, 0);
    const tx = d.wallet.tx.filter((t) => t.amount < 0 && t.label.includes(name)).reduce((a, t) => a - t.amount, 0);
    return claims + tx;
  }

  function render() {
    const d = Store.get(), fam = d.family;
    if (!selected || !fam.find((f) => f.id === selected)) selected = fam[0] && fam[0].id;
    const m = fam.find((f) => f.id === selected);
    const total = fam.reduce((a, f) => a + spending(f.name), 0);
    const active = fam.filter((f) => f.coverage === 'Active').length;
    $('family-body').innerHTML = `
      <div class="kpis">
        <div class="card kpi"><span class="gicon g1 sm">${ic('users')}</span><div><p class="s12 muted">Members</p><p class="s20 w6">${fam.length}</p><p class="s11 muted2">${active} with active cover</p></div></div>
        <div class="card kpi"><span class="gicon g2 sm">${ic('wallet')}</span><div><p class="s12 muted">Family healthcare spending</p><p class="s20 w6">${rm0(total)}</p><p class="s11 muted2">Approved claims + wallet (simulated)</p></div></div>
        <div class="card kpi"><span class="gicon g3 sm">${ic('phone')}</span><div><p class="s12 muted">Emergency contacts</p><p class="s20 w6">${fam.filter((f) => f.emergency).length}</p><p class="s11 muted2">Shown on the emergency screen</p></div></div>
        <div class="card kpi"><span class="gicon g4 sm">${ic('trophy')}</span><div><p class="s12 muted">Circle score (ta'awun)</p><p class="s20 w6">92<span class="s12 muted">/100</span></p><p class="s11 muted2">Fewer unneeded hospital visits</p></div></div>
      </div>
      <div class="cols mt16 fam-cols">
        <div class="col">
          <div class="card"><div class="card-head"><h2>Members</h2></div>
            <div class="list">${fam.map((f) => `<button type="button" class="list-row selectable ${f.id === selected ? 'sel' : ''}" data-id="${f.id}"><span class="mem" style="background:${color(f.name)}">${esc(initials(f.name))}</span><div class="grow"><p class="s13 w5">${esc(f.name)}</p><p class="s11 muted">${esc(f.relation)} · ${f.age} yrs</p></div><span class="tag ${f.coverage === 'Active' ? 'low' : 'medium'}">${esc(f.coverage)}</span></button>`).join('')}</div>
          </div>
          <div class="card mt12"><div class="card-head"><h2>Family activity</h2></div>
            <div>${d.activity.slice(0, 7).map((a) => `<div class="list-row"><span class="mem sm" style="background:${color(a.who)}">${esc(initials(a.who))}</span><div class="grow"><p class="s13">${esc(a.t)}</p><p class="s11 muted">${esc(a.who)} · ${fmtShort(a.d)}</p></div></div>`).join('')}</div>
          </div>
        </div>
        <div class="col">${m ? profile(m) : '<div class="card"><p class="s13 muted">Add your first family member.</p></div>'}</div>
      </div>`;
    qsa('[data-id]', $('family-body')).forEach((b) => { b.onclick = () => { selected = b.dataset.id; render(); }; });
    if (m) {
      $('fm-edit').onclick = () => editor(m);
      const del = $('fm-del'); if (del) del.onclick = () => confirmBox(`Remove ${m.name} from your family circle?`, 'Remove', () => { Store.update((dd) => { dd.family = dd.family.filter((x) => x.id !== m.id); Store.log(dd.user.name, `Removed ${m.name} from family`); }); selected = null; render(); toast('Member removed'); });
    }
  }

  function profile(m) {
    const pct = m.stepGoal ? Math.min(m.steps / m.stepGoal, 1) : 0;
    const d = Store.get();
    const claims = d.claims.filter((c) => c.patient === m.name);
    const checks = d.triage.sessions.filter((s) => s.patient === m.name).length;
    return `<div class="card profile">
      <div class="row gap16"><span class="mem lg" style="background:${color(m.name)}">${esc(initials(m.name))}</span><div class="grow"><p class="s20 w6">${esc(m.name)}</p><p class="s12 muted">${esc(m.relation)} · ${m.age} years${m.phone ? ' · ' + esc(m.phone) : ''}</p>${m.emergency ? '<span class="pill ok mt6">Emergency contact</span>' : ''}</div>
        <div class="row gap6"><button class="icon-btn sm" id="fm-edit" aria-label="Edit ${esc(m.name)}">${ic('edit')}</button>${m.relation !== 'Self' ? `<button class="icon-btn sm danger" id="fm-del" aria-label="Remove ${esc(m.name)}">${ic('trash')}</button>` : ''}</div></div>
      <div class="grid2 mt16">
        <div class="card soft"><p class="s11 muted">Coverage</p><p class="s15 w6 ${m.coverage === 'Active' ? 'teal' : ''}">${esc(m.coverage)}</p><p class="s11 muted2">${esc(d.user.plan)}</p></div>
        <div class="card soft"><p class="s11 muted">Healthcare spending</p><p class="s15 w6">${rm0(spending(m.name))}</p><p class="s11 muted2">${claims.length} claim(s) · ${checks} AI check(s)</p></div>
      </div>
      <div class="row gap16 mt16">
        <div class="ring-wrap">${Chart.ring(pct, 96, 'url(#gArc)', 'Step goal progress')}<span class="ring-txt s13 w6">${m.stepGoal ? Math.round(pct * 100) + '%' : '—'}</span></div>
        <div class="grow"><p class="s13 w5">Daily step goal</p><p class="s12 muted">${m.stepGoal ? m.steps.toLocaleString() + ' of ' + m.stepGoal.toLocaleString() + ' steps (entered manually)' : 'No step goal set (child)'}</p>
          ${m.stepGoal ? `<div class="row gap8 mt8"><input class="field sm" type="number" min="0" id="fm-steps" value="${m.steps}" aria-label="Steps today"><button class="ghost-btn sm" id="fm-steps-save">Update</button></div>` : ''}</div>
      </div>
      ${m.coverage !== 'Active' ? `<div class="notice mt16">${ic('alert')}<p class="s12 lh">Cover is pending. Finish the health declaration to activate (simulated).</p><button class="ghost-btn sm" id="fm-activate">Activate</button></div>` : ''}
    </div>`;
  }

  function editor(m) {
    const isNew = !m;
    m = m || { name: '', relation: 'Child', age: '', phone: '', coverage: 'Pending', emergency: false, stepGoal: 6000, steps: 0 };
    openModal(isNew ? 'Add family member' : 'Edit ' + m.name, `
      <div class="form-grid">
        <div class="span2"><label class="lbl">Full name</label><input class="field" name="name" value="${esc(m.name)}" placeholder="Nur Aisyah"></div>
        <div><label class="lbl">Relationship</label><select class="field" name="relation" ${m.relation === 'Self' ? 'disabled' : ''}>${['Self', 'Spouse', 'Child', 'Parent', 'Sibling', 'Other'].map((r) => `<option ${r === m.relation ? 'selected' : ''}>${r}</option>`).join('')}</select></div>
        <div><label class="lbl">Age</label><input class="field" type="number" name="age" min="0" max="120" value="${esc(m.age)}"></div>
        <div><label class="lbl">Phone</label><input class="field" name="phone" value="${esc(m.phone)}" placeholder="012-345 6789"></div>
        <div><label class="lbl">Daily step goal</label><input class="field" type="number" name="stepGoal" min="0" step="500" value="${m.stepGoal}"></div>
        <div class="span2"><label class="check"><input type="checkbox" name="emergency" ${m.emergency ? 'checked' : ''}> Emergency contact</label></div>
      </div>
      <button class="primary-btn full mt20" id="fm-save">${isNew ? 'Add member' : 'Save changes'}</button>`, (b) => {
      b.querySelector('#fm-save').onclick = () => {
        const f = formData(b);
        if (f.name.length < 2) return fieldError(b, 'name', 'Enter a name');
        const age = Number(f.age);
        if (f.age === '' || age < 0 || age > 120) return fieldError(b, 'age', 'Enter an age from 0 to 120');
        if (f.emergency && !f.phone) return fieldError(b, 'phone', 'Emergency contacts need a phone number');
        Store.update((d) => {
          if (isNew) { const nm = { id: Store.uid('FM'), name: f.name, relation: f.relation, age, phone: f.phone, coverage: 'Pending', emergency: f.emergency, stepGoal: Number(f.stepGoal) || 0, steps: 0 }; d.family.push(nm); selected = nm.id; Store.log(d.user.name, `Added ${f.name} to family circle`); }
          else { const x = d.family.find((y) => y.id === m.id); const old = x.name; Object.assign(x, { name: f.name, age, phone: f.phone, emergency: f.emergency, stepGoal: Number(f.stepGoal) || 0 }); if (x.relation !== 'Self') x.relation = f.relation; if (x.relation === 'Self') d.user.name = f.name; if (old !== f.name) d.claims.forEach((c) => { if (c.patient === old) c.patient = f.name; }); }
        });
        closeModal(); render(); App.refreshTop(); toast(isNew ? 'Member added' : 'Changes saved', 'ok');
      };
    });
  }

  $('family-body').addEventListener('click', (e) => {
    if (e.target.id === 'fm-steps-save') {
      const v = Math.max(0, Number($('fm-steps').value) || 0);
      Store.update((d) => { const x = d.family.find((y) => y.id === selected); x.steps = v; if (x.relation === 'Self') d.prevent.steps = v; if (x.stepGoal && v >= x.stepGoal) Store.log(x.name, 'Reached daily step goal'); });
      render(); toast('Steps updated', 'ok');
    }
    if (e.target.id === 'fm-activate') { Store.update((d) => { const x = d.family.find((y) => y.id === selected); x.coverage = 'Active'; Store.log(x.name, 'Coverage activated'); }); render(); toast('Coverage activated (simulated)', 'ok'); }
  });
  $('family-add').onclick = () => editor(null);
  App.register('family', { render });
  return { initials, color, render };
})();
