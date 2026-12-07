/* Tela: Configurações (aparência, contas, categorias, alertas, dados e modo de teste). */
(function (V) {
  'use strict';

  const { html, raw, icon, on, openModal, toast, readMoney, setInvalid, confirmDialog } = V.dom;
  const M = V.money;
  const D = V.dates;
  const F = V.finance;
  const S = V.schema;
  const UI = V.ui;
  const store = () => V.store;
  const undo = () => ({ label: 'Desfazer', run: () => store().undo() });

  function render(root, ctx) {
    const { state, today } = ctx;
    const prefs = V.theme.current();
    const bal = F.balances(state, today);
    const sandbox = store().sandbox;
    const legacy = store().legacyData();
    const usedKB = (() => { try { return Math.round(((localStorage.getItem(store().keys.data) || '').length * 2) / 1024); } catch (e) { return 0; } })();
    const cats = (kind) => state.categories.filter((c) => c.kind === kind);

    root.innerHTML = V.dom.render(html`
      <div class="grid">
        <section class="card glass span-6" aria-labelledby="set-look">
          <div class="card-head"><div><h2 class="card-title" id="set-look">Aparência</h2><p class="card-sub">Aplicada na hora e salva automaticamente</p></div>
            <button type="button" class="btn btn-sm" data-set="picker">${icon('palette')}Mais opções</button></div>
          <div class="stack" style="gap:16px">
            <div class="field"><span class="label" id="set-theme-l">Tema</span>
              <div class="segmented block" role="radiogroup" aria-labelledby="set-theme-l">
                ${[['light', 'sun', 'Claro'], ['dark', 'moon', 'Escuro'], ['auto', 'refresh', 'Automático']].map(([k, ic, l]) => html`<label><input type="radio" name="set-theme" value="${k}" ${prefs.theme === k ? 'checked' : ''}><span>${icon(ic)}${l}</span></label>`)}
              </div></div>
            <div class="field"><span class="label" id="set-accent-l">Cor de destaque</span>
              <div class="swatches" role="radiogroup" aria-labelledby="set-accent-l">
                ${V.theme.PRESETS.map(([n, c]) => html`<label class="swatch" title="${n}"><input type="radio" name="set-accent" value="${c}" ${prefs.accent.toLowerCase() === c ? 'checked' : ''}><span style="background:${raw(c)}" aria-label="${n}"></span></label>`)}
              </div>
              <p class="help">Em “Mais opções” você escolhe qualquer cor e o estilo do fundo (aurora, névoa ou sólido). O contraste do texto é ajustado sozinho.</p></div>
          </div>
        </section>

        <section class="card glass span-6" aria-labelledby="set-alert">
          <div class="card-head"><div><h2 class="card-title" id="set-alert">Alertas</h2><p class="card-sub">Orçamentos, teto mensal e limite dos cartões</p></div></div>
          <div class="field"><label for="set-thr">Avisar quando atingir</label>
            <div class="row" style="flex-wrap:nowrap"><input type="range" id="set-thr" min="50" max="100" step="5" value="${state.settings.alertThreshold}" style="flex:1;accent-color:var(--accent-strong)">
              <output for="set-thr" class="strong num" style="min-width:48px;text-align:right" data-thr-out>${state.settings.alertThreshold}%</output></div>
            <p class="help">Os limites por categoria ficam em <a href="#/orcamentos">Orçamentos</a>.</p></div>
          <hr class="divider" style="margin:16px 0">
          <div class="stack" style="gap:6px">
            <span class="eyebrow">Atalhos de teclado</span>
            <p class="small"><kbd>N</kbd> novo lançamento · <kbd>/</kbd> buscar lançamentos · <kbd>Esc</kbd> fechar janelas</p>
          </div>
        </section>

        <section class="card glass span-6" aria-labelledby="set-acc">
          <div class="card-head"><div><h2 class="card-title" id="set-acc">Contas</h2><p class="card-sub">Onde o dinheiro fica: conta corrente, poupança, carteira...</p></div>
            <button type="button" class="btn btn-sm btn-primary" data-set="acc-new">${icon('plus')}Nova conta</button></div>
          <div class="list">${state.accounts.map((a) => html`<div class="list-item">
            ${UI.colorTile(a.color, a.type === 'carteira' ? 'wallet' : a.type === 'poupanca' ? 'piggy' : a.type === 'investimento' ? 'trend' : 'bank', 'sm')}
            <span class="grow"><span class="title">${a.name}${a.archived ? html` <span class="chip tag">arquivada</span>` : ''}</span><span class="meta">${S.ACCOUNT_TYPES[a.type]} · saldo inicial ${M.format(a.initialBalance)}</span></span>
            <span class="amount ${(bal.byAccount[a.id] || 0) < 0 ? 'neg' : ''}">${M.format(bal.byAccount[a.id] || 0)}<small>saldo hoje</small></span>
            <button type="button" class="btn btn-ghost btn-icon btn-sm" data-set="acc-edit" data-id="${a.id}" aria-label="Editar ${a.name}">${icon('edit')}</button>
          </div>`)}</div>
        </section>

        <section class="card glass span-6" aria-labelledby="set-cat">
          <div class="card-head"><div><h2 class="card-title" id="set-cat">Categorias</h2><p class="card-sub">Ícone, cor e subcategorias</p></div>
            <button type="button" class="btn btn-sm btn-primary" data-set="cat-new">${icon('plus')}Nova categoria</button></div>
          ${['expense', 'income'].map((k) => html`<div style="margin-bottom:12px"><span class="eyebrow">${k === 'expense' ? 'Despesas' : 'Receitas'}</span>
            <div class="cat-chips">${cats(k).map((c) => html`<button type="button" class="cat-chip" data-set="cat-edit" data-id="${c.id}" title="Editar ${c.name}">${UI.catTile(c, 'xs')}<span>${c.name}</span></button>`)}</div></div>`)}
        </section>

        <section class="card glass span-7" aria-labelledby="set-data">
          <div class="card-head"><div><h2 class="card-title" id="set-data">Dados e backup</h2><p class="card-sub">${state.transactions.length} lançamentos · ${usedKB ? usedKB + ' KB usados no navegador' : 'armazenados no navegador'}</p></div></div>
          ${V.dataio.panel({ extra: html`
            ${legacy ? html`<button type="button" class="io-btn" data-io="legacy">${icon('history')}<span><b>Trazer dados do site antigo</b><small>Encontramos registros salvos pela versão anterior</small></span></button>` : ''}
            <button type="button" class="io-btn" data-io="sample">${icon('flask')}<span><b>Carregar dados de exemplo</b><small>Explore o app com 6 meses de movimentação</small></span></button>
            <button type="button" class="io-btn danger" data-io="reset">${icon('trash')}<span><b>Apagar todos os dados</b><small>Começar do zero neste navegador</small></span></button>` })}
        </section>

        <section class="card glass span-5 ${sandbox ? 'banner-test' : ''}" aria-labelledby="set-test">
          <div class="card-head"><div><h2 class="card-title" id="set-test">Modo de teste (simular data)</h2>
            <p class="card-sub">Para testar créditos automáticos, vencimentos e faturas</p></div>${sandbox ? UI.status('warning', 'Ativo') : ''}</div>
          ${sandbox ? html`<div class="stack" style="gap:12px">
              <p class="small">Data simulada: <b>${D.formatLong(sandbox.date)}</b>. As alterações ficam só nesta aba; seus dados reais não mudam.</p>
              <div class="row">
                <button type="button" class="btn btn-sm" data-set="sim" data-days="1">+1 dia</button>
                <button type="button" class="btn btn-sm" data-set="sim" data-days="7">+7 dias</button>
                <button type="button" class="btn btn-sm" data-set="sim" data-months="1">+1 mês</button>
                <button type="button" class="btn btn-sm" data-set="sim" data-months="3">+3 meses</button>
              </div>
              <form class="row" data-sim-form><label class="sr-only" for="sim-date">Outra data</label><input type="date" id="sim-date" class="input input-sm" value="${sandbox.date}" style="max-width:180px"><button type="submit" class="btn btn-sm">Ir para a data</button></form>
              <button type="button" class="btn btn-primary" data-set="sim-exit">${icon('x')}Sair do modo de teste</button>
            </div>`
            : html`<div class="stack" style="gap:12px">
              <p class="small">Abre uma <b>cópia temporária</b> dos seus dados com outra data como “hoje”. Avance alguns dias ou meses e veja os créditos das entradas fixas e os débitos automáticos sendo lançados. Ao sair, tudo volta ao normal.</p>
              <form class="row" data-sim-form><label class="sr-only" for="sim-date">Data simulada</label><input type="date" id="sim-date" class="input input-sm" value="${D.addMonths(today, 1)}" style="max-width:180px">
                <button type="submit" class="btn btn-sm btn-primary">${icon('flask')}Simular esta data</button></form>
              <p class="help">Também funciona pela URL: <code>?hoje=${D.addMonths(today, 1)}</code></p>
            </div>`}
        </section>

        <section class="card glass span-12" aria-labelledby="set-about">
          <div class="card-head"><div><h2 class="card-title" id="set-about">Privacidade e segurança</h2></div></div>
          <ul class="about-list small">
            <li>${icon('lock', 'ico-inline')} Nada é enviado para servidores: os dados ficam no armazenamento local deste navegador (${store().adapter.name}).</li>
            <li>${icon('shield', 'ico-inline')} Textos digitados são sempre tratados como texto (proteção contra XSS) e a página bloqueia scripts externos (CSP).</li>
            <li>${icon('database', 'ico-inline')} Uma cópia de segurança automática é guardada a cada 12 horas; mesmo assim, baixe backups de vez em quando.</li>
            <li>${icon('card', 'ico-inline')} Nunca informe número completo de cartão, senhas ou código de segurança.</li>
          </ul>
        </section>
      </div>`);

    // Aparência
    on(root, 'change', 'input[name="set-theme"]', (e, el) => { store().setPrefs({ theme: el.value }); V.theme.apply(); });
    on(root, 'change', 'input[name="set-accent"]', (e, el) => { store().setPrefs({ accent: el.value }); V.theme.apply(); });
    // Alertas
    const thr = root.querySelector('#set-thr');
    const out = root.querySelector('[data-thr-out]');
    thr.addEventListener('input', () => { out.textContent = thr.value + '%'; });
    thr.addEventListener('change', () => {
      const v = Math.min(100, Math.max(50, parseInt(thr.value, 10) || 80));
      store().commit((s) => { s.settings.alertThreshold = v; });
      toast('Alertas a partir de ' + v + '%');
    });
    // Dados
    V.dataio.bind(root);
    // Modo de teste
    const simForm = root.querySelector('[data-sim-form]');
    simForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const d = simForm.querySelector('input').value;
      if (!D.isISO(d)) { toast('Escolha uma data válida.', { type: 'critical' }); return; }
      store().enterSandbox(d);
    });
    on(root, 'click', '[data-set]', (e, b) => {
      const act = b.dataset.set;
      const st = store().state;
      if (act === 'picker') V.theme.openPicker();
      else if (act === 'acc-new') openAccountForm(null);
      else if (act === 'acc-edit') openAccountForm(st.accounts.find((a) => a.id === b.dataset.id));
      else if (act === 'cat-new') openCategoryForm(null);
      else if (act === 'cat-edit') openCategoryForm(st.categories.find((c) => c.id === b.dataset.id));
      else if (act === 'sim') {
        const base = store().sandbox ? store().sandbox.date : today;
        const next = b.dataset.months ? D.addMonths(base, +b.dataset.months) : D.addDays(base, +b.dataset.days);
        store().enterSandbox(next);
      } else if (act === 'sim-exit') store().exitSandbox();
    });
  }

  // ---------- Contas ----------

  function accountRefs(state, id) {
    return state.transactions.filter((t) => t.accountId === id && t.method !== 'credito').length
      + state.recurring.filter((r) => r.accountId === id).length
      + state.bills.filter((b) => b.accountId === id).length
      + state.cards.filter((c) => c.accountId === id || Object.values(c.payments).some((p) => p.accountId === id)).length
      + state.goals.filter((g) => g.accountId === id || g.contributions.some((c) => c.accountId === id)).length;
  }

  function openAccountForm(existing) {
    const state = store().state;
    const v = existing || { name: '', type: 'corrente', initialBalance: 0, color: S.PALETTE[state.accounts.length % S.PALETTE.length] };
    const refs = existing ? accountRefs(state, existing.id) : 0;
    const activeCount = state.accounts.filter((a) => !a.archived).length;
    openModal({
      title: existing ? 'Editar conta' : 'Nova conta',
      size: 'narrow',
      body: html`<form class="form" id="acc-form" novalidate>
        <div class="field"><label for="acc-label">Nome</label><input id="acc-label" name="label" class="input" maxlength="40" required value="${v.name}" placeholder="Ex.: Nubank, Poupança, Carteira" autocomplete="off" autofocus></div>
        <div class="field"><label for="acc-type">Tipo</label><select id="acc-type" name="type" class="input">${Object.entries(S.ACCOUNT_TYPES).map(([k, l]) => html`<option value="${k}" ${v.type === k ? 'selected' : ''}>${l}</option>`)}</select></div>
        <div class="field"><label for="acc-init">Saldo inicial</label>${UI.moneyInput('initialBalance', v.initialBalance, { id: 'acc-init', negative: true })}
          <p class="help">Saldo antes do primeiro lançamento registrado aqui. Use o sinal de menos para saldo negativo.</p></div>
        <fieldset class="field"><legend class="label">Cor</legend>
          <div class="swatches">${S.PALETTE.map((c, i) => html`<label class="swatch"><input type="radio" name="color" value="${c}" ${v.color === c ? 'checked' : ''}><span style="background:${raw(c)}" aria-label="Cor ${i + 1}"></span></label>`)}</div></fieldset>
        <p class="error-text" data-error role="alert"></p>
      </form>`,
      footer: html`${existing ? (refs
          ? html`<button type="button" class="btn left" data-archive ${!existing.archived && activeCount <= 1 ? html`disabled title="Mantenha pelo menos uma conta ativa"` : ''}>${icon('lock')}${existing.archived ? 'Reativar' : 'Arquivar'}</button>`
          : html`<button type="button" class="btn btn-danger left" data-delete ${state.accounts.length <= 1 ? 'disabled' : ''}>${icon('trash')}Excluir</button>`) : ''}
        <button type="button" class="btn" data-close>Cancelar</button><button type="submit" form="acc-form" class="btn btn-primary">${icon('check')}Salvar</button>`,
      onMount(dlg, close) {
        const form = dlg.querySelector('#acc-form');
        const el = form.elements;
        const err = form.querySelector('[data-error]');
        UI.bindMoneyInputs(form);
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          const name = el.label.value.replace(/\s+/g, ' ').trim().slice(0, 40);
          const initialBalance = readMoney(el.initialBalance) || 0;
          setInvalid(el.label, !name);
          if (!name) { err.textContent = 'Dê um nome para a conta.'; el.label.focus(); return; }
          if (Math.abs(initialBalance) > M.MAX_CENTS) { err.textContent = 'Valor inválido.'; return; }
          const data = { name, type: el.type.value, initialBalance, color: el.color.value || S.PALETTE[0] };
          store().commit((s) => {
            if (existing) { const a = s.accounts.find((x) => x.id === existing.id); if (a) Object.assign(a, data); }
            else s.accounts.push(Object.assign({ id: V.util.uid(), archived: false }, data));
          }, { undo: existing ? 'Edição de conta' : 'Nova conta' });
          close();
          toast(existing ? 'Conta atualizada' : 'Conta criada', { action: undo() });
        });
        const arch = dlg.querySelector('[data-archive]');
        if (arch) arch.addEventListener('click', () => {
          store().commit((s) => { const a = s.accounts.find((x) => x.id === existing.id); if (a) a.archived = !a.archived; }, { undo: 'Arquivar conta' });
          close();
          toast(existing.archived ? 'Conta reativada' : 'Conta arquivada: não aparece mais nos formulários', { action: undo() });
        });
        const del = dlg.querySelector('[data-delete]');
        if (del) del.addEventListener('click', async () => {
          const ok = await confirmDialog({ title: 'Excluir “' + existing.name + '”?', message: 'A conta não tem lançamentos e será removida.', confirmLabel: 'Excluir', danger: true });
          if (!ok) return;
          store().commit((s) => { s.accounts = s.accounts.filter((a) => a.id !== existing.id); }, { undo: 'Exclusão de conta' });
          close();
          toast('Conta excluída', { action: undo() });
        });
      },
    });
  }

  // ---------- Categorias ----------

  function openCategoryForm(existing) {
    const state = store().state;
    const v = existing || { name: '', kind: 'expense', icon: 'tag', color: S.PALETTE[state.categories.length % S.PALETTE.length], subcategories: [], budget: 0 };
    const isFallback = existing && S.FALLBACK[existing.kind] === existing.id;
    const uses = existing ? state.transactions.filter((t) => t.categoryId === existing.id).length : 0;
    openModal({
      title: existing ? 'Editar categoria' : 'Nova categoria',
      body: html`<form class="form" id="cat-form" novalidate>
        <div class="form-grid">
          <div class="field"><label for="cat-label">Nome</label><input id="cat-label" name="label" class="input" maxlength="40" required value="${v.name}" autocomplete="off" autofocus></div>
          <div class="field"><label for="cat-kind">Tipo</label><select id="cat-kind" name="kind" class="input" ${existing ? 'disabled' : ''}>
            <option value="expense" ${v.kind === 'expense' ? 'selected' : ''}>Despesa</option><option value="income" ${v.kind === 'income' ? 'selected' : ''}>Receita</option></select></div>
        </div>
        <fieldset class="field"><legend class="label">Ícone</legend>
          <div class="icon-grid">${S.ICONS_ALLOWED.map((n) => html`<label class="icon-opt"><input type="radio" name="icon" value="${n}" ${v.icon === n ? 'checked' : ''}><span aria-label="${n}">${icon(n)}</span></label>`)}</div></fieldset>
        <fieldset class="field"><legend class="label">Cor</legend>
          <div class="swatches">${S.PALETTE.map((c, i) => html`<label class="swatch"><input type="radio" name="color" value="${c}" ${v.color === c ? 'checked' : ''}><span style="background:${raw(c)}" aria-label="Cor ${i + 1}"></span></label>`)}</div></fieldset>
        <div class="field"><label for="cat-subs">Subcategorias</label><textarea id="cat-subs" name="subs" class="input" rows="2" maxlength="2000" placeholder="Separe por vírgulas. Ex.: Mercado, Restaurante, Delivery">${v.subcategories.join(', ')}</textarea></div>
        <div class="field" data-budget-field ${v.kind === 'expense' ? '' : 'hidden'}><label for="cat-budget">Orçamento mensal (opcional)</label>${UI.moneyInput('budget', v.budget || null, { id: 'cat-budget' })}</div>
        <p class="error-text" data-error role="alert"></p>
      </form>`,
      footer: html`${existing && !isFallback ? html`<button type="button" class="btn btn-danger left" data-delete>${icon('trash')}Excluir</button>` : ''}
        <button type="button" class="btn" data-close>Cancelar</button><button type="submit" form="cat-form" class="btn btn-primary">${icon('check')}Salvar</button>`,
      onMount(dlg, close) {
        const form = dlg.querySelector('#cat-form');
        const el = form.elements;
        const err = form.querySelector('[data-error]');
        UI.bindMoneyInputs(form);
        el.kind.addEventListener('change', () => { form.querySelector('[data-budget-field]').hidden = el.kind.value !== 'expense'; });
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          const name = el.label.value.replace(/\s+/g, ' ').trim().slice(0, 40);
          setInvalid(el.label, !name);
          if (!name) { err.textContent = 'Dê um nome para a categoria.'; el.label.focus(); return; }
          const kind = existing ? existing.kind : el.kind.value;
          const dup = state.categories.some((c) => c.kind === kind && c.id !== (existing && existing.id) && V.util.fold(c.name) === V.util.fold(name));
          if (dup) { err.textContent = 'Já existe uma categoria com esse nome.'; return; }
          const subs = Array.from(new Set(el.subs.value.split(/[,;\n]/).map((x) => x.replace(/\s+/g, ' ').trim().slice(0, 40)).filter(Boolean))).slice(0, 60);
          const data = { name, icon: el.icon.value || 'tag', color: el.color.value || S.PALETTE[0], subcategories: subs, budget: kind === 'expense' ? Math.max(0, Math.min(M.MAX_CENTS, readMoney(el.budget) || 0)) : 0 };
          store().commit((s) => {
            if (existing) { const c = s.categories.find((x) => x.id === existing.id); if (c) Object.assign(c, data); }
            else s.categories.push(Object.assign({ id: V.util.uid(), kind }, data));
          }, { undo: existing ? 'Edição de categoria' : 'Nova categoria' });
          close();
          toast(existing ? 'Categoria atualizada' : 'Categoria criada', { action: undo() });
        });
        const del = dlg.querySelector('[data-delete]');
        if (del) del.addEventListener('click', async () => {
          const fb = state.categories.find((c) => c.id === S.FALLBACK[existing.kind]);
          const ok = await confirmDialog({
            title: 'Excluir “' + existing.name + '”?',
            message: uses ? uses + ' ' + (uses === 1 ? 'lançamento será movido' : 'lançamentos serão movidos') + ' para “' + (fb ? fb.name : 'Outros') + '”, assim como entradas e contas fixas que usam esta categoria.' : 'A categoria não tem lançamentos e será removida.',
            confirmLabel: 'Excluir', danger: true,
          });
          if (!ok) return;
          store().commit((s) => {
            const target = S.FALLBACK[existing.kind];
            for (const t of s.transactions) if (t.categoryId === existing.id) t.categoryId = target;
            for (const r of s.recurring) if (r.categoryId === existing.id) r.categoryId = target;
            for (const b of s.bills) if (b.categoryId === existing.id) b.categoryId = target;
            s.categories = s.categories.filter((c) => c.id !== existing.id);
          }, { undo: 'Exclusão de categoria' });
          close();
          toast('Categoria excluída', { action: undo() });
        });
      },
    });
  }

  V.views = V.views || {};
  V.views.settings = { render, title: 'Configurações', subtitle: 'Aparência, contas, categorias e seus dados' };
})(globalThis.Vitral = globalThis.Vitral || {});
