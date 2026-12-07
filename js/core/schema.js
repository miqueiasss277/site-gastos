/*
 * Estrutura dos dados, valores padrão e validação.
 *
 * normalize() reconstrói o estado campo a campo, só com campos conhecidos e
 * tipos corretos. É usado ao carregar do navegador e ao importar backups, o
 * que protege o app contra arquivos corrompidos ou manipulados.
 */
(function (V) {
  'use strict';

  const M = V.money;
  const D = V.dates;
  const U = V.util;

  const VERSION = 1;

  // Cores de identidade (categorias, caixinhas). Paleta categórica validada
  // para daltonismo (ver docs/ARQUITETURA.md).
  const PALETTE = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
  const CARD_COLORS = ['#1e293b', '#5b21b6', '#1d4ed8', '#047857', '#b45309', '#9f1239', '#0f766e', '#475569'];

  const METHODS = {
    pix: 'Pix',
    debito: 'Débito',
    credito: 'Crédito',
    dinheiro: 'Dinheiro',
    boleto: 'Boleto',
    transferencia: 'Transferência',
    deposito: 'Depósito',
  };
  const EXPENSE_METHODS = ['pix', 'debito', 'credito', 'dinheiro', 'boleto', 'transferencia'];
  const INCOME_METHODS = ['pix', 'transferencia', 'deposito', 'dinheiro'];

  const ACCOUNT_TYPES = {
    corrente: 'Conta corrente',
    digital: 'Conta digital',
    poupanca: 'Poupança',
    carteira: 'Carteira (dinheiro)',
    investimento: 'Investimentos',
    outro: 'Outra',
  };

  const CARD_BRANDS = ['Visa', 'Mastercard', 'Elo', 'American Express', 'Hipercard', 'Outra'];

  const RULE_TYPES = ['fixed', 'business', 'lastBusiness'];
  const ADJUSTS = ['none', 'before', 'after'];

  const DEFAULT_CATEGORIES = [
    ['moradia', 'Moradia', 'expense', 'home', ['Aluguel', 'Condomínio', 'Energia', 'Água', 'Internet', 'Gás', 'Manutenção', 'IPTU']],
    ['alimentacao', 'Alimentação', 'expense', 'food', ['Mercado', 'Restaurante', 'Delivery', 'Padaria', 'Lanches', 'Feira']],
    ['transporte', 'Transporte', 'expense', 'car', ['Combustível', 'App de transporte', 'Ônibus e metrô', 'Estacionamento', 'Manutenção', 'Seguro e IPVA']],
    ['lazer', 'Lazer', 'expense', 'play', ['Streaming', 'Cinema e shows', 'Viagens', 'Bares', 'Jogos', 'Hobbies']],
    ['saude', 'Saúde', 'expense', 'heart', ['Farmácia', 'Consultas', 'Plano de saúde', 'Academia', 'Exames', 'Dentista']],
    ['educacao', 'Educação', 'expense', 'book', ['Mensalidade', 'Cursos', 'Livros', 'Material escolar']],
    ['compras', 'Compras', 'expense', 'bag', ['Roupas', 'Eletrônicos', 'Casa e decoração', 'Presentes']],
    ['contas', 'Contas e serviços', 'expense', 'bolt', ['Celular', 'Assinaturas', 'Tarifas bancárias', 'Seguros']],
    ['investimentos', 'Investimentos', 'expense', 'trend', ['Aporte', 'Previdência', 'Tesouro Direto', 'Ações e fundos']],
    ['cuidados', 'Cuidados pessoais', 'expense', 'sparkle', ['Cabelo', 'Cosméticos', 'Estética']],
    ['pets', 'Pets', 'expense', 'paw', ['Ração', 'Veterinário', 'Banho e tosa']],
    ['impostos', 'Impostos e taxas', 'expense', 'receipt', ['Imposto de renda', 'Taxas', 'Multas']],
    ['outros', 'Outros', 'expense', 'dots', []],
    ['salario', 'Salário', 'income', 'briefcase', ['Salário', '13º salário', 'Férias', 'Bônus e PLR']],
    ['bolsa', 'Bolsa e auxílios', 'income', 'grad', ['Bolsa de estudos', 'Auxílio', 'Estágio']],
    ['prolabore', 'Pró-labore e freelas', 'income', 'laptop', ['Pró-labore', 'Freelance', 'Serviços']],
    ['pensao', 'Pensão', 'income', 'users', []],
    ['rendimentos', 'Rendimentos', 'income', 'trend', ['Juros', 'Dividendos', 'Aluguel recebido']],
    ['vendas', 'Vendas', 'income', 'tag', []],
    ['reembolso', 'Reembolsos', 'income', 'refund', []],
    ['presentes', 'Presentes recebidos', 'income', 'gift', []],
    ['outras_receitas', 'Outras receitas', 'income', 'dots', []],
  ];
  const FALLBACK = { expense: 'outros', income: 'outras_receitas' };

  const ICONS_ALLOWED = ['home', 'food', 'car', 'play', 'heart', 'book', 'bag', 'bolt', 'trend', 'sparkle',
    'paw', 'receipt', 'dots', 'briefcase', 'grad', 'laptop', 'users', 'tag', 'refund', 'gift', 'plane',
    'shield', 'piggy', 'target', 'wallet', 'phone', 'baby', 'music', 'coffee', 'tool'];

  function defaultCategories() {
    let e = 0; let i = 0;
    return DEFAULT_CATEGORIES.map(([id, name, kind, icon, subs]) => ({
      id, name, kind, icon,
      color: PALETTE[(kind === 'expense' ? e++ : i++ + 2) % PALETTE.length],
      subcategories: subs.slice(),
      budget: 0,
    }));
  }

  function emptyState() {
    const now = new Date().toISOString();
    return {
      version: VERSION,
      meta: { createdAt: now, updatedAt: now, sample: false, onboarded: false },
      settings: { alertThreshold: 80, totalBudget: 0 },
      accounts: [{ id: 'conta-principal', name: 'Conta corrente', type: 'corrente', initialBalance: 0, color: PALETTE[0], archived: false }],
      categories: defaultCategories(),
      cards: [],
      transactions: [],
      recurring: [],
      bills: [],
      goals: [],
    };
  }

  // ---------- Sanitizadores ----------

  const CTRL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

  const s = {
    str(v, max, fallback) {
      if (typeof v !== 'string') v = v == null ? (fallback || '') : String(v);
      return v.replace(CTRL, '').replace(/\r\n?/g, '\n').trim().slice(0, max || 200);
    },
    line(v, max, fallback) { return s.str(v, max, fallback).replace(/\s+/g, ' '); },
    cents(v, min, max) {
      let c = null;
      if (typeof v === 'number' && Number.isSafeInteger(v)) c = v;
      else if (typeof v === 'string' && /^-?\d+$/.test(v.trim())) c = Number(v.trim());
      if (c === null || !Number.isSafeInteger(c)) return min != null && min > 0 ? min : 0;
      return U.clamp(c, min == null ? -M.MAX_CENTS : min, max == null ? M.MAX_CENTS : max);
    },
    int(v, min, max, fallback) {
      const n = Number(v);
      return Number.isInteger(n) ? U.clamp(n, min, max) : fallback;
    },
    bool(v) { return v === true; },
    date(v, fallback) { return D.isISO(v) ? v : fallback; },
    month(v, fallback) { return D.isMonth(v) ? v : fallback; },
    color(v, fallback) { return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : fallback; },
    id(v) { return typeof v === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(v) ? v : U.uid(); },
    oneOf(v, list, fallback) { return list.includes(v) ? v : fallback; },
    tags(v) {
      if (!Array.isArray(v)) return [];
      const seen = new Set(); const out = [];
      for (const t of v) {
        const tag = s.line(t, 30).replace(/^#/, '');
        const key = U.fold(tag);
        if (tag && !seen.has(key)) { seen.add(key); out.push(tag); }
        if (out.length >= 20) break;
      }
      return out;
    },
    isoTime(v) { return typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v.slice(0, 30) : new Date().toISOString(); },
    arr(v, max) { return Array.isArray(v) ? v.slice(0, max) : []; },
  };

  function uniqueIds(list) {
    const seen = new Set();
    for (const item of list) {
      while (seen.has(item.id)) item.id = U.uid();
      seen.add(item.id);
    }
    return list;
  }

  function normRule(r) {
    const rule = r && typeof r === 'object' ? r : {};
    const type = s.oneOf(rule.type, RULE_TYPES, 'fixed');
    return {
      type,
      day: s.int(rule.day, 1, 31, 5),
      n: s.int(rule.n, 1, 22, 5),
      adjust: s.oneOf(rule.adjust, ADJUSTS, 'none'),
    };
  }

  /** Reconstrói um estado válido a partir de qualquer objeto. */
  function normalize(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const base = emptyState();
    const today = D.clock.today();
    const curMonth = D.monthOf(today);

    const meta = src.meta && typeof src.meta === 'object' ? src.meta : {};
    const settings = src.settings && typeof src.settings === 'object' ? src.settings : {};

    // Categorias
    let categories = s.arr(src.categories, 300).filter((c) => c && typeof c === 'object').map((c) => ({
      id: s.id(c.id),
      name: s.line(c.name, 40) || 'Categoria',
      kind: s.oneOf(c.kind, ['expense', 'income'], 'expense'),
      icon: s.oneOf(c.icon, ICONS_ALLOWED, 'dots'),
      color: s.color(c.color, PALETTE[0]),
      subcategories: s.arr(c.subcategories, 60).map((x) => s.line(x, 40)).filter(Boolean),
      budget: s.cents(c.budget, 0),
    }));
    if (!categories.length) categories = base.categories;
    uniqueIds(categories);
    for (const kind of ['expense', 'income']) {
      if (!categories.some((c) => c.id === FALLBACK[kind] && c.kind === kind)) {
        const def = base.categories.find((c) => c.id === FALLBACK[kind]);
        categories = categories.filter((c) => c.id !== FALLBACK[kind]);
        categories.push(def);
      }
    }
    const catById = new Map(categories.map((c) => [c.id, c]));
    const catFor = (id, kind) => {
      const c = catById.get(id);
      return c && c.kind === kind ? c.id : FALLBACK[kind];
    };

    // Contas
    let accounts = s.arr(src.accounts, 50).filter((a) => a && typeof a === 'object').map((a) => ({
      id: s.id(a.id),
      name: s.line(a.name, 40) || 'Conta',
      type: s.oneOf(a.type, Object.keys(ACCOUNT_TYPES), 'corrente'),
      initialBalance: s.cents(a.initialBalance),
      color: s.color(a.color, PALETTE[0]),
      archived: s.bool(a.archived),
    }));
    if (!accounts.length) accounts = base.accounts;
    uniqueIds(accounts);
    const accIds = new Set(accounts.map((a) => a.id));
    const mainAcc = (accounts.find((a) => !a.archived) || accounts[0]).id;
    const accFor = (id) => (accIds.has(id) ? id : mainAcc);

    // Cartões
    const cards = s.arr(src.cards, 30).filter((c) => c && typeof c === 'object').map((c) => {
      const payments = {};
      if (c.payments && typeof c.payments === 'object') {
        for (const ref of Object.keys(c.payments).slice(0, 600)) {
          const p = c.payments[ref];
          if (!D.isMonth(ref) || !p || typeof p !== 'object') continue;
          payments[ref] = {
            amount: s.cents(p.amount, 0),
            date: s.date(p.date, today),
            accountId: accFor(p.accountId),
            at: s.isoTime(p.at),
          };
        }
      }
      return {
        id: s.id(c.id),
        name: s.line(c.name, 40) || 'Cartão',
        brand: s.oneOf(c.brand, CARD_BRANDS, 'Outra'),
        last4: /^\d{4}$/.test(c.last4) ? c.last4 : '',
        limit: s.cents(c.limit, 0),
        closingDay: s.int(c.closingDay, 1, 31, 1),
        dueDay: s.int(c.dueDay, 1, 31, 10),
        color: s.color(c.color, CARD_COLORS[0]),
        accountId: accFor(c.accountId),
        archived: s.bool(c.archived),
        payments,
      };
    });
    uniqueIds(cards);
    const cardIds = new Set(cards.map((c) => c.id));

    // Lançamentos
    const transactions = s.arr(src.transactions, 100000).filter((t) => t && typeof t === 'object').map((t) => {
      const type = s.oneOf(t.type, ['income', 'expense'], 'expense');
      let method = s.oneOf(t.method, type === 'income' ? INCOME_METHODS : EXPENSE_METHODS, type === 'income' ? 'pix' : 'pix');
      let cardId = null;
      if (method === 'credito') {
        if (cardIds.has(t.cardId)) cardId = t.cardId;
        else method = 'debito';
      }
      const inst = t.installment && typeof t.installment === 'object' ? t.installment : null;
      const total = inst ? s.int(inst.total, 1, 480, 1) : 1;
      const tx = {
        id: s.id(t.id),
        type,
        amount: s.cents(t.amount, 0),
        date: s.date(t.date, today),
        description: s.line(t.description, 120) || (type === 'income' ? 'Receita' : 'Despesa'),
        categoryId: catFor(t.categoryId, type),
        subcategory: s.line(t.subcategory, 40),
        method,
        accountId: accFor(t.accountId),
        cardId,
        tags: s.tags(t.tags),
        notes: s.str(t.notes, 5000),
        checklist: s.arr(t.checklist, 300).filter((i) => i && typeof i === 'object').map((i) => ({
          id: s.id(i.id),
          text: s.line(i.text, 200),
          done: s.bool(i.done),
          amount: i.amount == null || i.amount === '' ? null : s.cents(i.amount, 0),
        })).filter((i) => i.text),
        recurringId: typeof t.recurringId === 'string' ? s.id(t.recurringId) : null,
        recurringMonth: s.month(t.recurringMonth, null),
        billId: typeof t.billId === 'string' ? s.id(t.billId) : null,
        billMonth: s.month(t.billMonth, null),
        installment: inst && total > 1 && typeof inst.groupId === 'string' ? {
          groupId: s.id(inst.groupId),
          n: s.int(inst.n, 1, total, 1),
          total,
          totalAmount: s.cents(inst.totalAmount, 0),
        } : null,
        createdAt: s.isoTime(t.createdAt),
        updatedAt: s.isoTime(t.updatedAt || t.createdAt),
      };
      return tx;
    });
    uniqueIds(transactions);

    // Entradas recorrentes (valores fixos mensais)
    const recurring = s.arr(src.recurring, 200).filter((r) => r && typeof r === 'object').map((r) => {
      const seen = new Set();
      const history = s.arr(r.history, 1200).filter((h) => h && D.isMonth(h.month)).map((h) => ({
        month: h.month,
        date: s.date(h.date, D.monthStart(h.month)),
        amount: s.cents(h.amount, 0),
        txId: typeof h.txId === 'string' ? s.id(h.txId) : null,
        mode: s.oneOf(h.mode, ['auto', 'manual', 'skipped'], 'auto'),
        at: s.isoTime(h.at),
      })).filter((h) => (seen.has(h.month) ? false : seen.add(h.month)));
      return {
        id: s.id(r.id),
        name: s.line(r.name, 60) || 'Entrada fixa',
        amount: s.cents(r.amount, 0),
        accountId: accFor(r.accountId),
        categoryId: catFor(r.categoryId, 'income'),
        subcategory: s.line(r.subcategory, 40),
        method: s.oneOf(r.method, INCOME_METHODS, 'transferencia'),
        rule: normRule(r.rule),
        active: r.active !== false,
        startMonth: s.month(r.startMonth, curMonth),
        endMonth: s.month(r.endMonth, null),
        notes: s.str(r.notes, 1000),
        history: history.sort((a, b) => (a.month < b.month ? -1 : 1)),
        pausedAt: s.date(r.pausedAt, null),
        createdAt: s.isoTime(r.createdAt),
        updatedAt: s.isoTime(r.updatedAt || r.createdAt),
      };
    });
    uniqueIds(recurring);

    // Contas fixas a pagar
    const bills = s.arr(src.bills, 300).filter((b) => b && typeof b === 'object').map((b) => {
      const payments = {};
      if (b.payments && typeof b.payments === 'object') {
        for (const mk of Object.keys(b.payments).slice(0, 1200)) {
          const p = b.payments[mk];
          if (!D.isMonth(mk) || !p || typeof p !== 'object') continue;
          payments[mk] = {
            txId: typeof p.txId === 'string' ? s.id(p.txId) : null,
            auto: s.bool(p.auto),
            at: s.isoTime(p.at),
          };
        }
      }
      let method = s.oneOf(b.method, EXPENSE_METHODS, 'boleto');
      const cardId = method === 'credito' && cardIds.has(b.cardId) ? b.cardId : null;
      if (method === 'credito' && !cardId) method = 'debito';
      return {
        id: s.id(b.id),
        name: s.line(b.name, 60) || 'Conta fixa',
        amount: s.cents(b.amount, 0),
        dueDay: s.int(b.dueDay, 1, 31, 10),
        adjust: s.oneOf(b.adjust, ADJUSTS, 'none'),
        categoryId: catFor(b.categoryId, 'expense'),
        subcategory: s.line(b.subcategory, 40),
        method,
        accountId: accFor(b.accountId),
        cardId,
        active: b.active !== false,
        autoPay: s.bool(b.autoPay),
        startMonth: s.month(b.startMonth, curMonth),
        endMonth: s.month(b.endMonth, null),
        notes: s.str(b.notes, 1000),
        payments,
        createdAt: s.isoTime(b.createdAt),
      };
    });
    uniqueIds(bills);

    // Caixinhas / metas
    const goals = s.arr(src.goals, 100).filter((g) => g && typeof g === 'object').map((g) => ({
      id: s.id(g.id),
      name: s.line(g.name, 60) || 'Caixinha',
      icon: s.oneOf(g.icon, ICONS_ALLOWED, 'piggy'),
      color: s.color(g.color, PALETTE[2]),
      target: s.cents(g.target, 0),
      deadline: s.date(g.deadline, null),
      accountId: accFor(g.accountId),
      contributions: uniqueIds(s.arr(g.contributions, 5000).filter((c) => c && typeof c === 'object').map((c) => ({
        id: s.id(c.id),
        date: s.date(c.date, today),
        amount: s.cents(c.amount),
        accountId: accFor(c.accountId),
        note: s.line(c.note, 120),
      })).filter((c) => c.amount !== 0)),
      archived: s.bool(g.archived),
      createdAt: s.isoTime(g.createdAt),
    }));
    uniqueIds(goals);

    return {
      version: VERSION,
      meta: {
        createdAt: s.isoTime(meta.createdAt),
        updatedAt: s.isoTime(meta.updatedAt),
        sample: s.bool(meta.sample),
        onboarded: s.bool(meta.onboarded),
      },
      settings: {
        alertThreshold: s.int(settings.alertThreshold, 50, 100, 80),
        totalBudget: s.cents(settings.totalBudget, 0),
      },
      accounts, categories, cards, transactions, recurring, bills, goals,
    };
  }

  V.schema = {
    VERSION, PALETTE, CARD_COLORS, METHODS, EXPENSE_METHODS, INCOME_METHODS, ACCOUNT_TYPES,
    CARD_BRANDS, RULE_TYPES, ADJUSTS, ICONS_ALLOWED, FALLBACK,
    defaultCategories, emptyState, normalize, sanitize: s,
  };
})(globalThis.Vitral = globalThis.Vitral || {});
