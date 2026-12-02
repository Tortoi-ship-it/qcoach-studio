/**
 * QCoach Studio — Navigation & Screen Coordination Module (M1.2 / M2 / M2.3)
 * Coordinates the four user-visible top-level tabs (learn, stage, songbook, tuner)
 * with Learn as the default landing workspace and safe legacy alias mapping for 'home' -> 'learn'.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  const DEFAULT_TAB = 'learn';
  const VALID_TABS = Object.freeze(['learn', 'stage', 'songbook', 'tuner']);
  const LEGACY_TAB_ALIASES = Object.freeze({
    home: 'learn'
  });
  const TAB_VIEW_IDS = Object.freeze({
    learn: 'viewLearnPath',
    stage: 'viewStage',
    songbook: 'viewSongbook',
    tuner: 'viewTuner'
  });

  function resolveTabName(tabName) {
    const raw = typeof tabName === 'string' ? tabName.trim().toLowerCase() : '';
    if (LEGACY_TAB_ALIASES[raw]) return LEGACY_TAB_ALIASES[raw];
    if (VALID_TABS.includes(raw)) return raw;
    return DEFAULT_TAB;
  }

  function switchTab(tabName, opts) {
    const resolvedTab = resolveTabName(tabName);
    const options = opts || {};
    const doc = options.document || (typeof document !== 'undefined' ? document : null);
    const appState = options.state || (QCoach.stateStore && QCoach.stateStore.getAppState());

    if (appState && typeof appState === 'object') {
      appState.activeTab = resolvedTab;
    }

    if (resolvedTab === 'learn' && typeof options.onLearnTab === 'function') {
      options.onLearnTab();
    }

    if (doc && typeof doc.getElementById === 'function') {
      for (const k of VALID_TABS) {
        const el = doc.getElementById(TAB_VIEW_IDS[k]);
        if (el && el.classList) {
          el.classList.toggle('hidden', k !== resolvedTab);
        }
      }
      if (typeof doc.querySelectorAll === 'function') {
        doc.querySelectorAll('.nav-tab-btn').forEach((btn) => {
          const isCur = btn.getAttribute('data-tab') === resolvedTab;
          btn.className = isCur
            ? 'nav-tab-btn px-2 py-1 rounded-md text-[11px] font-bold bg-amber-500 text-black transition'
            : 'nav-tab-btn px-2 py-1 rounded-md text-[11px] font-semibold text-qmuted hover:text-qtext transition';
          if (typeof btn.setAttribute === 'function') {
            btn.setAttribute('aria-current', isCur ? 'page' : 'false');
          }
        });
      }
    }

    if (typeof options.onAudioHandoff === 'function') {
      options.onAudioHandoff(resolvedTab);
    }

    if (QCoach.stateStore && typeof QCoach.stateStore.emit === 'function') {
      QCoach.stateStore.emit('navigation:tabChanged', { tab: resolvedTab, requestedTab: tabName || null });
    }

    return resolvedTab;
  }

  const navigationModule = Object.freeze({
    DEFAULT_TAB,
    VALID_TABS,
    LEGACY_TAB_ALIASES,
    TAB_VIEW_IDS,
    resolveTabName,
    switchTab
  });

  QCoach.navigation = navigationModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = navigationModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
