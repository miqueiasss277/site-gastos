'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const V = require('./load');
const { schema: S, csv: C, backup: B, legacy: L, sample: SM, finance: F, recurring: R, tx: T, money: M } = V;

const NOW = '2026-12-01T12:00:00.000Z';

test('normalize: dados corrompidos ou manipulados viram um estado válido', () => {
  const evil = JSON.parse('{"__proto__": {"polluted": true}, "transactions": [{"amount": "12", "date": "2026-02-30", "type": "x", "categoryId": "nao-existe", "description": "<img src=x onerror=alert(1)>", "method": "credito", "cardId": "fantasma", "tags": ["a", "A", "#b"], "checklist": [{"text": "item", "done": "sim"}]}, null, 5], "categories": "nada", "settings": {"alertThreshold": 999}}');
  const state = S.normalize(evil);
  assert.equal(({}).polluted, undefined);
  assert.equal(state.transactions.length, 1);
  const t = state.transactions[0];
  assert.equal(t.amount, 12);
  assert.equal(t.type, 'expense');
  assert.equal(t.categoryId, 'outros');
  assert.equal(t.method, 'debito'); // cartão inexistente
  assert.equal(t.cardId, null);
  assert.equal(t.description, '<img src=x onerror=alert(1)>'); // texto puro: a interface sempre escapa
  assert.deepEqual(t.tags, ['a', 'b']);
  assert.equal(t.checklist[0].done, false);
  assert.ok(state.categories.length > 10);
  assert.equal(state.settings.alertThreshold, 100);
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(t.date));
});

test('normalize preserva um estado válido (idempotente)', () => {
  const state = SM.build('2026-12-07');
  const again = S.normalize(JSON.parse(JSON.stringify(state)));
  assert.deepEqual(again.transactions, state.transactions);
  assert.deepEqual(again.recurring, state.recurring);
  assert.deepEqual(again.cards, state.cards);
});

