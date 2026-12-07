/* Tela: Contas fixas (a pagar todo mês) e compras parceladas. */
(function (V) {
  'use strict';

  const { html, icon, on, openModal, toast, readMoney, setInvalid, confirmDialog, choiceDialog } = V.dom;
  const M = V.money;
  const D = V.dates;
  const F = V.finance;
  const R = V.recurring;
  const S = V.schema;
  const UI = V.ui;
  const store = () => V.store;
  const undo = () => ({ label: 'Desfazer', run: () => store().undo() });

  let tab = 'contas';
  const openGroups = new Set();
  const BILL_STATUS = {
    paga: ['good', 'Paga'],
    pendente: ['info', 'A pagar'],
    hoje: ['warning', 'Vence hoje'],
    vencida: ['critical', 'Vencida'],
  };

  function parseMonth(v) {
    const s = String(v || '').trim();
    if (D.isMonth(s)) return s;
    const m = /^(\d{1,2})\/(\d{4})$/.exec(s);
    if (m && +m[1] >= 1 && +m[1] <= 12) return m[2] + '-' + D.pad(+m[1]);
    return null;
  }

  function render(root, ctx) {
    const params = ctx.consumeParams();
    if (params.aba === 'parcelas' || params.aba === 'contas') tab = params.aba;
    root.innerHTML = V.dom.render(html`
      <div class="filters-row">
        <div class="tabs" role="tablist" aria-label="Seção">
          <button type="button" role="tab" data-tab="contas" aria-selected="${String(tab === 'contas')}">${icon('calendar')} Contas fixas</button>
          <button type="button" role="tab" data-tab="parcelas" aria-selected="${String(tab === 'parcelas')}">${icon('card')} Parcelamentos</button>
        </div>
        ${tab === 'contas' ? UI.monthNav(ctx.month) : ''}
        <span class="spacer"></span>
        ${tab === 'contas'
          ? html`<button type="button" class="btn btn-primary" data-bill="new">${icon('plus')}Nova conta fixa</button>`
          : html`<button type="button" class="btn btn-primary" data-bill="new-inst">${icon('plus')}Nova compra parcelada</button>`}
      </div>
      <div data-tab-body>${tab === 'contas' ? billsTab(ctx) : installmentsTab(ctx)}</div>`);

    on(root, 'click', '[data-tab]', (e, b) => { tab = b.dataset.tab; ctx.rerender(); });
    on(root, 'click', '[data-bill]', (e, b) => {
      const act = b.dataset.bill;
      const state = store().state;
      const bill = b.dataset.id ? state.bills.find((x) => x.id === b.dataset.id) : null;
      if (act === 'new') return openBillForm(null);
      if (act === 'new-inst') return V.forms.openTransaction({ preset: { type: 'expense', installments: 2 } });
      if (act === 'group') {
        const id = b.dataset.group;
        if (openGroups.has(id)) openGroups.delete(id); else openGroups.add(id);
        ctx.rerender();
        return;
      }
      if (!bill) return;
      if (act === 'edit') openBillForm(bill);
      else if (act === 'pay') openPay(bill, b.dataset.month);
      else if (act === 'unpay') unpay(bill, b.dataset.month);
      else if (act === 'pause') togglePause(bill);
    });
  }

  // ---------- Contas fixas ----------

  function billsTab(ctx) {
    const { state, today } = ctx;
    const mk = ctx.month;
    const list = F.billsForMonth(state, mk, today);
    const paused = state.bills.filter((b) => !b.active);
    let total = 0; let paid = 0; let overdue = 0; let overdueCount = 0;
    for (const x of list) {
      total += x.amount;
      if (x.status === 'paga') paid += x.amount;
      if (x.status === 'vencida') { overdue += x.amount; overdueCount++; }
    }
    return html`
      <section class="card glass" aria-label="Resumo das contas fixas" style="margin-bottom:18px">
        <div class="stat-row">
          <div class="stat"><div class="lbl">Total em ${D.monthName(mk)}</div><div class="val num">${M.format(total)}</div></div>
          <div class="stat"><div class="lbl">Pago</div><div class="val num pos">${M.format(paid)}</div></div>
          <div class="stat"><div class="lbl">Falta pagar</div><div class="val num">${M.format(total - paid)}</div></div>
          <div class="stat"><div class="lbl">Vencidas</div><div class="val num ${overdueCount ? 'neg' : ''}">${overdueCount ? M.format(overdue) + ' (' + overdueCount + ')' : 'Nenhuma'}</div></div>
        </div>
        ${total ? html`<div style="margin-top:14px">${UI.meter(total ? (paid / total) * 100 : 0, 'good', { label: 'Contas pagas no mês' })}
          <div class="meter-row"><span>${list.filter((x) => x.status === 'paga').length} de ${list.length} pagas</span><span>${M.formatPercent(total ? (paid / total) * 100 : 0)} do valor</span></div></div>` : ''}
      </section>
      <section class="card glass" aria-labelledby="bills-title">
        <div class="card-head"><div><h2 class="card-title" id="bills-title">Contas de ${D.monthLabel(mk)}</h2>
          <p class="card-sub">Aluguel, energia, internet, assinaturas... Com débito automático, o pagamento é lançado sozinho no vencimento.</p></div></div>
        ${list.length ? html`<div class="list">${list.map((x) => billRow(x, ctx))}</div>`
          : UI.empty('calendar', 'Nenhuma conta fixa neste mês', 'Cadastre as contas que se repetem todo mês para nunca esquecer um vencimento.',
            html`<button type="button" class="btn btn-primary btn-sm" data-bill="new">${icon('plus')}Nova conta fixa</button>`)}
      </section>
      ${paused.length ? html`<section class="card glass" style="margin-top:18px" aria-labelledby="bills-paused">
        <div class="card-head"><div><h2 class="card-title" id="bills-paused">Pausadas</h2><p class="card-sub">Não aparecem nos meses nem nos alertas</p></div></div>
        <div class="list">${paused.map((b) => html`<div class="list-item">${UI.catTile(ctx.maps.cat.get(b.categoryId), 'sm')}
          <span class="grow"><span class="title">${b.name}</span><span class="meta">${M.format(b.amount)} · dia ${b.dueDay}</span></span>
          <button type="button" class="btn btn-sm" data-bill="pause" data-id="${b.id}">${icon('play')}Reativar</button>
          <button type="button" class="btn btn-sm btn-ghost btn-icon" data-bill="edit" data-id="${b.id}" aria-label="Editar ${b.name}">${icon('edit')}</button></div>`)}</div>
      </section>` : ''}`;
  }

  function billRow(x, ctx) {
    const b = x.bill;
    const cat = ctx.maps.cat.get(b.categoryId);
    const card = x.tx ? (x.tx.cardId ? ctx.maps.card.get(x.tx.cardId) : null) : b.cardId ? ctx.maps.card.get(b.cardId) : null;
    const method = x.tx ? x.tx.method : b.method;
    const [level, label] = BILL_STATUS[x.status];
    let when;
    if (x.status === 'paga') when = 'Pago em ' + D.formatBR(x.tx.date) + (method === 'credito' ? ' no cartão' : '');
    else if (x.status === 'vencida') when = 'Venceu ' + D.relativeDays(ctx.today, x.dueDate) + ' (' + D.formatBR(x.dueDate) + ')';
    else when = 'Vence ' + D.relativeDays(ctx.today, x.dueDate) + ' (' + D.formatBR(x.dueDate) + ')';
    return html`<div class="list-item bill-row">
      ${UI.catTile(cat)}
      <span class="grow">
        <span class="title">${b.name}${b.autoPay ? html` <span class="tx-badge" title="Débito automático">${icon('repeat')}automático</span>` : ''}</span>
        <span class="meta">${when} · ${S.METHODS[method] || method}${card ? ' ' + card.name : ''}</span>
      </span>
      <span class="amount">${M.format(x.amount)}${x.tx && x.tx.amount !== b.amount ? html`<small>previsto ${M.format(b.amount)}</small>` : ''}</span>
      ${UI.status(level, label)}
      <span class="row" style="gap:6px;flex-wrap:nowrap">
        ${x.status === 'paga'
          ? html`<button type="button" class="btn btn-sm" data-bill="unpay" data-id="${b.id}" data-month="${x.month}">Desfazer</button>`
          : html`<button type="button" class="btn btn-sm btn-primary" data-bill="pay" data-id="${b.id}" data-month="${x.month}">${icon('check')}Pagar</button>`}
        <button type="button" class="btn btn-sm btn-ghost btn-icon" data-bill="edit" data-id="${b.id}" aria-label="Editar ${b.name}">${icon('edit')}</button>
      </span>
    </div>`;
  }

  function openPay(bill, mk) {
    const state = store().state;
    const today = D.clock.today();
    const due = F.billDueDate(bill, mk);
    const firstCard = state.cards.find((c) => !c.archived);
    openModal({
      title: 'Pagar ' + bill.name,
      size: 'narrow',
      body: html`<form class="form" id="bpay-form" novalidate>
        <p class="muted">${D.capitalize(D.monthLabel(mk))} · vencimento ${D.formatBR(due)}</p>
        <div class="field"><label for="bp-amount">Valor pago</label>${UI.moneyInput('amount', bill.amount, { id: 'bp-amount', big: true, autofocus: true, required: true })}
          <p class="help">Contas que variam (energia, água) podem ter um valor diferente a cada mês.</p></div>
        <div class="form-grid">
          <div class="field"><label for="bp-date">Data do pagamento</label><input type="date" id="bp-date" name="date" class="input" value="${due < D.monthStart(D.monthOf(today)) ? due : today}" required></div>
          <div class="field"><label for="bp-method">Forma</label><select id="bp-method" name="method" class="input">
            ${S.EXPENSE_METHODS.filter((m) => m !== 'credito' || firstCard).map((m) => html`<option value="${m}" ${bill.method === m ? 'selected' : ''}>${S.METHODS[m]}</option>`)}</select></div>
          <div class="field" data-acc-field><label for="bp-acc">Conta</label><select id="bp-acc" name="accountId" class="input">${UI.accountOptions(state, bill.accountId)}</select></div>
          <div class="field" data-card-field hidden><label for="bp-card">Cartão</label><select id="bp-card" name="cardId" class="input">${UI.cardOptions(state, bill.cardId || (firstCard && firstCard.id))}</select></div>
        </div>
        <p class="error-text" data-error role="alert"></p>
      </form>`,
      footer: html`<button type="button" class="btn" data-close>Cancelar</button><button type="submit" form="bpay-form" class="btn btn-primary">${icon('check')}Registrar pagamento</button>`,
      onMount(dlg, close) {
        const form = dlg.querySelector('#bpay-form');
        const el = form.elements;
        const err = form.querySelector('[data-error]');
        UI.bindMoneyInputs(form);
        const sync = () => {
          const credit = el.method.value === 'credito';
          form.querySelector('[data-card-field]').hidden = !credit;
          form.querySelector('[data-acc-field]').hidden = credit;
        };
        el.method.addEventListener('change', sync);
        sync();
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          const amount = readMoney(el.amount);
          const date = el.date.value;
          setInvalid(el.amount, !(amount > 0));
          if (!(amount > 0) || amount > M.MAX_CENTS) { err.textContent = 'Informe o valor pago.'; return; }
          if (!D.isISO(date)) { err.textContent = 'Informe uma data válida.'; return; }
          const method = el.method.value;
          if (method === 'credito' && !el.cardId.value) { err.textContent = 'Escolha o cartão.'; return; }
          store().commit((s) => {
            const b = s.bills.find((y) => y.id === bill.id);
            if (!b) return;
            const old = b.payments[mk];
            if (old && old.txId) s.transactions = s.transactions.filter((t) => t.id !== old.txId);
            R.payBill(s, b, mk, { amount, date, method, accountId: el.accountId.value, cardId: method === 'credito' ? el.cardId.value : null });
          }, { undo: 'Pagamento de conta' });
          close();
          toast(bill.name + ' paga: ' + M.format(amount), { action: undo() });
        });
      },
    });
  }

  async function unpay(bill, mk) {
    const p = bill.payments[mk];
    const ok = await confirmDialog({
      title: 'Desfazer pagamento?',
      message: 'O lançamento do pagamento de ' + bill.name + ' em ' + D.monthLabel(mk) + ' será excluído e a conta volta a aparecer como a pagar.' + (bill.autoPay ? ' O débito automático deste mês não será lançado de novo.' : ''),
      confirmLabel: 'Desfazer', danger: true,
    });
    if (!ok) return;
    store().commit((s) => {
      const b = s.bills.find((y) => y.id === bill.id);
      if (!b) return;
      if (p && p.txId) s.transactions = s.transactions.filter((t) => t.id !== p.txId);
      // Mantém o registro do mês (sem lançamento) para o débito automático não recriar.
      b.payments[mk] = { txId: null, auto: false, at: new Date().toISOString() };
    }, { undo: 'Pagamento desfeito' });
    toast('Pagamento desfeito', { action: undo() });
  }

  async function togglePause(bill) {
    const today = D.clock.today();
    const cur = D.monthOf(today);
    if (bill.active) {
      store().commit((s) => { const b = s.bills.find((y) => y.id === bill.id); if (b) b.active = false; }, { undo: 'Pausa' });
      toast(bill.name + ' pausada', { action: undo() });
      return;
    }
    const due = F.billDueDate(bill, cur);
    let start = cur;
    if (due < today && !bill.payments[cur]) {
      const choice = await choiceDialog({
        title: 'Reativar ' + bill.name,
        message: 'O vencimento deste mês (' + D.formatBR(due) + ') já passou. A conta de ' + D.monthName(cur) + ' deve aparecer como a pagar' + (bill.autoPay ? ' (o débito automático será lançado agora)' : '') + ' ou começar só no próximo mês?',
        options: [{ value: 'next', label: 'Só do próximo mês' }, { value: 'cur', label: 'Incluir ' + D.monthName(cur) }],
      });
      if (!choice) return;
      if (choice === 'next') start = D.addMonthsToKey(cur, 1);
    }
    store().commit((s) => {
      const b = s.bills.find((y) => y.id === bill.id);
      if (!b) return;
      b.active = true;
      if (b.startMonth < start) b.startMonth = start;
      R.run(s, today);
    }, { undo: 'Reativação' });
    toast(bill.name + ' reativada', { action: undo() });
  }

  function openBillForm(existing) {
    const state = store().state;
    const today = D.clock.today();
    const cur = D.monthOf(today);
    const mainAcc = (state.accounts.find((a) => !a.archived) || state.accounts[0]).id;
    const firstCard = state.cards.find((c) => !c.archived);
    const v = existing || { name: '', amount: null, dueDay: 10, adjust: 'none', categoryId: 'moradia', subcategory: '', method: 'boleto', accountId: mainAcc, cardId: firstCard ? firstCard.id : null, autoPay: false, startMonth: cur, endMonth: null, notes: '' };
    openModal({
      title: existing ? 'Editar conta fixa' : 'Nova conta fixa',
      size: 'wide',
      body: html`<form class="form" id="bill-form" novalidate>
        <div class="form-grid">
          <div class="field"><label for="bf-label">Nome</label><input id="bf-label" name="label" class="input" maxlength="60" required value="${v.name}" placeholder="Ex.: Aluguel, Energia, Internet" autocomplete="off" autofocus></div>
          <div class="field"><label for="bf-amount">Valor mensal</label>${UI.moneyInput('amount', v.amount, { id: 'bf-amount', required: true })}
            <p class="help">Para contas que variam, use um valor médio e ajuste ao pagar.</p></div>
          <div class="field"><label for="bf-day">Dia do vencimento</label><input type="number" id="bf-day" name="dueDay" class="input" min="1" max="31" value="${v.dueDay}" required></div>
          <div class="field"><label for="bf-adjust">Se cair em fim de semana ou feriado</label><select id="bf-adjust" name="adjust" class="input">
            ${[['none', 'Manter a data'], ['before', 'Antecipar'], ['after', 'Adiar para o próximo dia útil']].map(([k, l]) => html`<option value="${k}" ${v.adjust === k ? 'selected' : ''}>${l}</option>`)}</select></div>
          <div class="field"><label for="bf-cat">Categoria</label><select id="bf-cat" name="categoryId" class="input">${UI.categoryOptions(state, 'expense', v.categoryId)}</select></div>
          <div class="field"><label for="bf-sub">Subcategoria</label><input id="bf-sub" name="subcategory" class="input" maxlength="40" value="${v.subcategory}" placeholder="Opcional" autocomplete="off"></div>
          <div class="field"><label for="bf-method">Forma de pagamento</label><select id="bf-method" name="method" class="input">
            ${S.EXPENSE_METHODS.filter((m) => m !== 'credito' || firstCard || v.method === 'credito').map((m) => html`<option value="${m}" ${v.method === m ? 'selected' : ''}>${S.METHODS[m]}</option>`)}</select></div>
          <div class="field" data-acc-field><label for="bf-acc">Conta</label><select id="bf-acc" name="accountId" class="input">${UI.accountOptions(state, v.accountId)}</select></div>
          <div class="field" data-card-field hidden><label for="bf-card">Cartão</label><select id="bf-card" name="cardId" class="input">${UI.cardOptions(state, v.cardId)}</select>
            <p class="help">Lançada na fatura do cartão no dia do vencimento.</p></div>
          <div class="field"><label for="bf-start">Primeiro mês</label><input type="month" id="bf-start" name="startMonth" class="input" value="${v.startMonth}" placeholder="AAAA-MM"></div>
          <div class="field"><label for="bf-end">Último mês (opcional)</label><input type="month" id="bf-end" name="endMonth" class="input" value="${v.endMonth || ''}" placeholder="AAAA-MM">
            <p class="help">Ex.: fim do contrato. Em branco, não tem término.</p></div>
        </div>
        <label class="switch"><input type="checkbox" name="autoPay" ${v.autoPay ? 'checked' : ''}><span class="track"></span>Débito automático: lançar o pagamento sozinho no vencimento</label>
        ${existing ? '' : html`<div class="field" data-month-field hidden><label for="bf-cur" data-month-label></label><select id="bf-cur" name="currentMonth" class="input"></select></div>`}
        <div class="field"><label for="bf-notes">Anotações</label><textarea id="bf-notes" name="notes" class="input" rows="2" maxlength="1000" placeholder="Opcional (ex.: código do cliente, como pagar)">${v.notes}</textarea></div>
        <p class="error-text" data-error role="alert"></p>
      </form>`,
      footer: html`${existing ? html`<button type="button" class="btn btn-danger left" data-delete>${icon('trash')}Excluir</button>
          <button type="button" class="btn" data-pause>${icon(existing.active ? 'pause' : 'play')}${existing.active ? 'Pausar' : 'Reativar'}</button>` : ''}
        <button type="button" class="btn" data-close>Cancelar</button>
        <button type="submit" form="bill-form" class="btn btn-primary">${icon('check')}${existing ? 'Salvar' : 'Criar conta fixa'}</button>`,
      onMount(dlg, close) {
        const form = dlg.querySelector('#bill-form');
        const el = form.elements;
        const err = form.querySelector('[data-error]');
        UI.bindMoneyInputs(form);
        const monthField = form.querySelector('[data-month-field]');
        let lastKey = '';
        const sync = () => {
          const credit = el.method.value === 'credito';
          form.querySelector('[data-card-field]').hidden = !credit;
          form.querySelector('[data-acc-field]').hidden = credit;
          if (!monthField) return;
          // Situação do mês atual (só na criação): já pago, a pagar ou começar no próximo.
          const start = parseMonth(el.startMonth.value) || cur;
          const day = Math.min(31, Math.max(1, parseInt(el.dueDay.value, 10) || 10));
          const due = F.billDueDate({ dueDay: day, adjust: el.adjust.value }, cur);
          const auto = el.autoPay.checked;
          const show = start <= cur;
          monthField.hidden = !show;
          if (!show) return;
          const passed = due < today;
          const key = [passed, auto, due].join('|');
          if (key === lastKey) return;
          lastKey = key;
          const opts = passed
            ? [['skip', 'Já está pago e no saldo — começar no próximo mês'], ['paid', 'Lançar o pagamento deste mês (' + D.formatBR(due) + ')'], ...(auto ? [] : [['pending', 'Ainda não paguei (aparece como vencida)']])]
            : [['pending', auto ? 'Lançar automaticamente em ' + D.formatBR(due) : 'Ainda vou pagar (vence ' + D.formatBR(due) + ')'], ['paid', 'Já paguei — lançar o pagamento hoje'], ['skip', 'Começar só no próximo mês']];
          form.querySelector('[data-month-label]').textContent = 'Conta de ' + D.monthName(cur) + (passed ? ' (vencimento já passou)' : '');
          el.currentMonth.innerHTML = V.dom.render(opts.map(([k, l]) => html`<option value="${k}">${l}</option>`));
        };
        form.addEventListener('input', sync);
        form.addEventListener('change', sync);
        sync();

        form.addEventListener('submit', (e) => {
          e.preventDefault();
          const name = el.label.value.replace(/\s+/g, ' ').trim().slice(0, 60);
          const amount = readMoney(el.amount);
          const dueDay = parseInt(el.dueDay.value, 10);
          const startMonth = parseMonth(el.startMonth.value);
          const endMonth = el.endMonth.value ? parseMonth(el.endMonth.value) : null;
          const method = el.method.value;
          setInvalid(el.label, !name);
          setInvalid(el.amount, !(amount > 0));
          if (!name) { err.textContent = 'Dê um nome para a conta.'; el.label.focus(); return; }
          if (!(amount > 0) || amount > M.MAX_CENTS) { err.textContent = 'Informe o valor mensal.'; el.amount.focus(); return; }
          if (!(dueDay >= 1 && dueDay <= 31)) { err.textContent = 'O dia do vencimento vai de 1 a 31.'; el.dueDay.focus(); return; }
          if (!startMonth) { err.textContent = 'Informe o primeiro mês no formato AAAA-MM.'; return; }
          if (el.endMonth.value && !endMonth) { err.textContent = 'Último mês inválido (use AAAA-MM).'; return; }
          if (endMonth && endMonth < startMonth) { err.textContent = 'O último mês não pode ser antes do primeiro.'; return; }
          if (method === 'credito' && !el.cardId.value) { err.textContent = 'Escolha o cartão.'; return; }
          const data = {
            name, amount, dueDay, adjust: el.adjust.value, categoryId: el.categoryId.value,
            subcategory: el.subcategory.value.replace(/\s+/g, ' ').trim().slice(0, 40),
            method, accountId: el.accountId.value, cardId: method === 'credito' ? el.cardId.value : null,
            autoPay: el.autoPay.checked, startMonth, endMonth, notes: el.notes.value.trim().slice(0, 1000),
          };
          const situation = monthField && !monthField.hidden ? el.currentMonth.value : 'pending';
          const created = store().commit((s) => {
            let b;
            if (existing) {
              b = s.bills.find((y) => y.id === existing.id);
              if (!b) return [];
              Object.assign(b, data);
            } else {
              b = Object.assign({ id: V.util.uid(), active: true, payments: {}, createdAt: new Date().toISOString() }, data);
              if (situation === 'skip' && b.startMonth <= cur) b.startMonth = D.addMonthsToKey(cur, 1);
              s.bills.push(b);
              if (situation === 'paid') {
                const due = F.billDueDate(b, cur);
                R.payBill(s, b, cur, { date: due < today ? due : today });
              }
            }
            return R.run(s, today);
          }, { undo: existing ? 'Edição de conta' : 'Nova conta fixa' });
          close();
          toast((existing ? 'Conta fixa atualizada' : 'Conta fixa criada') + (created.length ? ' · ' + created.length + ' ' + (created.length === 1 ? 'pagamento lançado' : 'pagamentos lançados') : ''), { action: undo() });
        });

        const del = dlg.querySelector('[data-delete]');
        if (del) {
          del.addEventListener('click', async () => {
            const ok = await confirmDialog({ title: 'Excluir “' + existing.name + '”?', message: 'A conta deixa de aparecer nos próximos meses. Os pagamentos já lançados continuam no extrato.', confirmLabel: 'Excluir', danger: true });
            if (!ok) return;
            store().commit((s) => { s.bills = s.bills.filter((y) => y.id !== existing.id); }, { undo: 'Exclusão de conta' });
            close();
            toast('Conta fixa excluída', { action: undo() });
          });
          dlg.querySelector('[data-pause]').addEventListener('click', () => { close(); togglePause(existing); });
        }
      },
    });
  }

  // ---------- Parcelamentos ----------

  function installmentsTab(ctx) {
    const { state, today } = ctx;
    const groups = F.installmentGroups(state, today);
    const active = groups.filter((g) => !g.done);
    const finished = groups.filter((g) => g.done);
    const next = D.addMonthsToKey(D.monthOf(today), 1);
    const remaining = active.reduce((s, g) => s + g.remaining, 0);
    let nextMonth = 0; let last = '';
    for (const g of active) {
      for (const t of g.txs) if (t.date.slice(0, 7) === next) nextMonth += t.amount;
      if (g.endDate > last) last = g.endDate;
    }
    return html`
      <section class="card glass" aria-label="Resumo dos parcelamentos" style="margin-bottom:18px">
        <div class="stat-row">
          <div class="stat"><div class="lbl">Compras em andamento</div><div class="val">${active.length}</div></div>
          <div class="stat"><div class="lbl">Total a pagar</div><div class="val num">${M.format(remaining)}</div></div>
          <div class="stat"><div class="lbl">Parcelas em ${D.monthName(next)}</div><div class="val num">${M.format(nextMonth)}</div></div>
          <div class="stat"><div class="lbl">Última parcela</div><div class="val">${last ? D.monthShort(D.monthOf(last)) : '—'}</div></div>
        </div>
      </section>
      <section class="card glass" aria-labelledby="inst-title">
        <div class="card-head"><div><h2 class="card-title" id="inst-title">Em andamento</h2><p class="card-sub">Parcela atual = última já lançada. Toque para ver todas.</p></div></div>
        ${active.length ? html`<div class="list">${active.map((g) => groupRow(g, ctx))}</div>`
          : UI.empty('card', 'Nenhuma compra parcelada em andamento', 'Ao lançar uma despesa, ative “Compra parcelada” para dividir em parcelas mensais sem perder centavos.',
            html`<button type="button" class="btn btn-primary btn-sm" data-bill="new-inst">${icon('plus')}Nova compra parcelada</button>`)}
      </section>
      ${finished.length ? html`<section class="card glass" style="margin-top:18px" aria-labelledby="inst-done">
        <div class="card-head"><div><h2 class="card-title" id="inst-done">Concluídas (${finished.length})</h2></div></div>
        <div class="list">${finished.map((g) => groupRow(g, ctx))}</div>
      </section>` : ''}`;
  }

  function groupRow(g, ctx) {
    const cat = ctx.maps.cat.get(g.categoryId);
    const card = g.cardId ? ctx.maps.card.get(g.cardId) : null;
    const pct = g.count ? (g.paidCount / g.count) * 100 : 0;
    const isOpen = openGroups.has(g.groupId);
    const current = g.paidCount ? 'Parcela ' + g.paidCount + ' de ' + g.count : '1ª parcela em ' + D.formatBR(g.txs[0].date);
    return html`<div class="inst-group">
      <div class="list-item inst-head" data-bill="group" data-group="${g.groupId}">
        ${UI.catTile(cat)}
        <span class="grow" style="min-width:0">
          <span class="title ellipsis" style="display:block">${g.description}</span>
          <span class="meta">${current} · ${S.METHODS[g.method] || g.method}${card ? ' ' + card.name : ''}${g.next ? ' · próxima ' + D.formatBR(g.next.date) : ''}</span>
          ${UI.meter(pct, g.done ? 'good' : 'ok', { thin: true, label: g.paidCount + ' de ' + g.count + ' parcelas lançadas' })}
        </span>
        <span class="amount">${g.count}× ${M.format(g.installmentAmount)}<small>${g.done ? 'quitada · ' + M.format(g.totalAmount) : 'faltam ' + M.format(g.remaining)}</small></span>
        <button type="button" class="btn btn-ghost btn-icon btn-sm inst-toggle" data-bill="group" data-group="${g.groupId}" aria-expanded="${String(isOpen)}" aria-label="${isOpen ? 'Ocultar' : 'Ver'} parcelas de ${g.description}">${icon('chevron-down')}</button>
      </div>
      ${isOpen ? html`<div class="inst-detail">
        ${g.present < g.count ? html`<p class="help">${g.count - g.present} parcela(s) desta compra foram excluídas.</p>` : ''}
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Parcela</th><th>Data</th><th class="num">Valor</th><th>Situação</th><th><span class="sr-only">Ações</span></th></tr></thead>
          <tbody>${g.txs.map((t) => html`<tr>
            <td>${t.installment.n} de ${t.installment.total}</td>
            <td>${D.formatBR(t.date)}</td>
            <td class="num">${M.format(t.amount)}</td>
            <td>${t.date <= ctx.today ? UI.status('good', 'Lançada') : UI.status('neutral', 'Futura')}</td>
            <td><button type="button" class="btn btn-ghost btn-sm" data-action="edit-tx" data-id="${t.id}">${icon('edit')}Editar</button></td>
          </tr>`)}</tbody>
          <tfoot><tr><td colspan="2">Total da compra</td><td class="num">${M.format(g.totalAmount)}</td><td colspan="2"></td></tr></tfoot>
        </table></div>
        <div class="row" style="margin-top:10px">
          <button type="button" class="btn btn-sm btn-danger" data-action="delete-tx" data-id="${(g.next || g.txs[g.txs.length - 1]).id}">${icon('trash')}Excluir parcelas…</button>
        </div>
      </div>` : ''}
    </div>`;
  }

  V.views = V.views || {};
  V.views.bills = { render, title: 'Contas e parcelas', subtitle: 'Contas fixas do mês e compras parceladas', monthScoped: true, openBillForm };
})(globalThis.Vitral = globalThis.Vitral || {});
