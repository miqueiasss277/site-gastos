/* Tela: Visão geral (painel bancário). */
(function (V) {
  'use strict';

  const { html, icon, on } = V.dom;
  const M = V.money;
  const D = V.dates;
  const F = V.finance;
  const UI = V.ui;

  let months = 6;

  const KIND_ICON = { entrada: 'arrow-down', saida: 'arrow-up', recorrente: 'repeat', conta: 'calendar', fatura: 'card', caixinha: 'piggy' };
  const KIND_LABEL = { entrada: 'Receita agendada', saida: 'Despesa agendada', recorrente: 'Entrada fixa', conta: 'Conta fixa', fatura: 'Fatura do cartão', caixinha: 'Caixinha' };

  function kpi(o) {
    return html`<div class="card glass kpi" ${o.action ? html`role="button" tabindex="0" data-action="${o.action}" style="cursor:pointer"` : ''}>
      <span class="kpi-label"><span class="kpi-icon ${o.tone || ''}">${icon(o.icon)}</span>${o.label}</span>
      <span class="kpi-value ${o.valueClass || ''}">${o.value}</span>
      <span class="kpi-note">${o.note}</span>
    </div>`;
  }

  function eventRow(e, today) {
    const positive = e.amount > 0;
    return html`<div class="list-item">
      <span class="cat-tile sm" style="--tile:var(--hover);--tile-ink:var(--text-2)">${icon(KIND_ICON[e.kind] || 'clock')}</span>
      <span class="grow"><span class="title ellipsis" style="display:block">${e.label}</span>
        <span class="meta">${KIND_LABEL[e.kind] || ''} · ${e.overdue ? html`<span class="neg strong">venceu ${D.formatDayMonth(e.dueDate)}</span>` : D.capitalize(D.relativeDays(today, e.date)) + ' (' + D.formatDayMonth(e.date) + ')'}</span></span>
      <span class="amount ${positive ? 'pos' : ''}">${positive ? '+' : '−'}${M.format(Math.abs(e.amount))}</span>
    </div>`;
  }

  function render(root, ctx) {
    const { state, today } = ctx;
    const mk = ctx.month;
    const cur = D.monthOf(today);
    const isPast = mk < cur;
    const isFuture = mk > cur;
    const refDate = isPast ? D.monthEnd(mk) : today;
    const bal = F.balances(state, refDate);
    const saved = F.goalsTotal(state, refDate);
    const totals = F.monthTotals(state, mk, today);
    const fc = F.forecast(state, mk, today);
    const monthEvents = fc.events.filter((e) => e.date.slice(0, 7) === mk || (e.overdue && mk === cur));
    const expectedIn = monthEvents.filter((e) => e.amount > 0).reduce((s, e) => s + e.amount, 0);
    const expectedOut = monthEvents.filter((e) => e.amount < 0).reduce((s, e) => s - e.amount, 0);
    const alerts = isPast ? [] : F.alerts(state, today);
    const accounts = state.accounts.filter((a) => !a.archived);
    const breakdown = F.categoryBreakdown(state, mk, today);
    const series = F.monthlySeries(state, isFuture ? cur : mk, months, today).map((d) => ({
      key: d.month, label: D.monthShort(d.month), fullLabel: D.capitalize(D.monthLabel(d.month)), income: d.income, expense: d.expense,
    }));
    const daily = F.dailyBalance(state, mk, today);
    const upcoming = F.projectionEvents(state, today, D.addDays(today, 30)).slice(0, 7);
    const recent = state.transactions.filter((t) => t.date <= today).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.createdAt < b.createdAt ? 1 : -1)).slice(0, 6);
    const goals = state.goals.filter((g) => !g.archived).slice(0, 3);
    const cards = state.cards.filter((c) => !c.archived);

    const incomeValue = isFuture ? totals.incomeScheduled : totals.income;
    const expenseValue = isFuture ? totals.expenseScheduled : totals.expense;
    const net = incomeValue - expenseValue;

    // Categorias: até 7 + "Outras" (dobra a cauda, como manda o guia de gráficos)
    let catRows = breakdown.rows.map((r) => ({ id: r.category.id, label: r.category.name, value: r.amount, share: r.share, limit: r.budget || 0, tile: UI.catTile(r.category, 'sm') }));
    if (catRows.length > 8) {
      const rest = catRows.slice(7);
      catRows = catRows.slice(0, 7).concat([{ id: '', label: 'Outras (' + rest.length + ')', value: rest.reduce((s, r) => s + r.value, 0), share: rest.reduce((s, r) => s + r.share, 0), limit: 0, tile: UI.colorTile('#64748b', 'dots', 'sm') }]);
    }

    root.innerHTML = V.dom.render(html`
      <div class="filters-row">${UI.monthNav(mk)}
        ${state.meta.sample ? html`<span class="chip accent">${icon('flask')}Dados de exemplo</span>` : ''}
      </div>
      <div class="grid">
        <section class="card hero span-5" aria-labelledby="hero-label">
          <span class="eyebrow" id="hero-label">${isPast ? 'Saldo em ' + D.formatBR(refDate) : 'Saldo atual consolidado'}</span>
          <div class="hero-value ${bal.total < 0 ? '' : ''}">${M.format(bal.total)}</div>
          <p class="hero-sub">${accounts.length} ${accounts.length === 1 ? 'conta' : 'contas'}${saved ? html` · ${M.format(saved)} guardados em caixinhas` : ''}${saved ? html` · patrimônio ${M.format(bal.total + saved)}` : ''}</p>
          <div class="row" style="margin-top:14px;position:relative;z-index:1">
            <button type="button" class="btn btn-sm btn-glass" data-action="new-income">${icon('arrow-down')}Receita</button>
            <button type="button" class="btn btn-sm btn-glass" data-action="new-expense">${icon('arrow-up')}Despesa</button>
          </div>
          <div class="hero-accounts">
            ${accounts.slice(0, 4).map((a) => html`<div class="hero-account"><span class="ellipsis">${a.name}</span><b>${M.format(bal.byAccount[a.id] || 0)}</b></div>`)}
          </div>
        </section>

        <div class="kpis span-7">
          ${kpi({ icon: 'arrow-down', tone: 'in', label: isFuture ? 'Receitas previstas' : 'Receitas do mês', value: M.format(incomeValue), valueClass: 'pos',
            note: !isFuture && expectedIn ? '+ ' + M.format(expectedIn) + ' previstas até o fim do mês' : isPast ? D.capitalize(D.monthLabel(mk)) : 'Nada mais previsto' })}
          ${kpi({ icon: 'arrow-up', tone: 'out', label: isFuture ? 'Despesas agendadas' : 'Despesas do mês', value: M.format(expenseValue),
            note: !isPast && expectedOut ? 'Ainda saem ' + M.format(expectedOut) + ' até o fim do mês' : 'Compras no crédito contam na data da compra' })}
          ${kpi({ icon: 'savings', label: 'Economia do mês', value: M.format(net), valueClass: net < 0 ? 'neg' : '',
            note: incomeValue > 0 ? (net >= 0 ? 'Você guardou ' + M.formatPercent((net / incomeValue) * 100) + ' das receitas' : 'Gastos acima das receitas em ' + M.format(-net)) : 'Sem receitas no período' })}
          ${kpi({ icon: 'forecast', label: isPast ? 'Saldo no fim do mês' : 'Previsão de fechamento', value: M.format(fc.end), valueClass: fc.end < 0 ? 'neg' : '', action: isPast ? '' : 'forecast',
            note: isPast ? 'Saldo final de ' + D.monthName(mk) : 'Saldo previsto em ' + D.formatBR(D.monthEnd(mk)) + ' · ver detalhes' })}
        </div>

        ${UI.chartCard({
          id: 'ch-balance', cls: 'span-8', title: 'Fluxo de caixa',
          sub: 'Saldo consolidado dia a dia em ' + D.monthLabel(mk) + (isPast ? '' : ' — a parte tracejada é a projeção'),
          legend: UI.legend([{ label: 'Realizado', color: 'var(--accent-chart)', line: true }, ...(isPast ? [] : [{ label: 'Projeção', color: 'var(--accent-chart)', line: true, dashed: true }])]),
          table: html`<table class="table"><thead><tr><th>Dia</th><th class="num">Saldo</th><th>Situação</th></tr></thead><tbody>
            ${daily.map((p) => html`<tr><td>${D.formatBR(p.date)}</td><td class="num">${M.format(p.value)}</td><td>${p.projected ? 'Projetado' : 'Realizado'}</td></tr>`)}</tbody></table>`,
        })}

        <section class="card glass span-4" aria-labelledby="alerts-title">
          <div class="card-head"><div><h2 class="card-title" id="alerts-title">Alertas</h2><p class="card-sub">Orçamentos, contas e faturas</p></div>
            <span class="chip">${icon('bell')}${String(alerts.length)}</span></div>
          ${alerts.length ? html`<div>${alerts.slice(0, 6).map((a) => html`<a class="alert-item ${a.level}" href="${a.href}">
              <span class="ico">${icon(a.level === 'good' ? 'check-circle' : a.level === 'info' ? 'info' : a.level === 'warning' ? 'alert' : 'alert-circle')}</span>
              <span><span class="lvl">${{ critical: 'Atenção', warning: 'Aviso', info: 'Lembrete', good: 'Tudo certo' }[a.level]}</span><span class="t" style="display:block">${a.title}</span><span class="d">${a.text}</span></span>
            </a>`)}${alerts.length > 6 ? html`<p class="help" style="margin-top:8px">+ ${alerts.length - 6} alertas</p>` : ''}</div>`
            : UI.empty('check-circle', 'Tudo em dia', isPast ? 'Alertas aparecem para o mês atual.' : 'Nenhum orçamento estourado, conta vencida ou fatura próxima do vencimento.')}
        </section>

        ${UI.chartCard({
          id: 'ch-inout', cls: 'span-7', title: 'Entradas × saídas',
          sub: 'Valores realizados nos últimos ' + months + ' meses',
          actions: html`<div class="tabs" role="tablist" aria-label="Período"><button type="button" role="tab" data-months="6" aria-selected="${String(months === 6)}">6m</button><button type="button" role="tab" data-months="12" aria-selected="${String(months === 12)}">12m</button></div>`,
          legend: UI.legend([{ label: 'Entradas', color: 'var(--series-in)' }, { label: 'Saídas', color: 'var(--series-out)' }]),
          table: html`<table class="table"><thead><tr><th>Mês</th><th class="num">Entradas</th><th class="num">Saídas</th><th class="num">Saldo</th></tr></thead><tbody>
            ${series.map((d) => html`<tr><td>${d.fullLabel}</td><td class="num">${M.format(d.income)}</td><td class="num">${M.format(d.expense)}</td><td class="num ${d.income - d.expense < 0 ? 'neg' : ''}">${M.format(d.income - d.expense)}</td></tr>`)}</tbody></table>`,
        })}

        ${UI.chartCard({
          id: 'ch-cats', cls: 'span-5', title: 'Despesas por categoria',
          sub: (breakdown.future ? 'Agendadas para ' : 'Realizadas em ') + D.monthLabel(mk) + ' · total ' + M.format(breakdown.total) + ' · traço = orçamento',
          table: html`<table class="table"><thead><tr><th>Categoria</th><th class="num">Valor</th><th class="num">%</th><th class="num">Orçamento</th></tr></thead><tbody>
            ${breakdown.rows.map((r) => html`<tr><td>${r.category.name}</td><td class="num">${M.format(r.amount)}</td><td class="num">${M.formatPercent(r.share, 1)}</td><td class="num">${r.budget ? M.format(r.budget) : '—'}</td></tr>`)}</tbody></table>`,
        })}

        <section class="card glass span-4" aria-labelledby="up-title">
          <div class="card-head"><div><h2 class="card-title" id="up-title">Próximos 30 dias</h2><p class="card-sub">Créditos, contas e faturas previstos</p></div></div>
          ${upcoming.length ? html`<div class="list">${upcoming.map((e) => eventRow(e, today))}</div>` : UI.empty('calendar', 'Nada previsto', 'Cadastre entradas fixas e contas a pagar para ver o que vem por aí.')}
        </section>

        <section class="card glass span-4" aria-labelledby="recent-title">
          <div class="card-head"><div><h2 class="card-title" id="recent-title">Últimos lançamentos</h2></div>
            <a class="btn btn-sm btn-ghost" href="#/lancamentos">Ver todos${icon('arrow-right')}</a></div>
          ${recent.length ? html`<div>${recent.map((t) => UI.txRow(t, ctx, { action: 'edit-tx', showDate: true }))}</div>`
            : UI.empty('list', 'Nenhum lançamento ainda', 'Registre sua primeira receita ou despesa.', html`<button type="button" class="btn btn-primary btn-sm" data-action="new-expense">${icon('plus')}Novo lançamento</button>`)}
        </section>

        <div class="stack span-4">
          <section class="card glass" aria-labelledby="goals-title">
            <div class="card-head"><div><h2 class="card-title" id="goals-title">Caixinhas</h2><p class="card-sub">${M.format(saved)} guardados</p></div>
              <a class="btn btn-sm btn-ghost" href="#/caixinhas">Abrir${icon('arrow-right')}</a></div>
            ${goals.length ? goals.map((g) => {
              const s = F.goalSaved(g);
              const pct = g.target ? (s / g.target) * 100 : 0;
              return html`<div style="margin-bottom:12px"><div class="row-between small"><span class="strong ellipsis">${g.name}</span><span class="muted num">${M.formatPercent(pct)}</span></div>
                ${UI.meter(pct, pct >= 100 ? 'good' : 'ok', { thin: true, label: 'Progresso de ' + g.name })}
                <div class="meter-row"><span><b>${M.format(s)}</b> de ${M.format(g.target)}</span></div></div>`;
            }) : UI.empty('piggy', 'Sem caixinhas', 'Crie objetivos como reserva de emergência ou viagem.')}
          </section>
          <section class="card glass" aria-labelledby="cards-title">
            <div class="card-head"><div><h2 class="card-title" id="cards-title">Cartões</h2></div>
              <a class="btn btn-sm btn-ghost" href="#/cartoes">Abrir${icon('arrow-right')}</a></div>
            ${cards.length ? cards.map((c) => {
              const s = F.cardSummary(state, c, today);
              return html`<div style="margin-bottom:12px"><div class="row-between small"><span class="strong ellipsis">${c.name}</span><span class="muted">Fatura ${M.format(s.current.total)}</span></div>
                ${UI.meter(s.pctUsed, s.pctUsed >= 100 ? 'critical' : s.pctUsed >= state.settings.alertThreshold ? 'warning' : 'ok', { thin: true, label: 'Limite usado de ' + c.name })}
                <div class="meter-row"><span>Disponível <b>${M.format(s.available)}</b></span><span>vence ${D.formatDayMonth(s.current.dueDate)}</span></div></div>`;
            }) : UI.empty('card', 'Nenhum cartão', 'Cadastre seus cartões para acompanhar faturas e limite.')}
          </section>
        </div>
      </div>`);

    V.charts.balanceLine(root.querySelector('#ch-balance'), daily, { label: 'Saldo dia a dia em ' + D.monthLabel(mk) });
    V.charts.columns(root.querySelector('#ch-inout'), series, [
      { key: 'income', label: 'Entradas', color: 'var(--series-in)' },
      { key: 'expense', label: 'Saídas', color: 'var(--series-out)' },
    ], { label: 'Entradas e saídas por mês' });
    const catEl = root.querySelector('#ch-cats');
    if (catRows.length) {
      V.charts.rankedBars(catEl, catRows, { onSelect: (r) => { if (r.id) ctx.go('lancamentos', { cat: r.id, mes: mk }); } });
    } else {
      catEl.innerHTML = V.dom.render(UI.empty('chart', 'Sem despesas neste mês', 'As despesas aparecem aqui agrupadas por categoria.'));
    }

    UI.bindChartToggles(root);
    on(root, 'click', '[data-months]', (e, b) => { months = +b.dataset.months; ctx.rerender(); });
    on(root, 'click', '[data-action="forecast"]', () => openForecast(ctx, mk, fc));
    on(root, 'keydown', '[data-action="forecast"]', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openForecast(ctx, mk, fc); } });
  }

  function openForecast(ctx, mk, fc) {
    const ins = fc.events.filter((e) => e.amount > 0);
    const outs = fc.events.filter((e) => e.amount < 0);
    V.dom.openModal({
      title: 'Previsão de fechamento',
      body: html`<div class="stack">
        <p class="muted">Saldo previsto ao fim de ${D.monthLabel(mk)}: saldo de hoje + entradas previstas − saídas previstas. Compras no crédito entram quando a fatura vence.</p>
        <dl class="kv" style="font-size:15px">
          <dt>Saldo hoje</dt><dd>${M.format(fc.start)}</dd>
          <dt>Entradas previstas</dt><dd class="pos">+${M.format(fc.inflow)}</dd>
          <dt>Saídas previstas</dt><dd>${M.format(fc.outflow)}</dd>
          <dt class="strong" style="color:var(--text)">Saldo previsto</dt><dd style="font-size:17px">${M.format(fc.end)}</dd>
        </dl>
        ${ins.length ? html`<div><h3 class="eyebrow" style="margin-bottom:4px">Entradas</h3><div class="list">${ins.map((e) => eventRow(e, ctx.today))}</div></div>` : ''}
        ${outs.length ? html`<div><h3 class="eyebrow" style="margin-bottom:4px">Saídas</h3><div class="list">${outs.map((e) => eventRow(e, ctx.today))}</div></div>` : ''}
        ${!fc.events.length ? UI.empty('forecast', 'Nada previsto até o fim do mês', 'Cadastre entradas fixas, contas fixas e lançamentos futuros para refinar a previsão.') : ''}
      </div>`,
      footer: html`<button type="button" class="btn btn-primary" data-close>Fechar</button>`,
    });
  }

  V.views = V.views || {};
  V.views.dashboard = { render, title: 'Visão geral', monthScoped: true };
})(globalThis.Vitral = globalThis.Vitral || {});
