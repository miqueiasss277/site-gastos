'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const V = require('./load');
const { finance: F, schema: S, tx: T, money: M, recurring: R } = V;

const NOW = '2026-12-01T12:00:00.000Z';

function baseState() {
  const state = S.emptyState();
  state.accounts[0].initialBalance = 100000; // R$ 1.000,00
  state.cards.push({ id: 'c1', name: 'Cartão', brand: 'Visa', last4: '', limit: 500000, closingDay: 3, dueDay: 10, color: '#1e293b', accountId: 'conta-principal', archived: false, payments: {} });
  return state;
}
const add = (state, data, n, mode) => T.create(state, Object.assign({ type: 'expense', categoryId: 'alimentacao', method: 'pix', accountId: 'conta-principal', description: 'Teste' }, data), n || 1, mode || 'total', NOW);

test('fatura: compra no dia do fechamento vai para a próxima', () => {
  const card = { closingDay: 3, dueDay: 10 };
  assert.equal(F.invoiceRefFor(card, '2026-12-02'), '2026-12');
  assert.equal(F.invoiceRefFor(card, '2026-12-03'), '2027-01');
  assert.equal(F.invoiceRefFor(card, '2026-12-25'), '2027-01');
  assert.deepEqual(F.invoiceDates(card, '2027-01'), { ref: '2027-01', dueMonth: '2027-01', closingDate: '2027-01-03', dueDate: '2027-01-10', periodStart: '2026-12-03', periodEnd: '2027-01-02' });
  const late = { closingDay: 22, dueDay: 1 };
  assert.equal(F.invoiceDates(late, '2026-12').dueDate, '2027-01-01');
  assert.equal(F.invoiceDates(late, '2026-12').dueMonth, '2027-01'); // nome da fatura = mês do vencimento
  const end = { closingDay: 31, dueDay: 8 };
  assert.equal(F.invoiceDates(end, '2027-02').closingDate, '2027-02-28');
});

test('cartão: limite disponível considera parcelas futuras e pagamentos', () => {
  const state = baseState();
  const card = state.cards[0];
  add(state, { amount: 30000, date: '2026-12-05', method: 'credito', cardId: 'c1' });
  add(state, { amount: 100000, date: '2026-11-20', method: 'credito', cardId: 'c1' }, 10);
  let s = F.cardSummary(state, card, '2026-12-07');
  assert.equal(s.used, 130000);
  assert.equal(s.available, 370000);
  assert.equal(s.current.ref, '2027-01');
  assert.equal(s.current.total, 30000 + 10000); // compra à vista + 2ª parcela (20/12)
  assert.equal(s.pending.length, 1); // fatura de dezembro fechada (1ª parcela)
  assert.equal(s.pending[0].status, 'fechada');
  assert.equal(s.pending[0].total, 10000);
  card.payments['2026-12'] = { amount: 10000, date: '2026-12-08', accountId: 'conta-principal', at: NOW };
  s = F.cardSummary(state, card, '2026-12-08');
  assert.equal(s.used, 120000);
  assert.equal(s.pending.length, 0);
  assert.equal(F.invoice(state, card, '2026-12', '2026-12-11').status, 'paga');
});

test('saldo: crédito só sai da conta quando a fatura é paga; caixinha reserva dinheiro', () => {
  const state = baseState();
  add(state, { type: 'income', categoryId: 'salario', method: 'pix', amount: 50000, date: '2026-12-02' });
  add(state, { amount: 20000, date: '2026-12-03', method: 'debito' });
  add(state, { amount: 30000, date: '2026-12-01', method: 'credito', cardId: 'c1' });
  assert.equal(F.balances(state, '2026-12-07').total, 130000);
  state.cards[0].payments['2026-12'] = { amount: 30000, date: '2026-12-10', accountId: 'conta-principal', at: NOW };
  assert.equal(F.balances(state, '2026-12-10').total, 100000);
  state.goals.push({ id: 'g', name: 'Reserva', icon: 'piggy', color: '#00b894', target: 100000, deadline: null, accountId: 'conta-principal', contributions: [{ id: 'k', date: '2026-12-10', amount: 25000, accountId: 'conta-principal', note: '' }], archived: false, createdAt: NOW });
  assert.equal(F.balances(state, '2026-12-10').total, 75000);
  assert.equal(F.goalsTotal(state), 25000);
});

