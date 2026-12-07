/*
 * Conversão dos dados da versão anterior do site ("Minhas finanças",
 * chave minhas-despesas-v1) para o formato atual. Funciona tanto com o que
 * está salvo no navegador quanto com um arquivo de backup antigo.
 */
(function (V) {
  'use strict';

  const D = V.dates;
  const S = V.schema;
  const F = V.finance;
  const U = V.util;

  const CAT = {
    alim: ['alimentacao', ''], merc: ['alimentacao', 'Mercado'], casa: ['moradia', ''], cont: ['contas', ''],
    trans: ['transporte', ''], saude: ['saude', ''], lazer: ['lazer', ''], edu: ['educacao', ''],
    comp: ['compras', ''], out: ['outros', ''],
  };
  const INC = {
    sal: ['salario', 'Salário'], bolsa: ['bolsa', 'Bolsa de estudos'], free: ['prolabore', 'Freelance'],
    venda: ['vendas', ''], pres: ['presentes', ''], outr: ['outras_receitas', ''],
  };
  const PAY = { 'Pix': 'pix', 'Débito': 'debito', 'Crédito': 'credito', 'Dinheiro': 'dinheiro', 'Boleto': 'boleto' };
  const GOAL_COLORS = { '#10b981': S.PALETTE[2], '#3b82f6': S.PALETTE[0], '#f97316': S.PALETTE[1], '#ec4899': S.PALETTE[4], '#8b5cf6': S.PALETTE[6], '#eab308': S.PALETTE[3] };

  const valid = (i) => i && typeof i === 'object' && typeof i.desc === 'string' && Number.isSafeInteger(i.amt) && i.amt > 0 && D.isISO(i.d);

  function isLegacy(obj) {
    return !!obj && typeof obj === 'object' && Array.isArray(obj.items) && !Array.isArray(obj.transactions);
  }

  /** Quantos registros do usuário (sem os exemplos do site antigo) existem. */
  function summary(old) {
    const own = (list) => (Array.isArray(list) ? list.filter((i) => valid(i) && !i.ex).length : 0);
    const goals = Array.isArray(old.goals) ? old.goals.filter((g) => g && !g.ex).length : 0;
    const s = { expenses: own(old.items), incomes: own(old.incomes), goals };
    s.total = s.expenses + s.incomes + s.goals;
    return s;
  }

  function convert(old, today, opts) {
    const includeExamples = !!(opts && opts.includeExamples);
    const keep = (i) => valid(i) && (includeExamples || !i.ex);
    const now = new Date().toISOString();
    const state = S.emptyState();
    state.meta.onboarded = true;
    const main = state.accounts[0].id;
    if (Number.isSafeInteger(old.budget) && old.budget > 0) state.settings.totalBudget = old.budget;

    const items = (Array.isArray(old.items) ? old.items : []).filter(keep);
    const incomes = (Array.isArray(old.incomes) ? old.incomes : []).filter(keep);

    let card = null;
    if (items.some((i) => PAY[i.pay] === 'credito')) {
      card = { id: 'cartao-importado', name: 'Cartão de crédito', brand: 'Outra', last4: '', limit: 0, closingDay: 1, dueDay: 10, color: S.CARD_COLORS[0], accountId: main, archived: false, payments: {} };
      state.cards.push(card);
    }

    const base = { subcategory: '', accountId: main, cardId: null, notes: '', checklist: [], recurringId: null, recurringMonth: null, billId: null, billMonth: null, installment: null };
    for (const i of items) {
      const [categoryId, subcategory] = CAT[i.cat] || CAT.out;
      const method = PAY[i.pay] || 'pix';
      state.transactions.push(Object.assign({}, base, {
        id: U.uid(), type: 'expense', amount: i.amt, date: i.d, description: i.desc.slice(0, 120), categoryId, subcategory,
        method, cardId: method === 'credito' ? card.id : null, tags: i.fix ? ['fixa'] : [], createdAt: now, updatedAt: now,
      }));
    }
    for (const i of incomes) {
      const [categoryId, subcategory] = INC[i.type] || INC.outr;
      state.transactions.push(Object.assign({}, base, {
        id: U.uid(), type: 'income', amount: i.amt, date: i.d, description: i.desc.slice(0, 120), categoryId, subcategory,
        method: 'transferencia', tags: i.fix ? ['fixa'] : [], createdAt: now, updatedAt: now,
      }));
    }

    // Despesas marcadas como "fixa" viram contas fixas (lembretes), ligadas aos meses já lançados.
    const fixed = U.groupBy(state.transactions.filter((t) => t.type === 'expense' && t.tags.includes('fixa')), (t) => U.fold(t.description));
    for (const list of fixed.values()) {
      list.sort((a, b) => (a.date < b.date ? -1 : 1));
      const last = list[list.length - 1];
      const bill = {
        id: U.uid(), name: last.description, amount: last.amount, dueDay: +last.date.slice(8, 10), adjust: 'none',
        categoryId: last.categoryId, subcategory: last.subcategory, method: last.method, accountId: main, cardId: last.cardId,
        active: true, autoPay: false, startMonth: D.monthOf(list[0].date), endMonth: null, notes: '', payments: {}, createdAt: now,
      };
      for (const t of list) {
        const mk = D.monthOf(t.date);
        if (bill.payments[mk]) continue;
        t.billId = bill.id; t.billMonth = mk;
        bill.payments[mk] = { txId: t.id, auto: false, at: now };
      }
      state.bills.push(bill);
    }

    // Faturas que já venceram são consideradas pagas no vencimento.
    if (card) {
      for (const [ref, total] of F.invoiceTotals(state, card)) {
        const inv = F.invoiceDates(card, ref);
        if (inv.dueDate < today) card.payments[ref] = { amount: total, date: inv.dueDate, accountId: main, at: now };
      }
    }

    for (const g of Array.isArray(old.goals) ? old.goals : []) {
      if (!g || typeof g.name !== 'string' || (!includeExamples && g.ex)) continue;
      state.goals.push({
        id: U.uid(), name: g.name.slice(0, 60), icon: 'piggy', color: GOAL_COLORS[g.color] || S.PALETTE[2],
        target: Number.isSafeInteger(g.target) && g.target > 0 ? g.target : 0,
        deadline: D.isISO(g.date) ? g.date : null, accountId: main,
        contributions: (Array.isArray(g.moves) ? g.moves : []).filter((m) => m && Number.isSafeInteger(m.amt) && m.amt !== 0 && D.isISO(m.d))
          .map((m) => ({ id: U.uid(), date: m.d, amount: m.amt, accountId: main, note: '' })),
        archived: false, createdAt: now,
      });
    }
    return S.normalize(state);
  }

  V.legacy = { isLegacy, summary, convert };
})(globalThis.Vitral = globalThis.Vitral || {});
