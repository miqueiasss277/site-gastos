/*
 * Estado da aplicação e persistência.
 *
 * Os dados ficam no localStorage do navegador (chave "vitral:dados:v1"), com
 * uma cópia de segurança a cada 12 horas ("vitral:dados:v1:backup"). A gravação passa
 * por um "adaptador": para usar um banco de dados com login, basta trocar
 * LocalAdapter por um adaptador que chame a sua API (ver docs/ARQUITETURA.md).
 *
 * Modo de teste: com ?hoje=AAAA-MM-DD na URL (ou pelo menu Configurações), o
 * app simula outra data numa cópia temporária dos dados, guardada só nesta aba
 * (sessionStorage). Seus dados reais não são alterados.
 */
(function (V) {
  'use strict';

  const D = V.dates;
  const S = V.schema;

  const KEYS = {
    data: 'vitral:dados:v1',
    backup: 'vitral:dados:v1:backup',
    prefs: 'vitral:preferencias',
    sandbox: 'vitral:modo-teste',
    legacy: 'minhas-despesas-v1',
  };
  const BACKUP_EVERY_MS = 12 * 60 * 60 * 1000;

  function safeGet(storage, key) {
    try { return storage.getItem(key); } catch (e) { return null; }
  }

  /** Adaptador padrão: localStorage. Interface: load(), save(json), loadBackup(), saveBackup(json). */
  const LocalAdapter = {
    name: 'Navegador (localStorage)',
    load() { return safeGet(localStorage, KEYS.data); },
    save(json) { localStorage.setItem(KEYS.data, json); },
    loadBackup() {
      const raw = safeGet(localStorage, KEYS.backup);
      if (!raw) return null;
      try { return JSON.parse(raw); } catch (e) { return null; }
    },
    saveBackup(json) {
      try { localStorage.setItem(KEYS.backup, JSON.stringify({ at: new Date().toISOString(), data: json })); } catch (e) { /* sem espaço: ignora o backup */ }
    },
  };

  const Store = {
    state: null,
    adapter: LocalAdapter,
    sandbox: null,
    status: { ok: true, message: '' },
    recovered: false,
    isNew: false,
    undoEntry: null,
    listeners: new Set(),

    init() {
      this.sandbox = readSandbox();
      if (this.sandbox) D.clock.override = this.sandbox.date;

      let raw = null;
      if (this.sandbox && this.sandbox.data) {
        raw = this.sandbox.data;
      } else {
        const txt = this.adapter.load();
        if (txt) {
          try { raw = JSON.parse(txt); } catch (e) {
            const bak = this.adapter.loadBackup();
            if (bak && bak.data) {
              try { raw = JSON.parse(bak.data); this.recovered = true; } catch (e2) { raw = null; }
            }
          }
        }
      }
      this.isNew = !raw;
      this.state = raw ? S.normalize(raw) : S.emptyState();
      if (this.sandbox) this.save();

      window.addEventListener('storage', (e) => {
        if (this.sandbox || e.key !== KEYS.data || !e.newValue) return;
        try {
          this.state = S.normalize(JSON.parse(e.newValue));
          this.notify({ external: true });
        } catch (err) { /* ignora valor inválido vindo de outra aba */ }
      });
      try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* opcional */ }
    },

    save() {
      this.state.meta.updatedAt = new Date().toISOString();
      try {
        if (this.sandbox) {
          sessionStorage.setItem(KEYS.sandbox, JSON.stringify({ date: this.sandbox.date, data: this.state }));
          this.status = { ok: true, message: 'Modo de teste: alterações só nesta aba' };
        } else {
          const json = JSON.stringify(this.state);
          this.adapter.save(json);
          const bak = this.adapter.loadBackup();
          if (!bak || Date.now() - Date.parse(bak.at) > BACKUP_EVERY_MS) this.adapter.saveBackup(json);
          this.status = { ok: true, message: 'Salvo neste navegador' };
        }
      } catch (e) {
        this.status = { ok: false, message: 'Não foi possível salvar (armazenamento cheio ou bloqueado). Exporte um backup.' };
      }
      return this.status.ok;
    },

    /**
     * Aplica uma alteração ao estado, grava e avisa a interface.
     * opts.undo: guarda uma cópia para o botão "Desfazer".
     */
    commit(mutator, opts) {
      const o = opts || {};
      const snapshot = o.undo ? JSON.stringify(this.state) : null;
      const result = mutator(this.state);
      this.save();
      if (snapshot) this.undoEntry = { label: o.undo, snapshot };
      this.notify(o);
      return result;
    },

    canUndo() { return !!this.undoEntry; },

    undo() {
      if (!this.undoEntry) return false;
      this.state = S.normalize(JSON.parse(this.undoEntry.snapshot));
      this.undoEntry = null;
      this.save();
      this.notify({ undo: true });
      return true;
    },

    replace(newState) {
      this.state = newState;
      this.undoEntry = null;
      this.save();
      this.notify({ replaced: true });
    },

    subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); },

    notify(info) { for (const fn of this.listeners) fn(info || {}); },

    // ----- Modo de teste (data simulada) -----

    enterSandbox(date) {
      sessionStorage.setItem(KEYS.sandbox, JSON.stringify({ date, data: this.sandbox ? this.state : JSON.parse(JSON.stringify(this.state)) }));
      reloadWithout('hoje');
    },

    exitSandbox() {
      try { sessionStorage.removeItem(KEYS.sandbox); } catch (e) { /* ok */ }
      reloadWithout('hoje');
    },

    // ----- Preferências visuais (separadas dos dados financeiros) -----

    prefs() {
      try { return JSON.parse(safeGet(localStorage, KEYS.prefs) || '{}') || {}; } catch (e) { return {}; }
    },

    setPrefs(patch) {
      const next = Object.assign(this.prefs(), patch);
      try { localStorage.setItem(KEYS.prefs, JSON.stringify(next)); } catch (e) { /* ok */ }
      return next;
    },

    // ----- Dados da versão anterior do site -----

    legacyData() {
      const raw = safeGet(localStorage, KEYS.legacy);
      if (!raw) return null;
      try {
        const data = JSON.parse(raw);
        return data && Array.isArray(data.items) ? data : null;
      } catch (e) { return null; }
    },

    keys: KEYS,
  };

  function readSandbox() {
    let sb = null;
    try { sb = JSON.parse(safeGet(sessionStorage, KEYS.sandbox) || 'null'); } catch (e) { sb = null; }
    const q = new URLSearchParams(location.search).get('hoje');
    if (q && D.isISO(q)) {
      sb = { date: q, data: sb && sb.data ? sb.data : null };
      try { sessionStorage.setItem(KEYS.sandbox, JSON.stringify(sb)); } catch (e) { /* ok */ }
      // Tira o parâmetro da barra de endereço: o modo de teste já ficou guardado nesta aba.
      try {
        const url = new URL(location.href);
        url.searchParams.delete('hoje');
        history.replaceState(null, '', url.href);
      } catch (e) { /* ok */ }
    }
    return sb && D.isISO(sb.date) ? sb : null;
  }

  function reloadWithout(param) {
    const url = new URL(location.href);
    url.searchParams.delete(param);
    if (url.href === location.href) location.reload();
    else location.replace(url.href);
  }

  V.store = Store;
  V.LocalAdapter = LocalAdapter;
})(globalThis.Vitral = globalThis.Vitral || {});