test('parcelamento 3x de R$ 100,00 e progresso "x de N"', () => {
  const state = baseState();
  const list = add(state, { amount: 10000, date: '2026-10-15', method: 'boleto', description: 'Curso' }, 3);
  assert.deepEqual(list.map((t) => t.amount), [3334, 3333, 3333]);
  assert.deepEqual(list.map((t) => t.date), ['2026-10-15', '2026-11-15', '2026-12-15']);
  const [g] = F.installmentGroups(state, '2026-12-07');
  assert.equal(g.paidCount, 2);
  assert.equal(g.count, 3);
  assert.equal(g.remaining, 3333);
  assert.equal(g.next.date, '2026-12-15');
  assert.equal(g.totalAmount, 10000);
  const each = add(state, { amount: 4990, date: '2026-12-01', description: 'Assinatura' }, 12, 'each');
  assert.equal(M.sum(each, (t) => t.amount), 59880);
  assert.equal(each[0].installment.totalAmount, 59880);
});

test('editar e excluir parcelas', () => {
  const state = baseState();
  const list = add(state, { amount: 90000, date: '2026-12-01', description: 'Geladeira' }, 3);
  T.update(state, list[0].id, { description: 'Geladeira nova', categoryId: 'compras' }, { applyToGroup: true }, NOW);
  assert.ok(state.transactions.every((t) => t.description === 'Geladeira nova' && t.categoryId === 'compras'));
  T.remove(state, list[1].id);
  assert.equal(state.transactions.length, 2);
  assert.equal(state.transactions[0].installment.totalAmount, 60000);
  T.remove(state, list[0].id, { group: true });
  assert.equal(state.transactions.length, 0);
});

test('totais do mês separam realizado e agendado', () => {
  const state = baseState();
  add(state, { type: 'income', categoryId: 'salario', amount: 500000, date: '2026-12-05' });
  add(state, { amount: 120000, date: '2026-12-06' });
  add(state, { amount: 30000, date: '2026-12-20' });
  const t = F.monthTotals(state, '2026-12', '2026-12-07');
  assert.equal(t.income, 500000);
  assert.equal(t.expense, 120000);
  assert.equal(t.expenseScheduled, 30000);
  assert.equal(t.net, 380000);
  assert.equal(Math.round(t.savingsRate), 76);
});

test('orçamentos: níveis de alerta pelo limite definido', () => {
  const state = baseState();
  state.categories.find((c) => c.id === 'alimentacao').budget = 100000;
  state.categories.find((c) => c.id === 'lazer').budget = 50000;
  state.settings.alertThreshold = 80;
  add(state, { amount: 85000, date: '2026-12-02' });
  add(state, { amount: 60000, date: '2026-12-02', categoryId: 'lazer' });
  const b = F.budgetStatus(state, '2026-12', '2026-12-07');
  const byId = Object.fromEntries(b.rows.map((r) => [r.category.id, r]));
  assert.equal(byId.alimentacao.level, 'warning');
  assert.equal(byId.lazer.level, 'critical');
  assert.equal(byId.lazer.remaining, -10000);
  const alerts = F.alerts(state, '2026-12-07').filter((a) => a.kind === 'orcamento');
  assert.equal(alerts.length, 2);
  assert.equal(alerts[0].level, 'critical');
});

