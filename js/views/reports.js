/* Tela: Relatórios (período, categorias, formas de pagamento) e exportação. */
(function (V) {
  'use strict';

  const { html, icon, on } = V.dom;
  const M = V.money;
  const D = V.dates;
  const F = V.finance;
  const S = V.schema;
  const UI = V.ui;

  let period = '12m';

  function periodRange(today) {
    const cur = D.monthOf(today);
    if (period === '12m') return { endMk: cur, count: 12, label: 'nos últimos 12 meses' };
    const y = period;
    if (y === cur.slice(0, 4)) return { endMk: cur, count: +cur.slice(5, 7), label: 'em ' + y + ' (até ' + D.monthName(cur) + ')' };
    return { endMk: y + '-12', count: 12, label: 'em ' + y };
  }

  function foldRows(rows, max) {
    if (rows.length <= max) return rows;
    const rest = rows.slice(max - 1);
    return rows.slice(0, max - 1).concat([{
      id: '', label: 'Outras (' + rest.length + ')', value: rest.reduce((s, r) => s + r.value, 0),
      share: rest.reduce((s, r) => s + r.share, 0), limit: 0, tile: UI.colorTile('#64748b', 'dots', 'sm'),
    }]);
  }

  function render(root, ctx) {
    const { state, today } = ctx;
    const cur = D.monthOf(today);
    const years = Array.from(new Set(state.transactions.map((t) => t.date.slice(0, 4)).concat([cur.slice(0, 4)]))).filter((y) => y <= cur.slice(0, 4)).sort().reverse();
    if (period !== '12m' && !years.includes(period)) period = '12m';
    const r = periodRange(today);
    const firstMk = D.addMonthsToKey(r.endMk, -(r.count - 1));
    const from = D.monthStart(firstMk);
    const endDate = D.monthEnd(r.endMk);
    const to = endDate < today ? endDate : today;
    const txs = state.transactions.filter((t) => t.date >= from && t.date <= to);
    const series = F.monthlySeries(state, r.endMk, r.count, today).map((d) => ({
      key: d.month, label: D.monthShort(d.month), fullLabel: D.capitalize(D.monthLabel(d.month)), income: d.income, expense: d.expense, net: d.net,
    }));
    const totals = F.totalsOf(txs);
    const rate = totals.income > 0 ? (totals.net / totals.income) * 100 : 0;
    // Médias consideram só os meses a partir do primeiro com movimento (evita diluir com meses vazios).
    const firstIdx = series.findIndex((s) => s.income || s.expense);
    const months = firstIdx < 0 ? 1 : series.length - firstIdx;
    const avgExpense = Math.round(totals.expense / months);
    const avgIncome = Math.round(totals.income / months);

    const byCat = new Map(); const byMethod = new Map();
    for (const t of txs) {
      if (t.type !== 'expense') continue;
      byCat.set(t.categoryId, (byCat.get(t.categoryId) || 0) + t.amount);
      byMethod.set(t.method, (byMethod.get(t.method) || 0) + t.amount);
    }
    const catRows = Array.from(byCat.entries()).map(([id, value]) => {
      const c = ctx.maps.cat.get(id);
      return { id, label: c ? c.name : 'Sem categoria', value, share: totals.expense ? (value / totals.expense) * 100 : 0, limit: c && c.budget ? c.budget * r.count : 0, tile: UI.catTile(c, 'sm') };
    }).sort((a, b) => b.value - a.value);
    const methodRows = Array.from(byMethod.entries()).map(([m, value]) => ({
      id: m, label: S.METHODS[m] || m, value, share: totals.expense ? (value / totals.expense) * 100 : 0, limit: 0,
      tile: html`<span class="cat-tile sm" style="--tile:var(--hover);--tile-ink:var(--text-2)">${icon(V.icons.METHOD_ICONS[m] || 'wallet')}</span>`,
    })).sort((a, b) => b.value - a.value);
    const top = txs.filter((t) => t.type === 'expense').sort((a, b) => b.amount - a.amount).slice(0, 8);
    // Melhor mês: só meses fechados (o mês atual ainda está em andamento).
    const closed = series.filter((s) => (s.income || s.expense) && s.key < cur);
    const best = (closed.length ? closed : series.filter((s) => s.income || s.expense)).slice().sort((a, b) => b.net - a.net)[0];

    root.innerHTML = V.dom.render(html`
      <div class="filters-row">
        <div class="tabs" role="tablist" aria-label="Período do relatório">
          <button type="button" role="tab" data-period="12m" aria-selected="${String(period === '12m')}">Últimos 12 meses</button>
          ${years.map((y) => html`<button type="button" role="tab" data-period="${y}" aria-selected="${String(period === y)}">${y}</button>`)}
        </div>
      </div>
      <div class="grid">
        <section class="card glass span-12" aria-label="Resumo do período">
          <div class="stat-row">
            <div class="stat"><div class="lbl">Receitas</div><div class="val num pos">${M.format(totals.income)}</div></div>
            <div class="stat"><div class="lbl">Despesas</div><div class="val num">${M.format(totals.expense)}</div></div>
            <div class="stat"><div class="lbl">Economia</div><div class="val num ${totals.net < 0 ? 'neg' : ''}">${M.format(totals.net)}</div></div>
            <div class="stat"><div class="lbl">Taxa de poupança</div><div class="val num ${rate < 0 ? 'neg' : ''}">${M.formatPercent(rate, 1)}</div></div>
            <div class="stat"><div class="lbl">Gasto médio por mês${months < r.count ? html` <span class="muted">(${months} ${months === 1 ? 'mês' : 'meses'})</span>` : ''}</div><div class="val num">${M.format(avgExpense)}</div></div>
            <div class="stat"><div class="lbl">Receita média por mês${months < r.count ? html` <span class="muted">(${months} ${months === 1 ? 'mês' : 'meses'})</span>` : ''}</div><div class="val num">${M.format(avgIncome)}</div></div>
          </div>
          ${best ? html`<p class="help" style="margin-top:12px">${icon('trend-up', 'ico-inline')} Melhor mês ${r.label}: <b>${best.fullLabel}</b>, com ${M.format(best.net)} de saldo.</p>` : ''}
        </section>

        ${UI.chartCard({
          id: 'rp-inout', cls: 'span-12', title: 'Entradas × saídas por mês',
          sub: 'Valores realizados ' + r.label,
          legend: UI.legend([{ label: 'Entradas', color: 'var(--series-in)' }, { label: 'Saídas', color: 'var(--series-out)' }]),
          table: html`<table class="table"><thead><tr><th>Mês</th><th class="num">Entradas</th><th class="num">Saídas</th><th class="num">Saldo</th><th class="num">Poupança</th></tr></thead><tbody>
            ${series.map((d) => html`<tr><td>${d.fullLabel}</td><td class="num">${M.format(d.income)}</td><td class="num">${M.format(d.expense)}</td>
              <td class="num ${d.net < 0 ? 'neg' : ''}">${M.format(d.net)}</td><td class="num">${d.income ? M.formatPercent((d.net / d.income) * 100, 1) : '—'}</td></tr>`)}</tbody>
            <tfoot><tr><td>Total</td><td class="num">${M.format(totals.income)}</td><td class="num">${M.format(totals.expense)}</td><td class="num">${M.format(totals.net)}</td><td class="num">${M.formatPercent(rate, 1)}</td></tr></tfoot></table>`,
        })}

        ${UI.chartCard({
          id: 'rp-cats', cls: 'span-7', title: 'Despesas por categoria',
          sub: 'Total ' + M.format(totals.expense) + ' ' + r.label + ' · traço = orçamento do período',
          table: html`<table class="table"><thead><tr><th>Categoria</th><th class="num">Valor</th><th class="num">%</th><th class="num">Média/mês</th></tr></thead><tbody>
            ${catRows.map((c) => html`<tr><td>${c.label}</td><td class="num">${M.format(c.value)}</td><td class="num">${M.formatPercent(c.share, 1)}</td><td class="num">${M.format(Math.round(c.value / months))}</td></tr>`)}</tbody></table>`,
        })}

        ${UI.chartCard({
          id: 'rp-methods', cls: 'span-5', title: 'Por forma de pagamento',
          sub: 'Como as despesas foram pagas',
          table: html`<table class="table"><thead><tr><th>Forma</th><th class="num">Valor</th><th class="num">%</th></tr></thead><tbody>
            ${methodRows.map((m) => html`<tr><td>${m.label}</td><td class="num">${M.format(m.value)}</td><td class="num">${M.formatPercent(m.share, 1)}</td></tr>`)}</tbody></table>`,
        })}

        <section class="card glass span-7" aria-labelledby="rp-top">
          <div class="card-head"><div><h2 class="card-title" id="rp-top">Maiores despesas</h2><p class="card-sub">${D.capitalize(r.label)}</p></div></div>
          ${top.length ? html`<div>${top.map((t) => UI.txRow(t, ctx, { action: 'edit-tx', showDate: true }))}</div>` : UI.empty('list', 'Sem despesas no período', '')}
        </section>

        <section class="card glass span-5" aria-labelledby="rp-io">
          <div class="card-head"><div><h2 class="card-title" id="rp-io">Exportar e importar</h2><p class="card-sub">CSV para planilhas e backup completo em JSON</p></div></div>
          ${V.dataio.panel()}
        </section>
      </div>`);

    V.charts.columns(root.querySelector('#rp-inout'), series, [
      { key: 'income', label: 'Entradas', color: 'var(--series-in)' },
      { key: 'expense', label: 'Saídas', color: 'var(--series-out)' },
    ], { label: 'Entradas e saídas por mês ' + r.label });
    const catEl = root.querySelector('#rp-cats');
    if (catRows.length) V.charts.rankedBars(catEl, foldRows(catRows, 10), { onSelect: (row) => { if (row.id) ctx.go('lancamentos', { cat: row.id, periodo: 'tudo' }); } });
    else catEl.innerHTML = V.dom.render(UI.empty('chart', 'Sem despesas no período', ''));
    const mEl = root.querySelector('#rp-methods');
    if (methodRows.length) V.charts.rankedBars(mEl, methodRows);
    else mEl.innerHTML = V.dom.render(UI.empty('chart', 'Sem despesas no período', ''));

    UI.bindChartToggles(root);
    V.dataio.bind(root);
    on(root, 'click', '[data-period]', (e, b) => { period = b.dataset.period; ctx.rerender(); });
  }

  V.views = V.views || {};
  V.views.reports = { render, title: 'Relatórios', subtitle: 'Evolução, categorias e exportação de dados' };
})(globalThis.Vitral = globalThis.Vitral || {});
