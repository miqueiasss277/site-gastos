/*
 * Dados de exemplo para explorar o app. Os salários dos meses anteriores não
 * são criados aqui: a entrada fixa começa 6 meses atrás e o próprio motor de
 * recorrência lança os créditos, como aconteceria no uso real.
 */
(function (V) {
  'use strict';

  const D = V.dates;
  const S = V.schema;
  const T = V.tx;
  const R = V.recurring;

  function build(today) {
    const state = S.emptyState();
    const now = new Date().toISOString();
    const cur = D.monthOf(today);
    const start = D.addMonthsToKey(cur, -5);
    state.meta.sample = true;
    state.meta.onboarded = true;

    state.accounts = [
      { id: 'conta-principal', name: 'Conta corrente', type: 'corrente', initialBalance: 185000, color: S.PALETTE[0], archived: false },
      { id: 'conta-poupanca', name: 'Poupança', type: 'poupanca', initialBalance: 320000, color: S.PALETTE[2], archived: false },
      { id: 'carteira', name: 'Carteira', type: 'carteira', initialBalance: 12000, color: S.PALETTE[3], archived: false },
    ];
    state.cards = [
      { id: 'cartao-principal', name: 'Cartão Platinum', brand: 'Mastercard', last4: '4821', limit: 800000, closingDay: 3, dueDay: 10, color: S.CARD_COLORS[1], accountId: 'conta-principal', archived: false, payments: {} },
      { id: 'cartao-reserva', name: 'Cartão Essencial', brand: 'Visa', last4: '1937', limit: 250000, closingDay: 22, dueDay: 1, color: S.CARD_COLORS[3], accountId: 'conta-principal', archived: false, payments: {} },
    ];

    const budgets = { moradia: 210000, alimentacao: 140000, transporte: 60000, lazer: 45000, saude: 40000, compras: 50000, contas: 30000, educacao: 35000 };
    for (const c of state.categories) if (budgets[c.id]) c.budget = budgets[c.id];
    state.settings.totalBudget = 650000;

    // Entradas fixas: o motor lança os meses anteriores sozinho.
    R.create(state, { name: 'Salário', amount: 685000, accountId: 'conta-principal', categoryId: 'salario', subcategory: 'Salário', method: 'transferencia', rule: { type: 'business', n: 5, day: 5, adjust: 'none' }, startMonth: start }, today, true, now);
    R.create(state, { name: 'Bolsa de pesquisa', amount: 70000, accountId: 'conta-principal', categoryId: 'bolsa', subcategory: 'Bolsa de estudos', method: 'pix', rule: { type: 'fixed', day: 10, n: 5, adjust: 'after' }, startMonth: start }, today, true, now);

    // Contas fixas
    const bill = (name, amount, dueDay, categoryId, subcategory, method, extra) => Object.assign({
      id: 'conta-' + name.toLowerCase().replace(/[^a-z]+/g, '-'), name, amount, dueDay, adjust: 'none', categoryId, subcategory, method,
      accountId: 'conta-principal', cardId: null, active: true, autoPay: false, startMonth: start, endMonth: null, notes: '', payments: {}, createdAt: now,
    }, extra || {});
    state.bills = [
      bill('Aluguel', 145000, 5, 'moradia', 'Aluguel', 'pix', { autoPay: true }),
      bill('Condomínio', 38000, 10, 'moradia', 'Condomínio', 'boleto'),
      bill('Internet', 9990, 15, 'moradia', 'Internet', 'debito', { autoPay: true }),
      bill('Energia', 18700, 20, 'moradia', 'Energia', 'boleto'),
      bill('Plano de celular', 5490, 8, 'contas', 'Celular', 'credito', { cardId: 'cartao-principal', autoPay: true }),
      bill('Streaming', 3990, 12, 'lazer', 'Streaming', 'credito', { cardId: 'cartao-principal', autoPay: true }),
    ];
    R.run(state, today, now);

    // Pagamentos das contas não automáticas nos meses anteriores (energia varia).
    for (const b of state.bills) {
      if (b.autoPay) continue;
      for (const mk of D.monthRange(start, cur)) {
        const due = V.finance.billDueDate(b, mk);
        if (due >= today) continue;
        const k = +mk.slice(5, 7);
        const amount = b.name === 'Energia' ? 15800 + ((k * 2711) % 6400) : b.amount;
        R.payBill(state, b, mk, { amount, date: D.addDays(due, -1) < D.monthStart(mk) ? due : D.addDays(due, -1) }, now);
      }
    }

    // Gastos variáveis: um conjunto por mês, com valores que variam.
    const pattern = [
      ['Supermercado', 'alimentacao', 'Mercado', 'debito', 3, 42000, ['mercado']],
      ['Padaria', 'alimentacao', 'Padaria', 'pix', 4, 2350],
      ['Combustível', 'transporte', 'Combustível', 'credito', 6, 21000],
      ['Farmácia', 'saude', 'Farmácia', 'debito', 7, 6890],
      ['Restaurante japonês', 'alimentacao', 'Restaurante', 'credito', 9, 13800, ['lazer']],
      ['App de transporte', 'transporte', 'App de transporte', 'pix', 11, 3270],
      ['Feira', 'alimentacao', 'Feira', 'dinheiro', 13, 5400],
      ['Cinema', 'lazer', 'Cinema e shows', 'credito', 14, 7600],
      ['Delivery', 'alimentacao', 'Delivery', 'credito', 16, 6450],
      ['Academia', 'saude', 'Academia', 'debito', 17, 11990],
      ['Supermercado', 'alimentacao', 'Mercado', 'credito', 19, 31500, ['mercado']],
      ['Livro técnico', 'educacao', 'Livros', 'credito', 21, 8900],
      ['Corte de cabelo', 'cuidados', 'Cabelo', 'pix', 23, 5000],
      ['Presente de aniversário', 'compras', 'Presentes', 'credito', 25, 15000],
      ['Ração do gato', 'pets', 'Ração', 'pix', 26, 13900],
      ['Aporte mensal', 'investimentos', 'Tesouro Direto', 'transferencia', 6, 50000],
    ];
    for (const mk of D.monthRange(start, cur)) {
      const k = +mk.slice(5, 7);
      pattern.forEach(([description, categoryId, subcategory, method, day, base, tags], idx) => {
        const date = D.clampDay(mk, day);
        if (date > today) return;
        const factor = 0.82 + (((k * 37 + idx * 53) % 41) / 100);
        const amount = idx === 15 || idx === 9 ? base : Math.round(base * factor);
        T.create(state, {
          type: 'expense', amount, date, description, categoryId, subcategory, method,
          accountId: method === 'dinheiro' ? 'carteira' : 'conta-principal',
          cardId: method === 'credito' ? (idx % 3 === 0 ? 'cartao-reserva' : 'cartao-principal') : null,
          tags: tags || [],
        }, 1, 'total', now);
      });
    }

    // Lançamento com anotações e lista de itens detalhada
    const lastMarket = state.transactions.filter((t) => t.description === 'Supermercado').sort((a, b) => (a.date < b.date ? 1 : -1))[0];
    if (lastMarket) {
      lastMarket.notes = 'Compra do mês. Conferir no extrato se o desconto do cartão fidelidade foi aplicado.';
      lastMarket.checklist = [
        { id: 'i1', text: 'Arroz 5 kg', done: true, amount: 2890 },
        { id: 'i2', text: 'Feijão 1 kg (x3)', done: true, amount: 2370 },
        { id: 'i3', text: 'Café 500 g', done: true, amount: 1890 },
        { id: 'i4', text: 'Produtos de limpeza', done: false, amount: 6240 },
        { id: 'i5', text: 'Conferir nota fiscal', done: false, amount: null },
      ];
    }

    // Compras parceladas
    T.create(state, { type: 'expense', amount: 389900, date: D.clampDay(D.addMonthsToKey(cur, -3), 14), description: 'Notebook', categoryId: 'compras', subcategory: 'Eletrônicos', method: 'credito', cardId: 'cartao-principal', accountId: 'conta-principal', tags: ['trabalho'], notes: 'Garantia estendida até 2028. Nota fiscal salva no e-mail.' }, 10, 'total', now);
    T.create(state, { type: 'expense', amount: 59700, date: D.clampDay(D.addMonthsToKey(cur, -1), 18), description: 'Curso de inglês', categoryId: 'educacao', subcategory: 'Cursos', method: 'boleto', accountId: 'conta-principal', tags: [] }, 6, 'total', now);
    T.create(state, { type: 'expense', amount: 128000, date: D.clampDay(cur, 2), description: 'Passagens de férias', categoryId: 'lazer', subcategory: 'Viagens', method: 'credito', cardId: 'cartao-reserva', accountId: 'conta-principal', tags: ['viagem'] }, 4, 'total', now);

    // Receita avulsa
    T.create(state, { type: 'income', amount: 120000, date: D.clampDay(D.addMonthsToKey(cur, -2), 22), description: 'Projeto freelance', categoryId: 'prolabore', subcategory: 'Freelance', method: 'pix', accountId: 'conta-principal' }, 1, 'total', now);

    // Faturas anteriores pagas no vencimento
    for (const card of state.cards) {
      const totals = V.finance.invoiceTotals(state, card);
      for (const [ref, total] of totals) {
        const inv = V.finance.invoiceDates(card, ref);
        if (inv.dueDate < today) card.payments[ref] = { amount: total, date: inv.dueDate, accountId: card.accountId, at: now };
      }
    }

    // Caixinhas
    const contrib = (months, amount, accountId) => months.map((back, i) => ({ id: 'c' + i + back, date: D.clampDay(D.addMonthsToKey(cur, -back), 7) > today ? today : D.clampDay(D.addMonthsToKey(cur, -back), 7), amount, accountId: accountId || 'conta-principal', note: '' }));
    state.goals = [
      { id: 'meta-reserva', name: 'Reserva de emergência', icon: 'shield', color: S.PALETTE[2], target: 2400000, deadline: null, accountId: 'conta-principal', contributions: contrib([5, 4, 3, 2, 1, 0], 60000), archived: false, createdAt: now },
      { id: 'meta-viagem', name: 'Viagem para o Nordeste', icon: 'plane', color: S.PALETTE[0], target: 600000, deadline: D.clampDay(D.addMonthsToKey(cur, 7), 15), accountId: 'conta-principal', contributions: contrib([3, 2, 1], 45000), archived: false, createdAt: now },
      { id: 'meta-bike', name: 'Bicicleta nova', icon: 'target', color: S.PALETTE[6], target: 250000, deadline: D.clampDay(D.addMonthsToKey(cur, 4), 1), accountId: 'conta-principal', contributions: contrib([2, 1], 35000), archived: false, createdAt: now },
    ];

    return S.normalize(state);
  }

  V.sample = { build };
})(globalThis.Vitral = globalThis.Vitral || {});
