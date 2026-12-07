/*
 * Executado no <head>, antes da primeira pintura: aplica o tema e as cores
 * salvos para a página não "piscar" no tema errado ao carregar.
 */
(function () {
  'use strict';
  try {
    var prefs = JSON.parse(localStorage.getItem('vitral:preferencias') || '{}') || {};
    var cache = prefs.cache || {};
    var root = document.documentElement;
    var theme = prefs.theme === 'light' || prefs.theme === 'dark'
      ? prefs.theme
      : (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    root.setAttribute('data-theme', theme);
    root.setAttribute('data-scheme', /^(aurora|nevoa|solido)$/.test(prefs.scheme) ? prefs.scheme : 'aurora');
    if (cache.vars && cache.theme === theme) {
      Object.keys(cache.vars).forEach(function (k) {
        if (/^--[a-z0-9-]+$/.test(k) && /^[#(),.\w\s-]+$/.test(String(cache.vars[k]))) root.style.setProperty(k, cache.vars[k]);
      });
    }
  } catch (e) { /* sem preferências salvas */ }
})();
