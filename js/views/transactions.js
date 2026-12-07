/* Tela: Lançamentos (extrato com filtros avançados e busca). */
(function (V) {
  'use strict';

  const { html, icon, on, readMoney } = V.dom;
  const M = V.money;
  const D = V.dates;
  const F = V.finance;
  const S = V.schema;
  const UI = V.ui;

  const PAGE = 120;
  const f = { period: 'mes', type: '', categoryId: '', method: '', account: '', q: '', min: null, max: null, tag: '', hasNotes: false, sort: 'date-desc', from: '', to: '' };
  let limit = PAGE;
  let showMore = false;
  const expanded = new Set();

  function range(ctx) {
    const today = ctx.today;
    switch (f.period) {
      case 'mes': return { from: D.monthStart(ctx.month), to: D.monthEnd(ctx.month) };
      case '3m': return { from: D.monthStart(D.addMonthsToKey(D.monthOf(today), -2)), to: D.monthEnd(D.monthOf(today)) };
      case 'ano': return { from: today.slice(0, 4) + '-01-01', to: today.slice(0, 4) + '-12-31' };
      case 'custom': return { from: D.isISO(f.from) ? f.from : '', to: D.isISO(f.to) ? f.to : '' };
      default: return { from: '', to: '' };
    }
  }

  function query(ctx) {
    const r = range(ctx);
    const q = { from: r.from, to: r.to, type: f.type, categoryId: f.categoryId, method: f.method, q: f.q, min: f.min, max: f.max, tag: f.tag, hasNotes: f.hasNotes, sort: f.sort };
    if (f.account.startsWith('acc:')) q.accountId = f.account.slice(4);
    if (f.account.startsWith('card:')) q.cardId = f.account.slice(5);
    return q;
  }

  function activeAdvanced() {
    return [f.categoryId, f.method, f.account, f.tag, f.min != null ? 1 : '', f.max != null ? 1 : '', f.hasNotes ? 1 : ''].filter(Boolean).length;
  }

  function applyParams(params) {
    if (!params || !Object.keys(params).length) return;
    if (params.cat) { f.categoryId = params.cat; showMore = true; }
    if (params.q) f.q = params.q;
    if (params.tipo === 'receita') f.type = 'income';
    if (params.tipo === 'despesa') f.type = 'expense';
    if (params.cartao) { f.account = 'card:' + params.cartao; showMore = true; f.period = 'tudo'; }
    if (params.mes && D.isMonth(params.mes)) f.period = 'mes';
    if (['mes', '3m', 'ano', 'tudo'].includes(params.periodo)) f.period = params.periodo;
  }

  function render(root, ctx) {
    applyParams(ctx.consumeParams());
    const { state } = ctx;
    root.innerHTML = V.dom.render(html`
      <section class="card glass" aria-label="Filtros" style="margin-bottom:18px">
        <form class="stack" style="gap:12px" data-filters role="search">
          <div class="row" style="gap:10px">
            <div class="field" style="flex:1 1 260px">
              <label class="sr-only" for="f-q">Buscar</label>
              <div class="money-field"><span class="prefix" style="display:flex">${icon('search')}</span>
                <input id="f-q" name="q" class="input" type="search" placeholder="Buscar em descrição, anotações, itens da lista, tags..." value="${f.q}" autocomplete="off" style="padding-left:40px"></div>
            </div>
            <div class="field" style="flex:0 1 190px">
              <label class="sr-only" for="f-period">Período</label>
              <select id="f-period" name="period" class="input">
                ${[['mes', 'Mês'], ['3m', 'Últimos 3 meses'], ['ano', 'Este ano'], ['tudo', 'Todo o período'], ['custom', 'Personalizado']].map(([v, l]) => html`<option value="${v}" ${f.period === v ? 'selected' : ''}>${l}</option>`)}
              </select>
            </div>
            <div class="segmented" role="radiogroup" aria-label="Tipo">
              ${[['', 'Todos'], ['income', 'Receitas'], ['expense', 'Despesas']].map(([v, l]) => html`<label><input type="radio" name="type" value="${v}" ${f.type === v ? 'checked' : ''}><span>${l}</span></label>`)}
            </div>
            <button type="button" class="btn" data-action="toggle-more" aria-expanded="${String(showMore)}">${icon('filter')}Filtros${activeAdvanced() ? ' (' + activeAdvanced() + ')' : ''}</button>
          </div>
          <div class="row" data-period-extra>
            ${f.period === 'mes' ? UI.monthNav(ctx.month) : ''}
            ${f.period === 'custom' ? html`<label class="row small strong" style="gap:6px">De <input type="date" name="from" class="input input-sm" value="${f.from}"></label>
              <label class="row small strong" style="gap:6px">até <input type="date" name="to" class="input input-sm" value="${f.to}"></label>` : ''}
          </div>
          <div class="form-grid" data-more ${showMore ? '' : 'hidden'} style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr))">
            <div class="field"><label for="f-cat">Categoria</label><select id="f-cat" name="categoryId" class="input">
              <option value="">Todas</option>
              <optgroup label="Despesas">${state.categories.filter((c) => c.kind === 'expense').map((c) => html`<option value="${c.id}" ${f.categoryId === c.id ? 'selected' : ''}>${c.name}</option>`)}</optgroup>
              <optgroup label="Receitas">${state.categories.filter((c) => c.kind === 'income').map((c) => html`<option value="${c.id}" ${f.categoryId === c.id ? 'selected' : ''}>${c.name}</option>`)}</optgroup>
            </select></div>
            <div class="field"><label for="f-method">Forma de pagamento</label><select id="f-method" name="method" class="input">
              <option value="">Todas</option>${Object.entries(S.METHODS).map(([k, l]) => html`<option value="${k}" ${f.method === k ? 'selected' : ''}>${l}</option>`)}
            </select></div>
            <div class="field"><label for="f-acc">Conta ou cartão</label><select id="f-acc" name="account" class="input">
              <option value="">Todos</option>
              <optgroup label="Contas">${state.accounts.map((a) => html`<option value="acc:${a.id}" ${f.account === 'acc:' + a.id ? 'selected' : ''}>${a.name}</option>`)}</optgroup>
              ${state.cards.length ? html`<optgroup label="Cartões">${state.cards.map((c) => html`<option value="card:${c.id}" ${f.account === 'card:' + c.id ? 'selected' : ''}>${c.name}</option>`)}</optgroup>` : ''}
            </select></div>
            <div class="field"><label for="f-min">Valor mínimo</label>${UI.moneyInput('min', f.min, { id: 'f-min' })}</div>
            <div class="field"><label for="f-max">Valor máximo</label>${UI.moneyInput('max', f.max, { id: 'f-max' })}</div>
            <div class="field"><label for="f-tag">Tag</label><input id="f-tag" name="tag" class="input" value="${f.tag}" placeholder="Ex.: viagem" autocomplete="off"></div>
            <div class="field"><label for="f-sort">Ordenar por</label><select id="f-sort" name="sort" class="input">
              ${[['date-desc', 'Mais recentes'], ['date-asc', 'Mais antigos'], ['amount-desc', 'Maior valor'], ['amount-asc', 'Menor valor']].map(([v, l]) => html`<option value="${v}" ${f.sort === v ? 'selected' : ''}>${l}</option>`)}
            </select></div>
            <div class="field" style="align-content:end"><label class="check"><input type="checkbox" name="hasNotes" ${f.hasNotes ? 'checked' : ''}> Só com anotações ou lista</label></div>
            <div class="field" style="align-content:end"><button type="button" class="btn btn-ghost" data-action="clear-filters">${icon('x')}Limpar filtros</button></div>
          </div>
        </form>
      </section>
      <div data-results></div>`);

    const form = root.querySelector('[data-filters]');
    form.addEventListener('submit', (e) => e.preventDefault());
    UI.bindMoneyInputs(form);
    const results = root.querySelector('[data-results]');
    const update = () => { limit = PAGE; renderResults(results, ctx); };
    const debounced = V.util.debounce(update, 160);

    form.addEventListener('input', (e) => {
      const t = e.target;
      if (t.name === 'q') { f.q = t.value; debounced(); }
      else if (t.name === 'min' || t.name === 'max') { f[t.name] = readMoney(t); debounced(); }
      else if (t.name === 'tag') { f.tag = t.value.trim(); debounced(); }
    });
    form.addEventListener('change', (e) => {
      const t = e.target;
      if (t.name === 'period') { f.period = t.value; ctx.rerender(); return; }
      if (t.name === 'type') f.type = t.value;
      else if (t.name === 'categoryId') f.categoryId = t.value;
      else if (t.name === 'method') f.method = t.value;
      else if (t.name === 'account') f.account = t.value;
      else if (t.name === 'sort') f.sort = t.value;
      else if (t.name === 'hasNotes') f.hasNotes = t.checked;
      else if (t.name === 'from') f.from = t.value;
      else if (t.name === 'to') f.to = t.value;
      else return;
      update();
    });
    on(root, 'click', '[data-action="toggle-more"]', (e, b) => {
      showMore = !showMore;
      form.querySelector('[data-more]').hidden = !showMore;
      b.setAttribute('aria-expanded', String(showMore));
    });
    on(root, 'click', '[data-action="clear-filters"]', () => {
      Object.assign(f, { type: '', categoryId: '', method: '', account: '', q: '', min: null, max: null, tag: '', hasNotes: false, sort: 'date-desc' });
      ctx.rerender();
    });
    on(results, 'click', '[data-action="more"]', () => { limit += PAGE; renderResults(results, ctx); });
    on(results, 'click', '[data-action="export"]', () => {
      const list = F.filterTransactions(ctx.state, query(ctx));
      V.dom.download('lancamentos-' + ctx.today + '.csv', V.csv.exportTransactions(ctx.state, list), 'text/csv;charset=utf-8');
    });
    renderResults(results, ctx);
  }

  function renderResults(el, ctx) {
    const list = F.filterTransactions(ctx.state, query(ctx));
    const t = F.totalsOf(list);
    const shown = list.slice(0, limit);
    const byDay = f.sort.startsWith('date');
    let body;
    if (!list.length) {
      body = UI.empty('search', ctx.state.transactions.length ? 'Nada encontrado' : 'Nenhum lançamento ainda',
        ctx.state.transactions.length ? 'Tente outro período ou limpe os filtros.' : 'Use “Novo lançamento” para registrar receitas e despesas.',
        html`<button type="button" class="btn btn-primary btn-sm" data-action="new-expense">${icon('plus')}Novo lançamento</button>`);
    } else if (byDay) {
      const groups = V.util.groupBy(shown, (x) => x.date);
      body = Array.from(groups.entries()).map(([day, items]) => {
        const net = items.reduce((s, x) => s + (x.type === 'income' ? x.amount : -x.amount), 0);
        return html`<div class="day-group"><div class="day-head"><span>${D.capitalize(D.formatLong(day))}${day > ctx.today ? ' · agendado' : ''}</span><span class="num">${M.format(net, { sign: true })}</span></div>
          ${items.map((x) => UI.txRow(x, ctx, { expanded: expanded.has(x.id), showAccount: true }))}</div>`;
      });
    } else {
      body = shown.map((x) => UI.txRow(x, ctx, { expanded: expanded.has(x.id), showDate: true, showAccount: true }));
    }
    el.innerHTML = V.dom.render(html`
      <section class="card glass" aria-label="Resultados">
        <div class="row-between" style="margin-bottom:6px">
          <div class="row" style="gap:16px">
            <span class="strong">${String(t.count)} ${t.count === 1 ? 'lançamento' : 'lançamentos'}</span>
            <span class="small muted">Entradas <b class="pos num">${M.format(t.income)}</b></span>
            <span class="small muted">Saídas <b class="num" style="color:var(--text)">${M.format(t.expense)}</b></span>
            <span class="small muted">Saldo <b class="num ${t.net < 0 ? 'neg' : ''}">${M.format(t.net, { sign: true })}</b></span>
          </div>
          ${list.length ? html`<button type="button" class="btn btn-sm" data-action="export">${icon('download')}Exportar CSV</button>` : ''}
        </div>
        <div role="list">${body}</div>
        ${list.length > shown.length ? html`<div class="row" style="justify-content:center;margin-top:12px"><button type="button" class="btn" data-action="more">Mostrar mais (${list.length - shown.length})</button></div>` : ''}
      </section>`);
  }

  function toggle(id) {
    if (expanded.has(id)) expanded.delete(id); else expanded.add(id);
  }

  V.views = V.views || {};
  V.views.transactions = { render, title: 'Lançamentos', monthScoped: true, toggle, filters: f };
})(globalThis.Vitral = globalThis.Vitral || {});
