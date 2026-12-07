/*
 * Tela: Entradas fixas mensais (salário, bolsa, pensão, pró-labore,
 * transferência recorrente). O motor em js/core/recurring.js lança cada
 * crédito automaticamente na data escolhida.
 */
(function (V) {
  'use strict';

  const { html, icon, on, openModal, toast, readMoney, setInvalid, confirmDialog, choiceDialog } = V.dom;
  const M = V.money;
  const D = V.dates;
  const F = V.finance;
  const R = V.recurring;
  const S = V.schema;
  const UI = V.ui;
  const store = () => V.store;

  const SUGGESTIONS = [
    ['Salário', 'salario'], ['Bolsa', 'bolsa'], ['Pensão', 'pensao'], ['Pró-labore', 'prolabore'], ['Transferência recorrente', 'outras_receitas'],
  ];
  const CHIP_ICON = { good: 'check', next: 'clock', paused: 'pause', none: 'minus' };

  const undo = () => ({ label: 'Desfazer', run: () => store().undo() });
  const find = (s, id) => s.recurring.find((x) => x.id === id) || null;

  function parseMonth(v) {
    const s = String(v || '').trim();
    if (D.isMonth(s)) return s;
    const m = /^(\d{1,2})\/(\d{4})$/.exec(s);
    if (m && +m[1] >= 1 && +m[1] <= 12) return m[2] + '-' + D.pad(+m[1]);
    return null;
  }

  function intIn(v, min, max, fallback) {
    const n = parseInt(v, 10);
    return Number.isInteger(n) ? Math.min(max, Math.max(min, n)) : fallback;
  }

  function isEnded(r, today) { return !!r.endMonth && r.endMonth < D.monthOf(today); }

  /** Situação dos últimos 6 meses (para a trilha de meses do cartão). */
  function monthChips(r, today) {
    const cur = D.monthOf(today);
    const done = new Map(r.history.map((h) => [h.month, h]));
    const out = [];
    for (let i = 5; i >= 0; i--) {
      const mk = D.addMonthsToKey(cur, -i);
      const h = done.get(mk);
      const date = F.scheduleDate(r.rule, mk);
      let level; let label;
      if (h) { level = 'good'; label = 'creditado em ' + D.formatBR(h.date) + ' · ' + M.format(h.amount); }
      else if (mk < r.startMonth || (r.endMonth && mk > r.endMonth)) { level = 'none'; label = 'fora do período'; }
      else if (!r.active) { level = 'paused'; label = 'pausada'; }
      else if (date > today) { level = 'next'; label = 'previsto para ' + D.formatBR(date); }
      else { level = 'none'; label = 'não lançado'; }
      out.push({ mk, level, label });
    }
    return out;
  }

  /** Pode lançar o crédito do mês atual manualmente? */
  function creditNowInfo(r, today) {
    const cur = D.monthOf(today);
    if (!r.active || isEnded(r, today) || r.history.some((h) => h.month === cur)) return null;
    if (r.endMonth && cur > r.endMonth) return null;
    const date = F.scheduleDate(r.rule, cur);
    if (date > today && cur >= r.startMonth) return { early: true, date, label: 'Creditar agora' };
    if (date <= today && r.startMonth === D.addMonthsToKey(cur, 1)) return { early: false, date, label: 'Lançar ' + D.monthName(cur) };
    return null;
  }

  function entryCard(r, ctx) {
    const { today, maps } = ctx;
    const cat = maps.cat.get(r.categoryId);
    const acc = maps.acc.get(r.accountId);
    const ended = isEnded(r, today);
    const next = R.nextCredit(r, today);
    const total = r.history.reduce((s, h) => s + h.amount, 0);
    const cn = creditNowInfo(r, today);
    const st = ended ? UI.status('neutral', 'Encerrada') : r.active ? UI.status('good', 'Ativa') : UI.status('warning', 'Pausada');
    let nextText;
    if (ended) nextText = 'Encerrada em ' + D.monthLabel(r.endMonth);
    else if (!r.active) nextText = 'Pausada' + (r.pausedAt ? ' desde ' + D.formatBR(r.pausedAt) : '') + ' — nenhum crédito será lançado até reativar';
    else if (next) nextText = 'Próximo crédito em ' + D.formatBR(next.date) + ' (' + D.relativeDays(today, next.date) + ')';
    else nextText = 'Sem próximos créditos no período definido';

    return html`<article class="card glass rec-card span-6" aria-labelledby="rec-${r.id}">
      <div class="row-between" style="align-items:flex-start">
        <div class="row" style="gap:12px;flex-wrap:nowrap;min-width:0">
          ${UI.catTile(cat)}
          <div style="min-width:0"><h3 class="card-title ellipsis" id="rec-${r.id}">${r.name}</h3>
            <p class="card-sub">${F.ruleLabel(r.rule)} · ${acc ? acc.name : 'Conta'}</p></div>
        </div>
        <div class="rec-amount ${r.active && !ended ? 'pos' : 'muted'}">${M.format(r.amount)}<small>por mês</small></div>
      </div>
      <div class="month-track" aria-label="Últimos 6 meses">
        ${monthChips(r, today).map((c) => html`<span class="mchip ${c.level}" title="${D.capitalize(D.monthLabel(c.mk))}: ${c.label}">${icon(CHIP_ICON[c.level])}${D.monthShort(c.mk)}<span class="sr-only">: ${c.label}</span></span>`)}
      </div>
      <p class="small ${r.active && !ended ? '' : 'muted'}" style="margin-top:12px">${icon(r.active && !ended ? 'calendar' : 'pause', 'ico-inline')} ${nextText}</p>
      <p class="small muted" style="margin-top:4px">Recebido por aqui: <b class="num" style="color:var(--text)">${M.format(total)}</b> em ${r.history.length} ${r.history.length === 1 ? 'crédito' : 'créditos'}${r.endMonth && !ended ? ' · termina em ' + D.monthLabel(r.endMonth) : ''}</p>
      <div class="card-foot">
        ${st}
        <div class="row" style="gap:6px">
          ${cn ? html`<button type="button" class="btn btn-sm btn-primary" data-rec="credit" data-id="${r.id}" title="${cn.early ? 'O dinheiro caiu antes do dia? Lance o crédito deste mês hoje.' : 'Lançar o crédito deste mês na data prevista'}">${icon('check')}${cn.label}</button>` : ''}
          <button type="button" class="btn btn-sm" data-rec="history" data-id="${r.id}">${icon('history')}Histórico</button>
          ${!ended ? html`<button type="button" class="btn btn-sm" data-rec="pause" data-id="${r.id}">${icon(r.active ? 'pause' : 'play')}${r.active ? 'Pausar' : 'Reativar'}</button>` : ''}
          <button type="button" class="btn btn-sm" data-rec="edit" data-id="${r.id}">${icon('edit')}Editar</button>
          <button type="button" class="btn btn-sm btn-ghost btn-icon" data-rec="delete" data-id="${r.id}" aria-label="Excluir ${r.name}" title="Excluir">${icon('trash')}</button>
        </div>
      </div>
    </article>`;
  }

  function render(root, ctx) {
    const { state, today } = ctx;
    const cur = D.monthOf(today);
    const list = state.recurring.slice().sort((a, b) => {
      const ea = a.active && !isEnded(a, today); const eb = b.active && !isEnded(b, today);
      if (ea !== eb) return ea ? -1 : 1;
      return b.amount - a.amount;
    });
    const live = list.filter((r) => r.active && !isEnded(r, today));
    const monthly = live.reduce((s, r) => s + r.amount, 0);
    const creditedTx = state.transactions.filter((t) => t.recurringId && t.date.slice(0, 7) === cur && t.date <= today);
    const credited = creditedTx.reduce((s, t) => s + t.amount, 0);
    let next = null;
    for (const r of live) {
      const n = R.nextCredit(r, today);
      if (n && (!next || n.date < next.date)) next = Object.assign({ r }, n);
    }
    const toCome = live.reduce((s, r) => {
      const n = R.nextCredit(r, today);
      return n && n.date.slice(0, 7) === cur ? s + r.amount : s;
    }, 0);

    root.innerHTML = V.dom.render(html`
      <section class="card glass" aria-label="Resumo das entradas fixas" style="margin-bottom:18px">
        <div class="stat-row">
          <div class="stat"><div class="lbl">Total fixo por mês</div><div class="val num">${M.format(monthly)}</div></div>
          <div class="stat"><div class="lbl">Creditado em ${D.monthName(cur)}</div><div class="val num pos">${M.format(credited)}</div></div>
          <div class="stat"><div class="lbl">Ainda entra este mês</div><div class="val num">${M.format(toCome)}</div></div>
          <div class="stat"><div class="lbl">Próximo crédito</div><div class="val" style="font-size:16px">${next ? D.formatDayMonth(next.date) + ' · ' + next.r.name : '—'}</div></div>
        </div>
        <div class="callout" style="margin-top:14px">${icon('repeat')}<div class="callout-body"><p>
          <b>Como funciona:</b> no dia do crédito (ou na próxima vez que você abrir o app) o valor é lançado sozinho como receita.
          Se o app ficar fechado por um tempo, cada mês que faltou é lançado na data certa, sem duplicar.
          Para testar com outra data, use <a href="#/config">Configurações → Modo de teste</a>.
        </p></div></div>
      </section>
      <div class="row-between" style="margin-bottom:12px">
        <h2 class="section-title">${live.length} ${live.length === 1 ? 'entrada ativa' : 'entradas ativas'}${list.length > live.length ? html` <span class="muted small">· ${list.length - live.length} pausadas ou encerradas</span>` : ''}</h2>
        <button type="button" class="btn btn-primary" data-rec="new">${icon('plus')}Nova entrada fixa</button>
      </div>
      ${list.length ? html`<div class="grid">${list.map((r) => entryCard(r, ctx))}</div>`
        : html`<section class="card glass">${UI.empty('repeat', 'Nenhuma entrada fixa ainda',
          'Cadastre salário, bolsa, pensão, pró-labore ou qualquer valor que entra todo mês. O crédito é lançado automaticamente na data escolhida.',
          html`<button type="button" class="btn btn-primary btn-sm" data-rec="new">${icon('plus')}Cadastrar entrada fixa</button>`)}</section>`}`);

    on(root, 'click', '[data-rec]', (e, b) => {
      const action = b.dataset.rec;
      const r = b.dataset.id ? find(store().state, b.dataset.id) : null;
      if (action === 'new') openForm(null);
      else if (!r) return;
      else if (action === 'edit') openForm(r);
      else if (action === 'pause') togglePause(r);
      else if (action === 'credit') creditNow(r);
      else if (action === 'history') openHistory(r);
      else if (action === 'delete') remove(r);
    });
  }

  // ---------- Formulário ----------

  function openForm(existing) {
    const state = store().state;
    const today = D.clock.today();
    const cur = D.monthOf(today);
    const mainAcc = (state.accounts.find((a) => !a.archived) || state.accounts[0]).id;
    const v = existing ? JSON.parse(JSON.stringify(existing)) : {
      name: '', amount: null, accountId: mainAcc, categoryId: 'salario', subcategory: '', method: 'transferencia',
      rule: { type: 'fixed', day: 5, n: 5, adjust: 'none' }, startMonth: cur, endMonth: null, notes: '',
    };
    const curCredit = existing ? existing.history.find((h) => h.month === cur) : null;
    let retroTouched = false;

    openModal({
      title: existing ? 'Editar entrada fixa' : 'Nova entrada fixa',
      size: 'wide',
      body: html`<form class="form" id="rec-form" novalidate>
        ${existing ? '' : html`<div class="row" style="gap:6px" role="group" aria-label="Sugestões de nome">${SUGGESTIONS.map(([n, c]) => html`<button type="button" class="chip" data-suggest="${n}" data-cat="${c}">${n}</button>`)}</div>`}
        <div class="form-grid">
          <div class="field"><label for="rec-label">Nome</label>
            <input id="rec-label" name="label" class="input" maxlength="60" required value="${v.name}" placeholder="Ex.: Salário, Bolsa, Pensão" autocomplete="off" ${existing ? '' : 'autofocus'}></div>
          <div class="field"><label for="rec-amount">Valor mensal</label>${UI.moneyInput('amount', v.amount, { id: 'rec-amount', required: true, autofocus: !!existing })}
            ${existing ? html`<p class="help">O novo valor vale para os próximos créditos. O histórico é mantido.</p>` : ''}</div>
        </div>
        <div class="form-grid">
          <div class="field"><label for="rec-acc">Conta que recebe</label><select id="rec-acc" name="accountId" class="input">${UI.accountOptions(state, v.accountId)}</select></div>
          <div class="field"><label for="rec-cat">Categoria</label><select id="rec-cat" name="categoryId" class="input">${UI.categoryOptions(state, 'income', v.categoryId)}</select></div>
          <div class="field"><label for="rec-sub">Subcategoria</label><input id="rec-sub" name="subcategory" class="input" maxlength="40" value="${v.subcategory}" placeholder="Opcional" autocomplete="off"></div>
          <div class="field"><label for="rec-method">Como o dinheiro chega</label><select id="rec-method" name="method" class="input">
            ${S.INCOME_METHODS.map((m) => html`<option value="${m}" ${v.method === m ? 'selected' : ''}>${S.METHODS[m]}</option>`)}</select></div>
        </div>
        <fieldset class="field">
          <legend class="label">Dia do crédito</legend>
          <div class="segmented block" role="radiogroup" aria-label="Tipo de data">
            ${[['fixed', 'Dia fixo'], ['business', 'Dia útil'], ['lastBusiness', 'Último dia útil']].map(([k, l]) => html`<label><input type="radio" name="ruleType" value="${k}" ${v.rule.type === k ? 'checked' : ''}><span>${l}</span></label>`)}
          </div>
          <div class="form-grid" data-rule-fixed style="margin-top:10px">
            <div class="field"><label for="rec-day">Dia do mês</label><input type="number" id="rec-day" name="day" min="1" max="31" class="input" inputmode="numeric" value="${v.rule.day}">
              <p class="help">Dias 29 a 31 viram o último dia nos meses mais curtos.</p></div>
            <div class="field"><label for="rec-adjust">Se cair em fim de semana ou feriado</label><select id="rec-adjust" name="adjust" class="input">
              ${[['none', 'Manter a data'], ['before', 'Antecipar para o dia útil anterior'], ['after', 'Adiar para o próximo dia útil']].map(([k, l]) => html`<option value="${k}" ${v.rule.adjust === k ? 'selected' : ''}>${l}</option>`)}</select></div>
          </div>
          <div class="field" data-rule-business style="margin-top:10px"><label for="rec-n">Qual dia útil do mês</label><select id="rec-n" name="n" class="input">
            ${Array.from({ length: 22 }, (_, i) => i + 1).map((n) => html`<option value="${n}" ${v.rule.n === n ? 'selected' : ''}>${n}º dia útil</option>`)}</select>
            <p class="help">Conta de segunda a sexta, descontando feriados nacionais e Carnaval.</p></div>
        </fieldset>
        <div class="form-grid">
          ${existing ? '' : html`<div class="field"><label for="rec-start">Primeiro mês</label><input type="month" id="rec-start" name="startMonth" class="input" value="${cur}" placeholder="AAAA-MM">
            <p class="help">Escolha um mês passado para lançar créditos antigos.</p></div>`}
          <div class="field"><label for="rec-end">Último mês (opcional)</label><input type="month" id="rec-end" name="endMonth" class="input" value="${v.endMonth || ''}" placeholder="AAAA-MM">
            <p class="help">Ex.: fim da bolsa. Em branco, não tem término.</p></div>
        </div>
        <div data-retro></div>
        ${curCredit ? html`<label class="check" data-apply-current hidden><input type="checkbox" name="applyCurrent"> <span data-apply-text></span></label>` : ''}
        <div class="callout" data-preview>${icon('calendar')}<div class="callout-body" data-preview-body></div></div>
        <div class="field"><label for="rec-notes">Anotações</label><textarea id="rec-notes" name="notes" class="input" rows="2" maxlength="1000" placeholder="Opcional">${v.notes}</textarea></div>
        <p class="error-text" data-error role="alert"></p>
      </form>`,
      footer: html`<button type="button" class="btn" data-close>Cancelar</button>
        <button type="submit" form="rec-form" class="btn btn-primary">${icon('check')}${existing ? 'Salvar alterações' : 'Criar entrada fixa'}</button>`,
      onMount(dlg, close) {
        const form = dlg.querySelector('#rec-form');
        const el = form.elements;
        UI.bindMoneyInputs(form);
        const fixedBox = form.querySelector('[data-rule-fixed]');
        const busBox = form.querySelector('[data-rule-business]');
        const retroBox = form.querySelector('[data-retro]');
        const previewBody = form.querySelector('[data-preview-body]');
        const applyBox = form.querySelector('[data-apply-current]');
        const err = form.querySelector('[data-error]');
        let retroAvailable = false;

        const readRule = () => ({
          type: el.ruleType.value || 'fixed',
          day: intIn(el.day.value, 1, 31, 5),
          n: intIn(el.n.value, 1, 22, 5),
          adjust: el.adjust.value,
        });

        const fmtList = (items) => {
          const shown = items.slice(0, 3).map((x) => D.monthName(x.month) + (x.month.slice(0, 4) !== cur.slice(0, 4) ? '/' + x.month.slice(0, 4) : '') + ' (' + D.formatDayMonth(x.date) + ')');
          return shown.join(', ') + (items.length > 3 ? ' e mais ' + (items.length - 3) : '');
        };

        const refresh = () => {
          const rule = readRule();
          fixedBox.hidden = rule.type !== 'fixed';
          busBox.hidden = rule.type !== 'business';
          const end = parseMonth(el.endMonth.value);
          let retro = []; let upcoming = [];
          if (existing) {
            const tmp = Object.assign({}, existing, { rule, endMonth: end });
            const due = existing.active ? R.currentMonthDue(tmp, today) : null;
            if (due) retro = [due];
            const from = existing.startMonth > cur ? existing.startMonth : cur;
            upcoming = R.preview(rule, from, today, false, { history: existing.history, endMonth: end, count: 3 }).upcoming;
          } else {
            const start = parseMonth(el.startMonth.value) || cur;
            const p = R.preview(rule, start, today, true, { endMonth: end, count: 3 });
            retro = p.retro; upcoming = p.upcoming;
            if (!retroTouched) retroAvailable = start < cur;
          }
          const prev = retroBox.querySelector('input');
          const checked = prev ? prev.checked : retroAvailable;
          if (retro.length) {
            const amount = readMoney(el.amount) || 0;
            retroBox.innerHTML = V.dom.render(html`<label class="callout warning" style="cursor:pointer">
              <input type="checkbox" name="retro" ${checked ? 'checked' : ''} style="width:18px;height:18px;margin-top:2px;accent-color:var(--accent-strong)">
              <span class="callout-body"><span><b>Aplicar retroativo</b> — ${existing ? 'o dia de crédito deste mês já passou. Lançar agora o crédito de ' : 'lançar agora ' + retro.length + ' ' + (retro.length === 1 ? 'crédito cujo dia já passou' : 'créditos cujos dias já passaram') + ': '}${fmtList(retro)}${amount ? ' · ' + M.format(amount * retro.length) : ''}.</span>
                <span class="help">Deixe desmarcado se esse dinheiro já está no saldo informado.</span></span>
            </label>`);
          } else {
            retroBox.innerHTML = '';
          }
          if (applyBox) {
            const amount = readMoney(el.amount);
            const changed = amount != null && amount > 0 && amount !== curCredit.amount;
            applyBox.hidden = !changed;
            if (changed) applyBox.querySelector('[data-apply-text]').textContent = 'Atualizar também o crédito de ' + D.monthName(cur) + ' já lançado (' + M.format(curCredit.amount) + ' → ' + M.format(amount) + ')';
          }
          const adjusted = (x) => rule.type === 'fixed' && x.date !== D.clampDay(x.month, rule.day);
          previewBody.innerHTML = V.dom.render(upcoming.length
            ? html`<span><b>Próximos créditos:</b> ${upcoming.map((x, i) => html`${i ? ' · ' : ''}<span class="nowrap">${D.WEEKDAYS_SHORT[D.weekday(x.date)]} ${D.formatBR(x.date)}${adjusted(x) ? '*' : ''}</span>`)}</span>
              ${upcoming.some(adjusted) ? html`<span class="help">* data ajustada por fim de semana ou feriado.</span>` : ''}`
            : html`<span>Nenhum crédito futuro dentro do período escolhido.</span>`);
        };

        // As caixas de seleção não redesenham o formulário (manteriam o foco perdido no teclado).
        const onEdit = (e) => {
          if (e.target.name === 'retro') { retroTouched = true; return; }
          if (e.target.name === 'applyCurrent') return;
          refresh();
        };
        form.addEventListener('input', onEdit);
        form.addEventListener('change', onEdit);
        V.dom.on(form, 'click', '[data-suggest]', (e, b) => {
          el.label.value = b.dataset.suggest;
          if (state.categories.some((c) => c.id === b.dataset.cat)) el.categoryId.value = b.dataset.cat;
          el.amount.focus();
          refresh();
        });
        refresh();

        form.addEventListener('submit', (e) => {
          e.preventDefault();
          err.textContent = '';
          const name = el.label.value.replace(/\s+/g, ' ').trim().slice(0, 60);
          const amount = readMoney(el.amount);
          const end = el.endMonth.value ? parseMonth(el.endMonth.value) : null;
          const start = existing ? null : parseMonth(el.startMonth.value);
          setInvalid(el.label, !name);
          setInvalid(el.amount, !(amount > 0));
          if (!name) { err.textContent = 'Dê um nome para a entrada (ex.: Salário).'; el.label.focus(); return; }
          if (!(amount > 0) || amount > M.MAX_CENTS) { err.textContent = 'Informe o valor mensal.'; el.amount.focus(); return; }
          if (!existing && !start) { err.textContent = 'Informe o primeiro mês no formato AAAA-MM.'; el.startMonth.focus(); return; }
          if (el.endMonth.value && !end) { err.textContent = 'Último mês inválido. Use o formato AAAA-MM.'; el.endMonth.focus(); return; }
          if (end && end < (existing ? existing.startMonth : start) && end < cur) { err.textContent = 'O último mês não pode ser antes do primeiro.'; el.endMonth.focus(); return; }
          const retro = !!(el.retro && el.retro.checked);
          const applyCurrent = !!(el.applyCurrent && el.applyCurrent.checked && applyBox && !applyBox.hidden);
          const data = {
            name, amount,
            accountId: el.accountId.value,
            categoryId: el.categoryId.value,
            subcategory: el.subcategory.value.replace(/\s+/g, ' ').trim().slice(0, 40),
            method: el.method.value,
            rule: readRule(),
            endMonth: end,
            notes: el.notes.value.trim().slice(0, 1000),
          };
          const res = store().commit((s) => {
            let r;
            if (existing) {
              r = find(s, existing.id);
              if (!r) return null;
              const startMonth = retro ? (r.startMonth < cur ? r.startMonth : cur) : (r.startMonth > cur ? r.startMonth : cur);
              R.update(r, Object.assign({}, data, { startMonth }), today, retro);
              if (applyCurrent) {
                const h = r.history.find((x) => x.month === cur);
                if (h) {
                  h.amount = amount;
                  const tx = s.transactions.find((t) => t.id === h.txId);
                  if (tx) { tx.amount = amount; tx.updatedAt = new Date().toISOString(); }
                }
              }
            } else {
              r = R.create(s, Object.assign({ startMonth: start }, data), today, retro);
            }
            return { r, created: R.run(s, today) };
          }, { undo: existing ? 'Edição' : 'Nova entrada fixa' });
          close();
          if (!res) return;
          const credits = res.created.filter((c) => c.kind === 'recorrente');
          const sum = credits.reduce((s, c) => s + c.tx.amount, 0);
          toast((existing ? 'Entrada fixa atualizada' : 'Entrada fixa criada') + (credits.length ? ' · ' + credits.length + ' ' + (credits.length === 1 ? 'crédito lançado' : 'créditos lançados') + ' (' + M.format(sum) + ')' : ''), { action: undo() });
        });
      },
    });
  }

  // ---------- Ações ----------

  async function togglePause(r) {
    const today = D.clock.today();
    const cur = D.monthOf(today);
    if (r.active) {
      const ok = await confirmDialog({
        title: 'Pausar “' + r.name + '”?',
        message: 'Nenhum crédito automático será lançado enquanto estiver pausada. O histórico continua salvo e você pode reativar quando quiser.',
        confirmLabel: 'Pausar',
      });
      if (!ok) return;
      store().commit((s) => { const x = find(s, r.id); if (x) R.pause(x, today); }, { undo: 'Pausa' });
      toast('“' + r.name + '” pausada', { action: undo() });
      return;
    }
    const date = F.scheduleDate(r.rule, cur);
    const due = !r.history.some((h) => h.month === cur) && date <= today && (!r.endMonth || cur <= r.endMonth);
    let retro = false;
    if (due) {
      const choice = await choiceDialog({
        title: 'Reativar “' + r.name + '”',
        message: 'O dia de crédito deste mês (' + D.formatBR(date) + ') já passou. Lançar o crédito de ' + D.monthName(cur) + ' agora (retroativo) ou só a partir do próximo mês? Os meses em que ficou pausada não são lançados.',
        options: [{ value: 'next', label: 'Só do próximo mês' }, { value: 'retro', label: 'Lançar ' + D.monthName(cur) + ' também' }],
      });
      if (!choice) return;
      retro = choice === 'retro';
    }
    const created = store().commit((s) => {
      const x = find(s, r.id);
      if (!x) return [];
      R.resume(x, today, retro);
      return R.run(s, today);
    }, { undo: 'Reativação' });
    toast('“' + r.name + '” reativada' + (created.length ? ' · crédito de ' + D.monthName(cur) + ' lançado' : ''), { action: undo() });
  }

  async function creditNow(r) {
    const today = D.clock.today();
    const cur = D.monthOf(today);
    const info = creditNowInfo(r, today);
    if (!info) return;
    const ok = await confirmDialog({
      title: 'Lançar o crédito de ' + D.monthName(cur) + '?',
      message: info.early
        ? M.format(r.amount) + ' serão lançados hoje (' + D.formatBR(today) + '). O crédito automático previsto para ' + D.formatBR(info.date) + ' não será lançado de novo.'
        : M.format(r.amount) + ' serão lançados na data prevista deste mês (' + D.formatBR(info.date) + ').',
      confirmLabel: 'Lançar crédito',
    });
    if (!ok) return;
    store().commit((s) => {
      const x = find(s, r.id);
      if (!x) return;
      if (info.early) R.creditNow(s, x, today);
      else { x.startMonth = cur; R.run(s, today); }
    }, { undo: 'Crédito manual' });
    toast('Crédito de ' + D.monthName(cur) + ' lançado: ' + M.format(r.amount), { action: undo() });
  }

  async function remove(r) {
    const credits = store().state.transactions.filter((t) => t.recurringId === r.id);
    let mode = 'keep';
    if (credits.length) {
      mode = await choiceDialog({
        title: 'Excluir “' + r.name + '”?',
        message: 'Esta entrada já lançou ' + credits.length + ' ' + (credits.length === 1 ? 'crédito' : 'créditos') + ', somando ' + M.format(M.sum(credits.map((t) => t.amount))) + '. Você pode manter esses lançamentos no extrato ou excluí-los junto.',
        options: [{ value: 'keep', label: 'Manter lançamentos' }, { value: 'all', label: 'Excluir tudo', danger: true }],
      });
      if (!mode) return;
    } else {
      const ok = await confirmDialog({ title: 'Excluir “' + r.name + '”?', message: 'Os próximos créditos automáticos deixarão de ser lançados.', confirmLabel: 'Excluir', danger: true });
      if (!ok) return;
    }
    store().commit((s) => {
      s.recurring = s.recurring.filter((x) => x.id !== r.id);
      if (mode === 'all') s.transactions = s.transactions.filter((t) => t.recurringId !== r.id);
    }, { undo: 'Exclusão' });
    toast('Entrada fixa excluída', { action: undo() });
  }

  function openHistory(r) {
    const state = store().state;
    const today = D.clock.today();
    const txs = new Map(state.transactions.map((t) => [t.id, t]));
    const rows = r.history.slice().reverse();
    const total = M.sum(rows.map((h) => h.amount));
    const upcoming = r.active ? R.preview(r.rule, r.startMonth > D.monthOf(today) ? r.startMonth : D.monthOf(today), today, false, { history: r.history, endMonth: r.endMonth, count: 3 }).upcoming : [];
    openModal({
      title: 'Histórico · ' + r.name,
      size: 'wide',
      body: html`<div class="stack" style="gap:14px">
        <div class="stat-row">
          <div class="stat"><div class="lbl">Créditos lançados</div><div class="val">${rows.length}</div></div>
          <div class="stat"><div class="lbl">Total recebido</div><div class="val num pos">${M.format(total)}</div></div>
          <div class="stat"><div class="lbl">Regra atual</div><div class="val" style="font-size:15px">${F.ruleLabel(r.rule)}</div></div>
        </div>
        ${upcoming.length ? html`<p class="small">${icon('calendar', 'ico-inline')} Próximos: ${upcoming.map((x) => D.formatBR(x.date)).join(' · ')} · ${M.format(r.amount)} cada</p>` : ''}
        ${rows.length ? html`<div class="table-wrap"><table class="table">
          <thead><tr><th>Mês</th><th>Data do crédito</th><th class="num">Valor</th><th>Como</th><th>Lançamento</th></tr></thead>
          <tbody>${rows.map((h) => {
            const tx = h.txId ? txs.get(h.txId) : null;
            return html`<tr>
              <td>${D.capitalize(D.monthLabel(h.month))}</td>
              <td>${D.formatBR(tx ? tx.date : h.date)}</td>
              <td class="num">${M.format(tx ? tx.amount : h.amount)}</td>
              <td>${h.mode === 'manual' ? UI.status('info', 'Manual') : UI.status('good', 'Automático')}</td>
              <td>${tx ? html`<button type="button" class="btn btn-sm btn-ghost" data-open-tx="${tx.id}">${icon('edit')}Ver</button>`
                : html`<span class="small muted">Excluído</span> <button type="button" class="btn btn-sm" data-relaunch="${h.month}">${icon('refresh')}Relançar</button>`}</td>
            </tr>`;
          })}</tbody>
          <tfoot><tr><td colspan="2">Total</td><td class="num">${M.format(total)}</td><td colspan="2"></td></tr></tfoot>
        </table></div>` : UI.empty('history', 'Nenhum crédito lançado ainda', upcoming.length ? 'O primeiro será em ' + D.formatBR(upcoming[0].date) + '.' : '')}
      </div>`,
      footer: html`<button type="button" class="btn btn-primary" data-close>Fechar</button>`,
      onMount(dlg, close) {
        on(dlg, 'click', '[data-relaunch]', (e, b) => {
          store().commit((s) => { const x = find(s, r.id); return x ? R.relaunch(s, x, b.dataset.relaunch) : null; }, { undo: 'Relançamento' });
          close();
          toast('Crédito de ' + D.monthLabel(b.dataset.relaunch) + ' relançado', { action: undo() });
        });
        on(dlg, 'click', '[data-open-tx]', (e, b) => { close(); V.forms.openTransaction({ id: b.dataset.openTx }); });
      },
    });
  }

  V.views = V.views || {};
  V.views.recurring = { render, title: 'Entradas fixas', subtitle: 'Valores que entram todo mês, lançados automaticamente', openForm };
})(globalThis.Vitral = globalThis.Vitral || {});
