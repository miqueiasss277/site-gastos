/*
 * Datas como texto "AAAA-MM-DD" (data local, sem fuso horário) e meses como
 * "AAAA-MM". Strings nesse formato podem ser comparadas diretamente (<, >).
 * Inclui dias úteis bancários com os feriados nacionais do Brasil.
 */
(function (V) {
  'use strict';

  const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho',
    'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const MONTHS_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const WEEKDAYS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  const WEEKDAYS_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

  const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
  const MONTH_RE = /^(\d{4})-(\d{2})$/;

  const pad = (n) => String(n).padStart(2, '0');

  function daysInMonth(y, m) { return new Date(y, m, 0).getDate(); }

  function iso(y, m, d) { return String(y).padStart(4, '0') + '-' + pad(m) + '-' + pad(d); }

  function isISO(s) {
    if (typeof s !== 'string') return false;
    const r = ISO_RE.exec(s);
    if (!r) return false;
    const y = +r[1]; const m = +r[2]; const d = +r[3];
    return y >= 1900 && y <= 2200 && m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m);
  }

  function isMonth(s) {
    if (typeof s !== 'string') return false;
    const r = MONTH_RE.exec(s);
    return !!r && +r[1] >= 1900 && +r[1] <= 2200 && +r[2] >= 1 && +r[2] <= 12;
  }

  function parts(s) { return { y: +s.slice(0, 4), m: +s.slice(5, 7), d: +s.slice(8, 10) }; }

  // Meio-dia evita qualquer efeito de horário de verão nas contas de dias.
  function toDate(s) { const p = parts(s); return new Date(p.y, p.m - 1, p.d, 12); }

  function fromDate(dt) { return iso(dt.getFullYear(), dt.getMonth() + 1, dt.getDate()); }

  function monthOf(s) { return s.slice(0, 7); }

  function monthStart(mk) { return mk + '-01'; }

  function monthEnd(mk) {
    const y = +mk.slice(0, 4); const m = +mk.slice(5, 7);
    return iso(y, m, daysInMonth(y, m));
  }

  function addMonthsToKey(mk, n) {
    let y = +mk.slice(0, 4);
    let m = +mk.slice(5, 7) - 1 + n;
    y += Math.floor(m / 12);
    m = ((m % 12) + 12) % 12;
    return String(y).padStart(4, '0') + '-' + pad(m + 1);
  }

  /** Soma meses mantendo o dia (ou o último dia do mês, se não existir). */
  function addMonths(s, n, anchorDay) {
    const p = parts(s);
    const mk = addMonthsToKey(monthOf(s), n);
    const y = +mk.slice(0, 4); const m = +mk.slice(5, 7);
    return iso(y, m, Math.min(anchorDay || p.d, daysInMonth(y, m)));
  }

  function addDays(s, n) {
    const dt = toDate(s);
    dt.setDate(dt.getDate() + n);
    return fromDate(dt);
  }

  function diffDays(a, b) { return Math.round((toDate(b) - toDate(a)) / 86400000); }

  function monthDiff(a, b) {
    return (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7));
  }

  function weekday(s) { return toDate(s).getDay(); }

  /** Lista de meses entre dois meses (inclusive). */
  function monthRange(from, to, limit) {
    const out = [];
    const max = limit || 600;
    let mk = from;
    while (mk <= to && out.length < max) { out.push(mk); mk = addMonthsToKey(mk, 1); }
    return out;
  }

  function clampDay(mk, day) {
    const y = +mk.slice(0, 4); const m = +mk.slice(5, 7);
    return iso(y, m, Math.min(Math.max(1, day), daysInMonth(y, m)));
  }

  // ---------- Feriados e dias úteis ----------

  /** Domingo de Páscoa (algoritmo anônimo gregoriano). */
  function easter(y) {
    const a = y % 19; const b = Math.floor(y / 100); const c = y % 100;
    const d = Math.floor(b / 4); const e = b % 4; const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3); const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4); const k = c % 4; const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31);
    const day = ((h + l - 7 * m + 114) % 31) + 1;
    return iso(y, month, day);
  }

  const holidayCache = new Map();

  /** Feriados nacionais e bancários (sem expediente bancário) de um ano. */
  function holidays(y) {
    if (holidayCache.has(y)) return holidayCache.get(y);
    const map = new Map();
    const fixed = [
      ['01-01', 'Confraternização Universal'], ['04-21', 'Tiradentes'], ['05-01', 'Dia do Trabalho'],
      ['09-07', 'Independência do Brasil'], ['10-12', 'Nossa Senhora Aparecida'], ['11-02', 'Finados'],
      ['11-15', 'Proclamação da República'], ['12-25', 'Natal'],
    ];
    if (y >= 2024) fixed.push(['11-20', 'Dia Nacional de Zumbi e da Consciência Negra']);
    for (const [md, name] of fixed) map.set(y + '-' + md, name);
    const e = easter(y);
    map.set(addDays(e, -48), 'Carnaval');
    map.set(addDays(e, -47), 'Carnaval');
    map.set(addDays(e, -2), 'Sexta-feira Santa');
    map.set(addDays(e, 60), 'Corpus Christi');
    holidayCache.set(y, map);
    return map;
  }

  function holidayName(s) { return holidays(+s.slice(0, 4)).get(s) || null; }

  function isBusinessDay(s) {
    const wd = weekday(s);
    return wd !== 0 && wd !== 6 && !holidayName(s);
  }

  /** O próprio dia, se for útil; senão o próximo dia útil. */
  function nextBusinessDay(s) {
    let d = s;
    for (let i = 0; i < 15 && !isBusinessDay(d); i++) d = addDays(d, 1);
    return d;
  }

  /** O próprio dia, se for útil; senão o dia útil anterior. */
  function prevBusinessDay(s) {
    let d = s;
    for (let i = 0; i < 15 && !isBusinessDay(d); i++) d = addDays(d, -1);
    return d;
  }

  /** N-ésimo dia útil do mês (ex.: 5º dia útil). Se não houver, o último dia útil. */
  function nthBusinessDay(mk, n) {
    const end = monthEnd(mk);
    let d = monthStart(mk);
    let count = 0;
    let last = null;
    while (d <= end) {
      if (isBusinessDay(d)) { count++; last = d; if (count === n) return d; }
      d = addDays(d, 1);
    }
    return last || end;
  }

  function lastBusinessDay(mk) {
    const start = monthStart(mk);
    let d = monthEnd(mk);
    while (d > start && !isBusinessDay(d)) d = addDays(d, -1);
    return d;
  }

  function businessDaysInMonth(mk) {
    let d = monthStart(mk); const end = monthEnd(mk); let n = 0;
    while (d <= end) { if (isBusinessDay(d)) n++; d = addDays(d, 1); }
    return n;
  }

  // ---------- Relógio (permite simular uma data no modo de teste) ----------

  const clock = {
    override: null,
    today() { return this.override || fromDate(new Date()); },
  };

  // ---------- Formatação ----------

  function formatBR(s) { return s ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : ''; }

  function formatShort(s) { return +s.slice(8, 10) + ' ' + MONTHS_SHORT[+s.slice(5, 7) - 1]; }

  function formatDayMonth(s) { return s.slice(8, 10) + '/' + s.slice(5, 7); }

  function formatLong(s) {
    return WEEKDAYS[weekday(s)] + ', ' + (+s.slice(8, 10)) + ' de ' + MONTHS[+s.slice(5, 7) - 1];
  }

  function monthLabel(mk) { return MONTHS[+mk.slice(5, 7) - 1] + ' de ' + mk.slice(0, 4); }

  function monthName(mk) { return MONTHS[+mk.slice(5, 7) - 1]; }

  function monthShort(mk) { return MONTHS_SHORT[+mk.slice(5, 7) - 1] + '/' + mk.slice(2, 4); }

  function relativeDays(from, to) {
    const n = diffDays(from, to);
    if (n === 0) return 'hoje';
    if (n === 1) return 'amanhã';
    if (n === -1) return 'ontem';
    if (n > 1) return 'em ' + n + ' dias';
    return 'há ' + -n + ' dias';
  }

  function capitalize(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

  V.dates = {
    MONTHS, MONTHS_SHORT, WEEKDAYS, WEEKDAYS_SHORT,
    pad, iso, isISO, isMonth, parts, toDate, fromDate, daysInMonth,
    monthOf, monthStart, monthEnd, addMonthsToKey, addMonths, addDays, diffDays, monthDiff,
    weekday, monthRange, clampDay,
    easter, holidays, holidayName, isBusinessDay, nextBusinessDay, prevBusinessDay,
    nthBusinessDay, lastBusinessDay, businessDaysInMonth,
    clock,
    formatBR, formatShort, formatDayMonth, formatLong, monthLabel, monthName, monthShort,
    relativeDays, capitalize,
  };
})(globalThis.Vitral = globalThis.Vitral || {});
