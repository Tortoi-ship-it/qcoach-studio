/**
 * QCoach Studio — Navigation & Screen Coordination Module (M1.2 / M2)
 * Coordinates top-level tabs (home, stage, songbook, learn, tuner) and Settings
 * sub-tabs while preserving audio/mic handoff hooks and full M1 compatibility.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  const VALID_TABS = Object.freeze(['home', 'stage', 'songbook', 'learn', 'tuner']);
  const TAB_VIEW_IDS = Object.freeze({
    home: 'viewHome',
    stage: 'viewStage',
    songbook: 'viewSongbook',
    learn: 'viewLearnPath',
    tuner: 'viewTuner'
  });

  function switchTab(tabName, opts) {
    const resolvedTab = VALID_TABS.includes(tabName) ? tabName : 'stage';
    const options = opts || {};
    const doc = options.document || (typeof document !== 'undefined' ? document : null);
    const appState = options.state || (QCoach.stateStore && QCoach.stateStore.getAppState());

    if (appState && typeof appState === 'object') {
      appState.activeTab = resolvedTab;
    }

    if (resolvedTab === 'home' && typeof options.onHomeTab === 'function') {
      options.onHomeTab();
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
      QCoach.stateStore.emit('navigation:tabChanged', { tab: resolvedTab });
    }

    return resolvedTab;
  }

  const navigationModule = Object.freeze({
    VALID_TABS,
    TAB_VIEW_IDS,
    switchTab
  });

  QCoach.navigation = navigationModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = navigationModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
