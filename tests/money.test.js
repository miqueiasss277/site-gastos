'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { money: M } = require('./load');

test('parse: formatos brasileiros e internacionais', () => {
  const cases = {
    '1.234,56': 123456, '1234,56': 123456, 'R$ 1.234,56': 123456, 'R$ 1.234,56': 123456,
    '1,234.56': 123456, '1234.5': 123450, '12.5': 1250, '1.234': 123400, '12.345.678,90': 1234567890,
    '0,1': 10, '0,05': 5, ',5': 50, '10': 1000, '-10,00': -1000, '(10,00)': -1000, '+3,50': 350,
    '0.005': 1, '10,999': 1100, '10,994': 1099, '1,234,567': 123456700,
  };
  for (const [input, expected] of Object.entries(cases)) assert.equal(M.parse(input), expected, input);
});

test('parse: entradas inválidas devolvem null', () => {
  for (const input of ['', '   ', 'abc', '1.2.3', '1,2,3', '12a', '--5', '1.234.5,00,1', null, undefined, '9999999999999999']) {
    assert.equal(M.parse(input), null, String(input));
  }
});

test('fromReais: números em reais sem erro de ponto flutuante', () => {
  assert.equal(M.parse(12.5), 1250);
  assert.equal(M.fromReais(1.005), 101);
  assert.equal(M.fromReais(0.1 + 0.2), 30);
  assert.equal(M.fromReais(19.99), 1999);
  assert.equal(M.fromReais(NaN), null);
});

test('format: Real brasileiro exato', () => {
  assert.equal(M.format(123456), 'R$ 1.234,56');
  assert.equal(M.format(0), 'R$ 0,00');
  assert.equal(M.format(5), 'R$ 0,05');
  assert.equal(M.format(-5), '−R$ 0,05');
  assert.equal(M.format(100000000), 'R$ 1.000.000,00');
  assert.equal(M.format(1250, { sign: true }), '+R$ 12,50');
  assert.equal(M.format(1250, { symbol: false }), '12,50');
  assert.equal(M.toPlain(-123456), '-1234,56');
  assert.equal(M.toInput(123456), '1.234,56');
});

test('formatCompact para eixos', () => {
  assert.equal(M.formatCompact(95000), 'R$ 950');
  assert.equal(M.formatCompact(120000), 'R$ 1,2 mil');
  assert.equal(M.formatCompact(1500000), 'R$ 15 mil');
  assert.equal(M.formatCompact(340000000), 'R$ 3,4 mi');
});

test('split: parcelas somam exatamente o total', () => {
  assert.deepEqual(M.split(10000, 3), [3334, 3333, 3333]);
  assert.deepEqual(M.split(1, 3), [1, 0, 0]);
  assert.deepEqual(M.split(389900, 10), new Array(10).fill(38990));
  assert.deepEqual(M.split(-10000, 3), [-3334, -3333, -3333]);
  for (let i = 0; i < 2000; i++) {
    const total = Math.floor(Math.random() * 10_000_000);
    const n = 1 + Math.floor(Math.random() * 48);
    const parts = M.split(total, n);
    assert.equal(parts.length, n);
    assert.equal(M.sum(parts), total);
    assert.ok(parts.every((p) => Number.isInteger(p) && p >= 0));
    assert.ok(parts[0] - parts[n - 1] < n);
  }
});

test('somas em centavos não acumulam erro', () => {
  const tenCents = new Array(1000).fill(10);
  assert.equal(M.sum(tenCents), 10000);
  const values = ['0,10', '0,20', '0,30', '1.234,56', '99,99'].map(M.parse);
  assert.equal(M.sum(values), 133515);
  assert.equal(M.format(M.sum(values)), 'R$ 1.335,15');
});
