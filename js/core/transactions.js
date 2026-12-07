/* Criação, edição e exclusão de lançamentos (inclui compras parceladas). */
(function (V) {
  'use strict';

  const M = V.money;
  const D = V.dates;
  const U = V.util;

  const EDITABLE = ['type', 'amount', 'date', 'description', 'categoryId', 'subcategory', 'method',
    'accountId', 'cardId', 'tags', 'notes', 'checklist'];
  const SHARED = ['description', 'categoryId', 'subcategory', 'method', 'accountId', 'cardId', 'tags', 'notes'];

  function build(data, nowIso) {
    const now = nowIso || new Date().toISOString();
    return {
      id: U.uid(),
      type: data.type === 'income' ? 'income' : 'expense',
      amount: data.amount,
      date: data.date,
      description: data.description,
      categoryId: data.categoryId,
      subcategory: data.subcategory || '',
      method: data.method,
      accountId: data.accountId,
      cardId: data.method === 'credito' ? data.cardId : null,
      tags: data.tags || [],
      notes: data.notes || '',
      checklist: (data.checklist || []).map((i) => ({ id: i.id || U.uid(), text: i.text, done: !!i.done, amount: i.amount == null ? null : i.amount })),
      recurringId: null,
      recurringMonth: null,
      billId: null,
      billMonth: null,
      installment: null,
      createdAt: now,
      updatedAt: now,
    };
  }

  /**
   * Valores das parcelas. mode 'total': `amount` é o valor da compra e é
   * dividido sem perder centavos; mode 'each': `amount` é o valor de cada parcela.
   */
  function installmentAmounts(amount, count, mode) {
    const n = Math.max(1, Math.min(480, count | 0));
    if (mode === 'each') return new Array(n).fill(amount);
    return M.split(amount, n);
  }

  /** Cria um lançamento ou, com count > 1, uma parcela por mês a partir da data. */
  function create(state, data, count, mode, nowIso) {
    const n = Math.max(1, Math.min(480, count | 0));
    if (n === 1) {
      const tx = build(data, nowIso);
      state.transactions.push(tx);
      return [tx];
    }
    const amounts = installmentAmounts(data.amount, n, mode);
    const total = M.sum(amounts);
    const groupId = U.uid();
    const anchorDay = +data.date.slice(8, 10);
    const list = amounts.map((amount, i) => {
      const tx = build(Object.assign({}, data, { amount, date: D.addMonths(data.date, i, anchorDay) }), nowIso);
      // A lista de itens (checklist) fica só na 1ª parcela, para não repetir.
      if (i > 0) { tx.checklist = []; }
      tx.installment = { groupId, n: i + 1, total: n, totalAmount: total };
      return tx;
    });
    state.transactions.push(...list);
    return list;
  }

  function find(state, id) { return state.transactions.find((t) => t.id === id) || null; }

  function groupOf(state, tx) {
    if (!tx || !tx.installment) return tx ? [tx] : [];
    return state.transactions.filter((t) => t.installment && t.installment.groupId === tx.installment.groupId);
  }

  /** Atualiza um lançamento. Com applyToGroup, copia descrição/categoria/etc. para as outras parcelas. */
  function update(state, id, data, opts, nowIso) {
    const tx = find(state, id);
    if (!tx) return null;
    const now = nowIso || new Date().toISOString();
    for (const f of EDITABLE) if (data[f] !== undefined) tx[f] = data[f];
    if (tx.method !== 'credito') tx.cardId = null;
    tx.updatedAt = now;
    if (opts && opts.applyToGroup && tx.installment) {
      for (const other of groupOf(state, tx)) {
        if (other === tx) continue;
        for (const f of SHARED) other[f] = Array.isArray(tx[f]) ? tx[f].slice() : tx[f];
        other.updatedAt = now;
      }
    }
    if (tx.installment) {
      const group = groupOf(state, tx);
      const total = M.sum(group, (t) => t.amount);
      for (const t of group) t.installment.totalAmount = total;
    }
    return tx;
  }

  function remove(state, id, opts) {
    const tx = find(state, id);
    if (!tx) return [];
    const targets = opts && opts.group ? groupOf(state, tx) : [tx];
    const ids = new Set(targets.map((t) => t.id));
    state.transactions = state.transactions.filter((t) => !ids.has(t.id));
    if (tx.installment && !(opts && opts.group)) {
      const rest = groupOf(state, tx);
      const total = M.sum(rest, (t) => t.amount);
      for (const t of rest) t.installment.totalAmount = total;
    }
    return targets;
  }

  function toggleChecklistItem(state, txId, itemId) {
    const tx = find(state, txId);
    if (!tx) return null;
    const item = tx.checklist.find((i) => i.id === itemId);
    if (!item) return null;
    item.done = !item.done;
    tx.updatedAt = new Date().toISOString();
    return item;
  }

  function checklistProgress(tx) {
    const total = tx.checklist.length;
    const done = tx.checklist.filter((i) => i.done).length;
    const withAmount = tx.checklist.filter((i) => i.amount != null);
    return { total, done, itemsSum: M.sum(withAmount, (i) => i.amount), hasAmounts: withAmount.length > 0 };
  }

  V.tx = { build, create, installmentAmounts, find, groupOf, update, remove, toggleChecklistItem, checklistProgress };
})(globalThis.Vitral = globalThis.Vitral || {});
