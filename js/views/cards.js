/* Tela: Cartões de crédito (limite, faturas atual e próxima, pagamento). */
(function (V) {
  'use strict';

  const { html, raw, icon, on, openModal, toast, readMoney, setInvalid, confirmDialog } = V.dom;
  const M = V.money;
  const D = V.dates;
  const F = V.finance;
  const S = V.schema;
  const UI = V.ui;
  const store = () => V.store;

  const selRef = {};
  const undo = () => ({ label: 'Desfazer', run: () => store().undo() });
  const STATUS = {
    aberta: ['info', 'Aberta'],
    fechada: ['warning', 'Fechada · a pagar'],
    vencida: ['critical', 'Vencida'],
    paga: ['good', 'Paga'],
    vazia: ['neutral', 'Sem compras'],
  };

  function intIn(v, min, max, fallback) {
    const n = parseInt(v, 10);
    return Number.isInteger(n) ? Math.min(max, Math.max(min, n)) : fallback;
  }

  function invoiceStatus(inv) {
    const [level, label] = STATUS[inv.status] || ['neutral', inv.status];
    if (inv.status === 'aberta' && inv.paid > 0) return UI.status('info', 'Aberta · pago ' + M.format(inv.paid));
    if ((inv.status === 'fechada' || inv.status === 'vencida') && inv.paid > 0) return UI.status(level, label + ' · faltam ' + M.format(inv.remaining));
    return UI.status(level, label);
  }

  function references(state, card) {
    return state.transactions.some((t) => t.cardId === card.id)
      || Object.keys(card.payments).length > 0
      || state.bills.some((b) => b.cardId === card.id);
  }

  function cardVisual(card, sum) {
    return html`<div class="credit-card" style="--card-color:${raw(card.color)}">
      <div class="cc-top">
        <div><div class="cc-name">${card.name}</div><div class="cc-label">Fecha dia ${card.closingDay} · vence dia ${card.dueDay}</div></div>
        <div class="cc-brand">${card.brand === 'Outra' ? '' : card.brand}</div>
      </div>
      <div class="cc-chip" aria-hidden="true"></div>
      <div class="cc-number" aria-label="${card.last4 ? 'Final ' + card.last4 : 'Número não informado'}">•••• •••• •••• ${card.last4 || '••••'}</div>
      <div class="cc-bottom">
        <div><span class="cc-label">Disponível</span><b>${M.format(sum.available)}</b></div>
        <div style="text-align:right"><span class="cc-label">Limite</span><b>${M.format(card.limit)}</b></div>
      </div>
    </div>`;
  }

  function cardSection(card, ctx) {
    const { state, today } = ctx;
    const sum = F.cardSummary(state, card, today);
    const ref = selRef[card.id] || sum.current.ref;
    const inv = F.invoice(state, card, ref, today);
    const items = F.invoiceItems(state, card, ref);
    const threshold = state.settings.alertThreshold;
    const level = sum.pctUsed >= 100 ? 'critical' : sum.pctUsed >= threshold ? 'warning' : 'ok';
    const acc = ctx.maps.acc.get(card.accountId);
    const groups = F.installmentGroups(state, today).filter((g) => g.cardId === card.id && !g.done && g.method === 'credito');
    const future = groups.reduce((s, g) => s + g.remaining, 0);
    const isCurrent = ref === sum.current.ref;

    return html`<section class="card glass" aria-labelledby="card-${card.id}" style="margin-bottom:18px">
      <h2 class="sr-only" id="card-${card.id}">${card.name}</h2>
      ${sum.pending.map((p) => html`<div class="callout ${p.status === 'vencida' ? 'critical' : 'warning'}" style="margin-bottom:14px">
        ${icon(p.status === 'vencida' ? 'alert-circle' : 'alert')}
        <div class="callout-body"><span><b>Fatura de ${D.monthLabel(p.dueMonth)} ${p.status === 'vencida' ? 'vencida' : 'fechada'}</b> · ${M.format(p.remaining)} · ${p.status === 'vencida' ? 'venceu' : 'vence'} em ${D.formatBR(p.dueDate)}</span></div>
        <button type="button" class="btn btn-sm btn-primary" data-card-act="pay" data-card="${card.id}" data-ref="${p.ref}">Pagar</button>
      </div>`)}
      <div class="grid">
        <div class="span-5 stack" style="gap:14px">
          ${cardVisual(card, sum)}
          <div>
            <div class="row-between small"><span class="strong">Limite usado</span><span class="num muted">${M.formatPercent(sum.pctUsed)}</span></div>
            ${UI.meter(sum.pctUsed, level, { label: 'Limite usado de ' + card.name })}
            <div class="meter-row"><span>Usado <b>${M.format(sum.used)}</b></span><span>Disponível <b class="${sum.available < 0 ? 'neg' : ''}">${M.format(sum.available)}</b></span></div>
            ${level !== 'ok' ? html`<div style="margin-top:8px">${UI.status(level, level === 'critical' ? 'Limite esgotado' : 'Acima de ' + threshold + '% do limite')}</div>` : ''}
          </div>
          <dl class="kv">
            <dt>Fatura atual (${D.monthName(sum.current.dueMonth)})</dt><dd>${M.format(sum.current.total)}</dd>
            <dt>Próxima fatura (${D.monthName(sum.next.dueMonth)})</dt><dd>${M.format(sum.next.total)}</dd>
            <dt>Melhor dia de compra</dt><dd>dia ${card.closingDay}</dd>
            ${groups.length ? html`<dt>Parcelas a vencer</dt><dd>${M.format(future)} em ${groups.length} ${groups.length === 1 ? 'compra' : 'compras'}</dd>` : ''}
            <dt>Paga com</dt><dd>${acc ? acc.name : '—'}</dd>
          </dl>
          <div class="row">
            <button type="button" class="btn btn-sm btn-primary" data-card-act="buy" data-card="${card.id}">${icon('plus')}Nova compra</button>
            <button type="button" class="btn btn-sm" data-card-act="edit" data-card="${card.id}">${icon('edit')}Editar</button>
            <button type="button" class="btn btn-sm btn-ghost" data-card-act="archive" data-card="${card.id}">${icon(references(state, card) ? 'lock' : 'trash')}${references(state, card) ? 'Arquivar' : 'Excluir'}</button>
          </div>
        </div>
        <div class="span-7">
          <div class="row-between" style="margin-bottom:10px">
            <div class="month-nav glass" role="group" aria-label="Fatura exibida de ${card.name}">
              <button type="button" class="btn btn-ghost btn-icon btn-sm" data-card-act="ref" data-card="${card.id}" data-ref="${D.addMonthsToKey(ref, -1)}" aria-label="Fatura anterior">${icon('chevron-left')}</button>
              <span class="label" aria-live="polite">Fatura de ${D.monthName(inv.dueMonth)}/${inv.dueMonth.slice(2, 4)}</span>
              <button type="button" class="btn btn-ghost btn-icon btn-sm" data-card-act="ref" data-card="${card.id}" data-ref="${D.addMonthsToKey(ref, 1)}" aria-label="Próxima fatura">${icon('chevron-right')}</button>
              ${!isCurrent ? html`<button type="button" class="btn btn-sm" data-card-act="ref" data-card="${card.id}" data-ref="${sum.current.ref}">Atual</button>` : ''}
            </div>
            ${invoiceStatus(inv)}
          </div>
          <div class="stat-row" style="margin-bottom:12px">
            <div class="stat"><div class="lbl">Total da fatura</div><div class="val num">${M.format(inv.total)}</div></div>
            <div class="stat"><div class="lbl">Fecha em</div><div class="val">${D.formatBR(inv.closingDate)}</div></div>
            <div class="stat"><div class="lbl">Vence em</div><div class="val">${D.formatBR(inv.dueDate)}</div></div>
          </div>
          <p class="help" style="margin-bottom:10px">Compras de ${D.formatBR(inv.periodStart)} a ${D.formatBR(inv.periodEnd)}.${inv.payment ? ' Pagamento de ' + M.format(inv.paid) + ' em ' + D.formatBR(inv.payment.date) + '.' : ''}</p>
          <div class="row" style="margin-bottom:8px">
            ${inv.remaining > 0 ? html`<button type="button" class="btn btn-sm btn-primary" data-card-act="pay" data-card="${card.id}" data-ref="${ref}">${icon('check')}${inv.paid ? 'Pagar restante' : 'Pagar fatura'} · ${M.format(inv.remaining)}</button>` : ''}
            ${inv.payment ? html`<button type="button" class="btn btn-sm" data-card-act="unpay" data-card="${card.id}" data-ref="${ref}">${icon('refresh')}Desfazer pagamento</button>` : ''}
          </div>
          ${items.length ? html`<div role="list">${items.map((t) => UI.txRow(t, ctx, { action: 'edit-tx', showDate: true }))}</div>`
            : UI.empty('card', 'Nenhuma compra nesta fatura', isCurrent ? 'Compras no crédito feitas até ' + D.formatBR(inv.periodEnd) + ' aparecem aqui.' : '')}
        </div>
      </div>
    </section>`;
  }

  function render(root, ctx) {
    const { state, today } = ctx;
    const active = state.cards.filter((c) => !c.archived);
    const archived = state.cards.filter((c) => c.archived);
    let limit = 0; let used = 0; let due = 0;
    for (const c of active) {
      const s = F.cardSummary(state, c, today);
      limit += c.limit; used += s.used;
      for (const p of s.pending) due += p.remaining;
    }

    root.innerHTML = V.dom.render(html`
      <div class="row-between" style="margin-bottom:16px">
        ${active.length ? html`<div class="stat-row" style="flex:1 1 520px">
          <div class="stat glass"><div class="lbl">Limite total</div><div class="val num">${M.format(limit)}</div></div>
          <div class="stat glass"><div class="lbl">Em uso</div><div class="val num">${M.format(used)}</div></div>
          <div class="stat glass"><div class="lbl">Disponível</div><div class="val num">${M.format(limit - used)}</div></div>
          <div class="stat glass"><div class="lbl">Faturas fechadas a pagar</div><div class="val num ${due ? 'neg' : ''}">${M.format(due)}</div></div>
        </div>` : html`<span></span>`}
        <button type="button" class="btn btn-primary" data-card-act="new">${icon('plus')}Novo cartão</button>
      </div>
      ${active.length ? active.map((c) => cardSection(c, ctx)) : html`<section class="card glass">${UI.empty('card', 'Nenhum cartão cadastrado',
        'Cadastre seus cartões com limite, dia de fechamento e vencimento. As compras no crédito entram na fatura certa automaticamente.',
        html`<button type="button" class="btn btn-primary btn-sm" data-card-act="new">${icon('plus')}Cadastrar cartão</button>`)}</section>`}
      ${archived.length ? html`<section class="card glass" aria-labelledby="arch-title">
        <div class="card-head"><div><h2 class="card-title" id="arch-title">Cartões arquivados</h2><p class="card-sub">Não aparecem nos formulários; o histórico continua no extrato.</p></div></div>
        <div class="list">${archived.map((c) => html`<div class="list-item">${UI.colorTile(c.color, 'card', 'sm')}<span class="grow"><span class="title">${c.name}</span><span class="meta">Limite ${M.format(c.limit)}</span></span>
          <button type="button" class="btn btn-sm" data-card-act="unarchive" data-card="${c.id}">Reativar</button>
          ${references(state, c) ? '' : html`<button type="button" class="btn btn-sm btn-danger" data-card-act="delete" data-card="${c.id}">Excluir</button>`}</div>`)}</div>
      </section>` : ''}`);

    on(root, 'click', '[data-card-act]', (e, b) => {
      const act = b.dataset.cardAct;
      const card = store().state.cards.find((c) => c.id === b.dataset.card) || null;
      if (act === 'new') return openCardForm(null);
      if (!card) return;
      if (act === 'ref') { selRef[card.id] = b.dataset.ref; ctx.rerender(); }
      else if (act === 'buy') V.forms.openTransaction({ preset: { type: 'expense', method: 'credito', cardId: card.id } });
      else if (act === 'edit') openCardForm(card);
      else if (act === 'pay') openPay(card, b.dataset.ref);
      else if (act === 'unpay') unpay(card, b.dataset.ref);
      else if (act === 'archive') archive(card);
      else if (act === 'unarchive') { store().commit((s) => { const c = s.cards.find((x) => x.id === card.id); if (c) c.archived = false; }); toast('Cartão reativado'); }
      else if (act === 'delete') removeCard(card);
    });
  }

  // ---------- Pagamento de fatura ----------

  function openPay(card, ref) {
    const state = store().state;
    const today = D.clock.today();
    const inv = F.invoice(state, card, ref, today);
    if (inv.remaining <= 0) { toast('Esta fatura não tem valor a pagar.', { type: 'info' }); return; }
    openModal({
      title: 'Pagar fatura · ' + card.name,
      size: 'narrow',
      body: html`<form class="form" id="pay-form" novalidate>
        <dl class="kv">
          <dt>Fatura</dt><dd>${D.capitalize(D.monthLabel(inv.dueMonth))}</dd>
          <dt>Vencimento</dt><dd>${D.formatBR(inv.dueDate)}</dd>
          <dt>Total</dt><dd>${M.format(inv.total)}</dd>
          ${inv.paid ? html`<dt>Já pago</dt><dd>${M.format(inv.paid)}</dd>` : ''}
          <dt>Restante</dt><dd>${M.format(inv.remaining)}</dd>
        </dl>
        <div class="field"><label for="pay-amount">Valor do pagamento</label>${UI.moneyInput('amount', inv.remaining, { id: 'pay-amount', big: true, autofocus: true, required: true })}</div>
        <div class="form-grid">
          <div class="field"><label for="pay-date">Data</label><input type="date" id="pay-date" name="date" class="input" value="${today}" required></div>
          <div class="field"><label for="pay-acc">Sai da conta</label><select id="pay-acc" name="accountId" class="input">${UI.accountOptions(state, card.accountId)}</select></div>
        </div>
        <p class="help">O valor sai do saldo da conta na data do pagamento. Pagamentos parciais são somados ao que já foi pago.</p>
        <p class="error-text" data-error role="alert"></p>
      </form>`,
      footer: html`<button type="button" class="btn" data-close>Cancelar</button><button type="submit" form="pay-form" class="btn btn-primary">${icon('check')}Confirmar pagamento</button>`,
      onMount(dlg, close) {
        const form = dlg.querySelector('#pay-form');
        const el = form.elements;
        const err = form.querySelector('[data-error]');
        UI.bindMoneyInputs(form);
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          const amount = readMoney(el.amount);
          const date = el.date.value;
          setInvalid(el.amount, !(amount > 0) || amount > inv.remaining);
          if (!(amount > 0)) { err.textContent = 'Informe o valor pago.'; return; }
          if (amount > inv.remaining) { err.textContent = 'O valor é maior que o restante da fatura (' + M.format(inv.remaining) + ').'; return; }
          if (!D.isISO(date)) { err.textContent = 'Informe uma data válida.'; return; }
          store().commit((s) => {
            const c = s.cards.find((x) => x.id === card.id);
            if (!c) return;
            const prev = c.payments[ref];
            c.payments[ref] = { amount: (prev ? prev.amount : 0) + amount, date, accountId: el.accountId.value, at: new Date().toISOString() };
          }, { undo: 'Pagamento de fatura' });
          close();
          toast(amount === inv.remaining ? 'Fatura de ' + D.monthName(inv.dueMonth) + ' paga' : 'Pagamento parcial registrado', { action: undo() });
        });
      },
    });
  }

  async function unpay(card, ref) {
    const p = card.payments[ref];
    if (!p) return;
    const ok = await confirmDialog({ title: 'Desfazer pagamento?', message: 'O pagamento de ' + M.format(p.amount) + ' da fatura de ' + D.monthLabel(F.invoiceDates(card, ref).dueMonth) + ' será removido e o valor volta para o saldo da conta.', confirmLabel: 'Desfazer pagamento', danger: true });
    if (!ok) return;
    store().commit((s) => { const c = s.cards.find((x) => x.id === card.id); if (c) delete c.payments[ref]; }, { undo: 'Pagamento removido' });
    toast('Pagamento removido', { action: undo() });
  }

  // ---------- Cadastro ----------

  function openCardForm(existing) {
    const state = store().state;
    const today = D.clock.today();
    const mainAcc = (state.accounts.find((a) => !a.archived) || state.accounts[0]).id;
    const v = existing || { name: '', brand: 'Visa', last4: '', limit: null, closingDay: 3, dueDay: 10, color: S.CARD_COLORS[state.cards.length % S.CARD_COLORS.length], accountId: mainAcc };
    openModal({
      title: existing ? 'Editar cartão' : 'Novo cartão de crédito',
      body: html`<form class="form" id="card-form" novalidate>
        <div class="form-grid">
          <div class="field"><label for="cc-label">Nome do cartão</label><input id="cc-label" name="label" class="input" maxlength="40" required value="${v.name}" placeholder="Ex.: Nubank, Itaú Click" autocomplete="off" autofocus></div>
          <div class="field"><label for="cc-brand">Bandeira</label><select id="cc-brand" name="brand" class="input">${S.CARD_BRANDS.map((b) => html`<option ${v.brand === b ? 'selected' : ''}>${b}</option>`)}</select></div>
          <div class="field"><label for="cc-limit">Limite total</label>${UI.moneyInput('limit', v.limit, { id: 'cc-limit', required: true })}</div>
          <div class="field"><label for="cc-last4">Últimos 4 dígitos (opcional)</label><input id="cc-last4" name="last4" class="input" inputmode="numeric" maxlength="4" pattern="\\d{4}" value="${v.last4}" placeholder="1234" autocomplete="off">
            <p class="help">Nunca digite o número completo nem o código de segurança.</p></div>
          <div class="field"><label for="cc-close">Dia de fechamento</label><input type="number" id="cc-close" name="closingDay" min="1" max="31" class="input" value="${v.closingDay}" required></div>
          <div class="field"><label for="cc-due">Dia de vencimento</label><input type="number" id="cc-due" name="dueDay" min="1" max="31" class="input" value="${v.dueDay}" required></div>
          <div class="field full"><label for="cc-acc">Conta usada para pagar a fatura</label><select id="cc-acc" name="accountId" class="input">${UI.accountOptions(state, v.accountId)}</select></div>
        </div>
        <fieldset class="field"><legend class="label">Cor do cartão</legend>
          <div class="swatches">${S.CARD_COLORS.map((c, i) => html`<label class="swatch"><input type="radio" name="color" value="${c}" ${v.color === c ? 'checked' : ''}><span style="background:${raw(c)}" aria-label="Cor ${i + 1}"></span></label>`)}</div>
        </fieldset>
        <div class="callout">${icon('info')}<div class="callout-body" data-cycle></div></div>
        <p class="error-text" data-error role="alert"></p>
      </form>`,
      footer: html`<button type="button" class="btn" data-close>Cancelar</button><button type="submit" form="card-form" class="btn btn-primary">${icon('check')}${existing ? 'Salvar' : 'Cadastrar cartão'}</button>`,
      onMount(dlg, close) {
        const form = dlg.querySelector('#card-form');
        const el = form.elements;
        const err = form.querySelector('[data-error]');
        const cycle = form.querySelector('[data-cycle]');
        UI.bindMoneyInputs(form);
        const refresh = () => {
          const tmp = { closingDay: intIn(el.closingDay.value, 1, 31, 1), dueDay: intIn(el.dueDay.value, 1, 31, 10) };
          const ref = F.invoiceRefFor(tmp, today);
          const d = F.invoiceDates(tmp, ref);
          cycle.innerHTML = V.dom.render(html`<span>Compras feitas até <b>${D.formatBR(d.periodEnd)}</b> entram na fatura que vence em <b>${D.formatBR(d.dueDate)}</b>. A partir do dia do fechamento (${D.formatBR(d.closingDate)}), vão para a fatura seguinte.</span>`);
        };
        form.addEventListener('input', refresh);
        refresh();
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          const name = el.label.value.replace(/\s+/g, ' ').trim().slice(0, 40);
          const limit = readMoney(el.limit);
          const last4 = el.last4.value.trim();
          const closingDay = parseInt(el.closingDay.value, 10);
          const dueDay = parseInt(el.dueDay.value, 10);
          setInvalid(el.label, !name);
          if (!name) { err.textContent = 'Dê um nome para o cartão.'; el.label.focus(); return; }
          if (limit == null || limit < 0 || limit > M.MAX_CENTS) { err.textContent = 'Informe o limite total do cartão.'; el.limit.focus(); return; }
          if (last4 && !/^\d{4}$/.test(last4)) { err.textContent = 'Use exatamente 4 números para o final do cartão.'; el.last4.focus(); return; }
          if (!(closingDay >= 1 && closingDay <= 31) || !(dueDay >= 1 && dueDay <= 31)) { err.textContent = 'Os dias de fechamento e vencimento vão de 1 a 31.'; return; }
          const data = { name, brand: el.brand.value, last4, limit, closingDay, dueDay, accountId: el.accountId.value, color: el.color.value || S.CARD_COLORS[0] };
          store().commit((s) => {
            if (existing) {
              const c = s.cards.find((x) => x.id === existing.id);
              if (c) Object.assign(c, data);
            } else {
              s.cards.push(Object.assign({ id: V.util.uid(), archived: false, payments: {} }, data));
            }
          }, { undo: existing ? 'Edição de cartão' : 'Novo cartão' });
          close();
          toast(existing ? 'Cartão atualizado' : 'Cartão cadastrado', { action: undo() });
        });
      },
    });
  }

  async function archive(card) {
    const state = store().state;
    if (!references(state, card)) return removeCard(card);
    const ok = await confirmDialog({ title: 'Arquivar “' + card.name + '”?', message: 'O cartão some dos formulários e da lista, mas as compras e faturas continuam no histórico. Você pode reativar quando quiser.', confirmLabel: 'Arquivar' });
    if (!ok) return;
    store().commit((s) => { const c = s.cards.find((x) => x.id === card.id); if (c) c.archived = true; }, { undo: 'Arquivar cartão' });
    toast('Cartão arquivado', { action: undo() });
  }

  async function removeCard(card) {
    if (references(store().state, card)) { toast('Este cartão tem compras ou faturas. Arquive em vez de excluir.', { type: 'info' }); return; }
    const ok = await confirmDialog({ title: 'Excluir “' + card.name + '”?', message: 'O cartão não tem compras registradas e será removido.', confirmLabel: 'Excluir', danger: true });
    if (!ok) return;
    store().commit((s) => { s.cards = s.cards.filter((c) => c.id !== card.id); }, { undo: 'Exclusão de cartão' });
    toast('Cartão excluído', { action: undo() });
  }

  V.views = V.views || {};
  V.views.cards = { render, title: 'Cartões de crédito', subtitle: 'Limite, faturas e pagamentos', openCardForm };
})(globalThis.Vitral = globalThis.Vitral || {});
