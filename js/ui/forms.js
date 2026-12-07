/*
 * Formulário de lançamento (receita/despesa) com parcelamento, anotações e
 * lista de itens, mais as ações comuns sobre lançamentos.
 */
(function (V) {
  'use strict';

  const { html, raw, icon, on, openModal, toast, confirmDialog, choiceDialog, readMoney, setInvalid } = V.dom;
  const M = V.money;
  const D = V.dates;
  const S = V.schema;
  const T = V.tx;
  const F = V.finance;
  const UI = V.ui;
  const U = V.util;
  const store = () => V.store;

  function methodRadios(kind, selected) {
    const list = kind === 'income' ? S.INCOME_METHODS : S.EXPENSE_METHODS;
    const sel = list.includes(selected) ? selected : list[0];
    return html`${list.map((m) => html`<label><input type="radio" name="method" value="${m}" ${m === sel ? 'checked' : ''}><span>${icon(V.icons.METHOD_ICONS[m])}${S.METHODS[m]}</span></label>`)}`;
  }

  /** Categoria mais usada nos últimos lançamentos daquele tipo (padrão de um lançamento novo). */
  function usualCategory(state, kind) {
    const count = new Map();
    let best = null; let max = 0;
    const recent = state.transactions.filter((t) => t.type === kind).slice(-80);
    for (const t of recent) {
      const n = (count.get(t.categoryId) || 0) + 1;
      count.set(t.categoryId, n);
      if (n > max) { max = n; best = t.categoryId; }
    }
    return best;
  }

  /** Lançamento mais recente com a mesma descrição (sem diferenciar maiúsculas) e o mesmo tipo. */
  function lastWithDescription(state, kind, description) {
    const key = description.trim().toLocaleLowerCase('pt-BR');
    if (!key) return null;
    let found = null;
    for (const t of state.transactions) {
      if (t.type !== kind || t.description.toLocaleLowerCase('pt-BR') !== key) continue;
      if (!found || t.date > found.date) found = t;
    }
    return found;
  }

  function categoryRadios(state, kind, selected) {
    const list = state.categories.filter((c) => c.kind === kind);
    const want = selected || usualCategory(state, kind);
    const sel = list.some((c) => c.id === want) ? want : list[0] && list[0].id;
    return html`${list.map((c) => html`<label><input type="radio" name="categoryId" value="${c.id}" ${c.id === sel ? 'checked' : ''}><span>${UI.catTile(c, 'sm')}${c.name}</span></label>`)}`;
  }

  function checklistRow(item) {
    return html`<div class="checklist-row" data-item="${item.id}">
      <input type="checkbox" class="cl-done" ${item.done ? 'checked' : ''} aria-label="Concluído" style="width:18px;height:18px;accent-color:var(--accent-strong)">
      <input type="text" class="input input-sm cl-text" value="${item.text}" maxlength="200" placeholder="Descrição do item" aria-label="Item">
      <div class="money-field"><span class="prefix" style="left:9px;font-size:12px">R$</span><input class="input input-sm cl-amount" style="padding-left:32px" inputmode="numeric" placeholder="opcional" aria-label="Valor do item (opcional)" value="${item.amount != null ? M.toInput(item.amount) : ''}" data-money></div>
      <button type="button" class="btn btn-ghost btn-icon btn-sm" data-remove-item aria-label="Remover item">${icon('x')}</button>
    </div>`;
  }

  /**
   * Abre o formulário. o: { id } para editar, { duplicateOf } para duplicar,
   * { preset: { type, categoryId, method, cardId, date, installments } } para novo.
   */
  function openTransaction(o) {
    const opts = o || {};
    const state = store().state;
    const today = D.clock.today();
    const editing = opts.id ? T.find(state, opts.id) : null;
    const source = editing || (opts.duplicateOf ? T.find(state, opts.duplicateOf) : null);
    const preset = opts.preset || {};
    const mainAcc = (state.accounts.find((a) => !a.archived) || state.accounts[0]).id;
    const firstCard = state.cards.find((c) => !c.archived);

    const v = source ? {
      type: source.type, amount: source.amount, date: editing ? source.date : today, description: source.description,
      categoryId: source.categoryId, subcategory: source.subcategory, method: source.method, accountId: source.accountId,
      cardId: source.cardId || (firstCard && firstCard.id), tags: source.tags.join(', '), notes: source.notes,
      checklist: source.checklist.map((i) => Object.assign({}, i, editing ? {} : { id: U.uid(), done: false })),
    } : {
      type: preset.type || 'expense', amount: null, date: preset.date || today, description: preset.description || '',
      categoryId: preset.categoryId || null, subcategory: '', method: preset.method || (preset.type === 'income' ? 'pix' : 'pix'),
      accountId: preset.accountId || mainAcc, cardId: preset.cardId || (firstCard && firstCard.id), tags: '', notes: '', checklist: [],
    };
    let checklist = v.checklist.slice();
    const group = editing && editing.installment ? T.groupOf(state, editing) : null;
    const recentDescriptions = Array.from(new Set(state.transactions.slice(-300).map((t) => t.description))).slice(-60);

    let originNote = '';
    if (editing && editing.recurringId) originNote = 'Este crédito foi lançado automaticamente por uma entrada fixa. Alterar aqui muda só este mês.';
    else if (editing && editing.billId) originNote = 'Este lançamento é o pagamento de uma conta fixa.';

    const title = editing ? 'Editar lançamento' : opts.duplicateOf ? 'Duplicar lançamento' : 'Novo lançamento';

    openModal({
      title,
      size: 'wide',
      body: html`<form class="form" id="tx-form" novalidate>
        ${originNote ? html`<div class="callout">${icon('info')}<div class="callout-body">${originNote}</div></div>` : ''}
        <div class="segmented type-toggle block" role="radiogroup" aria-label="Tipo de lançamento">
          <label><input type="radio" name="type" value="expense" ${v.type === 'expense' ? 'checked' : ''}><span>${icon('arrow-up')}Despesa</span></label>
          <label><input type="radio" name="type" value="income" ${v.type === 'income' ? 'checked' : ''}><span>${icon('arrow-down')}Receita</span></label>
        </div>
        <div class="field">
          <label for="tx-amount" data-amount-label>${v.type === 'income' ? 'Valor recebido' : 'Valor'}</label>
          ${UI.moneyInput('amount', v.amount, { big: true, id: 'tx-amount', autofocus: true, required: true })}
        </div>
        <div class="form-grid">
          <div class="field">
            <label for="tx-desc">Descrição</label>
            <input id="tx-desc" name="description" class="input" maxlength="120" required list="tx-desc-list" autocomplete="off" value="${v.description}" placeholder="Ex.: Supermercado, Salário, Farmácia">
            <datalist id="tx-desc-list">${recentDescriptions.map((d) => html`<option value="${d}"></option>`)}</datalist>
            <p class="help" data-desc-hint aria-live="polite"></p>
          </div>
          <div class="field">
            <label for="tx-date">Data</label>
            <input type="date" id="tx-date" name="date" class="input" required value="${v.date}">
          </div>
        </div>
        <fieldset class="field">
          <legend class="label">Categoria</legend>
          <div class="cat-grid" data-cats>${categoryRadios(state, v.type, v.categoryId)}</div>
        </fieldset>
        <div class="form-grid">
          <div class="field">
            <label for="tx-sub">Subcategoria</label>
            <input id="tx-sub" name="subcategory" class="input" list="tx-sub-list" maxlength="40" value="${v.subcategory}" autocomplete="off" placeholder="Opcional">
            <datalist id="tx-sub-list"></datalist>
          </div>
          <div class="field">
            <label for="tx-tags">Tags</label>
            <input id="tx-tags" name="tags" class="input" maxlength="300" value="${v.tags}" placeholder="Ex.: viagem, trabalho" autocomplete="off">
            <p class="help">Separe por vírgulas.</p>
          </div>
        </div>
        <fieldset class="field">
          <legend class="label">Forma de pagamento</legend>
          <div class="segmented block" data-methods>${methodRadios(v.type, v.method)}</div>
        </fieldset>
        <div class="form-grid">
          <div class="field" data-account-field>
            <label for="tx-acc">Conta</label>
            <select id="tx-acc" name="accountId" class="input">${UI.accountOptions(state, v.accountId)}</select>
          </div>
          <div class="field" data-card-field hidden>
            <label for="tx-card">Cartão de crédito</label>
            ${state.cards.length ? html`<select id="tx-card" name="cardId" class="input">${UI.cardOptions(state, v.cardId)}</select>`
              : html`<p class="help">Nenhum cartão cadastrado. <a href="#/cartoes" data-close>Cadastre um cartão</a> para lançar compras no crédito.</p>`}
            <p class="help" data-invoice-hint></p>
          </div>
        </div>
        ${!editing ? html`<div class="card flat" data-installments style="padding:14px;background:var(--glass-3);border:1px solid var(--hairline)">
          <label class="switch"><input type="checkbox" name="parcelado" ${preset.installments ? 'checked' : ''}><span class="track"></span>Compra parcelada</label>
          <div class="form-grid" data-inst-fields style="margin-top:12px" ${preset.installments ? '' : 'hidden'}>
            <div class="field">
              <label for="tx-count">Número de parcelas</label>
              <input type="number" id="tx-count" name="count" min="2" max="48" value="${preset.installments || 2}" class="input" inputmode="numeric">
            </div>
            <fieldset class="field">
              <legend class="label">O valor informado é</legend>
              <div class="segmented block">
                <label><input type="radio" name="mode" value="total" checked><span>Total da compra</span></label>
                <label><input type="radio" name="mode" value="each"><span>Cada parcela</span></label>
              </div>
            </fieldset>
            <p class="help full" data-inst-preview aria-live="polite"></p>
          </div>
        </div>` : ''}
        ${group && group.length > 1 ? html`<label class="check"><input type="checkbox" name="applyGroup" checked> Aplicar descrição, categoria, pagamento, tags e anotações às ${group.length} parcelas desta compra</label>` : ''}
        <div class="field">
          <label for="tx-notes">Anotações</label>
          <textarea id="tx-notes" name="notes" class="input" maxlength="5000" placeholder="Observações do pagamento, número do pedido, condições, garantia...">${v.notes}</textarea>
        </div>
        <div class="field">
          <div class="row-between"><span class="label" id="cl-label">Lista de itens</span><span class="help" data-cl-sum aria-live="polite"></span></div>
          <div class="checklist-editor" data-checklist aria-labelledby="cl-label">${checklist.map(checklistRow)}</div>
          <div class="row"><button type="button" class="btn btn-sm" data-add-item>${icon('plus')}Adicionar item</button>
            <span class="help">Discrimine itens da compra, confira recibos ou acompanhe etapas e parcelas.</span></div>
        </div>
        <p class="error-text" role="alert" data-error></p>
      </form>`,
      footer: html`${editing ? html`<button type="button" class="btn btn-danger left" data-delete>${icon('trash')}Excluir</button>` : ''}
        <button type="button" class="btn" data-close>Cancelar</button>
        <button type="submit" form="tx-form" class="btn btn-primary">${icon('check')}${editing ? 'Salvar alterações' : 'Salvar lançamento'}</button>`,
      onMount(dlg, close) {
        const form = dlg.querySelector('#tx-form');
        const $ = (sel) => form.querySelector(sel);
        UI.bindMoneyInputs(form);

        const kind = () => form.elements.type.value;
        const method = () => { const r = form.querySelector('input[name="method"]:checked'); return r ? r.value : 'pix'; };
        const catId = () => { const r = form.querySelector('input[name="categoryId"]:checked'); return r ? r.value : null; };

        const refreshSubs = () => {
          const c = state.categories.find((x) => x.id === catId());
          $('#tx-sub-list').innerHTML = V.dom.render(html`${(c ? c.subcategories : []).map((s) => html`<option value="${s}"></option>`)}`);
        };
        const refreshPayment = () => {
          const credit = method() === 'credito';
          $('[data-account-field]').hidden = credit;
          $('[data-card-field]').hidden = !credit;
          const hint = $('[data-invoice-hint]');
          const cardSel = $('#tx-card');
          if (credit && cardSel && D.isISO($('#tx-date').value)) {
            const card = state.cards.find((c) => c.id === cardSel.value);
            if (card) {
              const dates = F.invoiceDates(card, F.invoiceRefFor(card, $('#tx-date').value));
              hint.textContent = 'Entra na fatura de ' + D.monthLabel(dates.dueMonth) + ' (vence em ' + D.formatBR(dates.dueDate) + ').';
            }
          } else if (hint) hint.textContent = '';
          refreshInstallments();
        };
        const refreshInstallments = () => {
          const box = $('[data-installments]');
          if (!box) return;
          box.hidden = kind() === 'income';
          const on = form.elements.parcelado && form.elements.parcelado.checked && kind() !== 'income';
          $('[data-inst-fields]').hidden = !on;
          if (!on) return;
          const amount = readMoney($('#tx-amount'));
          const count = Math.max(2, Math.min(48, parseInt(form.elements.count.value, 10) || 2));
          const date = $('#tx-date').value;
          const preview = $('[data-inst-preview]');
          if (!amount || !D.isISO(date)) { preview.textContent = 'Informe o valor e a data para ver as parcelas.'; return; }
          const mode = form.querySelector('input[name="mode"]:checked').value;
          const parts = T.installmentAmounts(amount, count, mode);
          const total = M.sum(parts);
          const last = D.addMonths(date, count - 1);
          let txt = count + 'x de ' + M.format(parts[count - 1]);
          if (parts[0] !== parts[count - 1]) txt += ' (1ª de ' + M.format(parts[0]) + ')';
          txt += ' · total ' + M.format(total) + ' · de ' + D.formatBR(date) + ' a ' + D.formatBR(last) + '.';
          if (method() === 'credito') txt += ' Cada parcela entra em uma fatura.';
          preview.textContent = txt;
        };
        const refreshChecklistSum = () => {
          const items = Array.from(form.querySelectorAll('.checklist-row'));
          const sumEl = $('[data-cl-sum]');
          if (!items.length) { sumEl.textContent = ''; return; }
          let sum = 0; let any = false; let done = 0;
          items.forEach((row) => {
            const a = readMoney(row.querySelector('.cl-amount'));
            if (a != null) { sum += a; any = true; }
            if (row.querySelector('.cl-done').checked) done++;
          });
          const amount = readMoney($('#tx-amount'));
          sumEl.textContent = done + '/' + items.length + ' concluídos' + (any ? ' · itens somam ' + M.format(sum) + (amount ? ' de ' + M.format(amount) : '') : '');
        };

        // O que a pessoa escolheu à mão não é sobrescrito pelo preenchimento automático.
        const touched = { categoryId: !!editing, method: !!editing, accountId: !!editing, subcategory: !!editing };
        const autoFill = () => {
          if (editing) return;
          const prev = lastWithDescription(state, kind(), form.elements.description.value);
          const hint = $('[data-desc-hint]');
          if (!prev) { hint.textContent = ''; return; }
          const filled = [];
          const pick = (name, value) => {
            const r = value ? form.querySelector('input[name="' + name + '"][value="' + CSS.escape(value) + '"]') : null;
            if (r && !r.checked) { r.checked = true; return true; }
            return !!r;
          };
          if (!touched.categoryId && pick('categoryId', prev.categoryId)) { filled.push('categoria'); refreshSubs(); }
          // Subcategoria só acompanha quando a categoria é a mesma da última vez.
          if (!touched.subcategory) form.elements.subcategory.value = catId() === prev.categoryId ? (prev.subcategory || '') : '';
          if (!touched.method && pick('method', prev.method)) {
            filled.push('forma de pagamento');
            const cardSel = $('#tx-card');
            const card = prev.cardId && state.cards.find((c) => c.id === prev.cardId && !c.archived);
            if (cardSel && card) cardSel.value = card.id;
          }
          if (!touched.accountId && state.accounts.some((a) => a.id === prev.accountId && !a.archived)) form.elements.accountId.value = prev.accountId;
          refreshPayment();
          hint.textContent = filled.length ? 'Preenchido como na última vez (' + D.formatBR(prev.date) + '). Você pode mudar.' : '';
        };

        form.addEventListener('change', (e) => {
          const t = e.target;
          if (t.name in touched) touched[t.name] = true;
          if (t.name === 'description') autoFill();
          if (t.name === 'type') {
            touched.categoryId = false; touched.method = false;
            $('[data-cats]').innerHTML = V.dom.render(categoryRadios(state, kind(), null));
            $('[data-methods]').innerHTML = V.dom.render(methodRadios(kind(), method()));
            $('[data-amount-label]').textContent = kind() === 'income' ? 'Valor recebido' : 'Valor';
            refreshSubs(); refreshPayment();
          } else if (t.name === 'categoryId') refreshSubs();
          else if (t.name === 'method' || t.name === 'cardId' || t.name === 'date') refreshPayment();
          else if (t.name === 'parcelado' || t.name === 'mode' || t.name === 'count') refreshInstallments();
          if (t.classList.contains('cl-done')) refreshChecklistSum();
        });
        form.addEventListener('input', (e) => {
          if (e.target.name === 'subcategory') touched.subcategory = true;
          if (e.target.name === 'description' && (e.inputType === 'insertReplacementText' || !e.inputType) && recentDescriptions.includes(e.target.value)) autoFill();
          if (e.target.id === 'tx-amount' || e.target.name === 'count') { refreshInstallments(); refreshChecklistSum(); }
          if (e.target.classList.contains('cl-amount')) refreshChecklistSum();
        });
        form.addEventListener('money', refreshInstallments);

        const addItem = (focus) => {
          const item = { id: U.uid(), text: '', done: false, amount: null };
          const wrap = document.createElement('div');
          wrap.innerHTML = V.dom.render(checklistRow(item));
          const row = wrap.firstElementChild;
          $('[data-checklist]').appendChild(row);
          V.dom.bindMoney(row.querySelector('.cl-amount'));
          if (focus) row.querySelector('.cl-text').focus();
          refreshChecklistSum();
        };
        on(form, 'click', '[data-add-item]', () => addItem(true));
        on(form, 'click', '[data-remove-item]', (e, b) => { b.closest('.checklist-row').remove(); refreshChecklistSum(); });
        on(form, 'keydown', '.cl-text', (e) => { if (e.key === 'Enter') { e.preventDefault(); addItem(true); } });

        refreshSubs(); refreshPayment(); refreshChecklistSum();

        form.addEventListener('submit', (e) => {
          e.preventDefault();
          const err = $('[data-error]');
          err.textContent = '';
          const amountEl = $('#tx-amount');
          const amount = readMoney(amountEl);
          const description = form.elements.description.value.trim();
          const date = form.elements.date.value;
          const m = method();
          const cardSel = $('#tx-card');
          setInvalid(amountEl, !amount || amount <= 0);
          setInvalid(form.elements.description, !description);
          setInvalid(form.elements.date, !D.isISO(date));
          if (!amount || amount <= 0) { err.textContent = 'Informe um valor maior que zero.'; amountEl.focus(); return; }
          if (!description) { err.textContent = 'Informe uma descrição.'; form.elements.description.focus(); return; }
          if (!D.isISO(date)) { err.textContent = 'Informe uma data válida.'; form.elements.date.focus(); return; }
          if (m === 'credito' && (!cardSel || !cardSel.value)) { err.textContent = 'Escolha um cartão de crédito ou outra forma de pagamento.'; return; }
          const items = Array.from(form.querySelectorAll('.checklist-row')).map((row) => ({
            id: row.dataset.item,
            text: row.querySelector('.cl-text').value.trim().slice(0, 200),
            done: row.querySelector('.cl-done').checked,
            amount: readMoney(row.querySelector('.cl-amount')),
          })).filter((i) => i.text);
          const data = {
            type: kind(), amount, date, description: description.slice(0, 120),
            categoryId: catId() || S.FALLBACK[kind()],
            subcategory: form.elements.subcategory.value.trim().slice(0, 40),
            method: m,
            accountId: form.elements.accountId.value,
            cardId: m === 'credito' && cardSel ? cardSel.value : null,
            tags: S.sanitize.tags(form.elements.tags.value.split(',')),
            notes: form.elements.notes.value.slice(0, 5000).trim(),
            checklist: items,
          };
          if (editing) {
            const applyToGroup = !!(form.elements.applyGroup && form.elements.applyGroup.checked);
            store().commit((s) => T.update(s, editing.id, data, { applyToGroup }), { undo: 'Edição' });
            close();
            toast('Lançamento atualizado', { action: { label: 'Desfazer', run: () => store().undo() } });
          } else {
            const parcelado = form.elements.parcelado && form.elements.parcelado.checked && data.type === 'expense';
            const count = parcelado ? Math.max(2, Math.min(48, parseInt(form.elements.count.value, 10) || 2)) : 1;
            const mode = parcelado ? form.querySelector('input[name="mode"]:checked').value : 'total';
            const list = store().commit((s) => T.create(s, data, count, mode), { undo: 'Novo lançamento' });
            close();
            toast(list.length > 1 ? 'Compra parcelada em ' + list.length + 'x lançada' : (data.type === 'income' ? 'Receita adicionada' : 'Despesa adicionada'), { action: { label: 'Desfazer', run: () => store().undo() } });
          }
        });

        const del = dlg.querySelector('[data-delete]');
        if (del) del.addEventListener('click', async () => { if (await deleteTransaction(editing.id)) close(); });
      },
    });
  }

  /** Exclui um lançamento (pergunta se é só a parcela ou a compra inteira). */
  async function deleteTransaction(id) {
    const state = store().state;
    const tx = T.find(state, id);
    if (!tx) return false;
    let group = false;
    if (tx.installment) {
      const count = T.groupOf(state, tx).length;
      const choice = await choiceDialog({
        title: 'Excluir parcela?',
        message: '“' + tx.description + '” é a parcela ' + tx.installment.n + ' de ' + tx.installment.total + '. O que deseja excluir?',
        options: [{ value: 'one', label: 'Só esta parcela' }, { value: 'all', label: 'A compra inteira (' + count + ')', danger: true }],
      });
      if (!choice) return false;
      group = choice === 'all';
    } else {
      const ok = await confirmDialog({ title: 'Excluir lançamento?', message: '“' + tx.description + '” de ' + M.format(tx.amount) + ' será removido.', confirmLabel: 'Excluir', danger: true });
      if (!ok) return false;
    }
    const removed = store().commit((s) => T.remove(s, id, { group }), { undo: 'Exclusão' });
    toast(removed.length > 1 ? removed.length + ' parcelas excluídas' : 'Lançamento excluído', { action: { label: 'Desfazer', run: () => store().undo() } });
    return true;
  }

  function toggleChecklist(txId, itemId) {
    store().commit((s) => T.toggleChecklistItem(s, txId, itemId));
  }

  V.forms = { openTransaction, deleteTransaction, toggleChecklist };
})(globalThis.Vitral = globalThis.Vitral || {});
