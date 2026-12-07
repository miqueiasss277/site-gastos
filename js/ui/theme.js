/*
 * Tema (claro/escuro/automático), cor de destaque e esquema visual.
 * As escolhas são aplicadas em tempo real e salvas automaticamente nas
 * preferências do navegador (separadas dos dados financeiros).
 */
(function (V) {
  'use strict';

  const { html, openModal, on, icon } = V.dom;

  const DEFAULT_ACCENT = '#2563eb';
  const PRESETS = [
    ['Azul', '#2563eb'], ['Índigo', '#4f46e5'], ['Violeta', '#7c3aed'], ['Rosa', '#db2777'],
    ['Laranja', '#ea580c'], ['Âmbar', '#d97706'], ['Esmeralda', '#059669'], ['Turquesa', '#0d9488'],
    ['Ciano', '#0891b2'], ['Grafite', '#475569'],
  ];
  const SCHEMES = [['aurora', 'Aurora'], ['nevoa', 'Névoa'], ['solido', 'Sólido']];
  const media = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function current() {
    const p = V.store.prefs();
    return {
      theme: ['light', 'dark', 'auto'].includes(p.theme) ? p.theme : 'auto',
      accent: V.color.isHex(p.accent) ? p.accent : DEFAULT_ACCENT,
      scheme: SCHEMES.some(([id]) => id === p.scheme) ? p.scheme : 'aurora',
    };
  }

  function resolve(theme) {
    if (theme === 'auto') return media && media.matches ? 'dark' : 'light';
    return theme;
  }

  function apply(prefs) {
    const p = prefs || current();
    const theme = resolve(p.theme);
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.dataset.scheme = p.scheme;
    const vars = V.color.deriveAccent(p.accent, theme);
    for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#070b16' : '#eef2f9');
    // Guarda as variáveis calculadas para o boot.js aplicar antes da primeira pintura.
    V.store.setPrefs({ cache: { theme, scheme: p.scheme, vars } });
    document.dispatchEvent(new CustomEvent('vitral:theme'));
  }

  function save(patch) {
    V.store.setPrefs(patch);
    apply();
  }

  function toggle() {
    const theme = resolve(current().theme) === 'dark' ? 'light' : 'dark';
    save({ theme });
    return theme;
  }

  function init() {
    apply();
    if (media) {
      const onChange = () => { if (current().theme === 'auto') apply(); };
      if (media.addEventListener) media.addEventListener('change', onChange);
      else if (media.addListener) media.addListener(onChange);
    }
  }

  function openPicker() {
    const p = current();
    const isPreset = PRESETS.some(([, hex]) => hex === p.accent);
    openModal({
      title: 'Aparência do painel',
      body: html`
        <div class="form">
          <fieldset class="field">
            <legend class="label">Tema</legend>
            <div class="segmented block" role="radiogroup">
              ${[['light', 'Claro', 'sun'], ['dark', 'Escuro', 'moon'], ['auto', 'Automático', 'refresh']].map(([v, l, ic]) => html`
                <label><input type="radio" name="theme" value="${v}" ${p.theme === v ? 'checked' : ''}><span>${icon(ic)}${l}</span></label>`)}
            </div>
            <p class="help">“Automático” segue o modo claro/escuro do seu sistema.</p>
          </fieldset>
          <fieldset class="field">
            <legend class="label">Cor de destaque</legend>
            <div class="swatches">
              ${PRESETS.map(([name, hex]) => html`
                <label class="swatch" title="${name}"><input type="radio" name="accent" value="${hex}" ${p.accent === hex ? 'checked' : ''} aria-label="${name}"><span style="--sw:${hex}"></span></label>`)}
            </div>
            <div class="row" style="margin-top:6px">
              <label class="row" for="accent-custom" style="gap:8px">
                <input type="color" id="accent-custom" class="color-input" value="${p.accent}" aria-label="Escolher qualquer cor">
                <span class="small strong">Personalizada</span>
              </label>
              <input type="text" class="input input-sm" id="accent-hex" value="${p.accent}" maxlength="7" style="width:110px" aria-label="Código hexadecimal da cor" spellcheck="false" autocomplete="off">
              ${!isPreset ? html`<span class="chip accent">${icon('check')}Cor própria</span>` : ''}
            </div>
            <p class="help">O app ajusta automaticamente os tons para manter textos e números legíveis em qualquer cor.</p>
          </fieldset>
          <fieldset class="field">
            <legend class="label">Esquema visual</legend>
            <div class="scheme-grid">
              ${SCHEMES.map(([id, name]) => html`
                <label><input type="radio" name="scheme" value="${id}" ${p.scheme === id ? 'checked' : ''}><span><i class="preview-${id}"></i>${name}</span></label>`)}
            </div>
            <p class="help">Aurora: vidro sobre manchas de cor. Névoa: mais suave. Sólido: sem transparência (máxima legibilidade e desempenho).</p>
          </fieldset>
        </div>`,
      footer: html`<span class="help left">${icon('check')} Salvo automaticamente</span><button type="button" class="btn btn-primary" data-close>Pronto</button>`,
      onMount(dlg) {
        const hexInput = dlg.querySelector('#accent-hex');
        const colorInput = dlg.querySelector('#accent-custom');
        const setAccent = (hex) => {
          if (!V.color.isHex(hex)) return;
          hex = hex.toLowerCase();
          hexInput.value = hex;
          colorInput.value = hex;
          dlg.querySelectorAll('input[name="accent"]').forEach((r) => { r.checked = r.value === hex; });
          save({ accent: hex });
        };
        on(dlg, 'change', 'input[name="theme"]', (e, el) => save({ theme: el.value }));
        on(dlg, 'change', 'input[name="scheme"]', (e, el) => save({ scheme: el.value }));
        on(dlg, 'change', 'input[name="accent"]', (e, el) => setAccent(el.value));
        colorInput.addEventListener('input', () => setAccent(colorInput.value));
        hexInput.addEventListener('input', () => {
          let v = hexInput.value.trim();
          if (v && v[0] !== '#') v = '#' + v;
          if (V.color.isHex(v)) setAccent(v);
        });
      },
    });
  }

  V.theme = { init, apply, toggle, openPicker, current, resolve, PRESETS, DEFAULT_ACCENT };
})(globalThis.Vitral = globalThis.Vitral || {});
