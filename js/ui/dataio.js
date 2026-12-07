/*
 * Exportar e importar dados: CSV de lançamentos, backup completo em JSON,
 * dados de exemplo e migração da versão anterior do site. Toda importação
 * mostra uma prévia e pede confirmação antes de alterar os dados.
 */
(function (V) {
  'use strict';

  const { html, icon, on, openModal, toast, download, pickFile, readFile, confirmDialog } = V.dom;
  const M = V.money;
  const D = V.dates;
  const store = () => V.store;

  const CSV_MAX = 5 * 1024 * 1024;
  const JSON_MAX = 25 * 1024 * 1024;

  function byDate(a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }

  function exportCSV(list) {
    const state = store().state;
    const txs = (list || state.transactions).slice().sort(byDate);
    download('vitral-lancamentos-' + D.clock.today() + '.csv', V.csv.exportTransactions(state, txs), 'text/csv;charset=utf-8');
    toast(txs.length + ' ' + (txs.length === 1 ? 'lançamento exportado' : 'lançamentos exportados') + ' em CSV');
  }

  function exportJSON() {
    download('vitral-backup-' + D.clock.today() + '.json', V.backup.exportJSON(store().state), 'application/json');
    store().setPrefs({ lastBackup: new Date().toISOString() });
    toast('Backup completo baixado. Guarde o arquivo em local seguro.');
    document.dispatchEvent(new CustomEvent('vitral:backup'));
  }

  /** Substitui todos os dados, com opção de desfazer pelo aviso. */
  function replaceAll(newState, message) {
    const snapshot = JSON.stringify(store().state);
    store().replace(newState);
    toast(message, { action: { label: 'Desfazer', run: () => store().replace(V.schema.normalize(JSON.parse(snapshot))) }, duration: 9000 });
  }

  async function importCSV() {
    const file = await pickFile('.csv,text/csv,text/plain');
    if (!file) return;
    let text;
    try { text = await readFile(file, CSV_MAX); } catch (e) { toast('Não foi possível ler o arquivo (máximo de 5 MB).', { type: 'critical' }); return; }
    const res = V.csv.importTransactions(store().state, text);
    if (!res.transactions.length) {
      openModal({
        title: 'Nada para importar',
        size: 'narrow',
        body: html`<p class="muted">Nenhum lançamento válido foi encontrado no arquivo.</p>
          ${res.errors.length ? html`<ul class="small" style="margin-top:10px;padding-left:18px">${res.errors.slice(0, 8).map((e) => html`<li>Linha ${e.line}: ${e.message}</li>`)}</ul>` : ''}
          <p class="help" style="margin-top:10px">O arquivo precisa ter um cabeçalho com pelo menos as colunas “Data” e “Valor”. Use o CSV exportado pelo próprio app como modelo.</p>`,
        footer: html`<button type="button" class="btn btn-primary" data-close>Entendi</button>`,
      });
      return;
    }
    const dups = res.transactions.filter((t) => t._duplicate).length;
    let income = 0; let expense = 0;
    for (const t of res.transactions) { if (t.type === 'income') income += t.amount; else expense += t.amount; }
    const catNames = new Map(store().state.categories.concat(res.newCategories).map((c) => [c.id, c.name]));
    openModal({
      title: 'Importar lançamentos',
      size: 'wide',
      body: html`<div class="stack" style="gap:14px">
        <p class="muted">Arquivo <b>${file.name}</b>. Confira a prévia antes de importar.</p>
        <div class="stat-row">
          <div class="stat"><div class="lbl">Lançamentos</div><div class="val">${res.transactions.length}</div></div>
          <div class="stat"><div class="lbl">Entradas</div><div class="val num pos">${M.format(income)}</div></div>
          <div class="stat"><div class="lbl">Saídas</div><div class="val num">${M.format(expense)}</div></div>
        </div>
        ${dups ? html`<label class="check"><input type="checkbox" name="skipDup" checked> Ignorar ${dups} ${dups === 1 ? 'lançamento que parece duplicado' : 'lançamentos que parecem duplicados'} (mesma data, valor e descrição de um já existente)</label>` : ''}
        ${res.newCategories.length ? html`<p class="small">${icon('tag', 'ico-inline')} Novas categorias: ${res.newCategories.map((c) => c.name).join(', ')}</p>` : ''}
        ${res.errors.length ? html`<div class="callout warning">${icon('alert')}<div class="callout-body"><span><b>${res.errors.length} ${res.errors.length === 1 ? 'linha ignorada' : 'linhas ignoradas'}</b> por erro:</span>
          <span class="small">${res.errors.slice(0, 5).map((e) => 'linha ' + e.line + ' — ' + e.message).join(' · ')}${res.errors.length > 5 ? ' …' : ''}</span></div></div>` : ''}
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Forma</th><th class="num">Valor</th></tr></thead>
          <tbody>${res.transactions.slice(0, 8).map((t) => html`<tr>
            <td>${D.formatBR(t.date)}</td><td>${t.description}${t._duplicate ? html` <span class="chip tag">duplicado?</span>` : ''}</td>
            <td>${catNames.get(t.categoryId) || '—'}</td><td>${V.schema.METHODS[t.method]}</td>
            <td class="num ${t.type === 'income' ? 'pos' : ''}">${t.type === 'income' ? '+' : '−'}${M.format(t.amount)}</td></tr>`)}</tbody>
        </table></div>
        ${res.transactions.length > 8 ? html`<p class="help">… e mais ${res.transactions.length - 8}.</p>` : ''}
      </div>`,
      footer: html`<button type="button" class="btn" data-close>Cancelar</button><button type="button" class="btn btn-primary" data-ok>${icon('upload')}Importar</button>`,
      onMount(dlg, close) {
        dlg.querySelector('[data-ok]').addEventListener('click', () => {
          const skip = !!(dlg.querySelector('[name="skipDup"]') && dlg.querySelector('[name="skipDup"]').checked);
          const count = store().commit((s) => {
            for (const c of res.newCategories) if (!s.categories.some((x) => x.id === c.id)) s.categories.push(c);
            const list = res.transactions.filter((t) => !(skip && t._duplicate)).map((t) => {
              const x = Object.assign({}, t);
              delete x._duplicate;
              return x;
            });
            s.transactions.push(...list);
            s.meta.onboarded = true;
            return list.length;
          }, { undo: 'Importação de CSV' });
          close();
          toast(count + ' ' + (count === 1 ? 'lançamento importado' : 'lançamentos importados'), { action: { label: 'Desfazer', run: () => store().undo() } });
        });
      },
    });
  }

  async function importJSON() {
    const file = await pickFile('.json,application/json');
    if (!file) return;
    let parsed;
    try {
      const text = await readFile(file, JSON_MAX);
      parsed = V.backup.parseBackup(text, D.clock.today());
    } catch (e) {
      toast(e && e.message ? e.message : 'Não foi possível ler o arquivo.', { type: 'critical' });
      return;
    }
    const c = parsed.counts;
    const current = store().state;
    const hasData = current.transactions.length + current.recurring.length + current.bills.length + current.cards.length + current.goals.length > 0;
    openModal({
      title: 'Restaurar backup',
      size: 'narrow',
      body: html`<div class="stack" style="gap:12px">
        <p class="muted">${parsed.kind === 'legado' ? 'Backup da versão anterior do site, convertido para o novo formato.' : 'Backup do Vitral.'} O arquivo contém:</p>
        <dl class="kv">
          <dt>Lançamentos</dt><dd>${c.transactions}</dd><dt>Entradas fixas</dt><dd>${c.recurring}</dd>
          <dt>Contas fixas</dt><dd>${c.bills}</dd><dt>Cartões</dt><dd>${c.cards}</dd><dt>Caixinhas</dt><dd>${c.goals}</dd>
        </dl>
        ${hasData ? html`<div class="callout warning">${icon('alert')}<div class="callout-body">
          <span>Restaurar <b>substitui todos os dados atuais</b> (${current.transactions.length} ${current.transactions.length === 1 ? 'lançamento' : 'lançamentos'}). Se quiser, baixe antes um backup do que existe agora.</span>
          <div><button type="button" class="btn btn-sm" data-backup>${icon('download')}Baixar backup atual</button></div>
        </div></div>` : ''}
      </div>`,
      footer: html`<button type="button" class="btn" data-close>Cancelar</button>
        <button type="button" class="btn ${hasData ? 'btn-danger' : 'btn-primary'}" data-ok>${hasData ? 'Substituir dados' : 'Restaurar'}</button>`,
      onMount(dlg, close) {
        const backupBtn = dlg.querySelector('[data-backup]');
        if (backupBtn) backupBtn.addEventListener('click', exportJSON);
        dlg.querySelector('[data-ok]').addEventListener('click', () => {
          close();
          replaceAll(parsed.state, 'Backup restaurado: ' + c.transactions + ' lançamentos');
        });
      },
    });
  }

  async function importLegacy() {
    const old = store().legacyData();
    if (!old) { toast('Nenhum dado da versão anterior foi encontrado neste navegador.', { type: 'info' }); return; }
    const sum = V.legacy.summary(old);
    const hasData = store().state.transactions.length > 0;
    const ok = await confirmDialog({
      title: 'Trazer dados da versão anterior',
      message: 'Encontramos ' + sum.expenses + ' despesas, ' + sum.incomes + ' receitas e ' + sum.goals + ' metas salvas pelo site antigo neste navegador.'
        + (hasData ? ' Importar substitui os dados atuais (dá para desfazer logo em seguida).' : ''),
      confirmLabel: 'Importar',
      danger: hasData,
    });
    if (!ok) return;
    const state = V.legacy.convert(old, D.clock.today(), { includeExamples: sum.total === 0 });
    replaceAll(state, 'Dados da versão anterior importados');
    store().setPrefs({ legacyHandled: true });
  }

  async function loadSample() {
    const hasData = store().state.transactions.length > 0 && !store().state.meta.sample;
    if (hasData) {
      const ok = await confirmDialog({ title: 'Carregar dados de exemplo?', message: 'Os dados atuais serão substituídos por um exemplo completo. Baixe um backup antes se quiser guardá-los.', confirmLabel: 'Carregar exemplo', danger: true });
      if (!ok) return;
    }
    replaceAll(V.sample.build(D.clock.today()), 'Dados de exemplo carregados');
  }

  async function resetAll() {
    const ok = await confirmDialog({
      title: 'Apagar todos os dados?',
      message: 'Lançamentos, entradas fixas, cartões, contas fixas, caixinhas e orçamentos deste navegador serão apagados. As preferências de cores continuam.',
      confirmLabel: 'Apagar tudo', danger: true,
      extra: html`<p class="help" style="margin-top:8px">Dica: baixe um backup antes. Logo depois de apagar, ainda dá para desfazer pelo aviso.</p>`,
    });
    if (!ok) return;
    const fresh = V.schema.emptyState();
    replaceAll(fresh, 'Dados apagados');
    if (V.app && V.app.showOnboarding) V.app.showOnboarding();
  }

  /** Bloco de botões reutilizado em Relatórios e Configurações. */
  function panel(opts) {
    const o = opts || {};
    const prefs = store().prefs();
    return html`<div class="stack" style="gap:14px">
      <div class="io-grid">
        <button type="button" class="io-btn" data-io="export-json">${icon('download')}<span><b>Baixar backup completo</b><small>JSON com todos os dados, para guardar ou levar a outro navegador</small></span></button>
        <button type="button" class="io-btn" data-io="export-csv">${icon('download')}<span><b>Exportar lançamentos</b><small>CSV para Excel, Google Planilhas ou Numbers</small></span></button>
        <button type="button" class="io-btn" data-io="import-json">${icon('upload')}<span><b>Restaurar backup</b><small>Substitui os dados atuais por um backup JSON</small></span></button>
        <button type="button" class="io-btn" data-io="import-csv">${icon('upload')}<span><b>Importar CSV</b><small>Extrato do banco ou planilha (colunas Data e Valor)</small></span></button>
        ${o.extra ? o.extra : ''}
      </div>
      <p class="help">${icon('lock', 'ico-inline')} Seus dados ficam só neste navegador. ${prefs.lastBackup ? 'Último backup baixado em ' + D.formatBR(prefs.lastBackup.slice(0, 10)) + '.' : 'Você ainda não baixou nenhum backup.'}</p>
    </div>`;
  }

  function bind(root) {
    on(root, 'click', '[data-io]', (e, b) => {
      const a = b.dataset.io;
      if (a === 'export-json') exportJSON();
      else if (a === 'export-csv') exportCSV();
      else if (a === 'import-json') importJSON();
      else if (a === 'import-csv') importCSV();
      else if (a === 'legacy') importLegacy();
      else if (a === 'sample') loadSample();
      else if (a === 'reset') resetAll();
    });
  }

  V.dataio = { exportCSV, exportJSON, importCSV, importJSON, importLegacy, loadSample, resetAll, replaceAll, panel, bind };
})(globalThis.Vitral = globalThis.Vitral || {});
