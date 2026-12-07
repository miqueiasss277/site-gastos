'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { dates: D } = require('./load');

test('dias por mês e soma de meses', () => {
  assert.equal(D.daysInMonth(2024, 2), 29);
  assert.equal(D.daysInMonth(2026, 2), 28);
  assert.equal(D.addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(D.addMonths('2026-02-28', 1, 31), '2026-03-31');
  assert.equal(D.addMonths('2026-11-15', 2), '2027-01-15');
  assert.equal(D.addMonthsToKey('2026-12', 1), '2027-01');
  assert.equal(D.addMonthsToKey('2027-01', -1), '2026-12');
  assert.equal(D.addMonthsToKey('2026-05', -17), '2024-12');
  assert.equal(D.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(D.diffDays('2026-12-01', '2027-01-01'), 31);
  assert.deepEqual(D.monthRange('2026-11', '2027-02'), ['2026-11', '2026-12', '2027-01', '2027-02']);
});

test('validação de datas', () => {
  assert.ok(D.isISO('2024-02-29'));
  assert.ok(!D.isISO('2026-02-29'));
  assert.ok(!D.isISO('2026-13-01'));
  assert.ok(!D.isISO('26-01-01'));
  assert.ok(D.isMonth('2026-12'));
  assert.ok(!D.isMonth('2026-00'));
});

test('Páscoa e feriados móveis', () => {
  assert.equal(D.easter(2024), '2024-03-31');
  assert.equal(D.easter(2026), '2026-04-05');
  assert.equal(D.easter(2027), '2027-03-28');
  assert.equal(D.holidayName('2026-02-16'), 'Carnaval');
  assert.equal(D.holidayName('2026-02-17'), 'Carnaval');
  assert.equal(D.holidayName('2026-04-03'), 'Sexta-feira Santa');
  assert.equal(D.holidayName('2026-06-04'), 'Corpus Christi');
  assert.equal(D.holidayName('2026-11-20'), 'Dia Nacional de Zumbi e da Consciência Negra');
  assert.equal(D.holidayName('2023-11-20'), null);
});

test('dias úteis bancários', () => {
  assert.equal(D.isBusinessDay('2026-12-25'), false); // Natal
  assert.equal(D.isBusinessDay('2026-12-07'), true);
  assert.equal(D.isBusinessDay('2026-12-05'), false); // sábado
  assert.equal(D.nthBusinessDay('2026-12', 5), '2026-12-07');
  assert.equal(D.nthBusinessDay('2026-01', 5), '2026-01-08'); // 1º de janeiro é feriado
  assert.equal(D.nthBusinessDay('2026-02', 5), '2026-02-06');
  assert.equal(D.nthBusinessDay('2026-02', 30), D.lastBusinessDay('2026-02'));
  assert.equal(D.lastBusinessDay('2026-10'), '2026-10-30'); // 31/10 é sábado
  assert.equal(D.lastBusinessDay('2026-12'), '2026-12-31');
  assert.equal(D.nextBusinessDay('2026-11-15'), '2026-11-16');
  assert.equal(D.nextBusinessDay('2026-11-20'), '2026-11-23');
  assert.equal(D.prevBusinessDay('2026-11-20'), '2026-11-19');
  assert.equal(D.prevBusinessDay('2026-12-07'), '2026-12-07');
});

test('formatação em português', () => {
  assert.equal(D.formatBR('2026-12-07'), '07/12/2026');
  assert.equal(D.monthLabel('2026-12'), 'dezembro de 2026');
  assert.equal(D.monthShort('2027-01'), 'jan/27');
  assert.equal(D.formatLong('2026-12-07'), 'segunda-feira, 7 de dezembro');
  assert.equal(D.relativeDays('2026-12-07', '2026-12-08'), 'amanhã');
  assert.equal(D.relativeDays('2026-12-07', '2026-12-04'), 'há 3 dias');
});
