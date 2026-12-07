/* Utilidades gerais sem dependência do navegador. */
(function (V) {
  'use strict';

  function uid() {
    const c = globalThis.crypto;
    let rand = '';
    if (c && typeof c.getRandomValues === 'function') {
      const bytes = new Uint8Array(8);
      c.getRandomValues(bytes);
      rand = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    } else {
      rand = Math.random().toString(16).slice(2, 18).padEnd(16, '0');
    }
    return Date.now().toString(36) + rand.slice(0, 10);
  }

  function clamp(n, min, max) { return Math.min(max, Math.max(min, n)); }

  function deepClone(obj) { return JSON.parse(JSON.stringify(obj)); }

  function debounce(fn, ms) {
    let t = 0;
    return function (...args) {
      clearTimeout(t);
      t = setTimeout(() => fn.apply(this, args), ms);
    };
  }

  function groupBy(list, keyFn) {
    const map = new Map();
    for (const item of list) {
      const k = keyFn(item);
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(item);
    }
    return map;
  }

  /** Normaliza texto para busca: minúsculas e sem acentos. */
  function fold(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  }

  function plural(n, one, many) { return n === 1 ? one : many; }

  V.util = { uid, clamp, deepClone, debounce, groupBy, fold, plural };
})(globalThis.Vitral = globalThis.Vitral || {});
