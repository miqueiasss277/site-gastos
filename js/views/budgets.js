/* Tela: Orçamentos mensais por categoria, teto do mês e alertas. */
(function (V) {
  'use strict';

  const { html, icon, on, openModal, toast, readMoney } = V.dom;
  const M = V.money;
  const D = V.dates;
  const F = V.finance;
  const UI = V.ui;
  const store = () => V.store;
  const undo = () => ({ label: 'Desfazer', run: () => store().undo() });

  function rowStatus(r) {
    if (r.level === 'critical') return UI.status('critical', r.remaining < 0 ? 'Estourado' : 'No limite');
    if (r.level === 'warning') return UI.status('warning', 'Atenção · ' + M.formatPercent(r.pct));
    return UI.status('good', M.formatPercent(r.pct) + ' usado');
  }

  /** Média mensal de gastos por categoria nos 3 meses completos anteriores. */
  function averages(state, today) {
    const cur = D.monthOf(today);
    const from = D.monthStart(D.addMonthsToKey(cur, -3));
    const to = D.addDays(D.monthStart(cur), -1);
    const sums = new Map();
    for (const t of state.transactions) {
      if (t.type !== 'expense' || t.date < from || t.date > to) continue;
      sums.set(t.categoryId, (sums.get(t.categoryId) || 0) + t.amount);
    }
    const out = new Map();
    for (const [id, v] of sums) out.set(id, Math.round(v / 3 / 100) * 100);
    return out;
  }

  function render(root, ctx) {
    const { state, today } = ctx;
    const mk = ctx.month;
    const cur = D.monthOf(today);
    const bs = F.budgetStatus(state, mk, today);
    const prog = F.monthProgress(mk, today);
    const showMarker = prog > 0 && prog < 1;
    const t = bs.total;
    const { realized } = F.spendingByCategory(state, mk, today);
    const unbudgeted = state.categories
      .filter((c) => c.kind === 'expense' && !c.budget && (realized.get(c.id) || 0) > 0)
      .map((c) => ({ c, spent: realized.get(c.id) }))
      .sort((a, b) => b.spent - a.spent);
    const dim = D.daysInMonth(+mk.slice(0, 4), +mk.slice(5, 7));
    const daysLeft = mk === cur ? dim - +today.slice(8, 10) + 1 : 0;
    const perDay = t.remaining > 0 && daysLeft ? Math.floor(t.remaining / daysLeft) : 0;
    const pace = showMarker ? prog * 100 : null;
    const overPace = showMarker && t.limit > 0 && t.pct > pace + 5;

    root.innerHTML = V.dom.render(html`
      <div class="filters-row">${UI.monthNav(mk)}
        <span class="spacer"></span>
        <button type="button" class="btn btn-primary" data-bud="edit">${icon('edit')}Definir orçamentos</button>
      </div>
      <div class="grid">
        <section class="card glass span-8" aria-labelledby="bud-total">
          <div class="card-head"><div><h2 class="card-title" id="bud-total">Teto de gastos de ${D.monthLabel(mk)}</h2>
            <p class="card-sub">${t.explicit ? 'Limite definido para o mês inteiro' : t.limit ? 'Soma dos orçamentos das categorias' : 'Nenhum limite definido'}</p></div>
            ${t.limit ? rowStatus({ level: t.level, pct: t.pct, remaining: t.remaining }) : ''}</div>
          ${t.limit ? html`
            <div class="row-between" style="align-items:flex-end;margin-bottom:10px">
              <div><div class="kpi-value num">${M.format(t.spent)}</div><div class="muted small">gastos de ${M.format(t.limit)}</div></div>
              <div style="text-align:right"><div class="strong num ${t.remaining < 0 ? 'neg' : ''}" style="font-size:18px">${t.remaining >= 0 ? M.format(t.remaining) : '− ' + M.format(-t.remaining)}</div><div class="muted small">${t.remaining >= 0 ? 'disponível' : 'acima do teto'}</div></div>
            </div>
            ${UI.meter(t.pct, t.level, { pendingPct: t.limit ? (t.pending / t.limit) * 100 : 0, marker: pace, label: 'Uso do teto mensal' })}
            <div class="meter-row">
              <span>${t.pending ? html`Agendado <b>${M.format(t.pending)}</b> (listrado)` : 'Nada agendado'}</span>
              <span>${showMarker ? html`Traço = ritmo ideal (${M.formatPercent(pace)} do mês)` : ''}</span>
            </div>
            ${mk === cur && t.remaining > 0 ? html`<div class="callout ${overPace ? 'warning' : 'good'}" style="margin-top:14px">${icon(overPace ? 'alert' : 'check-circle')}<div class="callout-body"><span>
              ${overPace ? 'Você está gastando mais rápido que o ritmo do mês. ' : 'Gastos dentro do ritmo do mês. '}Para fechar dentro do teto, gaste até <b>${M.format(perDay)} por dia</b> nos ${daysLeft} ${daysLeft === 1 ? 'dia restante' : 'dias restantes'}.</span></div></div>` : ''}
          ` : UI.empty('budget', 'Sem orçamento definido', 'Defina um teto mensal ou limites por categoria. Você recebe alertas quando um gasto chega perto do limite.',
            html`<button type="button" class="btn btn-primary btn-sm" data-bud="edit">${icon('plus')}Definir orçamentos</button>`)}
        </section>
        <section class="card glass span-4" aria-labelledby="bud-alert">
          <div class="card-head"><div><h2 class="card-title" id="bud-alert">Alertas</h2><p class="card-sub">Quando avisar sobre um orçamento</p></div></div>
          <div class="field">
            <label for="bud-thr">Avisar quando atingir</label>
            <div class="row" style="flex-wrap:nowrap"><input type="range" id="bud-thr" min="50" max="100" step="5" value="${state.settings.alertThreshold}" style="flex:1;accent-color:var(--accent-strong)">
              <output for="bud-thr" class="strong num" style="min-width:48px;text-align:right" data-thr-out>${state.settings.alertThreshold}%</output></div>
            <p class="help">Vale para categorias, teto mensal e limite dos cartões. Ao passar de 100% o alerta fica vermelho.</p>
          </div>
          <div class="stack" style="gap:8px;margin-top:12px">
            ${UI.status('good', 'Abaixo de ' + state.settings.alertThreshold + '%')}
            ${UI.status('warning', 'A partir de ' + state.settings.alertThreshold + '%')}
            ${UI.status('critical', '100% ou mais')}
          </div>
        </section>
        <section class="card glass span-12" aria-labelledby="bud-cats">
          <div class="card-head"><div><h2 class="card-title" id="bud-cats">Por categoria</h2>
            <p class="card-sub">Barra cheia = gasto até hoje · listrado = agendado${showMarker ? ' · traço = ritmo do mês' : ''}</p></div></div>
          ${bs.rows.length ? html`<div class="budget-list">${bs.rows.map((r) => html`<div class="budget-row">
            <div class="row-between">
              <button type="button" class="link-btn row" style="gap:10px" data-bud="see" data-cat="${r.category.id}" title="Ver lançamentos de ${r.category.name}">${UI.catTile(r.category, 'sm')}<span class="strong">${r.category.name}</span></button>
              <div class="row" style="gap:6px">${rowStatus(r)}<button type="button" class="btn btn-ghost btn-icon btn-sm" data-bud="edit" data-cat="${r.category.id}" aria-label="Editar orçamento de ${r.category.name}">${icon('edit')}</button></div>
            </div>
            ${UI.meter(r.pct, r.level, { pendingPct: (r.pending / r.limit) * 100, marker: pace, label: 'Orçamento de ' + r.category.name })}
            <div class="meter-row"><span><b>${M.format(r.spent)}</b> de ${M.format(r.limit)}${r.pending ? ' · ' + M.format(r.pending) + ' agendado' : ''}</span>
              <span class="${r.remaining < 0 ? 'neg strong' : ''}">${r.remaining >= 0 ? 'Restam ' + M.format(r.remaining) : M.format(-r.remaining) + ' acima'}</span></div>
          </div>`)}</div>` : UI.empty('budget', 'Nenhuma categoria com orçamento', 'Use “Definir orçamentos” para escolher quanto quer gastar por mês em cada categoria.')}
        </section>
        ${unbudgeted.length ? html`<section class="card glass span-12" aria-labelledby="bud-none">
          <div class="card-head"><div><h2 class="card-title" id="bud-none">Gastos sem orçamento</h2><p class="card-sub">Categorias com despesas em ${D.monthLabel(mk)} e sem limite definido</p></div></div>
          <div class="list">${unbudgeted.map((u) => html`<div class="list-item">${UI.catTile(u.c, 'sm')}<span class="grow"><span class="title">${u.c.name}</span></span>
            <span class="amount">${M.format(u.spent)}</span>
            <button type="button" class="btn btn-sm" data-bud="edit" data-cat="${u.c.id}">Definir</button></div>`)}</div>
        </section>` : ''}
      </div>`);

    const thr = root.querySelector('#bud-thr');
    const out = root.querySelector('[data-thr-out]');
    thr.addEventListener('input', () => { out.textContent = thr.value + '%'; });
    thr.addEventListener('change', () => {
      const v = Math.min(100, Math.max(50, parseInt(thr.value, 10) || 80));
      store().commit((s) => { s.settings.alertThreshold = v; });
      toast('Alertas a partir de ' + v + '%');
    });
    on(root, 'click', '[data-bud]', (e, b) => {
      if (b.dataset.bud === 'edit') openBudgets(b.dataset.cat || null);
      else if (b.dataset.bud === 'see') ctx.go('lancamentos', { cat: b.dataset.cat, mes: mk });
    });
  }

  function openBudgets(focusId) {
    const state = store().state;
    const today = D.clock.today();
    const avg = averages(state, today);
    const cats = state.categories.filter((c) => c.kind === 'expense');
    openModal({
      title: 'Orçamentos mensais',
      size: 'wide',
      body: html`<form class="form" id="bud-form" novalidate>
        <p class="muted">Quanto você quer gastar por mês em cada categoria. Os valores valem para todos os meses. Deixe em branco para não limitar.</p>
        <div class="budget-edit">${cats.map((c) => html`<div class="budget-edit-row">
          <label for="bud-${c.id}" class="row" style="gap:10px;flex-wrap:nowrap;min-width:0">${UI.catTile(c, 'sm')}<span class="grow" style="min-width:0"><span class="strong ellipsis" style="display:block">${c.name}</span>
            <span class="help">${avg.get(c.id) ? 'Média recente: ' + M.format(avg.get(c.id)) + '/mês' : 'Sem gastos recentes'}</span></span></label>
          <div class="row" style="gap:6px;flex-wrap:nowrap">
            ${avg.get(c.id) ? html`<button type="button" class="btn btn-sm btn-ghost" data-use-avg="${c.id}" data-value="${avg.get(c.id)}" title="Usar a média">Usar média</button>` : ''}
            ${UI.moneyInput('b-' + c.id, c.budget || null, { id: 'bud-' + c.id })}
          </div>
        </div>`)}</div>
        <hr class="divider">
        <div class="form-grid">
          <div class="field"><label for="bud-total-in">Teto total do mês (opcional)</label>${UI.moneyInput('totalBudget', state.settings.totalBudget || null, { id: 'bud-total-in' })}
            <p class="help" data-sum-help></p></div>
        </div>
      </form>`,
      footer: html`<button type="button" class="btn" data-close>Cancelar</button><button type="submit" form="bud-form" class="btn btn-primary">${icon('check')}Salvar orçamentos</button>`,
      onMount(dlg, close) {
        const form = dlg.querySelector('#bud-form');
        const help = form.querySelector('[data-sum-help]');
        UI.bindMoneyInputs(form);
        const sum = () => cats.reduce((s, c) => s + (readMoney(form.elements['b-' + c.id]) || 0), 0);
        const refresh = () => { help.textContent = 'Soma das categorias: ' + M.format(sum()) + '. Sem teto, o limite do mês é essa soma.'; };
        form.addEventListener('input', refresh);
        V.dom.on(form, 'click', '[data-use-avg]', (e, b) => {
          const input = form.elements['b-' + b.dataset.useAvg];
          input.value = M.toInput(+b.dataset.value);
          refresh();
        });
        refresh();
        if (focusId && form.elements['b-' + focusId]) {
          const input = form.elements['b-' + focusId];
          setTimeout(() => { input.focus(); input.scrollIntoView({ block: 'center' }); }, 60);
        }
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          const values = new Map(cats.map((c) => [c.id, Math.max(0, Math.min(M.MAX_CENTS, readMoney(form.elements['b-' + c.id]) || 0))]));
          const total = Math.max(0, Math.min(M.MAX_CENTS, readMoney(form.elements.totalBudget) || 0));
          store().commit((s) => {
            for (const c of s.categories) if (values.has(c.id)) c.budget = values.get(c.id);
            s.settings.totalBudget = total;
          }, { undo: 'Orçamentos' });
          close();
          toast('Orçamentos salvos', { action: undo() });
        });
      },
    });
  }

  V.views = V.views || {};
  V.views.budgets = { render, title: 'Orçamentos', subtitle: 'Limites mensais por categoria e alertas', monthScoped: true, openBudgets };
})(globalThis.Vitral = globalThis.Vitral || {});
