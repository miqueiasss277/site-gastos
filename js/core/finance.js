/*
 * Cálculos financeiros puros (sem DOM): saldos, totais do mês, orçamentos,
 * faturas de cartão, parcelamentos, contas fixas e previsão de fechamento.
 * Todas as funções recebem o estado e a data de "hoje" como parâmetros, o que
 * facilita os testes automatizados (tests/).
 */
(function (V) {
  'use strict';

  const D = V.dates;
  const U = V.util;

  // ---------- Regras de data (créditos recorrentes e vencimentos) ----------

  /** Data efetiva de uma regra num mês. rule: {type:'fixed'|'business'|'lastBusiness', day, n, adjust} */
  function scheduleDate(rule, mk) {
    if (rule.type === 'business') return D.nthBusinessDay(mk, rule.n || 1);
    if (rule.type === 'lastBusiness') return D.lastBusinessDay(mk);
    let date = D.clampDay(mk, rule.day || 1);
    if (rule.adjust === 'before') date = D.prevBusinessDay(date);
    else if (rule.adjust === 'after') date = D.nextBusinessDay(date);
    return date;
  }

  function ruleLabel(rule) {
    if (rule.type === 'business') return rule.n + 'º dia útil';
    if (rule.type === 'lastBusiness') return 'Último dia útil';
    let txt = 'Todo dia ' + rule.day;
    if (rule.day >= 29) txt += ' (ou último dia do mês)';
    if (rule.adjust === 'before') txt += ' · antecipa se não for dia útil';
    if (rule.adjust === 'after') txt += ' · adia se não for dia útil';
    return txt;
  }

  // ---------- Índices ----------

  function maps(state) {
    return {
      cat: new Map(state.categories.map((c) => [c.id, c])),
      acc: new Map(state.accounts.map((a) => [a.id, a])),
      card: new Map(state.cards.map((c) => [c.id, c])),
      tx: new Map(state.transactions.map((t) => [t.id, t])),
    };
  }

  // ---------- Saldos ----------

  /** Movimentos que alteram o saldo das contas (compras no crédito só saem ao pagar a fatura). */
  function accountEvents(state) {
    const ev = [];
    for (const t of state.transactions) {
      if (t.method === 'credito') continue;
      ev.push({ date: t.date, accountId: t.accountId, amount: t.type === 'income' ? t.amount : -t.amount });
    }
    for (const c of state.cards) {
      for (const ref of Object.keys(c.payments)) {
        const p = c.payments[ref];
        ev.push({ date: p.date, accountId: p.accountId, amount: -p.amount });
      }
    }
    for (const g of state.goals) {
      for (const k of g.contributions) ev.push({ date: k.date, accountId: k.accountId, amount: -k.amount });
    }
    return ev;
  }

  function balances(state, asOf) {
    const byAccount = {};
    let total = 0;
    for (const a of state.accounts) { byAccount[a.id] = a.initialBalance; total += a.initialBalance; }
    for (const e of accountEvents(state)) {
      if (e.date > asOf) continue;
      byAccount[e.accountId] = (byAccount[e.accountId] || 0) + e.amount;
      total += e.amount;
    }
    return { total, byAccount };
  }

  function goalSaved(goal, asOf) {
    let total = 0;
    for (const c of goal.contributions) if (!asOf || c.date <= asOf) total += c.amount;
    return total;
  }

  function goalsTotal(state, asOf) {
    let total = 0;
    for (const g of state.goals) total += goalSaved(g, asOf);
    return total;
  }

  // ---------- Totais do mês ----------

  function monthTotals(state, mk, today) {
    let income = 0; let expense = 0; let incomeScheduled = 0; let expenseScheduled = 0;
    for (const t of state.transactions) {
      if (t.date.slice(0, 7) !== mk) continue;
      const done = t.date <= today;
      if (t.type === 'income') { if (done) income += t.amount; else incomeScheduled += t.amount; }
      else if (done) expense += t.amount;
      else expenseScheduled += t.amount;
    }
    const net = income - expense;
    return { income, expense, incomeScheduled, expenseScheduled, net, savingsRate: income > 0 ? (net / income) * 100 : 0 };
  }

  /** Despesas do mês por categoria: { realized: Map, scheduled: Map } */
  function spendingByCategory(state, mk, today) {
    const realized = new Map(); const scheduled = new Map();
    for (const t of state.transactions) {
      if (t.type !== 'expense' || t.date.slice(0, 7) !== mk) continue;
      const target = t.date <= today ? realized : scheduled;
      target.set(t.categoryId, (target.get(t.categoryId) || 0) + t.amount);
    }
    return { realized, scheduled };
  }

  function categoryBreakdown(state, mk, today) {
    const { realized, scheduled } = spendingByCategory(state, mk, today);
    const future = mk > D.monthOf(today);
    const source = future ? scheduled : realized;
    const m = maps(state);
    let total = 0;
    for (const v of source.values()) total += v;
    const rows = [];
    for (const [catId, amount] of source) {
      const category = m.cat.get(catId);
      if (!category || amount <= 0) continue;
      rows.push({ category, amount, share: total ? (amount / total) * 100 : 0, budget: category.budget });
    }
    rows.sort((a, b) => b.amount - a.amount);
    return { rows, total, future };
  }

  // ---------- Orçamentos ----------

  function levelFor(pct, threshold) {
    if (pct >= 100) return 'critical';
    if (pct >= threshold) return 'warning';
    return 'ok';
  }

  function budgetStatus(state, mk, today) {
    const threshold = state.settings.alertThreshold;
    const { realized, scheduled } = spendingByCategory(state, mk, today);
    const rows = state.categories
      .filter((c) => c.kind === 'expense' && c.budget > 0)
      .map((c) => {
        const spent = realized.get(c.id) || 0;
        const pending = scheduled.get(c.id) || 0;
        const pct = (spent / c.budget) * 100;
        return { category: c, spent, pending, limit: c.budget, remaining: c.budget - spent, pct, level: levelFor(pct, threshold) };
      })
      .sort((a, b) => b.pct - a.pct);
    let spentAll = 0; let pendingAll = 0;
    for (const v of realized.values()) spentAll += v;
    for (const v of scheduled.values()) pendingAll += v;
    const limitAll = state.settings.totalBudget || rows.reduce((s, r) => s + r.limit, 0);
    const pctAll = limitAll ? (spentAll / limitAll) * 100 : 0;
    return {
      rows,
      threshold,
      total: { spent: spentAll, pending: pendingAll, limit: limitAll, remaining: limitAll - spentAll, pct: pctAll, level: limitAll ? levelFor(pctAll, threshold) : 'ok', explicit: !!state.settings.totalBudget },
    };
  }

  /** Quanto do mês já passou (0 a 1), para comparar com o ritmo de gastos. */
  function monthProgress(mk, today) {
    const cur = D.monthOf(today);
    if (mk < cur) return 1;
    if (mk > cur) return 0;
    const total = D.daysInMonth(+mk.slice(0, 4), +mk.slice(5, 7));
    return +today.slice(8, 10) / total;
  }

  // ---------- Cartões de crédito ----------

  function closingDate(card, ref) { return D.clampDay(ref, card.closingDay); }

  /** Fatura (mês de fechamento "AAAA-MM") em que cai uma compra. Compras no dia do fechamento vão para a próxima. */
  function invoiceRefFor(card, date) {
    const mk = date.slice(0, 7);
    return date < closingDate(card, mk) ? mk : D.addMonthsToKey(mk, 1);
  }

  /**
   * Datas de uma fatura. `ref` é o mês de fechamento (chave interna); `dueMonth` é o mês de
   * vencimento, que é o nome usado pelos bancos ("fatura de janeiro" = vence em janeiro).
   */
  function invoiceDates(card, ref) {
    const close = closingDate(card, ref);
    const dueMonth = card.dueDay > card.closingDay ? ref : D.addMonthsToKey(ref, 1);
    return {
      ref,
      dueMonth,
      closingDate: close,
      dueDate: D.clampDay(dueMonth, card.dueDay),
      periodStart: closingDate(card, D.addMonthsToKey(ref, -1)),
      periodEnd: D.addDays(close, -1),
    };
  }

  function cardTransactions(state, card) {
    return state.transactions.filter((t) => t.method === 'credito' && t.cardId === card.id && t.type === 'expense');
  }

  function invoiceTotals(state, card) {
    const totals = new Map();
    for (const t of cardTransactions(state, card)) {
      const ref = invoiceRefFor(card, t.date);
      totals.set(ref, (totals.get(ref) || 0) + t.amount);
    }
    return totals;
  }

  function invoiceItems(state, card, ref) {
    return cardTransactions(state, card)
      .filter((t) => invoiceRefFor(card, t.date) === ref)
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  }

  function invoice(state, card, ref, today, totals) {
    const t = totals || invoiceTotals(state, card);
    const dates = invoiceDates(card, ref);
    const total = t.get(ref) || 0;
    const payment = card.payments[ref] || null;
    const paid = payment ? payment.amount : 0;
    let status;
    if (payment && paid >= total) status = 'paga';
    else if (today < dates.closingDate) status = 'aberta';
    else if (total === 0) status = 'vazia';
    else if (today <= dates.dueDate) status = 'fechada';
    else status = 'vencida';
    return Object.assign({}, dates, { total, paid, remaining: Math.max(0, total - paid), payment, status });
  }

  function cardSummary(state, card, today) {
    const totals = invoiceTotals(state, card);
    let used = 0;
    for (const [ref, total] of totals) {
      const paid = card.payments[ref] ? card.payments[ref].amount : 0;
      used += Math.max(0, total - paid);
    }
    const currentRef = invoiceRefFor(card, today);
    const current = invoice(state, card, currentRef, today, totals);
    const next = invoice(state, card, D.addMonthsToKey(currentRef, 1), today, totals);
    const pending = [];
    for (const ref of totals.keys()) {
      if (ref >= currentRef) continue;
      const inv = invoice(state, card, ref, today, totals);
      if (inv.status === 'fechada' || inv.status === 'vencida') pending.push(inv);
    }
    pending.sort((a, b) => (a.ref < b.ref ? -1 : 1));
    return {
      card,
      limit: card.limit,
      used,
      available: card.limit - used,
      pctUsed: card.limit ? (used / card.limit) * 100 : 0,
      current,
      next,
      pending,
      bestDay: closingDate(card, D.monthOf(today)),
    };
  }

  // ---------- Parcelamentos ----------

  function installmentGroups(state, today) {
    const groups = U.groupBy(state.transactions.filter((t) => t.installment), (t) => t.installment.groupId);
    const out = [];
    for (const [groupId, list] of groups) {
      list.sort((a, b) => a.installment.n - b.installment.n);
      const first = list[0];
      const count = first.installment.total;
      let totalAmount = 0; let paidAmount = 0; let paidCount = 0;
      for (const t of list) {
        totalAmount += t.amount;
        if (t.date <= today) { paidAmount += t.amount; paidCount++; }
      }
      const next = list.find((t) => t.date > today) || null;
      out.push({
        groupId,
        description: first.description,
        categoryId: first.categoryId,
        method: first.method,
        cardId: first.cardId,
        accountId: first.accountId,
        count,
        present: list.length,
        totalAmount,
        paidAmount,
        remaining: totalAmount - paidAmount,
        paidCount,
        next,
        startDate: first.date,
        endDate: list[list.length - 1].date,
        installmentAmount: list[list.length - 1].amount,
        done: paidCount >= list.length,
        txs: list,
      });
    }
    out.sort((a, b) => (a.done !== b.done ? (a.done ? 1 : -1) : a.endDate < b.endDate ? -1 : 1));
    return out;
  }

  // ---------- Contas fixas ----------

  function billDueDate(bill, mk) {
    return scheduleDate({ type: 'fixed', day: bill.dueDay, adjust: bill.adjust }, mk);
  }

  function billActiveIn(bill, mk) {
    return bill.active && mk >= bill.startMonth && (!bill.endMonth || mk <= bill.endMonth);
  }

  function billsForMonth(state, mk, today) {
    const txById = new Map(state.transactions.map((t) => [t.id, t]));
    const out = [];
    for (const bill of state.bills) {
      const p = bill.payments[mk];
      const tx = p && p.txId ? txById.get(p.txId) || null : null;
      if (!billActiveIn(bill, mk) && !tx) continue;
      const dueDate = billDueDate(bill, mk);
      let status;
      if (tx) status = 'paga';
      else if (dueDate < today) status = 'vencida';
      else if (dueDate === today) status = 'hoje';
      else status = 'pendente';
      out.push({ bill, month: mk, dueDate, tx, status, amount: tx ? tx.amount : bill.amount, daysLeft: D.diffDays(today, dueDate) });
    }
    out.sort((a, b) => (a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : 0));
    return out;
  }

  // ---------- Projeção (entradas e saídas futuras) ----------

  /**
   * Movimentos previstos entre amanhã e `until`, mais o que já venceu e não foi
   * pago (datado em `today`). Somados ao saldo de hoje dão o saldo projetado.
   */
  function projectionEvents(state, today, until) {
    const ev = [];
    const curMk = D.monthOf(today);
    const untilMk = D.monthOf(until);
    const m = maps(state);

    for (const t of state.transactions) {
      if (t.method === 'credito' || t.date <= today || t.date > until) continue;
      ev.push({ date: t.date, amount: t.type === 'income' ? t.amount : -t.amount, kind: t.type === 'income' ? 'entrada' : 'saida', label: t.description, ref: t.id });
    }

    for (const g of state.goals) {
      for (const c of g.contributions) {
        if (c.date > today && c.date <= until) ev.push({ date: c.date, amount: -c.amount, kind: 'caixinha', label: g.name, ref: g.id });
      }
    }

    for (const r of state.recurring) {
      if (!r.active) continue;
      const from = r.startMonth > curMk ? r.startMonth : curMk;
      for (const mk of D.monthRange(from, untilMk, 240)) {
        if (r.endMonth && mk > r.endMonth) break;
        if (r.history.some((h) => h.month === mk)) continue;
        const date = scheduleDate(r.rule, mk);
        if (date <= today || date > until) continue;
        ev.push({ date, amount: r.amount, kind: 'recorrente', label: r.name, ref: r.id, month: mk });
      }
    }

    for (const b of state.bills) {
      const from = b.startMonth > curMk ? b.startMonth : curMk;
      for (const mk of D.monthRange(from, untilMk, 240)) {
        if (!billActiveIn(b, mk)) continue;
        const p = b.payments[mk];
        if (p && p.txId && m.tx.has(p.txId)) continue;
        let date = billDueDate(b, mk);
        const card = b.method === 'credito' ? m.card.get(b.cardId) : null;
        if (card) date = invoiceDates(card, invoiceRefFor(card, date)).dueDate;
        if (date > until) continue;
        ev.push({ date: date < today ? today : date, dueDate: date, overdue: date < today, amount: -b.amount, kind: 'conta', label: b.name, ref: b.id, month: mk });
      }
    }

    for (const card of state.cards) {
      for (const [ref, total] of invoiceTotals(state, card)) {
        const paid = card.payments[ref] ? card.payments[ref].amount : 0;
        const rest = total - paid;
        if (rest <= 0) continue;
        const { dueDate } = invoiceDates(card, ref);
        if (dueDate > until) continue;
        ev.push({ date: dueDate < today ? today : dueDate, dueDate, overdue: dueDate < today, amount: -rest, kind: 'fatura', label: 'Fatura ' + card.name, ref: card.id, invoiceRef: ref });
      }
    }

    ev.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : b.amount - a.amount));
    return ev;
  }

  /** Previsão do saldo ao fim do mês `mk`. */
  function forecast(state, mk, today) {
    const curMk = D.monthOf(today);
    if (mk < curMk) {
      const end = balances(state, D.monthEnd(mk)).total;
      return { past: true, start: end, end, inflow: 0, outflow: 0, events: [] };
    }
    const start = balances(state, today).total;
    const events = projectionEvents(state, today, D.monthEnd(mk));
    let inflow = 0; let outflow = 0;
    for (const e of events) { if (e.amount > 0) inflow += e.amount; else outflow += e.amount; }
    return { past: false, start, end: start + inflow + outflow, inflow, outflow, events };
  }

  /** Saldo consolidado dia a dia no mês (realizado até hoje, projetado depois). */
  function dailyBalance(state, mk, today) {
    const start = D.monthStart(mk);
    const end = D.monthEnd(mk);
    const events = accountEvents(state).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    let bal = 0;
    for (const a of state.accounts) bal += a.initialBalance;
    let i = 0;
    while (i < events.length && events[i].date < start) bal += events[i++].amount;
    const points = [];
    let d = start;
    while (d <= end && d <= today) {
      while (i < events.length && events[i].date <= d) bal += events[i++].amount;
      points.push({ date: d, value: bal, projected: false });
      d = D.addDays(d, 1);
    }
    if (end > today) {
      let proj = balances(state, today).total;
      const pev = projectionEvents(state, today, end);
      let j = 0;
      while (d <= end) {
        while (j < pev.length && pev[j].date <= d) proj += pev[j++].amount;
        points.push({ date: d, value: proj, projected: true });
        d = D.addDays(d, 1);
      }
    }
    return points;
  }

  /** Entradas e saídas realizadas nos últimos `count` meses até `endMk`. */
  function monthlySeries(state, endMk, count, today) {
    const first = D.addMonthsToKey(endMk, -(count - 1));
    const buckets = new Map(D.monthRange(first, endMk).map((mk) => [mk, { month: mk, income: 0, expense: 0 }]));
    for (const t of state.transactions) {
      if (t.date > today) continue;
      const b = buckets.get(t.date.slice(0, 7));
      if (!b) continue;
      if (t.type === 'income') b.income += t.amount; else b.expense += t.amount;
    }
    return Array.from(buckets.values()).map((b) => Object.assign(b, { net: b.income - b.expense }));
  }

  // ---------- Alertas ----------

  function alerts(state, today) {
    const out = [];
    const M = V.money;
    const mk = D.monthOf(today);
    const bs = budgetStatus(state, mk, today);
    for (const r of bs.rows) {
      if (r.level === 'ok') continue;
      out.push({
        level: r.level,
        kind: 'orcamento',
        title: r.level === 'critical'
          ? 'Orçamento de ' + r.category.name + ' estourado'
          : r.category.name + ' atingiu ' + M.formatPercent(r.pct) + ' do orçamento',
        text: M.format(r.spent) + ' de ' + M.format(r.limit) + (r.remaining < 0 ? ' · ' + M.format(-r.remaining) + ' acima' : ' · restam ' + M.format(r.remaining)),
        href: '#/orcamentos',
      });
    }
    if (bs.total.explicit && bs.total.level !== 'ok') {
      out.push({
        level: bs.total.level,
        kind: 'orcamento',
        title: bs.total.level === 'critical' ? 'Teto mensal de gastos ultrapassado' : 'Você usou ' + M.formatPercent(bs.total.pct) + ' do teto mensal',
        text: M.format(bs.total.spent) + ' de ' + M.format(bs.total.limit),
        href: '#/orcamentos',
      });
    }
    for (const b of billsForMonth(state, mk, today)) {
      if (b.status === 'vencida') out.push({ level: 'critical', kind: 'conta', title: b.bill.name + ' venceu ' + D.relativeDays(today, b.dueDate), text: M.format(b.amount) + ' · vencimento ' + D.formatBR(b.dueDate), href: '#/fixas' });
      else if (b.status === 'hoje') out.push({ level: 'warning', kind: 'conta', title: b.bill.name + ' vence hoje', text: M.format(b.amount), href: '#/fixas' });
      else if (b.status === 'pendente' && b.daysLeft <= 3) out.push({ level: 'info', kind: 'conta', title: b.bill.name + ' vence ' + D.relativeDays(today, b.dueDate), text: M.format(b.amount) + ' · ' + D.formatBR(b.dueDate), href: '#/fixas' });
    }
    for (const card of state.cards) {
      if (card.archived) continue;
      const sum = cardSummary(state, card, today);
      for (const inv of sum.pending) {
        const days = D.diffDays(today, inv.dueDate);
        if (inv.status === 'vencida') out.push({ level: 'critical', kind: 'fatura', title: 'Fatura do ' + card.name + ' vencida', text: M.format(inv.remaining) + ' · venceu em ' + D.formatBR(inv.dueDate), href: '#/cartoes' });
        else if (days <= 5) out.push({ level: 'warning', kind: 'fatura', title: 'Fatura do ' + card.name + ' vence ' + D.relativeDays(today, inv.dueDate), text: M.format(inv.remaining) + ' · ' + D.formatBR(inv.dueDate), href: '#/cartoes' });
      }
      if (card.limit && sum.pctUsed >= state.settings.alertThreshold) {
        out.push({ level: sum.pctUsed >= 100 ? 'critical' : 'warning', kind: 'cartao', title: card.name + ': ' + M.formatPercent(sum.pctUsed) + ' do limite usado', text: 'Disponível ' + M.format(sum.available), href: '#/cartoes' });
      }
    }
    for (const t of state.transactions) {
      if (t.recurringId && t.date === today) out.push({ level: 'good', kind: 'credito', title: t.description + ' creditado automaticamente', text: M.format(t.amount) + ' hoje', href: '#/recorrentes' });
    }
    const order = { critical: 0, warning: 1, info: 2, good: 3 };
    return out.sort((a, b) => order[a.level] - order[b.level]);
  }

  // ---------- Filtros e busca ----------

  function matchesQuery(t, terms, m) {
    if (!terms.length) return true;
    const cat = m.cat.get(t.categoryId);
    const hay = U.fold([
      t.description, t.subcategory, t.notes, cat ? cat.name : '', t.tags.join(' '),
      t.checklist.map((i) => i.text).join(' '), V.money.format(t.amount), V.money.toPlain(t.amount),
    ].join(' \u0001 '));
    return terms.every((term) => hay.includes(term));
  }

  /**
   * f: { from, to, type, categoryId, method, accountId, cardId, min, max, q, tag, sort }
   */
  function filterTransactions(state, f) {
    const m = maps(state);
    const terms = U.fold(f.q || '').split(/\s+/).filter(Boolean);
    const tag = f.tag ? U.fold(f.tag) : '';
    const out = state.transactions.filter((t) => {
      if (f.from && t.date < f.from) return false;
      if (f.to && t.date > f.to) return false;
      if (f.type && t.type !== f.type) return false;
      if (f.categoryId && t.categoryId !== f.categoryId) return false;
      if (f.method && t.method !== f.method) return false;
      if (f.accountId && (t.method === 'credito' || t.accountId !== f.accountId)) return false;
      if (f.cardId && t.cardId !== f.cardId) return false;
      if (f.min != null && t.amount < f.min) return false;
      if (f.max != null && t.amount > f.max) return false;
      if (tag && !t.tags.some((x) => U.fold(x) === tag)) return false;
      if (f.hasNotes && !(t.notes || t.checklist.length)) return false;
      return matchesQuery(t, terms, m);
    });
    const sort = f.sort || 'date-desc';
    const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.createdAt < b.createdAt ? -1 : 1);
    if (sort === 'date-asc') out.sort(byDate);
    else if (sort === 'amount-desc') out.sort((a, b) => b.amount - a.amount);
    else if (sort === 'amount-asc') out.sort((a, b) => a.amount - b.amount);
    else out.sort((a, b) => byDate(b, a));
    return out;
  }

  function totalsOf(list) {
    let income = 0; let expense = 0;
    for (const t of list) { if (t.type === 'income') income += t.amount; else expense += t.amount; }
    return { income, expense, net: income - expense, count: list.length };
  }

  V.finance = {
    scheduleDate, ruleLabel, maps,
    accountEvents, balances, goalSaved, goalsTotal,
    monthTotals, spendingByCategory, categoryBreakdown, budgetStatus, monthProgress, levelFor,
    closingDate, invoiceRefFor, invoiceDates, cardTransactions, invoiceTotals, invoiceItems, invoice, cardSummary,
    installmentGroups,
    billDueDate, billActiveIn, billsForMonth,
    projectionEvents, forecast, dailyBalance, monthlySeries,
    alerts, filterTransactions, totalsOf,
  };
})(globalThis.Vitral = globalThis.Vitral || {});