test('dados de exemplo: motor lança 6 salários e saldos são inteiros', () => {
  const state = SM.build('2026-12-07');
  const salary = state.recurring.find((r) => r.name === 'Salário');
  assert.deepEqual(salary.history.map((h) => h.month), ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']);
  assert.equal(salary.history[5].date, '2026-12-07'); // 5º dia útil de dezembro
  assert.equal(R.run(state, '2026-12-07', NOW).length, 0);
  const bal = F.balances(state, '2026-12-07');
  assert.ok(Number.isSafeInteger(bal.total));
  for (const card of state.cards) {
    const s = F.cardSummary(state, card, '2026-12-07');
    assert.ok(Number.isSafeInteger(s.used) && s.used >= 0);
  }
  assert.ok(F.installmentGroups(state, '2026-12-07').length >= 3);
});

test('CSV: exporta e importa de volta sem perder valores, com proteção contra fórmulas', () => {
  const state = S.emptyState();
  T.create(state, { type: 'expense', amount: 123456, date: '2026-12-02', description: '=HYPERLINK("http://x")', categoryId: 'alimentacao', subcategory: 'Mercado', method: 'pix', accountId: 'conta-principal', tags: ['casa', 'mês'], notes: 'Linha 1\nLinha 2; com "aspas"', checklist: [{ text: 'Arroz', done: true, amount: 2890 }, { text: 'Nota fiscal', done: false }] }, 1, 'total', NOW);
  T.create(state, { type: 'income', amount: 500000, date: '2026-12-05', description: 'Salário', categoryId: 'salario', method: 'transferencia', accountId: 'conta-principal' }, 1, 'total', NOW);
  const csv = C.exportTransactions(state, state.transactions);
  assert.ok(csv.startsWith('﻿Data;Tipo;'));
  assert.ok(csv.includes('"\'=HYPERLINK(""http://x"")"'));
  const fresh = S.emptyState();
  const res = C.importTransactions(fresh, csv);
  assert.deepEqual(res.errors, []);
  assert.equal(res.transactions.length, 2);
  const [a, b] = res.transactions;
  assert.equal(a.description, '=HYPERLINK("http://x")');
  assert.equal(a.amount, 123456);
  assert.equal(a.date, '2026-12-02');
  assert.equal(a.categoryId, 'alimentacao');
  assert.equal(a.notes, 'Linha 1\nLinha 2; com "aspas"');
  assert.deepEqual(a.tags, ['casa', 'mês']);
  assert.deepEqual(a.checklist.map((i) => [i.text, i.done, i.amount]), [['Arroz', true, 2890], ['Nota fiscal', false, null]]);
  assert.equal(b.type, 'income');
  assert.equal(b.amount, 500000);
  assert.equal(C.importTransactions(state, csv).duplicates, 2);
});

test('CSV de extrato sem coluna "Tipo": sinal define entrada e saída', () => {
  const state = S.emptyState();
  const text = 'Data,Descrição,Valor\n05/12/2026,Salário,"4.850,00"\n06/12/2026,Mercado,"-235,90"\n07/12/26,Padaria,-12.5\n99/99/2026,Erro,1\n';
  const res = C.importTransactions(state, text);
  assert.equal(res.transactions.length, 3);
  assert.deepEqual(res.transactions.map((t) => [t.type, t.amount, t.date]), [['income', 485000, '2026-12-05'], ['expense', 23590, '2026-12-06'], ['expense', 1250, '2026-12-07']]);
  assert.equal(res.errors.length, 1);
  assert.equal(res.errors[0].line, 5);
});

test('backup JSON: exporta e restaura', () => {
  const state = SM.build('2026-12-07');
  const text = B.exportJSON(state);
  const back = B.parseBackup(text, '2026-12-07');
  assert.equal(back.kind, 'vitral');
  assert.equal(back.state.transactions.length, state.transactions.length);
  assert.throws(() => B.parseBackup('{oops', '2026-12-07'), /JSON válido/);
  assert.throws(() => B.parseBackup('[1,2]', '2026-12-07'), /não reconhecido/);
});

test('migração do site anterior (minhas-despesas-v1)', () => {
  const old = {
    v: 3, budget: 350000,
    items: [
      { id: 'a', d: '2026-11-05', desc: 'Aluguel', amt: 145000, cat: 'casa', pay: 'Pix', fix: true },
      { id: 'b', d: '2026-12-05', desc: 'Aluguel', amt: 145000, cat: 'casa', pay: 'Pix', fix: true },
      { id: 'c', d: '2026-11-20', desc: 'Mercado', amt: 32050, cat: 'merc', pay: 'Crédito', fix: false },
      { id: 'd', d: '2026-12-01', desc: 'Exemplo', amt: 1000, cat: 'out', pay: 'Pix', ex: true },
      { id: 'e', d: 'quebrado', desc: 'Inválido', amt: 10, cat: 'out' },
    ],
    incomes: [{ id: 'i', d: '2026-12-05', desc: 'Salário', type: 'sal', amt: 300000, fix: true }],
    goals: [{ id: 'g', name: 'Viagem', target: 500000, color: '#3b82f6', date: '', moves: [{ id: 'm', d: '2026-11-10', amt: 20000 }] }],
  };
  assert.deepEqual(L.summary(old), { expenses: 3, incomes: 1, goals: 1, total: 5 });
  const state = L.convert(old, '2026-12-07');
  assert.equal(state.transactions.length, 4);
  const market = state.transactions.find((t) => t.description === 'Mercado');
  assert.equal(market.categoryId, 'alimentacao');
  assert.equal(market.subcategory, 'Mercado');
  assert.equal(market.method, 'credito');
  assert.equal(state.cards.length, 1);
  assert.equal(state.bills.length, 1);
  assert.deepEqual(Object.keys(state.bills[0].payments).sort(), ['2026-11', '2026-12']);
  assert.equal(state.goals[0].contributions[0].amount, 20000);
  assert.equal(state.settings.totalBudget, 350000);
  const viaBackup = B.parseBackup(JSON.stringify(old), '2026-12-07');
  assert.equal(viaBackup.kind, 'legado');
});
