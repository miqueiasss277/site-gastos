/*
 * Aplicação: navegação entre telas, renderização, motor de lançamentos
 * automáticos (entradas fixas e débitos automáticos), boas-vindas, avisos
 * no topo e atalhos de teclado.
 */
(function (V) {
  'use strict';

  const { html, icon, on, toast, openModal, render: toHTML, $ } = V.dom;
  const M = V.money;
  const D = V.dates;
  const F = V.finance;
  const R = V.recurring;
  const store = V.store;

  const ROUTES = [
    { id: 'painel', view: 'dashboard', label: 'Visão geral', short: 'Início', icon: 'dashboard' },
    { id: 'lancamentos', view: 'transactions', label: 'Lançamentos', short: 'Extrato', icon: 'list' },
    { id: 'recorrentes', view: 'recurring', label: 'Entradas fixas', short: 'Fixas', icon: 'repeat' },
    { id: 'cartoes', view: 'cards', label: 'Cartões', icon: 'card' },
    { id: 'orcamentos', view: 'budgets', label: 'Orçamentos', icon: 'budget' },
    { id: 'caixinhas', view: 'goals', label: 'Caixinhas', icon: 'piggy' },
    { id: 'fixas', view: 'bills', label: 'Contas e parcelas', icon: 'calendar' },
    { id: 'relatorios', view: 'reports', label: 'Relatórios', icon: 'chart' },
    { id: 'config', view: 'settings', label: 'Configurações', icon: 'settings' },
  ];
  const byId = new Map(ROUTES.map((r) => [r.id, r]));
  const TAB_ROUTES = ['painel', 'lancamentos', 'recorrentes'];
  const FOCUS_ATTRS = ['data-action', 'data-id', 'data-item', 'data-tx', 'data-rec', 'data-card-act', 'data-card', 'data-ref',
    'data-bill', 'data-group', 'data-goal', 'data-bud', 'data-cat', 'data-set', 'data-io', 'data-tab', 'data-period', 'data-months',
    'data-view', 'data-target', 'data-days', 'name', 'value'];

  const app = { route: null, month: null, params: {}, lastDay: null, renderQueued: false, focusSearch: false, dismissed: new Set() };

  // ---------- Navegação ----------

  function parseHash() {
    const h = location.hash.replace(/^#\/?/, '');
    const i = h.indexOf('?');
    const path = i >= 0 ? h.slice(0, i) : h;
    const params = {};
    if (i >= 0) for (const [k, v] of new URLSearchParams(h.slice(i + 1))) params[k] = v.slice(0, 100);
    return { route: byId.has(path) ? path : 'painel', params };
  }

  function go(route, params) {
    const q = params && Object.keys(params).length ? '?' + new URLSearchParams(params).toString() : '';
    const target = '#/' + route + q;
    if (location.hash === target) onRoute(); else location.hash = target;
  }

  function onRoute(initial) {
    const { route, params } = parseHash();
    const changed = route !== app.route;
    app.route = route;
    app.params = params;
    if (params.mes && D.isMonth(params.mes)) app.month = params.mes;
    render({ top: changed });
    if (Object.keys(params).length) {
      try { history.replaceState(null, '', '#/' + route); } catch (e) { /* file:// em alguns navegadores */ }
    }
    if (changed && initial !== true) {
      const h1 = $('#page-title');
      if (h1) h1.focus({ preventScroll: true });
    }
  }

  // ---------- Renderização ----------

  function focusSignatures(el, main) {
    if (!el || el === document.body || !main.contains(el)) return null;
    const out = [];
    if (el.id) out.push('#' + CSS.escape(el.id));
    const tag = el.tagName.toLowerCase();
    const parts = FOCUS_ATTRS.filter((a) => el.hasAttribute(a)).map((a) => '[' + a + '="' + CSS.escape(el.getAttribute(a)) + '"]');
    if (parts.length) out.push(tag + parts.join(''));
    if (el.getAttribute('aria-label')) out.push(tag + '[aria-label="' + CSS.escape(el.getAttribute('aria-label')) + '"]');
    return out.length ? out : null;
  }

  function restoreFocus(root, sigs) {
    for (const sel of sigs) {
      let target = null;
      try { target = root.querySelector(sel); } catch (e) { target = null; }
      if (target) { target.focus({ preventScroll: true }); return; }
    }
  }

  function makeCtx() {
    const state = store.state;
    return {
      state,
      today: D.clock.today(),
      maps: F.maps(state),
      month: app.month,
      route: app.route,
      go,
      rerender: () => render(),
      consumeParams() { const p = app.params; app.params = {}; return p; },
    };
  }

  function render(opts) {
    const o = opts || {};
    app.renderQueued = false;
    const def = byId.get(app.route) || ROUTES[0];
    const view = V.views[def.view];
    const main = $('#main');
    const sameRoute = main.dataset.route === def.id && !o.top;
    const y = window.scrollY;
    const sigs = sameRoute ? focusSignatures(document.activeElement, main) : null;
    const root = document.createElement('div');
    root.className = 'view view-' + def.id;
    main.dataset.route = def.id;
    main.replaceChildren(root);
    V.charts.hideTip();
    try {
      view.render(root, makeCtx());
    } catch (err) {
      console.error(err);
      root.innerHTML = toHTML(html`<div class="callout critical">${icon('alert-circle')}<div class="callout-body">
        <span><b>Algo deu errado ao montar esta tela.</b> Seus dados não foram alterados.</span>
        <span class="small">${String(err && err.message ? err.message : err)}</span>
        <div class="callout-actions"><button type="button" class="btn btn-sm" data-app="reload">Recarregar</button><a class="btn btn-sm" href="#/config">Ir para Configurações</a></div>
      </div></div>`);
    }
    app.params = {};
    $('#page-title').textContent = view.title || def.label;
    $('#page-subtitle').textContent = view.subtitle || subtitleFor(def.id);
    document.title = (view.title || def.label) + ' · Vitral Finanças';
    if (sameRoute) window.scrollTo(0, y); else if (o.top) window.scrollTo(0, 0);
    if (sigs) restoreFocus(root, sigs);
    if (app.focusSearch) {
      app.focusSearch = false;
      const q = root.querySelector('#f-q');
      if (q) q.focus();
    }
    updateNav();
    updateStatus();
  }

  function subtitleFor(id) {
    if (id === 'painel') {
      const today = D.clock.today();
      return D.capitalize(D.formatLong(today)) + (store.sandbox ? ' (data simulada)' : '');
    }
    if (id === 'lancamentos') return 'Extrato com filtros, busca e anotações';
    return '';
  }

  function queueRender() {
    if (app.renderQueued) return;
    app.renderQueued = true;
    requestAnimationFrame(() => { if (app.renderQueued) render(); });
  }

  // ---------- Casca: navegação lateral, barra inferior e status ----------

  function alertCount() {
    try {
      return F.alerts(store.state, D.clock.today()).filter((a) => a.level === 'critical' || a.level === 'warning').length;
    } catch (e) { return 0; }
  }

  function updateNav() {
    const count = alertCount();
    $('#nav').innerHTML = toHTML(ROUTES.map((r) => html`<a href="#/${r.id}" data-route="${r.id}" ${r.id === app.route ? html`aria-current="page"` : ''} ${r.id === 'painel' && count ? html`data-alert="1"` : ''} title="${r.label}">
      ${icon(r.icon)}<span>${r.label}</span>${r.id === 'painel' && count ? html`<span class="nav-count" aria-label="${count} alertas">${count}</span>` : ''}</a>`));
    const tab = (id) => {
      const r = byId.get(id);
      return html`<a href="#/${id}" ${app.route === id ? html`aria-current="page"` : ''}>${icon(r.icon)}<span>${r.short || r.label}</span></a>`;
    };
    const inMore = !TAB_ROUTES.includes(app.route);
    $('#tabbar').innerHTML = toHTML(html`${tab('painel')}${tab('lancamentos')}
      <button type="button" class="tab-add" data-action="new-expense" aria-label="Novo lançamento">${icon('plus')}</button>
      ${tab('recorrentes')}
      <button type="button" class="${inMore ? 'is-current' : ''}" data-app="more" aria-haspopup="dialog">${icon('menu')}<span>${inMore ? (byId.get(app.route).short || byId.get(app.route).label) : 'Mais'}</span></button>`);
  }

  function updateStatus() {
    const el = $('#save-status');
    if (!el) return;
    const st = store.status;
    el.classList.toggle('is-error', !st.ok);
    el.classList.toggle('is-test', !!store.sandbox);
    el.title = st.message || 'Salvo neste navegador';
    el.querySelector('.save-text').textContent = store.sandbox ? 'Modo de teste' : st.ok ? 'Salvo neste navegador' : 'Erro ao salvar';
  }

  function renderShell() {
    $('#brand-mark').innerHTML = V.icons.svg('logo');
    const dark = document.documentElement.dataset.theme === 'dark';
    $('#top-actions').innerHTML = toHTML(html`
      <button type="button" class="btn btn-ghost btn-icon" data-app="search" aria-label="Buscar lançamentos" title="Buscar (/)">${icon('search')}</button>
      <button type="button" class="btn btn-ghost btn-icon" data-app="theme" aria-label="${dark ? 'Usar tema claro' : 'Usar tema escuro'}" title="Tema claro ou escuro">${icon(dark ? 'sun' : 'moon')}</button>
      <button type="button" class="btn btn-ghost btn-icon" data-app="palette" aria-label="Personalizar cores" title="Cores e aparência">${icon('palette')}</button>
      <button type="button" class="btn btn-primary btn-new" data-action="new-expense" title="Novo lançamento (N)">${icon('plus')}<span class="btn-label">Novo lançamento</span></button>`);
  }

  function openMore() {
    openModal({
      title: 'Menu',
      size: 'narrow',
      body: html`<nav class="more-nav" aria-label="Todas as telas">${ROUTES.map((r) => html`<a href="#/${r.id}" data-close ${r.id === app.route ? html`aria-current="page"` : ''}>${icon(r.icon)}<span>${r.label}</span>${icon('chevron-right')}</a>`)}</nav>
        <div class="row" style="margin-top:14px">
          <button type="button" class="btn grow" data-app="theme" data-close>${icon('moon')}Tema claro/escuro</button>
          <button type="button" class="btn grow" data-app="palette" data-close>${icon('palette')}Cores</button>
        </div>`,
    });
  }

  // ---------- Avisos no topo ----------

  function renderBanners() {
    const host = $('#banners');
    if (!host) return;
    const items = [];
    const prefs = store.prefs();
    if (store.sandbox) {
      items.push(html`<div class="callout warning banner-test">${icon('flask')}<div class="callout-body">
        <span><b>Modo de teste</b> — “hoje” é ${D.formatBR(store.sandbox.date)}. As alterações ficam só nesta aba e não mexem nos seus dados.</span>
        <div class="callout-actions">
          <button type="button" class="btn btn-sm" data-banner="sim" data-days="1">+1 dia</button>
          <button type="button" class="btn btn-sm" data-banner="sim" data-months="1">+1 mês</button>
          <a class="btn btn-sm btn-ghost" href="#/config">Outra data</a>
          <button type="button" class="btn btn-sm btn-primary" data-banner="exit">Sair do modo de teste</button>
        </div></div></div>`);
    }
    if (!store.status.ok) {
      items.push(html`<div class="callout critical">${icon('alert-circle')}<div class="callout-body"><span><b>Não foi possível salvar.</b> ${store.status.message}</span>
        <div class="callout-actions"><button type="button" class="btn btn-sm" data-banner="backup">${icon('download')}Baixar backup agora</button></div></div></div>`);
    }
    if (store.recovered && !app.dismissed.has('recovered')) {
      items.push(html`<div class="callout warning">${icon('alert')}<div class="callout-body"><span>Os dados salvos estavam danificados e foram recuperados da <b>cópia de segurança automática</b>. Confira os últimos lançamentos.</span></div>
        <button type="button" class="btn btn-ghost btn-icon btn-sm" data-banner="dismiss" data-key="recovered" aria-label="Fechar aviso">${icon('x')}</button></div>`);
    }
    if (!store.sandbox && !prefs.legacyHandled && store.legacyData() && !app.dismissed.has('legacy')) {
      items.push(html`<div class="callout">${icon('history')}<div class="callout-body"><span>Encontramos dados da <b>versão anterior</b> deste site salvos no navegador. Quer trazê-los para o novo painel?</span>
        <div class="callout-actions"><button type="button" class="btn btn-sm btn-primary" data-banner="legacy">Importar dados antigos</button><button type="button" class="btn btn-sm btn-ghost" data-banner="legacy-no">Agora não</button></div></div></div>`);
    }
    const last = prefs.lastBackup ? Date.parse(prefs.lastBackup) : 0;
    const snooze = prefs.backupSnooze ? Date.parse(prefs.backupSnooze) : 0;
    const DAY = 86400000;
    if (!store.sandbox && !store.state.meta.sample && store.state.transactions.length >= 20 && Date.now() - last > 30 * DAY && Date.now() - snooze > 7 * DAY && !app.dismissed.has('backup')) {
      items.push(html`<div class="callout">${icon('database')}<div class="callout-body"><span>${last ? 'Seu último backup tem mais de 30 dias.' : 'Você ainda não baixou um backup.'} Os dados ficam só neste navegador: guarde uma cópia de vez em quando.</span>
        <div class="callout-actions"><button type="button" class="btn btn-sm btn-primary" data-banner="backup">${icon('download')}Baixar backup</button><button type="button" class="btn btn-sm btn-ghost" data-banner="snooze">Lembrar depois</button></div></div></div>`);
    }
    host.innerHTML = toHTML(items);
  }

  function bindBanners() {
    on($('#banners'), 'click', '[data-banner]', (e, b) => {
      const a = b.dataset.banner;
      if (a === 'exit') store.exitSandbox();
      else if (a === 'sim') {
        const base = store.sandbox ? store.sandbox.date : D.clock.today();
        store.enterSandbox(b.dataset.months ? D.addMonths(base, +b.dataset.months) : D.addDays(base, +b.dataset.days));
      } else if (a === 'backup') V.dataio.exportJSON();
      else if (a === 'snooze') { store.setPrefs({ backupSnooze: new Date().toISOString() }); renderBanners(); }
      else if (a === 'legacy') V.dataio.importLegacy();
      else if (a === 'legacy-no') { store.setPrefs({ legacyHandled: true }); renderBanners(); }
      else if (a === 'dismiss') { app.dismissed.add(b.dataset.key); renderBanners(); }
    });
    document.addEventListener('vitral:backup', renderBanners);
  }

  // ---------- Motor de lançamentos automáticos ----------

  function announce(created) {
    if (!created.length) return;
    const credits = created.filter((c) => c.kind === 'recorrente');
    const bills = created.filter((c) => c.kind === 'conta');
    const parts = [];
    if (credits.length === 1) parts.push(credits[0].tx.description + ' creditado automaticamente: ' + M.format(credits[0].tx.amount));
    else if (credits.length > 1) parts.push(credits.length + ' créditos automáticos lançados (' + M.format(M.sum(credits, (c) => c.tx.amount)) + ')');
    if (bills.length === 1) parts.push('débito automático de ' + bills[0].tx.description + ': ' + M.format(bills[0].tx.amount));
    else if (bills.length > 1) parts.push(bills.length + ' débitos automáticos lançados');
    const msg = parts.join(' · ');
    toast(msg.charAt(0).toUpperCase() + msg.slice(1), { icon: 'repeat', duration: 8000, action: { label: 'Ver', run: () => go('lancamentos', { periodo: 'mes' }) } });
  }

  /** Lança tudo o que venceu até hoje. Idempotente: rodar de novo não duplica. */
  function runEngine() {
    const today = D.clock.today();
    app.lastDay = today;
    let created = [];
    try { created = R.run(store.state, today); } catch (err) { console.error(err); return []; }
    if (created.length) {
      store.save();
      announce(created);
    }
    return created;
  }

  function checkDay() {
    const today = D.clock.today();
    if (today === app.lastDay) return;
    if (app.month === D.monthOf(app.lastDay)) app.month = D.monthOf(today);
    runEngine();
    render();
    renderBanners();
  }

  function onStoreChange(info) {
    if (info.replaced || info.external || info.undo) {
      const created = R.run(store.state, D.clock.today());
      if (created.length) { store.save(); announce(created); }
    }
    queueRender();
    renderBanners();
    updateStatus();
  }

  // ---------- Boas-vindas ----------

  function needsOnboarding() {
    const s = store.state;
    return !store.sandbox && !s.meta.onboarded && !s.transactions.length && !s.recurring.length && !s.cards.length;
  }

  function showOnboarding() {
    const legacy = store.legacyData();
    const sum = legacy ? V.legacy.summary(legacy) : null;
    let chosen = false;
    const option = (key, ic, title, text) => html`<button type="button" class="onb-option" data-onb="${key}"><span class="cat-tile" style="--tile:var(--accent-soft);--tile-ink:var(--accent-text)">${icon(ic)}</span><span><b>${title}</b><small>${text}</small></span>${icon('chevron-right')}</button>`;
    openModal({
      title: 'Boas-vindas ao Vitral',
      size: 'wide',
      body: html`<div class="stack" style="gap:16px">
        <p class="muted" style="font-size:15px">Controle de gastos com cara de banco digital, direto no navegador. Seus dados ficam só neste dispositivo — nada é enviado para servidores.</p>
        <div class="onb-grid" data-onb-choices>
          ${legacy && sum && sum.total ? option('legacy', 'history', 'Trazer meus dados do site antigo', sum.expenses + ' despesas, ' + sum.incomes + ' receitas e ' + sum.goals + ' metas encontradas') : ''}
          ${option('fresh', 'wallet', 'Começar do zero', 'Informe o saldo atual da sua conta e pronto')}
          ${option('sample', 'flask', 'Explorar com dados de exemplo', 'Seis meses de movimentação fictícia para conhecer tudo')}
          ${option('restore', 'upload', 'Restaurar um backup', 'Arquivo JSON exportado pelo app')}
        </div>
        <form class="form" id="onb-form" hidden novalidate>
          <div class="form-grid">
            <div class="field"><label for="onb-name">Nome da conta principal</label><input id="onb-name" name="label" class="input" maxlength="40" value="Conta corrente" autocomplete="off"></div>
            <div class="field"><label for="onb-bal">Saldo atual</label>${V.ui.moneyInput('balance', null, { id: 'onb-bal', negative: true })}
              <p class="help">Quanto tem na conta hoje. Outras contas e cartões podem ser cadastrados depois.</p></div>
          </div>
          <div class="row"><button type="button" class="btn" data-onb="back">Voltar</button><button type="submit" class="btn btn-primary">${icon('check')}Começar</button></div>
        </form>
      </div>`,
      onMount(dlg, close) {
        const form = dlg.querySelector('#onb-form');
        const choices = dlg.querySelector('[data-onb-choices]');
        V.ui.bindMoneyInputs(form);
        on(dlg, 'click', '[data-onb]', (e, b) => {
          const k = b.dataset.onb;
          if (k === 'fresh') { choices.hidden = true; form.hidden = false; form.elements.balance.focus(); }
          else if (k === 'back') { choices.hidden = false; form.hidden = true; }
          else if (k === 'sample') { chosen = true; close(); store.replace(V.sample.build(D.clock.today())); toast('Dados de exemplo carregados. Para começar de verdade: Configurações → Apagar todos os dados.', { icon: 'flask', duration: 8000 }); }
          else if (k === 'legacy') { chosen = true; close(); store.replace(V.legacy.convert(legacy, D.clock.today(), {})); store.setPrefs({ legacyHandled: true }); toast('Dados da versão anterior importados'); }
          else if (k === 'restore') { close(); V.dataio.importJSON(); }
        });
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          const name = form.elements.label.value.replace(/\s+/g, ' ').trim().slice(0, 40) || 'Conta corrente';
          const bal = V.dom.readMoney(form.elements.balance) || 0;
          chosen = true;
          store.commit((s) => {
            const acc = s.accounts[0];
            acc.name = name;
            acc.initialBalance = Math.max(-M.MAX_CENTS, Math.min(M.MAX_CENTS, bal));
            s.meta.onboarded = true;
          });
          close();
          toast('Tudo pronto! Que tal cadastrar seu salário ou bolsa como entrada fixa?', {
            duration: 9000, action: { label: 'Cadastrar', run: () => { go('recorrentes'); setTimeout(() => V.views.recurring.openForm(null), 50); } },
          });
        });
      },
      onClose() {
        if (!chosen && !store.state.meta.onboarded) store.commit((s) => { s.meta.onboarded = true; });
      },
    });
  }

  // ---------- Eventos globais e atalhos ----------

  function bindGlobal() {
    on(document, 'click', '[data-month]', (e, b) => {
      if (!D.isMonth(b.dataset.month)) return;
      app.month = b.dataset.month;
      render();
    });
    on(document, 'click', '[data-action]', (e, el) => {
      const id = el.dataset.id;
      switch (el.dataset.action) {
        case 'new-income': V.forms.openTransaction({ preset: { type: 'income' } }); break;
        case 'new-expense': V.forms.openTransaction({ preset: { type: 'expense' } }); break;
        case 'edit-tx': V.forms.openTransaction({ id }); break;
        case 'duplicate-tx': V.forms.openTransaction({ duplicateOf: id }); break;
        case 'delete-tx': V.forms.deleteTransaction(id); break;
        case 'toggle-tx': V.views.transactions.toggle(id); render(); break;
        default: break;
      }
    });
    on(document, 'change', '[data-action="check-item"]', (e, el) => V.forms.toggleChecklist(el.dataset.tx, el.dataset.item));
    on(document, 'click', '[data-app]', (e, b) => {
      const a = b.dataset.app;
      if (a === 'theme') V.theme.toggle();
      else if (a === 'palette') V.theme.openPicker();
      else if (a === 'more') openMore();
      else if (a === 'search') focusSearch();
      else if (a === 'reload') location.reload();
    });
    document.addEventListener('vitral:theme', renderShell);
    document.addEventListener('keydown', (e) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target;
      if (t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (document.querySelector('dialog[open]')) return;
      if (e.key === 'n' || e.key === 'N') { e.preventDefault(); V.forms.openTransaction(); }
      else if (e.key === '/') { e.preventDefault(); focusSearch(); }
    });
    window.addEventListener('hashchange', () => onRoute());
    document.addEventListener('visibilitychange', () => { if (!document.hidden) checkDay(); });
    window.addEventListener('focus', checkDay);
    setInterval(checkDay, 60 * 1000);
  }

  function focusSearch() {
    if (app.route === 'lancamentos') {
      const q = $('#f-q');
      if (q) { q.focus(); q.select(); }
      return;
    }
    app.focusSearch = true;
    go('lancamentos');
  }

  // ---------- Início ----------

  function init() {
    store.init();
    V.theme.init();
    app.lastDay = D.clock.today();
    app.month = D.monthOf(app.lastDay);
    renderShell();
    bindGlobal();
    bindBanners();
    runEngine();
    store.subscribe(onStoreChange);
    onRoute(true);
    renderBanners();
    if (needsOnboarding()) showOnboarding();
  }

  V.app = { init, go, render, showOnboarding, routes: ROUTES, state: app };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(globalThis.Vitral = globalThis.Vitral || {});
