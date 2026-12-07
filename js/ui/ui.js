/* Pedaços de interface reutilizados pelas telas. */
(function (V) {
  'use strict';

  const { html, raw, icon } = V.dom;
  const M = V.money;
  const D = V.dates;
  const S = V.schema;

  function catTile(cat, size) {
    const color = cat ? cat.color : '#64748b';
    return html`<span class="cat-tile ${size || ''}" style="--tile:${raw(color)};--tile-ink:${raw(V.color.inkOn(color))}">${icon(cat ? cat.icon : 'dots')}</span>`;
  }

  function colorTile(color, iconName, size) {
    return html`<span class="cat-tile ${size || ''}" style="--tile:${raw(color)};--tile-ink:${raw(V.color.inkOn(color))}">${icon(iconName)}</span>`;
  }

  const STATUS_ICON = { good: 'check-circle', warning: 'alert', critical: 'alert-circle', info: 'info', neutral: 'clock' };

  function status(level, text) {
    return html`<span class="status ${level}">${icon(STATUS_ICON[level] || 'info')}${text}</span>`;
  }

  function empty(iconName, title, text, action) {
    return html`<div class="empty"><span class="empty-icon">${icon(iconName)}</span><div class="empty-title">${title}</div>${text ? html`<p>${text}</p>` : ''}${action || ''}</div>`;
  }

  function monthNav(mk, opts) {
    const o = opts || {};
    const isCurrent = mk === D.monthOf(D.clock.today());
    return html`<div class="month-nav glass" role="group" aria-label="Mês exibido">
      <button type="button" class="btn btn-ghost btn-icon btn-sm" data-month="${D.addMonthsToKey(mk, -1)}" aria-label="Mês anterior">${icon('chevron-left')}</button>
      <span class="label" aria-live="polite">${D.capitalize(D.monthLabel(mk))}</span>
      <button type="button" class="btn btn-ghost btn-icon btn-sm" data-month="${D.addMonthsToKey(mk, 1)}" aria-label="Próximo mês">${icon('chevron-right')}</button>
      ${!isCurrent && !o.hideToday ? html`<button type="button" class="btn btn-sm" data-month="${D.monthOf(D.clock.today())}">Hoje</button>` : ''}
    </div>`;
  }

  function meter(pct, level, opts) {
    const o = opts || {};
    const w = Math.max(0, Math.min(100, pct));
    const pend = o.pendingPct ? Math.max(0, Math.min(100 - w, o.pendingPct)) : 0;
    return html`<div class="meter ${level && level !== 'ok' ? level : ''} ${o.thin ? 'thin' : ''}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct)}" aria-label="${o.label || 'Progresso'}">
      <span class="fill" style="width:${w.toFixed(2)}%"></span>
      ${pend ? html`<span class="pending" style="left:${w.toFixed(2)}%;width:${pend.toFixed(2)}%"></span>` : ''}
      ${o.marker != null ? html`<span class="marker" style="left:calc(${Math.min(100, o.marker).toFixed(2)}% - 1px)"></span>` : ''}
    </div>`;
  }

  function methodLabel(m) { return S.METHODS[m] || m; }

  /** Linha de lançamento no estilo extrato bancário. */
  function txRow(tx, ctx, opts) {
    const o = opts || {};
    const m = ctx.maps;
    const cat = m.cat.get(tx.categoryId);
    const card = tx.cardId ? m.card.get(tx.cardId) : null;
    const acc = m.acc.get(tx.accountId);
    const scheduled = tx.date > ctx.today;
    const cl = V.tx.checklistProgress(tx);
    const badges = [];
    if (tx.installment) badges.push(html`<span class="tx-badge" title="Parcela">${tx.installment.n}/${tx.installment.total}</span>`);
    if (tx.recurringId) badges.push(html`<span class="tx-badge" title="Crédito automático de entrada fixa">${icon('repeat')}auto</span>`);
    if (tx.billId) badges.push(html`<span class="tx-badge" title="Conta fixa">${icon('calendar')}</span>`);
    if (scheduled) badges.push(html`<span class="tx-badge scheduled" title="Agendado">${icon('clock')}agendado</span>`);
    const meta = [];
    meta.push(html`<span>${cat ? cat.name : 'Sem categoria'}${tx.subcategory ? ' · ' + tx.subcategory : ''}</span>`);
    meta.push(html`<span class="dot">${methodLabel(tx.method)}${card ? ' ' + card.name : acc && o.showAccount ? ' · ' + acc.name : ''}</span>`);
    if (o.showDate) meta.push(html`<span class="dot">${D.formatBR(tx.date)}</span>`);
    if (tx.notes) meta.push(html`<span class="dot" title="Tem anotações">${icon('note', 'ico-inline')} nota</span>`);
    if (cl.total) meta.push(html`<span class="dot" title="Itens da lista concluídos">${icon('checklist', 'ico-inline')} ${cl.done}/${cl.total}</span>`);
    for (const t of tx.tags.slice(0, 3)) meta.push(html`<span class="chip tag">#${t}</span>`);
    const sign = tx.type === 'income' ? '+' : '−';
    return html`<div class="tx" data-tx="${tx.id}">
      <button type="button" class="tx-main" data-action="${o.action || 'toggle-tx'}" data-id="${tx.id}" aria-expanded="${o.expanded ? 'true' : 'false'}">
        ${catTile(cat)}
        <span class="grow">
          <span class="tx-title"><span class="ellipsis">${tx.description}</span><span class="tx-badges">${badges}</span></span>
          <span class="tx-meta">${meta}</span>
        </span>
        <span class="tx-amount ${tx.type === 'income' ? 'income' : ''}">${sign}${M.format(tx.amount).replace('−', '')}${o.subAmount ? html`<small>${o.subAmount}</small>` : ''}</span>
      </button>
      ${o.expanded ? txDetail(tx, ctx) : ''}
    </div>`;
  }

  /** Painel expandido com anotações e lista de itens (marcar itens direto aqui). */
  function txDetail(tx, ctx) {
    const cl = V.tx.checklistProgress(tx);
    const m = ctx.maps;
    const acc = m.acc.get(tx.accountId);
    const card = tx.cardId ? m.card.get(tx.cardId) : null;
    let source = '';
    if (tx.recurringId) {
      const r = ctx.state.recurring.find((x) => x.id === tx.recurringId);
      source = 'Crédito automático da entrada fixa “' + (r ? r.name : 'removida') + '”' + (tx.recurringMonth ? ' (' + D.monthLabel(tx.recurringMonth) + ')' : '');
    } else if (tx.billId) {
      const b = ctx.state.bills.find((x) => x.id === tx.billId);
      source = 'Pagamento da conta fixa “' + (b ? b.name : 'removida') + '”' + (tx.billMonth ? ' (' + D.monthLabel(tx.billMonth) + ')' : '');
    }
    let invoice = '';
    if (card) {
      const dates = V.finance.invoiceDates(card, V.finance.invoiceRefFor(card, tx.date));
      invoice = 'Fatura de ' + D.monthLabel(dates.dueMonth) + ' · vence ' + D.formatBR(dates.dueDate);
    }
    return html`<div class="tx-detail">
      <dl class="kv">
        <dt>Data</dt><dd>${D.formatBR(tx.date)}</dd>
        <dt>${card ? 'Cartão' : 'Conta'}</dt><dd>${card ? card.name : acc ? acc.name : '—'}</dd>
        ${invoice ? html`<dt>Fatura</dt><dd>${invoice}</dd>` : ''}
        ${tx.installment ? html`<dt>Parcela</dt><dd>${tx.installment.n} de ${tx.installment.total} · compra de ${M.format(tx.installment.totalAmount)}</dd>` : ''}
      </dl>
      ${source ? html`<p class="help">${icon('repeat', 'ico-inline')} ${source}</p>` : ''}
      ${tx.notes ? html`<div><div class="eyebrow" style="margin-bottom:4px">Anotações</div><p class="tx-notes">${tx.notes}</p></div>` : ''}
      ${cl.total ? html`<div>
        <div class="row-between" style="margin-bottom:4px"><span class="eyebrow">Lista de itens · ${cl.done}/${cl.total} concluídos</span>
          ${cl.hasAmounts ? html`<span class="small muted">Itens somam ${M.format(cl.itemsSum)} de ${M.format(tx.amount)}</span>` : ''}</div>
        <div class="checklist">
          ${tx.checklist.map((i) => html`<label class="checklist-item ${i.done ? 'done' : ''}">
            <input type="checkbox" class="check-input" data-action="check-item" data-tx="${tx.id}" data-item="${i.id}" ${i.done ? 'checked' : ''} style="width:18px;height:18px;accent-color:var(--accent-strong)">
            <span class="text">${i.text}</span>${i.amount != null ? html`<span class="amt">${M.format(i.amount)}</span>` : ''}
          </label>`)}
        </div>
      </div>` : ''}
      ${!tx.notes && !cl.total ? html`<p class="help">Sem anotações nem lista de itens. Use “Editar” para adicionar.</p>` : ''}
      <div class="row">
        <button type="button" class="btn btn-sm" data-action="edit-tx" data-id="${tx.id}">${icon('edit')}Editar</button>
        <button type="button" class="btn btn-sm" data-action="duplicate-tx" data-id="${tx.id}">${icon('plus')}Duplicar</button>
        <button type="button" class="btn btn-sm btn-danger" data-action="delete-tx" data-id="${tx.id}">${icon('trash')}Excluir</button>
      </div>
    </div>`;
  }

  /** Card com alternância Gráfico/Tabela. */
  function chartCard(o) {
    return html`<section class="card glass ${o.cls || ''}" aria-labelledby="${o.id}-title" data-chart-card="${o.id}">
      <div class="card-head">
        <div><h2 class="card-title" id="${o.id}-title">${o.title}</h2>${o.sub ? html`<p class="card-sub">${o.sub}</p>` : ''}</div>
        <div class="card-actions">
          ${o.actions || ''}
          <div class="tabs chart-toggle" role="tablist" aria-label="Forma de exibição">
            <button type="button" role="tab" aria-selected="true" data-view="chart" data-target="${o.id}">Gráfico</button>
            <button type="button" role="tab" aria-selected="false" data-view="table" data-target="${o.id}">Tabela</button>
          </div>
        </div>
      </div>
      ${o.legend || ''}
      <div class="chart" id="${o.id}"></div>
      <div class="chart-table table-wrap" id="${o.id}-table" hidden>${o.table}</div>
    </section>`;
  }

  function bindChartToggles(root) {
    V.dom.on(root, 'click', '.chart-toggle [data-view]', (e, b) => {
      const id = b.dataset.target;
      const showTable = b.dataset.view === 'table';
      document.getElementById(id).hidden = showTable;
      document.getElementById(id + '-table').hidden = !showTable;
      b.parentElement.querySelectorAll('[data-view]').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    });
  }

  function legend(items) {
    return html`<div class="legend">${items.map((i) => html`<span class="legend-item"><span class="${i.line ? 'legend-line' + (i.dashed ? ' dashed' : '') : 'legend-swatch'}" style="--c:${raw(i.color)}"></span>${i.label}</span>`)}</div>`;
  }

  // ---------- Opções de formulário ----------

  function categoryOptions(state, kind, selected, opts) {
    const o = opts || {};
    const list = state.categories.filter((c) => !kind || c.kind === kind);
    return html`${o.any ? html`<option value="">${o.any}</option>` : ''}${list.map((c) => html`<option value="${c.id}" ${c.id === selected ? 'selected' : ''}>${c.name}</option>`)}`;
  }

  function accountOptions(state, selected, opts) {
    const o = opts || {};
    const list = state.accounts.filter((a) => !a.archived || a.id === selected);
    return html`${o.any ? html`<option value="">${o.any}</option>` : ''}${list.map((a) => html`<option value="${a.id}" ${a.id === selected ? 'selected' : ''}>${a.name}</option>`)}`;
  }

  function cardOptions(state, selected, opts) {
    const o = opts || {};
    const list = state.cards.filter((c) => !c.archived || c.id === selected);
    return html`${o.any ? html`<option value="">${o.any}</option>` : ''}${list.map((c) => html`<option value="${c.id}" ${c.id === selected ? 'selected' : ''}>${c.name}${c.last4 ? ' •••• ' + c.last4 : ''}</option>`)}`;
  }

  function moneyInput(name, value, opts) {
    const o = opts || {};
    return html`<div class="money-field ${o.big ? 'big' : ''}"><span class="prefix">R$</span>
      <input class="input" name="${name}" id="${o.id || name}" inputmode="numeric" autocomplete="off" placeholder="0,00"
        value="${value != null && value !== '' ? (value < 0 ? '-' : '') + M.toInput(Math.abs(value)) : ''}" ${o.required ? 'required' : ''} ${o.autofocus ? 'autofocus' : ''} ${o.negative ? 'data-negative' : ''} aria-describedby="${o.describedBy || ''}" data-money></div>`;
  }

  function bindMoneyInputs(root) { root.querySelectorAll('[data-money]').forEach(V.dom.bindMoney); }

  V.ui = {
    catTile, colorTile, status, empty, monthNav, meter, methodLabel, txRow, txDetail, chartCard, bindChartToggles, legend,
    categoryOptions, accountOptions, cardOptions, moneyInput, bindMoneyInputs,
  };
})(globalThis.Vitral = globalThis.Vitral || {});
