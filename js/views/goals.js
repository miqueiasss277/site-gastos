/* Tela: Caixinhas (metas de economia com progresso). */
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
  const GOAL_ICONS = ['piggy', 'shield', 'plane', 'home', 'car', 'grad', 'gift', 'heart', 'target', 'laptop', 'baby', 'paw', 'music', 'phone'];

  /** Quanto guardar por mês para atingir a meta no prazo. */
  function monthlyNeeded(g, saved, today) {
    if (!g.deadline || !g.target || saved >= g.target) return null;
    if (g.deadline < today) return { late: true, months: 0, amount: g.target - saved };
    // Meses com chance de depósito até o prazo, contando o atual.
    const months = Math.max(1, D.monthDiff(D.monthOf(today), D.monthOf(g.deadline)) + (g.deadline.slice(8, 10) >= today.slice(8, 10) ? 1 : 0));
    return { late: false, months, amount: Math.ceil((g.target - saved) / months) };
  }

  function goalCard(g, ctx) {
    const { today } = ctx;
    const saved = F.goalSaved(g, today);
    const scheduled = F.goalSaved(g) - saved;
    const pct = g.target ? (saved / g.target) * 100 : 0;
    const need = monthlyNeeded(g, saved, today);
    const done = g.target > 0 && saved >= g.target;
    const acc = ctx.maps.acc.get(g.accountId);
    return html`<article class="card glass span-4 goal-card" aria-labelledby="goal-${g.id}">
      <div class="row" style="gap:12px;flex-wrap:nowrap">
        ${UI.colorTile(g.color, g.icon)}
        <div style="min-width:0" class="grow"><h3 class="card-title ellipsis" id="goal-${g.id}">${g.name}</h3>
          <p class="card-sub">${g.deadline ? 'Até ' + D.formatBR(g.deadline) : 'Sem prazo'}${acc ? ' · ' + acc.name : ''}</p></div>
        <button type="button" class="btn btn-ghost btn-icon btn-sm" data-goal="edit" data-id="${g.id}" aria-label="Editar ${g.name}">${icon('edit')}</button>
      </div>
      <div class="row" style="gap:16px;margin:16px 0 6px;flex-wrap:nowrap">
        ${V.charts.ring(pct, g.color, 72)}
        <div style="min-width:0">
          <div class="kpi-value num" style="font-size:22px">${M.format(saved)}</div>
          <div class="muted small">${g.target ? 'de ' + M.format(g.target) : 'sem valor-alvo'}</div>
        </div>
      </div>
      ${done ? html`<div style="margin:8px 0">${UI.status('good', 'Meta atingida!')}</div>`
        : need ? html`<p class="small" style="margin-top:8px">${need.late ? html`${UI.status('warning', 'Prazo vencido')} Faltam <b>${M.format(need.amount)}</b>.` : html`Guarde <b class="num">${M.format(need.amount)}</b> por mês para chegar lá ${need.months === 1 ? 'neste mês' : 'em ' + need.months + ' meses'}.`}</p>`
        : g.target ? html`<p class="small muted" style="margin-top:8px">Faltam ${M.format(Math.max(0, g.target - saved))}.</p>` : ''}
      ${scheduled > 0 ? html`<p class="help">${M.format(scheduled)} agendados para os próximos dias.</p>` : ''}
      <div class="card-foot">
        <button type="button" class="btn btn-sm btn-primary" data-goal="in" data-id="${g.id}">${icon('plus')}Guardar</button>
        <div class="row" style="gap:6px">
          <button type="button" class="btn btn-sm" data-goal="out" data-id="${g.id}" ${saved > 0 ? '' : 'disabled'}>${icon('minus')}Resgatar</button>
          <button type="button" class="btn btn-sm btn-ghost" data-goal="history" data-id="${g.id}">${icon('history')}Extrato</button>
        </div>
      </div>
    </article>`;
  }

  function render(root, ctx) {
    const { state, today } = ctx;
    const cur = D.monthOf(today);
    const active = state.goals.filter((g) => !g.archived);
    const archived = state.goals.filter((g) => g.archived);
    const total = F.goalsTotal(state, today);
    const target = active.reduce((s, g) => s + g.target, 0);
    let monthIn = 0;
    for (const g of state.goals) for (const c of g.contributions) if (c.date.slice(0, 7) === cur && c.date <= today) monthIn += c.amount;

    root.innerHTML = V.dom.render(html`
      <div class="row-between" style="margin-bottom:16px">
        <div class="stat-row" style="flex:1 1 520px">
          <div class="stat glass"><div class="lbl">Total guardado</div><div class="val num">${M.format(total)}</div></div>
          <div class="stat glass"><div class="lbl">Soma das metas</div><div class="val num">${M.format(target)}</div></div>
          <div class="stat glass"><div class="lbl">Progresso geral</div><div class="val num">${target ? M.formatPercent((Math.min(total, target) / target) * 100) : '—'}</div></div>
          <div class="stat glass"><div class="lbl">Guardado em ${D.monthName(cur)}</div><div class="val num ${monthIn < 0 ? 'neg' : ''}">${M.format(monthIn)}</div></div>
        </div>
        <button type="button" class="btn btn-primary" data-goal="new">${icon('plus')}Nova caixinha</button>
      </div>
      <p class="help" style="margin-bottom:14px">${icon('info', 'ico-inline')} O valor guardado sai do saldo da conta e fica separado na caixinha. Ao resgatar, volta para a conta.</p>
      ${active.length ? html`<div class="grid">${active.map((g) => goalCard(g, ctx))}</div>`
        : html`<section class="card glass">${UI.empty('piggy', 'Nenhuma caixinha ainda', 'Crie objetivos como reserva de emergência, viagem ou troca de celular e acompanhe o progresso.',
          html`<button type="button" class="btn btn-primary btn-sm" data-goal="new">${icon('plus')}Criar caixinha</button>`)}</section>`}
      ${archived.length ? html`<section class="card glass" style="margin-top:18px" aria-labelledby="goal-arch">
        <div class="card-head"><div><h2 class="card-title" id="goal-arch">Caixinhas arquivadas</h2></div></div>
        <div class="list">${archived.map((g) => html`<div class="list-item">${UI.colorTile(g.color, g.icon, 'sm')}<span class="grow"><span class="title">${g.name}</span><span class="meta">${M.format(F.goalSaved(g, today))} guardados</span></span>
          <button type="button" class="btn btn-sm" data-goal="unarchive" data-id="${g.id}">Reativar</button></div>`)}</div>
      </section>` : ''}`);

    on(root, 'click', '[data-goal]', (e, b) => {
      const act = b.dataset.goal;
      const g = b.dataset.id ? store().state.goals.find((x) => x.id === b.dataset.id) : null;
      if (act === 'new') return openGoalForm(null);
      if (!g) return;
      if (act === 'edit') openGoalForm(g);
      else if (act === 'in' || act === 'out') openMove(g, act);
      else if (act === 'history') openHistory(g);
      else if (act === 'unarchive') { store().commit((s) => { const x = s.goals.find((y) => y.id === g.id); if (x) x.archived = false; }); toast('Caixinha reativada'); }
    });
  }

  // ---------- Guardar / resgatar ----------

  function openMove(g, mode) {
    const state = store().state;
    const today = D.clock.today();
    const saved = F.goalSaved(g, today);
    const isIn = mode === 'in';
    const bal = F.balances(state, today);
    openModal({
      title: (isIn ? 'Guardar em ' : 'Resgatar de ') + g.name,
      size: 'narrow',
      body: html`<form class="form" id="move-form" novalidate>
        <dl class="kv"><dt>Guardado hoje</dt><dd>${M.format(saved)}</dd>${g.target ? html`<dt>Meta</dt><dd>${M.format(g.target)}</dd>` : ''}</dl>
        <div class="field"><label for="mv-amount">${isIn ? 'Valor a guardar' : 'Valor a resgatar'}</label>${UI.moneyInput('amount', !isIn ? saved : null, { id: 'mv-amount', big: true, autofocus: true, required: true })}</div>
        <div class="form-grid">
          <div class="field"><label for="mv-date">Data</label><input type="date" id="mv-date" name="date" class="input" value="${today}" required></div>
          <div class="field"><label for="mv-acc">${isIn ? 'Sai da conta' : 'Volta para a conta'}</label><select id="mv-acc" name="accountId" class="input">${UI.accountOptions(state, g.accountId)}</select>
            <p class="help" data-bal></p></div>
        </div>
        <div class="field"><label for="mv-note">Observação</label><input id="mv-note" name="note" class="input" maxlength="120" placeholder="Opcional" autocomplete="off"></div>
        <p class="error-text" data-error role="alert"></p>
      </form>`,
      footer: html`<button type="button" class="btn" data-close>Cancelar</button><button type="submit" form="move-form" class="btn btn-primary">${icon('check')}${isIn ? 'Guardar' : 'Resgatar'}</button>`,
      onMount(dlg, close) {
        const form = dlg.querySelector('#move-form');
        const el = form.elements;
        const err = form.querySelector('[data-error]');
        const balHelp = form.querySelector('[data-bal]');
        UI.bindMoneyInputs(form);
        const refresh = () => { balHelp.textContent = 'Saldo atual: ' + M.format(bal.byAccount[el.accountId.value] || 0); };
        el.accountId.addEventListener('change', refresh);
        refresh();
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          const amount = readMoney(el.amount);
          const date = el.date.value;
          setInvalid(el.amount, !(amount > 0));
          if (!(amount > 0) || amount > M.MAX_CENTS) { err.textContent = 'Informe o valor.'; el.amount.focus(); return; }
          if (!D.isISO(date)) { err.textContent = 'Informe uma data válida.'; return; }
          if (!isIn && amount > F.goalSaved(g, date > today ? date : today)) { err.textContent = 'Você só pode resgatar até ' + M.format(F.goalSaved(g, date > today ? date : today)) + '.'; return; }
          store().commit((s) => {
            const x = s.goals.find((y) => y.id === g.id);
            if (!x) return;
            x.contributions.push({ id: V.util.uid(), date, amount: isIn ? amount : -amount, accountId: el.accountId.value, note: el.note.value.replace(/\s+/g, ' ').trim().slice(0, 120) });
            x.contributions.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
          }, { undo: isIn ? 'Depósito na caixinha' : 'Resgate' });
          close();
          const after = F.goalSaved(store().state.goals.find((y) => y.id === g.id) || g, today);
          toast((isIn ? 'Guardado! ' : 'Resgatado. ') + g.name + ' agora tem ' + M.format(after), { action: undo() });
        });
      },
    });
  }

  function openHistory(g) {
    const state = store().state;
    const accs = new Map(state.accounts.map((a) => [a.id, a]));
    const list = g.contributions.slice().reverse();
    openModal({
      title: 'Extrato · ' + g.name,
      size: 'wide',
      body: list.length ? html`<div class="table-wrap"><table class="table">
        <thead><tr><th>Data</th><th>Movimento</th><th>Conta</th><th>Observação</th><th class="num">Valor</th><th><span class="sr-only">Ações</span></th></tr></thead>
        <tbody>${list.map((c) => html`<tr>
          <td>${D.formatBR(c.date)}</td>
          <td>${c.amount > 0 ? 'Depósito' : 'Resgate'}</td>
          <td>${accs.has(c.accountId) ? accs.get(c.accountId).name : '—'}</td>
          <td>${c.note || '—'}</td>
          <td class="num ${c.amount > 0 ? 'pos' : ''}">${c.amount > 0 ? '+' : '−'}${M.format(Math.abs(c.amount))}</td>
          <td><button type="button" class="btn btn-ghost btn-icon btn-sm" data-del-move="${c.id}" aria-label="Excluir movimento de ${D.formatBR(c.date)}">${icon('trash')}</button></td>
        </tr>`)}</tbody>
        <tfoot><tr><td colspan="4">Saldo da caixinha</td><td class="num">${M.format(F.goalSaved(g))}</td><td></td></tr></tfoot>
      </table></div>` : UI.empty('history', 'Nenhum movimento ainda', 'Use “Guardar” para fazer o primeiro depósito.'),
      footer: html`<button type="button" class="btn btn-primary" data-close>Fechar</button>`,
      onMount(dlg, close) {
        on(dlg, 'click', '[data-del-move]', async (e, b) => {
          const ok = await confirmDialog({ title: 'Excluir movimento?', message: 'O saldo da caixinha e da conta serão recalculados.', confirmLabel: 'Excluir', danger: true });
          if (!ok) return;
          store().commit((s) => {
            const x = s.goals.find((y) => y.id === g.id);
            if (x) x.contributions = x.contributions.filter((c) => c.id !== b.dataset.delMove);
          }, { undo: 'Exclusão de movimento' });
          close();
          toast('Movimento excluído', { action: undo() });
        });
      },
    });
  }

  // ---------- Cadastro ----------

  function openGoalForm(existing) {
    const state = store().state;
    const mainAcc = (state.accounts.find((a) => !a.archived) || state.accounts[0]).id;
    const v = existing || { name: '', target: null, deadline: null, icon: 'piggy', color: S.PALETTE[(state.goals.length + 2) % S.PALETTE.length], accountId: mainAcc };
    const saved = existing ? F.goalSaved(existing) : 0;
    openModal({
      title: existing ? 'Editar caixinha' : 'Nova caixinha',
      body: html`<form class="form" id="goal-form" novalidate>
        <div class="form-grid">
          <div class="field full"><label for="g-label">Nome</label><input id="g-label" name="label" class="input" maxlength="60" required value="${v.name}" placeholder="Ex.: Reserva de emergência, Viagem" autocomplete="off" autofocus></div>
          <div class="field"><label for="g-target">Quanto quer juntar</label>${UI.moneyInput('target', v.target, { id: 'g-target' })}</div>
          <div class="field"><label for="g-deadline">Prazo (opcional)</label><input type="date" id="g-deadline" name="deadline" class="input" value="${v.deadline || ''}"></div>
          <div class="field full"><label for="g-acc">Conta de onde sai o dinheiro</label><select id="g-acc" name="accountId" class="input">${UI.accountOptions(state, v.accountId)}</select></div>
        </div>
        <fieldset class="field"><legend class="label">Ícone</legend>
          <div class="icon-grid">${GOAL_ICONS.map((n) => html`<label class="icon-opt"><input type="radio" name="icon" value="${n}" ${v.icon === n ? 'checked' : ''}><span aria-label="${n}">${icon(n)}</span></label>`)}</div>
        </fieldset>
        <fieldset class="field"><legend class="label">Cor</legend>
          <div class="swatches">${S.PALETTE.map((c, i) => html`<label class="swatch"><input type="radio" name="color" value="${c}" ${v.color === c ? 'checked' : ''}><span style="background:${raw(c)}" aria-label="Cor ${i + 1}"></span></label>`)}</div>
        </fieldset>
        <p class="error-text" data-error role="alert"></p>
      </form>`,
      footer: html`${existing ? html`<button type="button" class="btn btn-danger left" data-delete>${icon('trash')}Excluir</button>
          <button type="button" class="btn" data-archive>${icon('lock')}Arquivar</button>` : ''}
        <button type="button" class="btn" data-close>Cancelar</button>
        <button type="submit" form="goal-form" class="btn btn-primary">${icon('check')}${existing ? 'Salvar' : 'Criar caixinha'}</button>`,
      onMount(dlg, close) {
        const form = dlg.querySelector('#goal-form');
        const el = form.elements;
        const err = form.querySelector('[data-error]');
        UI.bindMoneyInputs(form);
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          const name = el.label.value.replace(/\s+/g, ' ').trim().slice(0, 60);
          const target = readMoney(el.target) || 0;
          const deadline = el.deadline.value || null;
          setInvalid(el.label, !name);
          if (!name) { err.textContent = 'Dê um nome para a caixinha.'; el.label.focus(); return; }
          if (target < 0 || target > M.MAX_CENTS) { err.textContent = 'Valor da meta inválido.'; return; }
          if (deadline && !D.isISO(deadline)) { err.textContent = 'Prazo inválido.'; return; }
          const data = { name, target, deadline, accountId: el.accountId.value, icon: el.icon.value || 'piggy', color: el.color.value || S.PALETTE[2] };
          store().commit((s) => {
            if (existing) { const x = s.goals.find((y) => y.id === existing.id); if (x) Object.assign(x, data); }
            else s.goals.push(Object.assign({ id: V.util.uid(), contributions: [], archived: false, createdAt: new Date().toISOString() }, data));
          }, { undo: existing ? 'Edição de caixinha' : 'Nova caixinha' });
          close();
          toast(existing ? 'Caixinha atualizada' : 'Caixinha criada', { action: undo() });
        });
        const del = dlg.querySelector('[data-delete]');
        if (del) {
          del.addEventListener('click', async () => {
            const ok = await confirmDialog({
              title: 'Excluir “' + existing.name + '”?',
              message: saved ? 'Os ' + M.format(saved) + ' guardados voltam para o saldo das contas de origem, e o extrato da caixinha é apagado.' : 'A caixinha será removida.',
              confirmLabel: 'Excluir', danger: true,
            });
            if (!ok) return;
            store().commit((s) => { s.goals = s.goals.filter((y) => y.id !== existing.id); }, { undo: 'Exclusão de caixinha' });
            close();
            toast('Caixinha excluída', { action: undo() });
          });
          dlg.querySelector('[data-archive]').addEventListener('click', () => {
            store().commit((s) => { const x = s.goals.find((y) => y.id === existing.id); if (x) x.archived = true; }, { undo: 'Arquivar caixinha' });
            close();
            toast('Caixinha arquivada. O valor continua guardado.', { action: undo() });
          });
        }
      },
    });
  }

  V.views = V.views || {};
  V.views.goals = { render, title: 'Caixinhas', subtitle: 'Metas de economia e reservas', openGoalForm };
})(globalThis.Vitral = globalThis.Vitral || {});
