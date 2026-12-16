/* Takaful claims: submit, upload, simulated review workflow, decisions with reasons */
const Claims = (() => {
  const PROVIDERS = [
    { name: 'Hospital Sentosa', type: 'hospital' }, { name: 'Pusat Perubatan Cahaya', type: 'hospital' },
    { name: 'Klinik Panel Seksyen 7', type: 'clinic' }, { name: 'Klinik Keluarga Harmoni', type: 'clinic' },
    { name: 'Klinik Pakar Mata Jelas', type: 'clinic' }, { name: 'Farmasi Sihat Selalu', type: 'pharmacy' }
  ];
  const STAGES = ['submitted', 'review', 'decided'];
  const LABEL = { submitted: 'Submitted', review: 'Under review', approved: 'Approved', rejected: 'Rejected' };
  const EXCL = ['cosmetic', 'kosmetik', 'spectacle', 'glasses', 'cermin mata', 'supplement', 'vitamin', 'beauty', 'kecantikan', 'whitening'];
  let timer = null, filter = 'all';

  const statusLabel = (s) => LABEL[s] || s;

  function decide(c) {
    const t = (c.treatment || '').toLowerCase();
    if (!c.docs.length) return { status: 'rejected', decision: 'Rejected. Supporting documents are missing. Please upload the itemised bill and a medical report, then submit again.' };
    const ex = EXCL.find((k) => t.includes(k));
    if (ex) return { status: 'rejected', decision: `Rejected. "${ex}" is an exclusion under this medical takaful certificate. Eligible consultation costs may be paid from the Health Wallet instead.` };
    if (c.providerType === 'hospital' && !c.referral) {
      const copay = Math.round(c.amount * 0.1);
      return { status: 'approved', decision: `Approved with 10% co-pay (${rm0(copay)}) because there was no JAGA triage referral. Takaful pays ${rm0(c.amount - copay)} to the provider.`, copay };
    }
    if (c.providerType === 'pharmacy' || (c.providerType === 'clinic' && c.amount <= 200)) return { status: 'approved', decision: 'Approved. Small outpatient cost. Paid from the Health Wallet balance.', wallet: true };
    return { status: 'approved', decision: `Approved in full (${rm0(c.amount)}). Covered under Hospital & Surgical benefit${c.referral ? ', co-pay 0% thanks to the JAGA triage referral' : ''}.`, copay: 0 };
  }

  function tick() {
    const now = Date.now(); let changed = false;
    Store.get().claims.forEach((c) => {
      if (!c.t) return;
      if (c.status === 'submitted' && now - c.t > 6000) { c.status = 'review'; c.history.push({ s: 'review', d: Store.today() }); changed = true; toast(`Claim ${c.id} is now under review`); }
      else if (c.status === 'review' && now - c.t > 15000) advance(c, true);
    });
    if (changed) { Store.save(); if (App.current() === 'claims') render(); }
  }
  function advance(c, silentSave) {
    if (c.status === 'submitted') { c.status = 'review'; c.history.push({ s: 'review', d: Store.today() }); }
    else if (c.status === 'review') {
      const r = decide(c);
      c.status = r.status; c.decision = r.decision; c.copay = r.copay || 0;
      c.history.push({ s: r.status, d: Store.today() });
      if (r.wallet) Store.addTx('spend', `Claim ${c.id} – ${c.provider}`, -Math.min(c.amount, Store.get().wallet.balance));
      Store.log(c.patient, `Claim ${c.id} ${r.status}`);
      toast(`Claim ${c.id} ${r.status}`, r.status === 'approved' ? 'ok' : 'warn');
      delete c.t;
    }
    Store.save();
    if (App.current() === 'claims') render();
  }

  function timeline(c) {
    const final = c.status === 'approved' || c.status === 'rejected';
    const idx = c.status === 'submitted' ? 0 : c.status === 'review' ? 1 : 2;
    const names = ['Submitted', 'Under review', final ? LABEL[c.status] : 'Decision'];
    return `<div class="timeline">${names.map((n, i) => { const h = c.history[i]; return `<div class="tl-step ${i <= idx ? 'done' : ''} ${i === 2 && c.status === 'rejected' ? 'bad' : ''}"><span class="tl-dot">${i < idx || (i === idx && final) ? ic(i === 2 && c.status === 'rejected' ? 'x' : 'check') : ''}</span><p class="s12 w5">${n}</p><p class="s11 muted">${h ? fmtShort(h.d) : (i === idx + 1 ? 'Waiting' : '')}</p></div>`; }).join('')}</div>`;
  }

  function render() {
    const d = Store.get();
    const all = d.claims;
    const list = all.filter((c) => filter === 'all' || (filter === 'open' ? !['approved', 'rejected'].includes(c.status) : c.status === filter));
    const sum = (s) => all.filter((c) => c.status === s).length;
    $('claims-body').innerHTML = `
      <div class="kpis">
        <div class="card kpi"><span class="gicon g1 sm">${ic('file')}</span><div><p class="s12 muted">Total claims</p><p class="s20 w6">${all.length}</p></div></div>
        <div class="card kpi"><span class="gicon g4 sm">${ic('history')}</span><div><p class="s12 muted">In progress</p><p class="s20 w6">${sum('submitted') + sum('review')}</p></div></div>
        <div class="card kpi"><span class="gicon g3 sm">${ic('check')}</span><div><p class="s12 muted">Approved</p><p class="s20 w6">${sum('approved')}</p></div></div>
        <div class="card kpi"><span class="gicon g2 sm">${ic('x')}</span><div><p class="s12 muted">Rejected</p><p class="s20 w6">${sum('rejected')}</p></div></div>
      </div>
      <div class="row between wrap gap8 mt16"><div class="seg small" id="claim-filter">${[['all', 'All'], ['open', 'In progress'], ['approved', 'Approved'], ['rejected', 'Rejected']].map(([k, l]) => `<button data-f="${k}" class="${filter === k ? 'on' : ''}">${l}</button>`).join('')}</div><p class="s11 muted2">Simulated workflow: Submitted → Under review → Approved / Rejected</p></div>
      <div class="claims-list mt12">${list.map((c) => `
        <div class="card claim">
          <div class="row between wrap gap8"><div><p class="s12 muted">${c.id} · ${fmtDate(c.date)}</p><p class="s16 w6 mt4">${esc(c.treatment)}</p><p class="s12 muted">${esc(c.patient)} · ${esc(c.provider)}</p></div>
            <div class="right"><p class="s20 w6">${rm0(c.amount)}</p><span class="tag st-${c.status}">${LABEL[c.status]}</span></div></div>
          ${timeline(c)}
          ${c.decision ? `<div class="decision ${c.status}">${ic(c.status === 'approved' ? 'check' : 'alert')}<p class="s12 lh">${esc(c.decision)}</p></div>` : ''}
          <div class="row between wrap gap8 mt12"><p class="s11 muted">${ic('file', 'tiny')} ${c.docs.length ? c.docs.map(esc).join(', ') : 'No documents'}${c.referral ? ' · <span class="teal">JAGA referral</span>' : ''}</p>
            ${['submitted', 'review'].includes(c.status) ? `<button class="ghost-btn sm" data-adv="${c.id}" type="button">Fast-forward (demo)</button>` : ''}</div>
        </div>`).join('') || '<div class="card"><p class="s13 muted">No claims here.</p></div>'}</div>`;
    $('claim-filter').onclick = (e) => { const b = e.target.closest('button'); if (b) { filter = b.dataset.f; render(); } };
    qsa('[data-adv]').forEach((b) => { b.onclick = () => advance(all.find((c) => c.id === b.dataset.adv)); });
    if (location.hash.includes('?new')) { history.replaceState(null, '', '#claims'); newClaim(); }
  }

  function newClaim() {
    const d = Store.get();
    openModal('Submit a new claim', `
      <div class="form-grid">
        <div><label class="lbl">Patient</label><select class="field" name="patient">${d.family.map((f) => `<option>${esc(f.name)}</option>`).join('')}</select></div>
        <div><label class="lbl">Treatment date</label><input class="field" type="date" name="date" value="${Store.today()}" max="${Store.today()}"></div>
        <div class="span2"><label class="lbl">Hospital or clinic (illustrative panel list)</label><select class="field" name="provider">${PROVIDERS.map((p, i) => `<option value="${i}">${p.name} (${p.type})</option>`).join('')}</select></div>
        <div class="span2"><label class="lbl">Treatment details</label><textarea class="field" name="treatment" rows="3" placeholder="Admitted 2 days for dengue fever, blood tests and drip"></textarea></div>
        <div><label class="lbl">Amount (RM)</label><input class="field" type="number" name="amount" min="1" step="0.01" placeholder="1850"></div>
        <div><label class="lbl">JAGA triage referral?</label><label class="check"><input type="checkbox" name="referral"> Yes, I used JAGA first</label></div>
        <div class="span2"><label class="lbl">Supporting documents (bill, medical report)</label>
          <label class="drop" id="drop">${ic('upload')}<span class="s13">Tap to upload or drop files</span><span class="s11 muted">PDF, JPG or PNG · stays on this device</span><input type="file" name="docs" multiple accept=".pdf,.jpg,.jpeg,.png" hidden></label>
          <div id="file-list" class="s12 mt8"></div></div>
      </div>
      <button class="primary-btn full mt20" id="claim-submit">Submit claim</button>`, (b) => {
      const input = b.querySelector('[name=docs]'); let files = [];
      const show = () => { b.querySelector('#file-list').innerHTML = files.map((f) => `<span class="pill">${ic('file', 'tiny')}${esc(f.name)} · ${Math.max(1, Math.round(f.size / 1024))} KB</span>`).join(' '); };
      input.onchange = () => { files = files.concat(Array.from(input.files)); show(); };
      const drop = b.querySelector('#drop');
      drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
      drop.addEventListener('dragleave', () => drop.classList.remove('over'));
      drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); files = files.concat(Array.from(e.dataTransfer.files)); show(); });
      b.querySelector('#claim-submit').onclick = () => {
        const f = formData(b);
        if (!f.treatment || f.treatment.length < 5) return fieldError(b, 'treatment', 'Describe the treatment (at least a few words)');
        const amt = Number(f.amount);
        if (!amt || amt <= 0) return fieldError(b, 'amount', 'Enter the bill amount');
        if (!f.date) return fieldError(b, 'date', 'Pick the treatment date');
        const p = PROVIDERS[Number(f.provider)];
        const c = { id: 'CLM-' + Math.floor(25200 + Math.random() * 700), patient: f.patient, provider: p.name + ' (illustrative)', providerType: p.type, date: f.date, treatment: f.treatment, amount: amt, docs: files.map((x) => x.name), referral: f.referral, status: 'submitted', decision: '', history: [{ s: 'submitted', d: Store.today() }], t: Date.now() };
        Store.update((dd) => { dd.claims.unshift(c); Store.log(f.patient, `Claim ${c.id} submitted (${rm0(amt)})`); });
        closeModal(); filter = 'all'; render();
        toast(`Claim ${c.id} submitted. Review starts in a few seconds.`, 'ok');
      };
    }, { wide: true });
  }

  $('claim-new').onclick = newClaim;
  App.register('claims', { render });
  timer = setInterval(tick, 2000);
  return { render, statusLabel, newClaim };
})();
