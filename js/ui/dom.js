/*
 * Utilidades de DOM seguras.
 *
 * html`...` é um template que ESCAPA automaticamente todo valor interpolado,
 * então textos digitados pelo usuário nunca viram HTML (proteção contra XSS).
 * Só conteúdo marcado com raw() (ícones e marcação fixa do próprio app) entra
 * sem escape.
 */
(function (V) {
  'use strict';

  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' };

  function esc(v) { return String(v).replace(/[&<>"'`]/g, (c) => ESC[c]); }

  class Safe {
    constructor(s) { this.s = s; }
    toString() { return this.s; }
  }

  function render(v) {
    if (v == null || v === false || v === true) return '';
    if (v instanceof Safe) return v.s;
    if (Array.isArray(v)) return v.map(render).join('');
    return esc(v);
  }

  function html(strings, ...vals) {
    let out = strings[0];
    for (let i = 0; i < vals.length; i++) out += render(vals[i]) + strings[i + 1];
    return new Safe(out);
  }

  function raw(s) { return new Safe(String(s)); }

  function mount(el, content) { el.innerHTML = render(content); }

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  /** Delegação de eventos: on(root, 'click', '[data-action]', (e, el) => ...) */
  function on(root, event, selector, handler) {
    root.addEventListener(event, (e) => {
      const target = e.target instanceof Element ? e.target.closest(selector) : null;
      if (target && root.contains(target)) handler(e, target);
    });
  }

  function icon(name, cls) { return V.icons.svg(name, cls); }

  // ---------- Avisos (toast) ----------

  function toast(message, opts) {
    const o = opts || {};
    const host = $('#toasts');
    if (!host) return () => {};
    const el = document.createElement('div');
    el.className = 'toast ' + (o.type || 'good');
    el.innerHTML = render(html`${icon(o.icon || (o.type === 'critical' ? 'alert' : o.type === 'info' ? 'info' : 'check-circle'))}<span class="msg"></span>`);
    el.querySelector('.msg').textContent = message;
    let timer = 0;
    const close = () => { clearTimeout(timer); el.remove(); };
    if (o.action) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = o.action.label;
      b.addEventListener('click', () => { close(); o.action.run(); });
      el.appendChild(b);
    }
    host.appendChild(el);
    while (host.children.length > 3) host.firstElementChild.remove();
    timer = setTimeout(close, o.duration || (o.action ? 7000 : 4000));
    return close;
  }

  // ---------- Modal (usa <dialog> nativo: foco preso, Esc fecha) ----------

  let seq = 0;

  function openModal(o) {
    const dlg = document.createElement('dialog');
    dlg.className = 'modal ' + (o.size || '');
    const id = 'dlg' + (++seq);
    dlg.setAttribute('aria-labelledby', id + '-t');
    dlg.innerHTML = render(html`
      <div class="modal-head">
        <h2 id="${id}-t">${o.title}</h2>
        <button type="button" class="btn btn-ghost btn-icon btn-sm" data-close aria-label="Fechar">${icon('x')}</button>
      </div>
      <div class="modal-body">${o.body}</div>
      ${o.footer ? html`<div class="modal-foot">${o.footer}</div>` : ''}`);
    document.body.appendChild(dlg);
    const close = (value) => { if (dlg.open) dlg.close(value || ''); };
    dlg.addEventListener('close', () => {
      dlg.remove();
      if (o.onClose) o.onClose(dlg.returnValue);
    });
    dlg.addEventListener('click', (e) => {
      if (e.target instanceof Element && e.target.closest('[data-close]')) close();
    });
    dlg.showModal();
    if (o.onMount) o.onMount(dlg, close);
    const auto = dlg.querySelector('[autofocus]');
    if (auto) auto.focus();
    return { el: dlg, close };
  }

  function confirmDialog(o) {
    return new Promise((resolve) => {
      let result = false;
      openModal({
        title: o.title,
        size: 'narrow',
        body: html`<p class="muted" style="font-size:15px">${o.message}</p>${o.extra || ''}`,
        footer: html`<button type="button" class="btn" data-close>${o.cancelLabel || 'Cancelar'}</button>
          <button type="button" class="btn ${o.danger ? 'btn-danger' : 'btn-primary'}" data-ok autofocus>${o.confirmLabel || 'Confirmar'}</button>`,
        onMount(dlg, close) {
          dlg.querySelector('[data-ok]').addEventListener('click', () => { result = true; close('ok'); });
        },
        onClose() { resolve(result); },
      });
    });
  }

  /** Pergunta com várias opções. Resolve com o value escolhido ou null. */
  function choiceDialog(o) {
    return new Promise((resolve) => {
      let result = null;
      openModal({
        title: o.title,
        size: 'narrow',
        body: html`<p class="muted" style="font-size:15px">${o.message}</p>`,
        footer: html`<button type="button" class="btn left" data-close>Cancelar</button>
          ${o.options.map((opt, i) => html`<button type="button" class="btn ${opt.danger ? 'btn-danger' : i === o.options.length - 1 ? 'btn-primary' : ''}" data-value="${opt.value}">${opt.label}</button>`)}`,
        onMount(dlg, close) {
          on(dlg, 'click', '[data-value]', (e, b) => { result = b.dataset.value; close('ok'); });
        },
        onClose() { resolve(result); },
      });
    });
  }

  // ---------- Arquivos ----------

  function download(filename, content, mime) {
    const blob = new Blob([content], { type: mime || 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function pickFile(accept) {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = accept;
      input.addEventListener('change', () => resolve(input.files && input.files[0] ? input.files[0] : null));
      input.click();
    });
  }

  function readFile(file, maxBytes) {
    if (maxBytes && file.size > maxBytes) return Promise.reject(new Error('Arquivo grande demais.'));
    return file.text();
  }

  // ---------- Campos de valor (máscara de app bancário) ----------

  /** Digitar 1, 2, 3, 4 mostra 12,34. Colar "1.234,56" também funciona. */
  function bindMoney(input) {
    if (input.dataset.moneyBound) return;
    input.dataset.moneyBound = '1';
    const allowNeg = input.hasAttribute('data-negative');
    const format = () => {
      const neg = allowNeg && /[-−]/.test(input.value);
      const digits = input.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 13);
      const cents = digits ? Number(digits) : 0;
      input.value = cents ? (neg ? '-' : '') + V.money.toInput(cents) : (neg ? '-' : '');
      try { input.setSelectionRange(input.value.length, input.value.length); } catch (e) { /* alguns tipos não suportam */ }
    };
    input.addEventListener('input', format);
    input.addEventListener('paste', (e) => {
      const text = (e.clipboardData || window.clipboardData).getData('text');
      const c = V.money.parse(text);
      if (c == null) return;
      e.preventDefault();
      input.value = (c < 0 && allowNeg ? '-' : '') + V.money.toInput(Math.abs(c));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      input.dispatchEvent(new Event('money', { bubbles: true }));
    });
  }

  function readMoney(input) {
    if (!input) return null;
    const v = input.value.trim();
    if (!v || v === '-') return null;
    return V.money.parse(v);
  }

  function setInvalid(el, invalid) {
    if (!el) return;
    if (invalid) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid');
  }

  V.dom = { esc, html, raw, render, mount, $, $$, on, icon, toast, openModal, confirmDialog, choiceDialog, download, pickFile, readFile, bindMoney, readMoney, setInvalid, Safe };
})(globalThis.Vitral = globalThis.Vitral || {});
