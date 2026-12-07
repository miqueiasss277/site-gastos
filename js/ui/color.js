/*
 * Matemática de cores para o seletor de cor de destaque. A partir de qualquer
 * cor escolhida, gera variações que mantêm o contraste exigido pela WCAG:
 * texto em botões (4,5:1), texto colorido sobre o vidro (4,5:1) e marcas de
 * gráfico (3:1).
 */
(function (V) {
  'use strict';

  function hexToRgb(hex) {
    const h = hex.replace('#', '');
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }

  function rgbToHex(rgb) {
    return '#' + rgb.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');
  }

  function channel(v) {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }

  function luminance(hex) {
    const [r, g, b] = hexToRgb(hex);
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  }

  function contrast(a, b) {
    const la = luminance(a); const lb = luminance(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  }

  function mix(a, b, t) {
    const x = hexToRgb(a); const y = hexToRgb(b);
    return rgbToHex(x.map((v, i) => v + (y[i] - v) * t));
  }

  function rgba(hex, alpha) {
    const [r, g, b] = hexToRgb(hex);
    return 'rgba(' + r + ', ' + g + ', ' + b + ', ' + alpha + ')';
  }

  function rgbToHsl([r, g, b]) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b); const min = Math.min(r, g, b);
    let h = 0; let s = 0; const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return [h, s, l];
  }

  function hslToRgb([h, s, l]) {
    const k = (n) => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return [f(0) * 255, f(8) * 255, f(4) * 255];
  }

  function rotate(hex, deg) {
    const [h, s, l] = rgbToHsl(hexToRgb(hex));
    return rgbToHex(hslToRgb([(h + deg + 360) % 360, s, l]));
  }

  /** Escurece (ou clareia) a cor aos poucos até atingir o contraste mínimo. */
  function ensureContrast(fg, bg, min, direction) {
    const target = direction === 'lighter' ? '#ffffff' : '#000000';
    for (let i = 0; i <= 40; i++) {
      const c = mix(fg, target, i / 40);
      if (contrast(c, bg) >= min) return c;
    }
    return target;
  }

  function isHex(v) { return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v); }

  /**
   * Tom dos brilhos do fundo (aurora). No tema claro o brilho nunca fica escuro
   * demais e no escuro nunca fica claro demais, para que textos sobre o fundo e
   * sobre o vidro mantenham contraste de 4,5:1 com qualquer cor escolhida.
   */
  function blobTone(hex, light) {
    const ok = light ? (c) => luminance(c) >= 0.35 : (c) => luminance(c) <= 0.08;
    if (ok(hex)) return hex;
    const target = light ? '#ffffff' : '#000000';
    for (let i = 1; i <= 40; i++) {
      const c = mix(hex, target, i / 40);
      if (ok(c)) return c;
    }
    return target;
  }

  /** Variações da cor de destaque para um tema (claro/escuro). */
  function deriveAccent(input, theme) {
    const hex = isHex(input) ? input.toLowerCase() : '#2563eb';
    const light = theme !== 'dark';
    const surface = light ? '#f7f9fc' : '#141b2e';
    const WHITE = '#ffffff';
    const INK = '#0b1220';

    let base = hex;
    let on = WHITE;
    const cWhite = contrast(hex, WHITE);
    if (cWhite < 4.5) {
      if (cWhite >= 2.4) base = ensureContrast(hex, WHITE, 4.5, 'darker');
      else { on = INK; if (contrast(hex, INK) < 4.5) base = ensureContrast(hex, INK, 4.5, 'lighter'); }
    }
    const strong = on === WHITE ? ensureContrast(mix(base, '#000000', 0.14), WHITE, 4.5, 'darker') : mix(base, '#000000', 0.1);
    const hero = ensureContrast(mix(hex, '#000000', 0.08), WHITE, 5, 'darker');

    return {
      '--accent': base,
      '--accent-strong': strong,
      '--accent-hero': hero,
      '--on-accent': on,
      '--accent-text': ensureContrast(hex, surface, 4.6, light ? 'darker' : 'lighter'),
      '--accent-chart': ensureContrast(hex, surface, 3.1, light ? 'darker' : 'lighter'),
      '--accent-soft': rgba(hex, light ? 0.13 : 0.2),
      '--accent-ring': rgba(hex, 0.4),
      '--blob1': rgba(blobTone(hex, light), 0.3),
      '--blob2': rgba(blobTone(rotate(hex, 48), light), light ? 0.2 : 0.22),
      '--blob3': rgba(blobTone(rotate(hex, -52), light), 0.2),
    };
  }

  /** Cor do ícone sobre um quadrado colorido (branco ou quase preto). */
  function inkOn(bg) {
    return contrast(bg, '#ffffff') >= 3 ? '#ffffff' : '#0b1220';
  }

  V.color = { hexToRgb, rgbToHex, luminance, contrast, mix, rgba, rotate, ensureContrast, blobTone, deriveAccent, inkOn, isHex };
})(globalThis.Vitral = globalThis.Vitral || {});
