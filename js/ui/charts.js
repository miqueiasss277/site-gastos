/*
 * Gráficos em SVG desenhados pelo próprio app (sem bibliotecas externas).
 *
 * - columns(): entradas × saídas por mês (colunas agrupadas)
 * - balanceLine(): saldo dia a dia, realizado (linha cheia) e projeção (tracejada)
 * - rankedBars(): gastos por categoria em barras horizontais ordenadas
 *
 * Cada gráfico tem dica (tooltip) ao passar o mouse e ao focar pelo teclado,
 * e a página oferece uma tabela equivalente (botão "Tabela").
 */
(function (V) {
  'use strict';

  const { html, raw, render } = V.dom;
  const M = V.money;
  const D = V.dates;

  // ---------- Tooltip ----------

  function tipEl() { return document.getElementById('tooltip'); }

  function showTip(content, x, y) {
    const el = tipEl();
    if (!el) return;
    el.innerHTML = render(content);
    el.hidden = false;
    const r = el.getBoundingClientRect();
    let left = x + 14;
    let top = y + 14;
    if (left + r.width > window.innerWidth - 8) left = x - r.width - 14;
    if (top + r.height > window.innerHeight - 8) top = y - r.height - 14;
    el.style.left = Math.max(8, left) + 'px';
    el.style.top = Math.max(8, top) + 'px';
  }

  function hideTip() { const el = tipEl(); if (el) el.hidden = true; }

  function tipRows(title, rows, note) {
    return html`<div class="tt-title">${title}</div>${rows.map((r) => html`
      <div class="tt-row"><span class="tt-key ${r.dashed ? 'dashed' : ''}" style="--c:${raw(r.color)}"></span><span class="tt-name">${r.name}</span><span class="tt-value">${r.value}</span></div>`)}
      ${note ? html`<div class="tt-note">${note}</div>` : ''}`;
  }

  function anchorOf(el) {
    const r = el.getBoundingClientRect();
    return [r.left + r.width / 2, r.top + Math.min(40, r.height / 3)];
  }

  // ---------- Escala ----------

  function niceScale(min, max, ticks) {
    let lo = Math.min(min, max); let hi = Math.max(min, max);
    if (lo === hi) { hi = lo + 10000; lo = Math.min(0, lo); }
    const rough = (hi - lo) / (ticks || 4);
    const mag = Math.pow(10, Math.floor(Math.log10(rough)));
    const norm = rough / mag;
    const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
    const niceMin = Math.floor(lo / step) * step;
    const niceMax = Math.ceil(hi / step) * step;
    const values = [];
    for (let v = niceMin; v <= niceMax + step / 2; v += step) values.push(Math.round(v));
    return { min: niceMin, max: niceMax, values };
  }

  function labelWidth(labels) {
    return Math.max(...labels.map((l) => l.length)) * 6.6 + 10;
  }

  function roundedTop(x, y, w, h, r) {
    const rr = Math.max(0, Math.min(r, w / 2, h));
    if (h <= 0) return '';
    return 'M' + x + ',' + (y + h) + 'V' + (y + rr) + 'Q' + x + ',' + y + ' ' + (x + rr) + ',' + y +
      'H' + (x + w - rr) + 'Q' + (x + w) + ',' + y + ' ' + (x + w) + ',' + (y + rr) + 'V' + (y + h) + 'Z';
  }

  /** Redesenha ao mudar a largura do contêiner. */
  function responsive(el, draw) {
    draw();
    if (!window.ResizeObserver) return;
    if (el.__ro) el.__ro.disconnect();
    let lastW = el.clientWidth;
    let t = 0;
    const ro = new ResizeObserver(() => {
      if (Math.abs(el.clientWidth - lastW) < 4) return;
      lastW = el.clientWidth;
      clearTimeout(t);
      t = setTimeout(() => { if (el.isConnected) draw(); else ro.disconnect(); }, 80);
    });
    ro.observe(el);
    el.__ro = ro;
  }

  // ---------- Colunas agrupadas: entradas × saídas ----------

  function columns(el, data, series, opts) {
    const o = opts || {};
    responsive(el, () => drawColumns(el, data, series, o));
  }

  function drawColumns(el, data, series, o) {
    const W = Math.max(280, el.clientWidth || 600);
    const H = o.height || 250;
    const maxV = Math.max(0, ...data.flatMap((d) => series.map((s) => d[s.key])));
    const scale = niceScale(0, maxV || 100000, 4);
    const ticks = scale.values.map((v) => M.formatCompact(v));
    const pad = { l: labelWidth(ticks), r: 6, t: 10, b: 28 };
    const plotW = W - pad.l - pad.r;
    const plotH = H - pad.t - pad.b;
    const y = (v) => pad.t + plotH - (v / scale.max) * plotH;
    const n = data.length;
    const band = plotW / n;
    const gap = 2;
    const barW = Math.max(3, Math.min(24, (band * 0.7 - gap * (series.length - 1)) / series.length));
    const groupW = barW * series.length + gap * (series.length - 1);
    const every = Math.max(1, Math.ceil((n * 46) / plotW));

    const grid = scale.values.map((v, i) => html`
      <line class="grid-line" x1="${pad.l}" x2="${W - pad.r}" y1="${y(v)}" y2="${y(v)}"></line>
      <text x="${pad.l - 8}" y="${y(v) + 4}" text-anchor="end">${ticks[i]}</text>`);

    const groups = data.map((d, i) => {
      const x0 = pad.l + i * band + (band - groupW) / 2;
      const bars = series.map((s, k) => {
        const v = d[s.key];
        const top = y(v);
        return html`<path class="bar" d="${roundedTop(x0 + k * (barW + gap), top, barW, pad.t + plotH - top, 4)}" style="fill:${raw(s.color)}"></path>`;
      });
      // Rótulos contados a partir do fim: o mês mais recente sempre aparece e o espaçamento fica regular.
      const label = (n - 1 - i) % every === 0 ? html`<text x="${pad.l + i * band + band / 2}" y="${H - 8}" text-anchor="middle">${d.label}</text>` : '';
      const aria = d.fullLabel + ': ' + series.map((s) => s.label + ' ' + M.format(d[s.key])).join(', ');
      return html`<g>
        <rect class="band-hover" x="${pad.l + i * band + 1}" y="${pad.t}" width="${band - 2}" height="${plotH}" rx="8" data-band="${i}"></rect>
        ${bars}${label}
        <rect class="hit" x="${pad.l + i * band}" y="${pad.t}" width="${band}" height="${plotH + 22}" data-i="${i}" tabindex="0" role="img" aria-label="${aria}"></rect>
      </g>`;
    });

    el.innerHTML = render(html`<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="group" aria-label="${o.label || 'Gráfico de colunas'}">
      ${grid}
      <line class="axis-line" x1="${pad.l}" x2="${W - pad.r}" y1="${pad.t + plotH}" y2="${pad.t + plotH}"></line>
      ${groups}
    </svg>`);

    const bands = el.querySelectorAll('.band-hover');
    const show = (i, x, yy) => {
      bands.forEach((b) => b.classList.toggle('on', +b.dataset.band === i));
      const d = data[i];
      const rows = series.map((s) => ({ name: s.label, value: M.format(d[s.key]), color: s.color }));
      const net = d.income - d.expense;
      showTip(tipRows(d.fullLabel, rows, 'Saldo do mês: ' + M.format(net, { sign: true })), x, yy);
    };
    const hide = () => { bands.forEach((b) => b.classList.remove('on')); hideTip(); };
    el.querySelectorAll('.hit').forEach((h) => {
      const i = +h.dataset.i;
      h.addEventListener('pointermove', (e) => show(i, e.clientX, e.clientY));
      h.addEventListener('pointerleave', hide);
      h.addEventListener('focus', () => { const [x, yy] = anchorOf(h); show(i, x, yy); });
      h.addEventListener('blur', hide);
    });
  }

  // ---------- Linha: saldo dia a dia ----------

  function balanceLine(el, points, opts) {
    const o = opts || {};
    responsive(el, () => drawLine(el, points, o));
  }

  function drawLine(el, points, o) {
    const W = Math.max(280, el.clientWidth || 600);
    const H = o.height || 250;
    if (!points.length) { el.innerHTML = '<div class="chart-empty">Sem dados para este período.</div>'; return; }
    const values = points.map((p) => p.value);
    const scale = niceScale(Math.min(...values), Math.max(...values), 4);
    const ticks = scale.values.map((v) => M.formatCompact(v));
    const pad = { l: labelWidth(ticks), r: 14, t: 26, b: 28 };
    const plotW = W - pad.l - pad.r;
    const plotH = H - pad.t - pad.b;
    const n = points.length;
    const x = (i) => pad.l + (n === 1 ? plotW / 2 : (i * plotW) / (n - 1));
    const y = (v) => pad.t + plotH - ((v - scale.min) / (scale.max - scale.min)) * plotH;
    const color = o.color || 'var(--accent-chart)';

    const lastActual = points.reduce((acc, p, i) => (p.projected ? acc : i), -1);
    const path = (from, to) => {
      let d = '';
      for (let i = from; i <= to; i++) d += (i === from ? 'M' : 'L') + x(i).toFixed(1) + ',' + y(points[i].value).toFixed(1);
      return d;
    };
    const actualD = lastActual >= 0 ? path(0, lastActual) : '';
    const projFrom = Math.max(0, lastActual);
    const projD = lastActual < n - 1 ? path(projFrom, n - 1) : '';
    const areaD = lastActual >= 1 ? actualD + 'L' + x(lastActual).toFixed(1) + ',' + (pad.t + plotH) + 'L' + x(0).toFixed(1) + ',' + (pad.t + plotH) + 'Z' : '';

    const step = [1, 2, 3, 5, 7, 10, 15].find((st) => (n / st) * 30 <= plotW) || 15;
    const xLabels = points.map((p, i) => {
      const last = i === n - 1;
      const show = last || (i % step === 0 && n - 1 - i >= step * 0.6);
      return show ? html`<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${String(+p.date.slice(8, 10))}</text>` : '';
    });

    const grid = scale.values.map((v, i) => html`
      <line class="${v === 0 && scale.min < 0 ? 'zero-line' : 'grid-line'}" x1="${pad.l}" x2="${W - pad.r}" y1="${y(v)}" y2="${y(v)}"></line>
      <text x="${pad.l - 8}" y="${y(v) + 4}" text-anchor="end">${ticks[i]}</text>`);

    const end = points[n - 1];
    const endX = x(n - 1); const endY = y(end.value);
    const endText = M.format(end.value).replace(/,\d\d$/, '');
    const todayDot = lastActual >= 0 && lastActual < n - 1
      ? html`<circle class="dot" cx="${x(lastActual)}" cy="${y(points[lastActual].value)}" r="5" style="fill:${raw(color)}"></circle>
        <text class="today-label" x="${x(lastActual)}" y="${y(points[lastActual].value) - 12}" text-anchor="middle">hoje</text>`
      : '';

    el.innerHTML = render(html`<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${o.label || 'Saldo dia a dia'}">
      ${grid}
      ${areaD ? html`<path class="area" d="${areaD}" style="fill:${raw(color)}"></path>` : ''}
      ${actualD ? html`<path class="line" d="${actualD}" style="stroke:${raw(color)}"></path>` : ''}
      ${projD ? html`<path class="line projected" d="${projD}" style="stroke:${raw(color)}"></path>` : ''}
      ${xLabels}
      ${todayDot}
      <circle class="dot" cx="${endX}" cy="${endY}" r="4.5" style="fill:${raw(color)}"></circle>
      <text class="end-label" x="${endX - 2}" y="${endY - 10}" text-anchor="end">${endText}</text>
      <line class="crosshair" x1="0" x2="0" y1="${pad.t}" y2="${pad.t + plotH}"></line>
      <circle class="dot hover-dot" r="5" cx="-20" cy="-20" style="fill:${raw(color)}" opacity="0"></circle>
      <rect class="hit" x="${pad.l}" y="${pad.t - 10}" width="${plotW}" height="${plotH + 20}" tabindex="0" aria-label="Explorar o gráfico: use as setas para navegar pelos dias"></rect>
    </svg>`);

    const svg = el.querySelector('svg');
    const hit = el.querySelector('.hit');
    const cross = el.querySelector('.crosshair');
    const hdot = el.querySelector('.hover-dot');
    let current = lastActual >= 0 ? lastActual : 0;
    const show = (i, cx, cy) => {
      current = Math.max(0, Math.min(n - 1, i));
      const p = points[current];
      cross.setAttribute('x1', x(current)); cross.setAttribute('x2', x(current));
      cross.classList.add('on');
      hdot.setAttribute('cx', x(current)); hdot.setAttribute('cy', y(p.value)); hdot.setAttribute('opacity', '1');
      const rows = [{ name: p.projected ? 'Saldo projetado' : 'Saldo', value: M.format(p.value), color, dashed: p.projected }];
      const note = p.projected ? 'Inclui créditos, contas e faturas previstos' : (o.notes && o.notes[p.date]) || '';
      if (cx == null) { const r = svg.getBoundingClientRect(); cx = r.left + (x(current) / W) * r.width; cy = r.top + (y(p.value) / H) * r.height; }
      showTip(tipRows(D.capitalize(D.formatLong(p.date)), rows, note), cx, cy);
    };
    const hide = () => { cross.classList.remove('on'); hdot.setAttribute('opacity', '0'); hideTip(); };
    hit.addEventListener('pointermove', (e) => {
      const r = svg.getBoundingClientRect();
      const px = ((e.clientX - r.left) / r.width) * W;
      const i = Math.round(((px - pad.l) / plotW) * (n - 1));
      show(i, e.clientX, e.clientY);
    });
    hit.addEventListener('pointerleave', hide);
    hit.addEventListener('focus', () => show(current));
    hit.addEventListener('blur', hide);
    hit.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); show(current + 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); show(current - 1); }
      else if (e.key === 'Home') { e.preventDefault(); show(0); }
      else if (e.key === 'End') { e.preventDefault(); show(n - 1); }
    });
  }

  // ---------- Barras horizontais ordenadas ----------

  function rankedBars(el, rows, opts) {
    const o = opts || {};
    const max = Math.max(1, ...rows.map((r) => Math.max(r.value, r.limit || 0)));
    el.innerHTML = render(html`<div class="rank" role="list">
      ${rows.map((r, i) => {
        const w = (r.value / max) * 100;
        const lim = r.limit ? (r.limit / max) * 100 : null;
        const aria = r.label + ': ' + M.format(r.value) + ', ' + M.formatPercent(r.share) + ' do total' + (r.limit ? ', orçamento ' + M.format(r.limit) : '');
        return html`<button type="button" class="rank-row" role="listitem" data-i="${i}" aria-label="${aria}">
          ${r.tile}
          <span class="rank-name">${r.label}</span>
          <span class="rank-track"><span class="rank-bar" style="width:${w.toFixed(2)}%"></span>${lim != null ? html`<span class="rank-limit" style="left:calc(${lim.toFixed(2)}% - 1px)" title="Orçamento"></span>` : ''}</span>
          <span class="rank-value">${M.format(r.value)}<small>${M.formatPercent(r.share)}</small></span>
        </button>`;
      })}
    </div>`);
    el.querySelectorAll('.rank-row').forEach((b) => {
      const r = rows[+b.dataset.i];
      const tip = () => {
        const lines = [{ name: 'Gasto', value: M.format(r.value), color: 'var(--accent-chart)' }];
        let note = M.formatPercent(r.share, 1) + ' das despesas do período';
        if (r.limit) note += ' · ' + M.formatPercent((r.value / r.limit) * 100) + ' do orçamento (' + M.format(r.limit) + ')';
        return tipRows(r.label, lines, note);
      };
      b.addEventListener('pointermove', (e) => showTip(tip(), e.clientX, e.clientY));
      b.addEventListener('pointerleave', hideTip);
      b.addEventListener('focus', () => { const [x, y] = anchorOf(b); showTip(tip(), x, y); });
      b.addEventListener('blur', hideTip);
      if (o.onSelect) b.addEventListener('click', () => { hideTip(); o.onSelect(r); });
    });
  }

  /** Anel de progresso (caixinhas). */
  function ring(pct, color, size) {
    const s = size || 64; const sw = 7; const r = (s - sw) / 2; const c = 2 * Math.PI * r;
    const p = Math.max(0, Math.min(100, pct));
    return html`<svg class="goal-ring" viewBox="0 0 ${s} ${s}" width="${s}" height="${s}" aria-hidden="true">
      <circle cx="${s / 2}" cy="${s / 2}" r="${r}" fill="none" style="stroke:var(--track)" stroke-width="${sw}"></circle>
      <circle cx="${s / 2}" cy="${s / 2}" r="${r}" fill="none" style="stroke:${raw(color)}" stroke-width="${sw}" stroke-linecap="round"
        stroke-dasharray="${((p / 100) * c).toFixed(2)} ${c.toFixed(2)}" transform="rotate(-90 ${s / 2} ${s / 2})"></circle>
      <text x="50%" y="50%" dominant-baseline="central" text-anchor="middle" style="font-size:13px;font-weight:700;fill:var(--text)">${Math.round(p) + '%'}</text>
    </svg>`;
  }

  V.charts = { columns, balanceLine, rankedBars, ring, niceScale, showTip, hideTip, tipRows };
})(globalThis.Vitral = globalThis.Vitral || {});
