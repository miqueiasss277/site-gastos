/*
 * Planilhas CSV no padrão brasileiro (separador ";", vírgula decimal, datas
 * dd/mm/aaaa, UTF-8 com BOM para o Excel abrir acentos corretamente).
 */
(function (V) {
  'use strict';

  const M = V.money;
  const D = V.dates;
  const S = V.schema;
  const U = V.util;

  const HEADERS = ['Data', 'Tipo', 'Descrição', 'Valor', 'Categoria', 'Subcategoria', 'Forma de pagamento',
    'Conta', 'Cartão', 'Tags', 'Parcela', 'Anotações', 'Itens da lista'];

  /** Evita que planilhas executem fórmulas vindas de textos (CSV injection). */
  function safeText(v) {
    const s = String(v == null ? '' : v);
    return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
  }

  function cell(v, sep) {
    const s = String(v == null ? '' : v);
    return s.includes(sep) || /["\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function exportTransactions(state, list) {
    const m = V.finance.maps(state);
    const sep = ';';
    const rows = [HEADERS];
    const sorted = list.slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    for (const t of sorted) {
      const cat = m.cat.get(t.categoryId);
      const acc = m.acc.get(t.accountId);
      const card = t.cardId ? m.card.get(t.cardId) : null;
      rows.push([
        D.formatBR(t.date),
        t.type === 'income' ? 'Receita' : 'Despesa',
        safeText(t.description),
        M.toPlain(t.amount),
        safeText(cat ? cat.name : ''),
        safeText(t.subcategory),
        S.METHODS[t.method] || t.method,
        t.method === 'credito' ? '' : safeText(acc ? acc.name : ''),
        safeText(card ? card.name : ''),
        safeText(t.tags.join(', ')),
        t.installment ? t.installment.n + '/' + t.installment.total : '',
        safeText(t.notes),
        safeText(t.checklist.map((i) => (i.done ? '[x] ' : '[ ] ') + i.text + (i.amount != null ? ' (' + M.toPlain(i.amount) + ')' : '')).join(' | ')),
      ]);
    }
    return '﻿' + rows.map((r) => r.map((v) => cell(v, sep)).join(sep)).join('\r\n');
  }

  /** Lê CSV (RFC 4180) com o separador indicado. */
  function parse(text, sep) {
    const rows = [];
    let row = []; let field = ''; let quoted = false; let i = 0;
    const src = text.replace(/^﻿/, '');
    while (i < src.length) {
      const ch = src[i];
      if (quoted) {
        if (ch === '"') {
          if (src[i + 1] === '"') { field += '"'; i += 2; continue; }
          quoted = false; i++; continue;
        }
        field += ch; i++; continue;
      }
      if (ch === '"' && field === '') { quoted = true; i++; continue; }
      if (ch === sep) { row.push(field); field = ''; i++; continue; }
      if (ch === '\r') { i++; continue; }
      if (ch === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
      field += ch; i++;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows.filter((r) => r.some((c) => c.trim() !== ''));
  }

  function detectSeparator(text) {
    const first = text.replace(/^﻿/, '').split(/\r?\n/)[0] || '';
    const counts = [';', ',', '\t'].map((s) => [s, first.split(s).length]);
    counts.sort((a, b) => b[1] - a[1]);
    return counts[0][1] > 1 ? counts[0][0] : ';';
  }

  const FIELD_ALIASES = {
    date: ['data', 'date', 'dia', 'data do lancamento', 'data lancamento'],
    type: ['tipo', 'type', 'natureza'],
    description: ['descricao', 'description', 'historico', 'lancamento', 'titulo', 'nome'],
    amount: ['valor', 'amount', 'value', 'valor (r$)', 'quantia'],
    category: ['categoria', 'category'],
    subcategory: ['subcategoria', 'subcategory'],
    method: ['forma de pagamento', 'pagamento', 'metodo', 'method', 'meio de pagamento'],
    account: ['conta', 'account'],
    card: ['cartao', 'card', 'cartao de credito'],
    tags: ['tags', 'etiquetas', 'marcadores'],
    notes: ['anotacoes', 'notas', 'notes', 'observacoes', 'observacao', 'obs'],
    checklist: ['itens da lista', 'itens', 'checklist', 'lista'],
  };

  function parseDate(s) {
    const v = String(s || '').trim();
    let r = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/.exec(v);
    if (r) {
      const y = r[3].length === 2 ? 2000 + +r[3] : +r[3];
      const out = D.iso(y, +r[2], +r[1]);
      return D.isISO(out) ? out : null;
    }
    r = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
    if (r && D.isISO(r[0])) return r[0];
    return null;
  }

  function unsafeStrip(s) { return String(s || '').replace(/^'(?=[=+\-@\t\r])/, ''); }

  function parseChecklist(text) {
    if (!text) return [];
    return String(text).split('|').map((part) => {
      let p = unsafeStrip(part.trim());
      let done = false;
      const box = /^\[( |x|X)\]\s*/.exec(p);
      if (box) { done = box[1].toLowerCase() === 'x'; p = p.slice(box[0].length); }
      let amount = null;
      const am = /\s*\(([\d.,]+)\)$/.exec(p);
      if (am) { amount = M.parse(am[1]); p = p.slice(0, am.index); }
      return { id: U.uid(), text: p.trim().slice(0, 200), done, amount };
    }).filter((i) => i.text);
  }

  /**
   * Converte o texto de um CSV em lançamentos prontos para adicionar.
   * Retorna { transactions, errors, newCategories, duplicates }.
   */
  function importTransactions(state, text) {
    const sep = detectSeparator(text);
    const rows = parse(text, sep);
    const result = { transactions: [], errors: [], newCategories: [], duplicates: 0 };
    if (rows.length < 2) { result.errors.push({ line: 1, message: 'O arquivo não tem linhas de dados.' }); return result; }

    const header = rows[0].map((h) => U.fold(h).trim());
    const col = {};
    for (const [field, aliases] of Object.entries(FIELD_ALIASES)) {
      const idx = header.findIndex((h) => aliases.includes(h));
      if (idx >= 0) col[field] = idx;
    }
    if (col.date == null || col.amount == null) {
      result.errors.push({ line: 1, message: 'Não encontrei as colunas "Data" e "Valor" no cabeçalho.' });
      return result;
    }

    const cats = state.categories.slice();
    const findCat = (name, kind) => {
      const key = U.fold(name).trim();
      if (!key) return S.FALLBACK[kind];
      let c = cats.find((x) => x.kind === kind && U.fold(x.name) === key);
      if (!c && cats.length < 250) {
        c = { id: U.uid(), name: String(name).trim().slice(0, 40), kind, icon: kind === 'income' ? 'dots' : 'tag', color: S.PALETTE[cats.length % S.PALETTE.length], subcategories: [], budget: 0 };
        cats.push(c);
        result.newCategories.push(c);
      }
      return c ? c.id : S.FALLBACK[kind];
    };
    const methodByLabel = {};
    for (const [k, label] of Object.entries(S.METHODS)) methodByLabel[U.fold(label)] = k;
    Object.assign(methodByLabel, { 'cartao de credito': 'credito', 'cartao de debito': 'debito', ted: 'transferencia', doc: 'transferencia', especie: 'dinheiro' });
    const mainAcc = (state.accounts.find((a) => !a.archived) || state.accounts[0]).id;
    const existing = new Set(state.transactions.map((t) => t.date + '|' + t.amount + '|' + U.fold(t.description)));
    const now = new Date().toISOString();
    // Sem coluna "Tipo": se houver valores negativos, o sinal indica entrada/saída.
    const signed = col.type == null && rows.slice(1).some((r) => (M.parse(r[col.amount]) || 0) < 0);

    rows.slice(1).forEach((r, k) => {
      const line = k + 2;
      const get = (f) => (col[f] == null ? '' : String(r[col[f]] == null ? '' : r[col[f]]).trim());
      const date = parseDate(get('date'));
      if (!date) { result.errors.push({ line, message: 'Data inválida: "' + get('date').slice(0, 20) + '"' }); return; }
      let amount = M.parse(get('amount'));
      if (amount == null || amount === 0) { result.errors.push({ line, message: 'Valor inválido: "' + get('amount').slice(0, 20) + '"' }); return; }
      const typeTxt = U.fold(get('type'));
      let type;
      if (/receita|entrada|income|recebimento/.test(typeTxt)) type = 'income';
      else if (/despesa|saida|expense|gasto|pagamento/.test(typeTxt)) type = 'expense';
      else if (signed) type = amount > 0 ? 'income' : 'expense'; // extrato: positivo entra, negativo sai
      else type = 'expense';
      amount = Math.abs(amount);
      const description = unsafeStrip(get('description')).slice(0, 120) || (type === 'income' ? 'Receita importada' : 'Despesa importada');
      let method = methodByLabel[U.fold(get('method'))] || (type === 'income' ? 'transferencia' : 'pix');
      const allowed = type === 'income' ? S.INCOME_METHODS : S.EXPENSE_METHODS;
      if (!allowed.includes(method)) method = type === 'income' ? 'transferencia' : 'pix';
      let cardId = null;
      if (method === 'credito') {
        const cardName = U.fold(get('card'));
        const card = state.cards.find((c) => U.fold(c.name) === cardName) || state.cards[0];
        if (card) cardId = card.id; else method = 'debito';
      }
      const accName = U.fold(get('account'));
      const acc = state.accounts.find((a) => U.fold(a.name) === accName);
      const key = date + '|' + amount + '|' + U.fold(description);
      if (existing.has(key)) result.duplicates++;
      result.transactions.push({
        id: U.uid(), type, amount, date, description,
        categoryId: findCat(unsafeStrip(get('category')), type),
        subcategory: unsafeStrip(get('subcategory')).slice(0, 40),
        method, accountId: acc ? acc.id : mainAcc, cardId,
        tags: S.sanitize.tags(unsafeStrip(get('tags')).split(/[,;]/)),
        notes: unsafeStrip(get('notes')).slice(0, 5000),
        checklist: parseChecklist(get('checklist')),
        recurringId: null, recurringMonth: null, billId: null, billMonth: null, installment: null,
        createdAt: now, updatedAt: now, _duplicate: existing.has(key),
      });
    });
    return result;
  }

  V.csv = { HEADERS, safeText, exportTransactions, parse, detectSeparator, parseDate, importTransactions };
})(globalThis.Vitral = globalThis.Vitral || {});
