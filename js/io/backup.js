/* Backup completo em JSON (exportar e restaurar). */
(function (V) {
  'use strict';

  const S = V.schema;
  const MAX_BYTES = 25 * 1024 * 1024;

  function exportJSON(state) {
    return JSON.stringify({
      app: 'Vitral Finanças',
      format: 'vitral-backup',
      version: S.VERSION,
      exportedAt: new Date().toISOString(),
      data: state,
    }, null, 2);
  }

  /**
   * Lê um backup. Aceita o formato atual, o estado "cru" e o backup da versão
   * anterior do site. Retorna { state, kind, counts } ou lança um Error com
   * mensagem para o usuário.
   */
  function parseBackup(text, today) {
    if (typeof text !== 'string' || !text.trim()) throw new Error('O arquivo está vazio.');
    if (text.length > MAX_BYTES) throw new Error('O arquivo é grande demais (máximo de 25 MB).');
    let obj;
    try { obj = JSON.parse(text); } catch (e) { throw new Error('O arquivo não é um JSON válido.'); }
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('Formato de backup não reconhecido.');

    let state; let kind;
    if (obj.format === 'vitral-backup' && obj.data && typeof obj.data === 'object') {
      state = S.normalize(obj.data); kind = 'vitral';
    } else if (Array.isArray(obj.transactions)) {
      state = S.normalize(obj); kind = 'vitral';
    } else if (V.legacy.isLegacy(obj)) {
      state = V.legacy.convert(obj, today, { includeExamples: true }); kind = 'legado';
    } else {
      throw new Error('Formato de backup não reconhecido.');
    }
    state.meta.onboarded = true;
    return {
      state,
      kind,
      counts: {
        transactions: state.transactions.length,
        recurring: state.recurring.length,
        cards: state.cards.length,
        goals: state.goals.length,
        bills: state.bills.length,
      },
    };
  }

  V.backup = { exportJSON, parseBackup };
})(globalThis.Vitral = globalThis.Vitral || {});
