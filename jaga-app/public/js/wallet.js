/* Health Wallet: simulated balance, transactions, monthly chart, savings, statement */
const Wallet = (() => {
  const TYPE = {
    contribution: { label: 'Contribution', icon: 'plus', color: '#7E9783' },
    spend: { label: 'Medical spending', icon: 'clinic', color: '#C9907E' },
    profit: { label: 'Mudharabah profit', icon: 'pulse', color: '#C5D7C3' },
    hibah: { label: 'Hibah reward', icon: 'trophy', color: '#D9BBAA' },
    topup: { label: 'Top-up', icon: 'wallet', color: '#858B83' }
  };
  let filter = 'all';

  function months() {
    const tx = Store.get().wallet.tx, out = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i);
      const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
      const inM = tx.filter((t) => t.date.slice(0, 7) === key);
      out.push({ label: d.toLocaleDateString('en-MY', { month: 'short' }), value: inM.filter((t) => t.amount > 0).reduce((a, t) => a + t.amount, 0), value2: -inM.filter((t) => t.amount < 0).reduce((a, t) => a + t.amount, 0) });
    }
    return out;
  }

  function render() {
    const d = Store.get(), w = d.wallet;
    const spentYear = -w.tx.filter((t) => t.amount < 0).reduce((a, t) => a + t.amount, 0);
    const contrib = w.tx.filter((t) => t.type === 'contribution').reduce((a, t) => a + t.amount, 0);
    const claims = d.claims;
    const list = w.tx.filter((t) => filter === 'all' || (filter === 'in' ? t.amount > 0 : t.amount < 0));
    $('wallet-body').innerHTML = `
      <div class="wallet-top">
        <div class="bankcard">
          <div class="row between"><p class="s15 w6">JAGA Health Wallet</p><span class="chipcard"></span></div>
          <p class="s12 mt20" style="opacity:.85">Available balance (simulated)</p>
          <p class="huge">${rm(w.balance)}</p>
          <div class="row between mt16 s12" style="opacity:.9"><span>${esc(d.user.memberId)}</span><span>${esc(d.user.name.toUpperCase())}</span></div>
        </div>
        <div class="kpis two">
          <div class="card kpi"><span class="gicon g3 sm">${ic('shield')}</span><div><p class="s12 muted">Estimated savings</p><p class="s20 w6 teal">${rm0(w.savings)}</p><p class="s11 muted2">From AI routing vs private walk-in</p></div></div>
          <div class="card kpi"><span class="gicon g1 sm">${ic('plus')}</span><div><p class="s12 muted">Contributions (wallet part)</p><p class="s20 w6">${rm(contrib)}</p><p class="s11 muted2">RM48 of RM${d.user.contribution} monthly</p></div></div>
          <div class="card kpi"><span class="gicon g2 sm">${ic('clinic')}</span><div><p class="s12 muted">Medical spending</p><p class="s20 w6">${rm(spentYear)}</p><p class="s11 muted2">Clinic, pharmacy, dental</p></div></div>
          <div class="card kpi"><span class="gicon g4 sm">${ic('file')}</span><div><p class="s12 muted">Claims</p><p class="s20 w6">${claims.filter((c) => c.status === 'approved').length} approved</p><p class="s11 muted2">${claims.filter((c) => c.status === 'submitted' || c.status === 'review').length} in progress · <a href="#claims" class="teal">view</a></p></div></div>
        </div>
      </div>
      <div class="cols mt16">
        <div class="col">
          <div class="card">
            <div class="card-head"><h2>Monthly money in vs spending</h2><div class="legend-inline"><span><i style="background:#7E9783"></i>In</span><span><i style="background:#C9907E"></i>Spending</span></div></div>
            ${Chart.bars(months(), { h: 200, fmt: rm, aria: 'Monthly wallet money in and spending' })}
          </div>
          <div class="card mt12 row gap16">
            ${Chart.donut([{ value: 48, color: '#7E9783' }, { value: 60, color: '#A8BCA8' }, { value: 12, color: '#C9907E' }], 112)}
            <div class="grow"><p class="s13 w5 mb8">Where the RM${d.user.contribution} monthly contribution goes</p>
              <div class="legend"><div><i style="background:#7E9783"></i><span>Health Wallet (yours, small costs)</span><b>RM48</b></div><div><i style="background:#A8BCA8"></i><span>Tabarru' fund (hospital, surgery)</span><b>RM60</b></div><div><i style="background:#C9907E"></i><span>Wakalah fee (operator)</span><b>RM12</b></div></div>
            </div>
          </div>
          <div class="notice mt12">${ic('alert')}<p class="s12 lh">Wallet credits here are <b>simulated</b> for the prototype. They are not actual takaful benefits or real money. Unused wallet money would stay yours and share halal Mudharabah profit (70:30 illustrative).</p></div>
        </div>
        <div class="col">
          <div class="card">
            <div class="card-head"><h2>Transactions</h2><div class="seg small" id="tx-filter"><button data-f="all" class="${filter === 'all' ? 'on' : ''}">All</button><button data-f="in" class="${filter === 'in' ? 'on' : ''}">In</button><button data-f="out" class="${filter === 'out' ? 'on' : ''}">Out</button></div></div>
            <div class="list tx-list">${list.map((t) => { const ty = TYPE[t.type] || TYPE.spend; return `<div class="list-row"><span class="mini-ic" style="color:${ty.color}">${ic(ty.icon)}</span><div class="grow"><p class="s13 w5">${esc(t.label)}</p><p class="s11 muted">${fmtDate(t.date)} · ${ty.label}</p></div><span class="s13 w5 ${t.amount > 0 ? 'teal' : ''}">${t.amount > 0 ? '+' : ''}${rm(t.amount)}</span></div>`; }).join('') || '<p class="s13 muted">No transactions.</p>'}</div>
          </div>
        </div>
      </div>`;
    $('tx-filter').onclick = (e) => { const b = e.target.closest('button'); if (b) { filter = b.dataset.f; render(); } };
  }

  function simulate() {
    openModal('Simulate a wallet transaction', `
      <p class="s12 muted lh">Creates a simulated record to show how the wallet works. Not real money.</p>
      <label class="lbl">Type</label>
      <select class="field" name="type"><option value="spend">Panel clinic visit</option><option value="spend-ph">Pharmacy purchase</option><option value="topup">Top-up</option><option value="profit">Mudharabah profit</option><option value="hibah">Hibah reward</option></select>
      <label class="lbl">Description</label><input class="field" name="label" placeholder="Klinik Panel Shah Alam – flu">
      <label class="lbl">Amount (RM)</label><input class="field" name="amount" type="number" min="1" step="0.01" placeholder="45">
      <button class="primary-btn full mt20" id="sim-ok">Add transaction</button>`, (b) => {
      b.querySelector('#sim-ok').onclick = () => {
        const f = formData(b);
        const amt = Number(f.amount);
        if (!amt || amt <= 0) return fieldError(b, 'amount', 'Enter an amount above RM0');
        const out = f.type === 'spend' || f.type === 'spend-ph';
        const d = Store.get();
        if (out && amt > d.wallet.balance) return fieldError(b, 'amount', 'Not enough wallet balance. Bigger costs go through a claim.');
        const type = f.type === 'spend-ph' ? 'spend' : f.type;
        const label = f.label || ({ spend: 'Panel clinic visit', 'spend-ph': 'Pharmacy purchase', topup: 'Wallet top-up', profit: 'Mudharabah profit', hibah: 'Hibah reward' })[f.type];
        Store.update((dd) => { Store.addTx(type, label + ' (simulated)', out ? -amt : amt); Store.log(dd.user.name, `Wallet: ${label} ${out ? '-' : '+'}${rm(amt)}`); });
        closeModal(); toast('Transaction added. New balance ' + rm(Store.get().wallet.balance), 'ok'); render();
      };
    });
  }

  function statement() {
    const d = Store.get();
    openModal('Download statement', `<p class="s13 lh">Choose a format. The statement lists all simulated wallet transactions.</p>
      <div class="row gap8 mt16"><button class="ghost-btn grow" id="st-csv">${ic('download')}CSV (Excel)</button><button class="primary-btn grow" id="st-html">${ic('file')}Printable statement</button></div>`, (b) => {
      b.querySelector('#st-csv').onclick = () => {
        const rows = [['Date', 'Type', 'Description', 'Amount (RM)']].concat(d.wallet.tx.map((t) => [t.date, (TYPE[t.type] || {}).label || t.type, t.label, t.amount.toFixed(2)]));
        downloadFile('JAGA-wallet-statement.csv', rows.map((r) => r.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\n'), 'text/csv');
        toast('Statement downloaded', 'ok');
      };
      b.querySelector('#st-html').onclick = () => {
        const html = `<!doctype html><html><head><meta charset="utf-8"><title>JAGA Wallet Statement</title><style>body{font-family:Arial,sans-serif;margin:40px;color:#111}h1{margin:0}table{width:100%;border-collapse:collapse;margin-top:20px}td,th{border-bottom:1px solid #ddd;padding:8px;text-align:left;font-size:13px}td.r,th.r{text-align:right}.muted{color:#666;font-size:12px}.box{margin-top:16px;padding:12px;background:#F0F1EA;border-radius:8px}</style></head><body>
        <h1>JAGA Health Wallet Statement</h1><p class="muted">Simulated statement · INS510 prototype · generated ${fmtDate(Store.today())}</p>
        <div class="box"><b>${esc(d.user.name)}</b> · Member ID ${esc(d.user.memberId)}<br>${esc(d.user.plan)}<br>Closing balance: <b>${rm(d.wallet.balance)}</b> · Estimated savings: ${rm0(d.wallet.savings)}</div>
        <table><tr><th>Date</th><th>Type</th><th>Description</th><th class="r">Amount</th></tr>${d.wallet.tx.map((t) => `<tr><td>${t.date}</td><td>${esc((TYPE[t.type] || {}).label || t.type)}</td><td>${esc(t.label)}</td><td class="r">${rm(t.amount)}</td></tr>`).join('')}</table>
        <p class="muted" style="margin-top:20px">Wallet credits are simulated and are not actual takaful benefits.</p><script>window.print()<\/script></body></html>`;
        downloadFile('JAGA-wallet-statement.html', html, 'text/html');
        toast('Statement downloaded. Open it to print or save as PDF.', 'ok');
      };
    });
  }

  $('wallet-sim').onclick = simulate;
  $('wallet-statement').onclick = statement;
  App.register('wallet', { render });
  return { render };
})();
