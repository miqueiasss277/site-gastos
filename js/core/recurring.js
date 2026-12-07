/*
 * Motor de lançamentos automáticos.
 *
 * - Entradas fixas mensais (salário, bolsa, pensão, pró-labore...): no dia de
 *   crédito de cada mês, cria a receita e registra no histórico da entrada.
 * - Contas fixas com débito automático: cria a despesa no vencimento.
 *
 * O motor é idempotente: cada mês fica registrado (history / payments), então
 * rodar de novo nunca duplica um crédito. Se o app ficar fechado por meses, ao
 * abrir ele lança todos os meses que faltaram, cada um na sua data.
 */
(function (V) {
  'use strict';

  const D = V.dates;
  const F = V.finance;
  const U = V.util;

  /** Primeiro mês a partir de `startMonth` cuja data de crédito ainda não chegou. */
  function firstFutureMonth(rule, startMonth, today) {
    let mk = startMonth;
    for (let i = 0; i < 36; i++) {
      if (F.scheduleDate(rule, mk) > today) return mk;
      mk = D.addMonthsToKey(mk, 1);
    }
    return mk;
  }

  /**
   * Mês inicial efetivo. Com "aplicar retroativo", os meses cujo dia já passou
   * (a partir de requestedStart) são lançados; sem ele, o primeiro crédito é o
   * próximo que ainda vai acontecer.
   */
  function effectiveStart(rule, requestedStart, today, retroactive) {
    return retroactive ? requestedStart : firstFutureMonth(rule, requestedStart, today);
  }

  /** Prévia para o formulário: créditos retroativos possíveis e os próximos. */
  function preview(rule, requestedStart, today, retroactive, opts) {
    const o = opts || {};
    const count = o.count || 3;
    const done = new Set((o.history || []).map((h) => h.month));
    const start = effectiveStart(rule, requestedStart, today, retroactive);
    const retro = []; const upcoming = [];
    let mk = start;
    for (let i = 0; i < 240 && upcoming.length < count; i++) {
      if (o.endMonth && mk > o.endMonth) break;
      if (!done.has(mk)) {
        const date = F.scheduleDate(rule, mk);
        (date <= today ? retro : upcoming).push({ month: mk, date });
      }
      mk = D.addMonthsToKey(mk, 1);
    }
    return { start, retro, upcoming };
  }

  /** Meses que já venceram e ainda não foram creditados (para avisar no formulário). */
  function dueMonths(rule, requestedStart, today, history, endMonth) {
    return preview(rule, requestedStart, today, true, { history, endMonth, count: 1 }).retro;
  }

  function nextCredit(r, today) {
    if (!r.active) return null;
    const p = preview(r.rule, r.startMonth > D.monthOf(today) ? r.startMonth : D.monthOf(today), today, false, { history: r.history, endMonth: r.endMonth, count: 1 });
    return p.upcoming[0] || null;
  }

  function makeIncomeTx(r, mk, date, amount, now, mode) {
    return {
      id: U.uid(),
      type: 'income',
      amount,
      date,
      description: r.name,
      categoryId: r.categoryId,
      subcategory: r.subcategory,
      method: r.method,
      accountId: r.accountId,
      cardId: null,
      tags: [],
      notes: mode === 'manual' ? 'Crédito do mês lançado manualmente pela entrada fixa.' : 'Crédito automático da entrada fixa mensal.',
      checklist: [],
      recurringId: r.id,
      recurringMonth: mk,
      billId: null,
      billMonth: null,
      installment: null,
      createdAt: now,
      updatedAt: now,
    };
  }

  function makeBillTx(b, mk, date, now, auto) {
    return {
      id: U.uid(),
      type: 'expense',
      amount: b.amount,
      date,
      description: b.name,
      categoryId: b.categoryId,
      subcategory: b.subcategory,
      method: b.method,
      accountId: b.accountId,
      cardId: b.method === 'credito' ? b.cardId : null,
      tags: [],
      notes: auto ? 'Débito automático da conta fixa.' : '',
      checklist: [],
      recurringId: null,
      recurringMonth: null,
      billId: b.id,
      billMonth: mk,
      installment: null,
      createdAt: now,
      updatedAt: now,
    };
  }

  function sortHistory(r) {
    r.history.sort((a, b) => (a.month < b.month ? -1 : a.month > b.month ? 1 : 0));
  }

  /**
   * Lança tudo o que venceu até `today`. Altera o estado e devolve a lista do
   * que foi criado: [{ kind: 'recorrente'|'conta', source, tx }].
   */
  function run(state, today, nowIso) {
    const now = nowIso || new Date().toISOString();
    const last = D.addMonthsToKey(D.monthOf(today), 1); // "antecipar" pode cair no mês anterior
    const created = [];

    for (const r of state.recurring) {
      if (!r.active || r.amount <= 0) continue;
      const done = new Set(r.history.map((h) => h.month));
      let mk = r.startMonth;
      for (let i = 0; i < 600 && mk <= last; i++, mk = D.addMonthsToKey(mk, 1)) {
        if (r.endMonth && mk > r.endMonth) break;
        if (done.has(mk)) continue;
        const date = F.scheduleDate(r.rule, mk);
        if (date > today) continue;
        const tx = makeIncomeTx(r, mk, date, r.amount, now, 'auto');
        state.transactions.push(tx);
        r.history.push({ month: mk, date, amount: r.amount, txId: tx.id, mode: 'auto', at: now });
        done.add(mk);
        created.push({ kind: 'recorrente', source: r, tx });
      }
      sortHistory(r);
    }

    for (const b of state.bills) {
      if (!b.active || !b.autoPay || b.amount <= 0) continue;
      let mk = b.startMonth;
      for (let i = 0; i < 600 && mk <= last; i++, mk = D.addMonthsToKey(mk, 1)) {
        if (b.endMonth && mk > b.endMonth) break;
        if (b.payments[mk]) continue;
        const date = F.billDueDate(b, mk);
        if (date > today) continue;
        const tx = makeBillTx(b, mk, date, now, true);
        state.transactions.push(tx);
        b.payments[mk] = { txId: tx.id, auto: true, at: now };
        created.push({ kind: 'conta', source: b, tx });
      }
    }
    return created;
  }

  // ---------- Ações sobre entradas fixas ----------

  function create(state, data, today, retroactive, nowIso) {
    const now = nowIso || new Date().toISOString();
    const r = {
      id: U.uid(),
      name: data.name,
      amount: data.amount,
      accountId: data.accountId,
      categoryId: data.categoryId,
      subcategory: data.subcategory || '',
      method: data.method || 'transferencia',
      rule: data.rule,
      active: true,
      startMonth: effectiveStart(data.rule, data.startMonth || D.monthOf(today), today, retroactive),
      endMonth: data.endMonth || null,
      notes: data.notes || '',
      history: [],
      pausedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    state.recurring.push(r);
    return r;
  }

  /** Edita uma entrada. O novo valor vale para os próximos créditos; o histórico é mantido. */
  function update(r, data, today, retroactive, nowIso) {
    const fields = ['name', 'amount', 'accountId', 'categoryId', 'subcategory', 'method', 'rule', 'endMonth', 'notes'];
    for (const f of fields) if (data[f] !== undefined) r[f] = data[f];
    const requested = data.startMonth || r.startMonth;
    r.startMonth = effectiveStart(r.rule, requested, today, retroactive);
    r.updatedAt = nowIso || new Date().toISOString();
    return r;
  }

  function pause(r, today) {
    r.active = false;
    r.pausedAt = today;
  }

  /** Reativa. Meses do período pausado não são lançados; o mês atual só com "retroativo". */
  function resume(r, today, retroactive) {
    const cur = D.monthOf(today);
    const requested = r.startMonth > cur ? r.startMonth : cur;
    r.active = true;
    r.pausedAt = null;
    r.startMonth = effectiveStart(r.rule, requested, today, retroactive);
  }

  /** O crédito do mês atual já venceu e ainda não foi lançado? */
  function currentMonthDue(r, today) {
    const cur = D.monthOf(today);
    if (r.history.some((h) => h.month === cur)) return null;
    if (r.endMonth && cur > r.endMonth) return null;
    const date = F.scheduleDate(r.rule, cur);
    return date <= today ? { month: cur, date } : null;
  }

  /** Lança agora o crédito do mês atual (ex.: o pagamento caiu antes do dia). */
  function creditNow(state, r, today, nowIso) {
    const now = nowIso || new Date().toISOString();
    const cur = D.monthOf(today);
    if (r.history.some((h) => h.month === cur)) return null;
    const tx = makeIncomeTx(r, cur, today, r.amount, now, 'manual');
    state.transactions.push(tx);
    r.history.push({ month: cur, date: today, amount: r.amount, txId: tx.id, mode: 'manual', at: now });
    sortHistory(r);
    return tx;
  }

  /** Recria o lançamento de um mês do histórico cujo lançamento foi excluído. */
  function relaunch(state, r, month, nowIso) {
    const now = nowIso || new Date().toISOString();
    const h = r.history.find((x) => x.month === month);
    if (!h) return null;
    if (h.txId && state.transactions.some((t) => t.id === h.txId)) return null;
    const tx = makeIncomeTx(r, month, h.date, h.amount, now, h.mode === 'manual' ? 'manual' : 'auto');
    state.transactions.push(tx);
    h.txId = tx.id;
    return tx;
  }

  // ---------- Contas fixas ----------

  function billRule(bill) { return { type: 'fixed', day: bill.dueDay, adjust: bill.adjust }; }

  /** Registra o pagamento de uma conta fixa num mês (cria a despesa). */
  function payBill(state, bill, mk, data, nowIso) {
    const now = nowIso || new Date().toISOString();
    const tx = makeBillTx(Object.assign({}, bill, data.amount != null ? { amount: data.amount } : {}), mk, data.date, now, false);
    if (data.accountId) tx.accountId = data.accountId;
    if (data.method) { tx.method = data.method; tx.cardId = data.method === 'credito' ? data.cardId || bill.cardId : null; }
    state.transactions.push(tx);
    bill.payments[mk] = { txId: tx.id, auto: false, at: now };
    return tx;
  }

  V.recurring = {
    firstFutureMonth, effectiveStart, preview, dueMonths, nextCredit, currentMonthDue,
    run, create, update, pause, resume, creditNow, relaunch, billRule, payBill,
    makeIncomeTx, makeBillTx,
  };
})(globalThis.Vitral = globalThis.Vitral || {});
