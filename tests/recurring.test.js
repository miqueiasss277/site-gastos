'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const V = require('./load');
const { recurring: R, schema: S, finance: F, money: M } = V;

const NOW = '2026-12-01T12:00:00.000Z';
const salary = (over) => Object.assign({
  name: 'Salário', amount: 485000, accountId: 'conta-principal', categoryId: 'salario', method: 'transferencia',
  rule: { type: 'fixed', day: 5, n: 5, adjust: 'none' }, startMonth: '2026-12',
}, over || {});
const incomes = (state) => state.transactions.filter((t) => t.recurringId);

test('dia já passou e sem retroativo: primeiro crédito no mês seguinte', () => {
  const state = S.emptyState();
  const r = R.create(state, salary(), '2026-12-07', false, NOW);
  assert.equal(r.startMonth, '2027-01');
  assert.equal(R.run(state, '2026-12-07', NOW).length, 0);
  assert.deepEqual(R.nextCredit(r, '2026-12-07'), { month: '2027-01', date: '2027-01-05' });
});

test('aplicar retroativo: credita o mês atual imediatamente e não duplica', () => {
  const state = S.emptyState();
  const r = R.create(state, salary(), '2026-12-07', true, NOW);
  const created = R.run(state, '2026-12-07', NOW);
  assert.equal(created.length, 1);
  const tx = created[0].tx;
  assert.equal(tx.date, '2026-12-05');
  assert.equal(tx.amount, 485000);
  assert.equal(tx.type, 'income');
  assert.equal(tx.recurringId, r.id);
  assert.equal(r.history.length, 1);
  assert.equal(R.run(state, '2026-12-07', NOW).length, 0);
  assert.equal(R.run(state, '2026-12-31', NOW).length, 0);
});

test('dia ainda não chegou: credita exatamente no dia', () => {
  const state = S.emptyState();
  const r = R.create(state, salary(), '2026-12-03', false, NOW);
  assert.equal(r.startMonth, '2026-12');
  assert.equal(R.run(state, '2026-12-04', NOW).length, 0);
  assert.equal(R.run(state, '2026-12-05', NOW).length, 1);
});

test('app fechado por meses: lança cada mês que faltou na data certa', () => {
  const state = S.emptyState();
  R.create(state, salary(), '2026-12-07', true, NOW);
  R.run(state, '2026-12-07', NOW);
  const created = R.run(state, '2027-03-10', NOW);
  assert.deepEqual(created.map((c) => c.tx.date), ['2027-01-05', '2027-02-05', '2027-03-05']);
  assert.equal(incomes(state).length, 4);
  assert.equal(M.sum(incomes(state), (t) => t.amount), 4 * 485000);
});

test('pausar e retomar: meses pausados não são lançados', () => {
  const state = S.emptyState();
  const r = R.create(state, salary(), '2026-12-07', true, NOW);
  R.run(state, '2027-01-10', NOW); // dez e jan
  R.pause(r, '2027-01-10');
  assert.equal(R.run(state, '2027-03-20', NOW).length, 0);
  R.resume(r, '2027-03-20', false);
  assert.equal(r.startMonth, '2027-04');
  assert.equal(R.run(state, '2027-03-20', NOW).length, 0);
  assert.equal(R.run(state, '2027-04-05', NOW).length, 1);
  assert.deepEqual(r.history.map((h) => h.month), ['2026-12', '2027-01', '2027-04']);
});

test('retomar com retroativo credita o mês atual', () => {
  const state = S.emptyState();
  const r = R.create(state, salary(), '2026-12-07', false, NOW);
  R.pause(r, '2026-12-07');
  R.resume(r, '2027-02-20', true);
  const created = R.run(state, '2027-02-20', NOW);
  assert.deepEqual(created.map((c) => c.tx.date), ['2027-02-05']);
});

test('editar o valor vale para os próximos créditos e mantém o histórico', () => {
  const state = S.emptyState();
  const r = R.create(state, salary(), '2026-12-07', true, NOW);
  R.run(state, '2026-12-07', NOW);
  R.update(r, { amount: 512345 }, '2026-12-07', false, NOW);
  R.run(state, '2027-01-06', NOW);
  assert.deepEqual(r.history.map((h) => h.amount), [485000, 512345]);
});

test('alterar o dia de crédito com e sem retroativo', () => {
  const state = S.emptyState();
  const r = R.create(state, salary({ rule: { type: 'fixed', day: 20, n: 5, adjust: 'none' } }), '2026-12-07', false, NOW);
  assert.equal(r.startMonth, '2026-12');
  // muda para dia 1 (já passou) sem retroativo: dezembro fica de fora
  R.update(r, { rule: { type: 'fixed', day: 1, n: 5, adjust: 'none' } }, '2026-12-07', false, NOW);
  assert.equal(r.startMonth, '2027-01');
  assert.equal(R.run(state, '2026-12-07', NOW).length, 0);
  // com retroativo: dezembro entra agora
  R.update(r, { rule: { type: 'fixed', day: 1, n: 5, adjust: 'none' }, startMonth: '2026-12' }, '2026-12-07', true, NOW);
  assert.deepEqual(R.run(state, '2026-12-07', NOW).map((c) => c.tx.date), ['2026-12-01']);
});

