/* Carrega os módulos do app (scripts clássicos) no Node, na mesma ordem do index.html. */
'use strict';
const path = require('path');

const FILES = [
  'core/util.js', 'core/money.js', 'core/dates.js', 'core/schema.js', 'core/finance.js',
  'core/recurring.js', 'core/transactions.js', 'core/legacy.js', 'core/sample.js',
  'io/csv.js', 'io/backup.js',
];
for (const f of FILES) require(path.join(__dirname, '..', 'js', f));

module.exports = globalThis.Vitral;
