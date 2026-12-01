/**
 * QCoach Studio — Shared UI Components & Interaction Helpers (M1.2)
 * Common UI primitives shared across all six instruments without forcing
 * instrument-specific visualizers into a single layout.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  function escapeHtml(value) {
    return String(value === null || value === undefined ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function syncInstrumentButtons(doc, activeId, registry) {
    if (!doc || typeof doc.querySelectorAll !== 'function') return;
    doc.querySelectorAll('.instrument-select-btn').forEach((btn) => {
      const bid = btn.getAttribute('data-instrument');
      const inst = registry && typeof registry.get === 'function' ? registry.get(bid) : null;
      const isSel = bid === activeId;
      const isPlanned = inst && inst.status !== 'active';
      btn.className = isSel
        ? 'instrument-select-btn py-2 px-2 rounded-xl text-xs font-extrabold border transition bg-amber-500 text-black border-amber-300 shadow'
        : `instrument-select-btn py-2 px-2 rounded-xl text-xs font-semibold border transition bg-zinc-900 text-qmuted border-zinc-800 hover:text-qtext${isPlanned ? ' opacity-75' : ''}`;
      btn.setAttribute('aria-pressed', isSel ? 'true' : 'false');
    });
  }

  const uiComponentsModule = Object.freeze({
    escapeHtml,
    syncInstrumentButtons
  });

  QCoach.ui = uiComponentsModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = uiComponentsModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