test('regras de dia útil', () => {
  assert.equal(F.scheduleDate({ type: 'business', n: 5 }, '2026-12'), '2026-12-07');
  assert.equal(F.scheduleDate({ type: 'lastBusiness' }, '2026-10'), '2026-10-30');
  assert.equal(F.scheduleDate({ type: 'fixed', day: 31, adjust: 'none' }, '2027-02'), '2027-02-28');
  assert.equal(F.scheduleDate({ type: 'fixed', day: 15, adjust: 'after' }, '2026-11'), '2026-11-16');
  assert.equal(F.scheduleDate({ type: 'fixed', day: 15, adjust: 'before' }, '2026-11'), '2026-11-13');
  assert.equal(F.ruleLabel({ type: 'business', n: 5 }), '5º dia útil');
});

test('crédito antecipado pelo dia 1 vindo do mês seguinte (antecipar fim de semana)', () => {
  const state = S.emptyState();
  // 01/05/2027 é sábado e feriado: com "antecipa", o crédito de maio cai em 30/04
  R.create(state, salary({ rule: { type: 'fixed', day: 1, n: 5, adjust: 'before' }, startMonth: '2027-05' }), '2027-04-01', false, NOW);
  const created = R.run(state, '2027-04-30', NOW);
  assert.deepEqual(created.map((c) => [c.tx.recurringMonth, c.tx.date]), [['2027-05', '2027-04-30']]);
});

test('lançamento excluído não é recriado sozinho, mas pode ser relançado', () => {
  const state = S.emptyState();
  const r = R.create(state, salary(), '2026-12-07', true, NOW);
  const [{ tx }] = R.run(state, '2026-12-07', NOW);
  state.transactions = state.transactions.filter((t) => t.id !== tx.id);
  assert.equal(R.run(state, '2026-12-08', NOW).length, 0);
  const again = R.relaunch(state, r, '2026-12', NOW);
  assert.equal(again.date, '2026-12-05');
  assert.equal(incomes(state).length, 1);
  assert.equal(R.relaunch(state, r, '2026-12', NOW), null);
});

test('creditar agora antes do dia evita crédito em dobro', () => {
  const state = S.emptyState();
  const r = R.create(state, salary(), '2026-12-02', false, NOW);
  const tx = R.creditNow(state, r, '2026-12-02', NOW);
  assert.equal(tx.date, '2026-12-02');
  assert.equal(R.run(state, '2026-12-05', NOW).length, 0);
  assert.equal(R.creditNow(state, r, '2026-12-06', NOW), null);
});

test('mês final é respeitado', () => {
  const state = S.emptyState();
  R.create(state, salary({ startMonth: '2026-10', endMonth: '2026-11' }), '2026-12-07', true, NOW);
  assert.deepEqual(R.run(state, '2026-12-07', NOW).map((c) => c.tx.recurringMonth), ['2026-10', '2026-11']);
});

test('12 créditos de R$ 1.234,56 somam exatamente R$ 14.814,72', () => {
  const state = S.emptyState();
  R.create(state, salary({ amount: M.parse('1.234,56'), startMonth: '2026-01' }), '2026-12-07', true, NOW);
  R.run(state, '2026-12-31', NOW);
  const total = M.sum(incomes(state), (t) => t.amount);
  assert.equal(total, 1481472);
  assert.equal(M.format(total), 'R$ 14.814,72');
});

test('saldo da conta recebe os créditos automáticos', () => {
  const state = S.emptyState();
  state.accounts[0].initialBalance = 100000;
  R.create(state, salary(), '2026-12-07', true, NOW);
  R.run(state, '2026-12-07', NOW);
  assert.equal(F.balances(state, '2026-12-07').total, 585000);
  assert.equal(F.balances(state, '2026-12-04').total, 100000);
});

test('conta fixa com débito automático é lançada no vencimento uma única vez', () => {
  const state = S.emptyState();
  state.bills.push({
    id: 'b1', name: 'Internet', amount: 9990, dueDay: 10, adjust: 'none', categoryId: 'moradia', subcategory: 'Internet',
    method: 'debito', accountId: 'conta-principal', cardId: null, active: true, autoPay: true, startMonth: '2026-12',
    endMonth: null, notes: '', payments: {}, createdAt: NOW,
  });
  assert.equal(R.run(state, '2026-12-09', NOW).length, 0);
  const created = R.run(state, '2026-12-10', NOW);
  assert.equal(created.length, 1);
  assert.equal(created[0].tx.billMonth, '2026-12');
  assert.equal(R.run(state, '2026-12-11', NOW).length, 0);
  assert.equal(F.billsForMonth(state, '2026-12', '2026-12-11')[0].status, 'paga');
});

test('prévia do formulário mostra retroativos e próximos créditos', () => {
  const p = R.preview({ type: 'fixed', day: 5, adjust: 'none' }, '2026-10', '2026-12-07', true, { count: 2 });
  assert.deepEqual(p.retro.map((x) => x.date), ['2026-10-05', '2026-11-05', '2026-12-05']);
  assert.deepEqual(p.upcoming.map((x) => x.date), ['2027-01-05', '2027-02-05']);
  const q = R.preview({ type: 'fixed', day: 5, adjust: 'none' }, '2026-10', '2026-12-07', false, { count: 1 });
  assert.equal(q.retro.length, 0);
  assert.equal(q.start, '2027-01');
});