test('previsão de fechamento soma créditos, contas e faturas previstos', () => {
  const state = baseState();
  R.create(state, { name: 'Salário', amount: 400000, accountId: 'conta-principal', categoryId: 'salario', method: 'transferencia', rule: { type: 'fixed', day: 20, n: 5, adjust: 'none' }, startMonth: '2026-12' }, '2026-12-07', false, NOW);
  state.bills.push({ id: 'b1', name: 'Aluguel', amount: 150000, dueDay: 15, adjust: 'none', categoryId: 'moradia', subcategory: '', method: 'pix', accountId: 'conta-principal', cardId: null, active: true, autoPay: false, startMonth: '2026-12', endMonth: null, notes: '', payments: {}, createdAt: NOW });
  add(state, { amount: 20000, date: '2026-11-28', method: 'credito', cardId: 'c1' }); // fatura de dez, vence 10/12
  add(state, { amount: 5000, date: '2026-12-28' }); // agendada (pix)
  const f = F.forecast(state, '2026-12', '2026-12-07');
  assert.equal(f.start, 100000);
  assert.equal(f.inflow, 400000);
  assert.equal(f.outflow, -(150000 + 20000 + 5000));
  assert.equal(f.end, 325000);
  const series = F.dailyBalance(state, '2026-12', '2026-12-07');
  assert.equal(series.length, 31);
  assert.equal(series[6].projected, false);
  assert.equal(series[7].projected, true);
  assert.equal(series[30].value, f.end);
});

test('conta fixa vencida entra na previsão e vira alerta', () => {
  const state = baseState();
  state.bills.push({ id: 'b1', name: 'Energia', amount: 18000, dueDay: 5, adjust: 'none', categoryId: 'moradia', subcategory: '', method: 'boleto', accountId: 'conta-principal', cardId: null, active: true, autoPay: false, startMonth: '2026-12', endMonth: null, notes: '', payments: {}, createdAt: NOW });
  const f = F.forecast(state, '2026-12', '2026-12-07');
  assert.equal(f.end, 82000);
  assert.equal(f.events[0].overdue, true);
  const a = F.alerts(state, '2026-12-07').find((x) => x.kind === 'conta');
  assert.equal(a.level, 'critical');
  const tx = R.payBill(state, state.bills[0], '2026-12', { date: '2026-12-07', amount: 18350 }, NOW);
  assert.equal(tx.amount, 18350);
  assert.equal(F.billsForMonth(state, '2026-12', '2026-12-07')[0].status, 'paga');
  assert.equal(F.forecast(state, '2026-12', '2026-12-07').end, 100000 - 18350);
});

test('busca encontra texto em anotações e itens da lista, sem acentos', () => {
  const state = baseState();
  const [tx] = add(state, { amount: 15000, date: '2026-12-02', description: 'Supermercado', tags: ['casa'] });
  tx.notes = 'Pagamento em 2 vezes no caixa';
  tx.checklist = [{ id: 'a', text: 'Feijão carioca', done: false, amount: 890 }];
  add(state, { amount: 3000, date: '2026-12-03', description: 'Padaria' });
  assert.equal(F.filterTransactions(state, { q: 'feijao' }).length, 1);
  assert.equal(F.filterTransactions(state, { q: 'CAIXA' }).length, 1);
  assert.equal(F.filterTransactions(state, { q: 'super feij' }).length, 1);
  assert.equal(F.filterTransactions(state, { tag: 'casa' }).length, 1);
  assert.equal(F.filterTransactions(state, { min: 5000 }).length, 1);
  assert.equal(F.filterTransactions(state, { from: '2026-12-03', to: '2026-12-31' }).length, 1);
  assert.equal(F.filterTransactions(state, { q: '150,00' }).length, 1);
  assert.equal(F.filterTransactions(state, { hasNotes: true }).length, 1);
});

test('série mensal de entradas e saídas', () => {
  const state = baseState();
  add(state, { type: 'income', categoryId: 'salario', amount: 300000, date: '2026-11-05' });
  add(state, { amount: 100000, date: '2026-11-10' });
  add(state, { amount: 50000, date: '2026-12-02' });
  add(state, { amount: 70000, date: '2026-12-30' }); // futuro: fora
  const s = F.monthlySeries(state, '2026-12', 3, '2026-12-07');
  assert.deepEqual(s.map((x) => [x.month, x.income, x.expense]), [['2026-10', 0, 0], ['2026-11', 300000, 100000], ['2026-12', 0, 50000]]);
});
