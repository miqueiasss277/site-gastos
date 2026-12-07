/*
 * Dinheiro em centavos inteiros.
 *
 * Todo valor monetário do app é guardado como número inteiro de centavos
 * (R$ 12,34 => 1234). Somas, parcelas e créditos automáticos nunca passam por
 * ponto flutuante, então não existem erros de arredondamento como
 * 0,1 + 0,2 = 0,30000000000000004.
 */
(function (V) {
  'use strict';

  const MAX_CENTS = 1e13; // R$ 100 bilhões: muito acima de qualquer uso pessoal

  function isCents(n) {
    return Number.isSafeInteger(n) && Math.abs(n) <= MAX_CENTS;
  }

  /** Converte um número em reais (ex.: 12.5 vindo de uma planilha) para centavos. */
  function fromReais(n) {
    if (typeof n !== 'number' || !Number.isFinite(n)) return null;
    // toPrecision(15) remove o "ruído" binário (1.005 * 100 = 100.49999...)
    const cents = Math.round(Number((n * 100).toPrecision(15)));
    return isCents(cents) ? cents : null;
  }

  /**
   * Lê um valor digitado pelo usuário e devolve centavos (ou null se inválido).
   * Aceita "1.234,56", "1234,56", "R$ 1.234,56", "1,234.56", "1234.5", "-10,00".
   * A conversão é feita com aritmética de texto, sem ponto flutuante.
   */
  function parse(input) {
    if (typeof input === 'number') return fromReais(input);
    if (input == null) return null;
    let s = String(input).trim();
    if (!s) return null;

    let negative = false;
    if (/^\(.*\)$/.test(s)) { negative = true; s = s.slice(1, -1); }
    s = s.replace(/R\$/gi, '').replace(/[\s ]/g, '');
    if (s.startsWith('-') || s.startsWith('−')) { negative = !negative; s = s.slice(1); }
    else if (s.startsWith('+')) s = s.slice(1);
    if (!/^[0-9.,]+$/.test(s)) return null;

    const lastComma = s.lastIndexOf(',');
    const lastDot = s.lastIndexOf('.');
    let intPart = s;
    let fracPart = '';

    if (lastComma >= 0 && lastDot >= 0) {
      const dec = lastComma > lastDot ? ',' : '.';
      const thousands = dec === ',' ? '.' : ',';
      const idx = s.lastIndexOf(dec);
      const head = s.slice(0, idx);
      if (head.includes(dec)) return null;
      if (!/^\d{1,3}([.,]\d{3})*$/.test(head) || head.includes(dec)) return null;
      intPart = head.split(thousands).join('');
      fracPart = s.slice(idx + 1);
    } else if (lastComma >= 0) {
      const parts = s.split(',');
      if (parts.length === 2) { intPart = parts[0]; fracPart = parts[1]; }
      else if (/^\d{1,3}(,\d{3})+$/.test(s)) intPart = parts.join('');
      else return null;
    } else if (lastDot >= 0) {
      const parts = s.split('.');
      if (parts.length > 2) {
        if (!/^\d{1,3}(\.\d{3})+$/.test(s)) return null;
        intPart = parts.join('');
      } else if (parts[1].length === 3 && /^[1-9]\d{0,2}$/.test(parts[0])) {
        // "1.234" no padrão brasileiro é mil duzentos e trinta e quatro
        intPart = parts.join('');
      } else {
        intPart = parts[0];
        fracPart = parts[1];
      }
    }

    if (intPart === '') intPart = '0';
    if (!/^\d+$/.test(intPart) || !/^\d*$/.test(fracPart)) return null;
    if (intPart.replace(/^0+/, '').length > 12) return null;

    let cents = Number(intPart) * 100 + Number((fracPart + '00').slice(0, 2));
    if (fracPart.length > 2 && Number(fracPart[2]) >= 5) cents += 1; // arredonda meio para cima
    if (!isCents(cents)) return null;
    return negative ? -cents : cents;
  }

  function groupThousands(intStr) {
    return intStr.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  /**
   * Formata centavos em Real brasileiro: 123456 => "R$ 1.234,56".
   * Feito com aritmética inteira, então o resultado é sempre exato.
   */
  function format(cents, opts) {
    const o = opts || {};
    let c = Number.isFinite(cents) ? Math.round(cents) : 0;
    const neg = c < 0;
    c = Math.abs(c);
    const body = groupThousands(String(Math.floor(c / 100))) + ',' + String(c % 100).padStart(2, '0');
    let prefix = '';
    if (neg) prefix = o.ascii ? '-' : '−';
    else if (o.sign && c > 0) prefix = '+';
    return prefix + (o.symbol === false ? '' : 'R$ ') + body;
  }

  /** Formato curto para eixos de gráfico: "R$ 950", "R$ 1,2 mil", "R$ 3,4 mi". */
  function formatCompact(cents) {
    const neg = cents < 0;
    const reais = Math.abs(cents) / 100;
    let out;
    if (reais >= 1e6) out = trim1(reais / 1e6) + ' mi';
    else if (reais >= 1e3) out = trim1(reais / 1e3) + ' mil';
    else out = String(Math.round(reais));
    return (neg ? '−' : '') + 'R$ ' + out;
  }

  function trim1(n) {
    const r = Math.round(n * 10) / 10;
    return (Number.isInteger(r) ? String(r) : r.toFixed(1)).replace('.', ',');
  }

  /** Valor para preencher um campo de formulário: 123456 => "1.234,56". */
  function toInput(cents) {
    return format(Math.abs(cents || 0), { symbol: false });
  }

  /** Valor para planilhas (CSV): 123456 => "1234,56" (sem separador de milhar). */
  function toPlain(cents) {
    const neg = cents < 0;
    const c = Math.abs(Math.round(cents));
    return (neg ? '-' : '') + Math.floor(c / 100) + ',' + String(c % 100).padStart(2, '0');
  }

  /**
   * Divide um total em N parcelas inteiras cuja soma é exatamente o total.
   * A diferença de centavos fica na primeira parcela, como fazem as lojas:
   * split(10000, 3) => [3334, 3333, 3333].
   */
  function split(total, n) {
    const count = Math.max(1, Math.min(480, Math.floor(n) || 1));
    const sign = total < 0 ? -1 : 1;
    const abs = Math.abs(Math.round(total));
    const base = Math.floor(abs / count);
    const out = new Array(count).fill(base);
    out[0] += abs - base * count;
    return out.map((v) => v * sign);
  }

  function sum(list, pick) {
    let total = 0;
    for (const item of list) total += pick ? pick(item) || 0 : item || 0;
    return total;
  }

  /** Percentual (para exibição) de part em relação a whole. */
  function percent(part, whole) {
    if (!whole) return 0;
    return (part / whole) * 100;
  }

  function formatPercent(p, digits) {
    const d = digits == null ? 0 : digits;
    if (!Number.isFinite(p)) return '0%';
    return p.toFixed(d).replace('.', ',') + '%';
  }

  V.money = {
    MAX_CENTS,
    isCents,
    fromReais,
    parse,
    format,
    formatCompact,
    toInput,
    toPlain,
    split,
    sum,
    percent,
    formatPercent,
  };
})(globalThis.Vitral = globalThis.Vitral || {});
