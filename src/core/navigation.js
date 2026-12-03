/**
 * QCoach Studio — Navigation & Screen Coordination Module (M1.2 / M2 / M2.3 / M5.5.4 / Visual Fidelity V1)
 * Coordinates the four user-visible top-level tabs (learn, stage, songbook, tuner)
 * with Learn as the default landing workspace, safe legacy alias mapping for 'home' -> 'learn',
 * and strict Stage-only control ownership so Stage transport/rhythm bars cannot leak onto
 * Learn, Songs, or Tuner (visually, programmatically, or for keyboard/screen-reader focus).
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
  const STAGE_ONLY_CONTROL_IDS = Object.freeze([
    'zoneStickyBeatBar',
    'zoneBottomDock'
  ]);

  function resolveTabName(tabName) {
    const raw = typeof tabName === 'string' ? tabName.trim().toLowerCase() : '';
    if (LEGACY_TAB_ALIASES[raw]) return LEGACY_TAB_ALIASES[raw];
    if (VALID_TABS.includes(raw)) return raw;
    return DEFAULT_TAB;
  }

  function applyStageControlOwnership(doc, isStageActive) {
    if (!doc || typeof doc.getElementById !== 'function') return;
    for (const id of STAGE_ONLY_CONTROL_IDS) {
      const ctrl = doc.getElementById(id);
      if (!ctrl) continue;
      if (!isStageActive) {
        if (ctrl.classList && typeof ctrl.classList.toggle === 'function') ctrl.classList.toggle('hidden', true);
        else if (ctrl.classList && typeof ctrl.classList.add === 'function') ctrl.classList.add('hidden');
        if (typeof ctrl.setAttribute === 'function') {
          ctrl.setAttribute('aria-hidden', 'true');
          ctrl.setAttribute('inert', '');
        }
        try { ctrl.inert = true; } catch (_) {}
      } else {
        // #zoneBottomDock is Stage's persistent Play/Pause control;
        // #zoneStickyBeatBar stays contextually gated by Stage's rhythm relevance.
        if (id === 'zoneBottomDock' && ctrl.classList) {
          if (typeof ctrl.classList.toggle === 'function') ctrl.classList.toggle('hidden', false);
          else if (typeof ctrl.classList.remove === 'function') ctrl.classList.remove('hidden');
        }
        if (typeof ctrl.removeAttribute === 'function') {
          ctrl.removeAttribute('aria-hidden');
          ctrl.removeAttribute('inert');
        }
        try { ctrl.inert = false; } catch (_) {}
      }
    }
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
        const isCurrent = k === resolvedTab;
        if (el && el.classList) {
          el.classList.toggle('hidden', !isCurrent);
        }
        if (el && typeof el.setAttribute === 'function') {
          if (isCurrent) {
            if (typeof el.removeAttribute === 'function') {
              el.removeAttribute('aria-hidden');
              el.removeAttribute('inert');
            }
            try { el.inert = false; } catch (_) {}
          } else {
            el.setAttribute('aria-hidden', 'true');
            el.setAttribute('inert', '');
            try { el.inert = true; } catch (_) {}
          }
        }
      }
      applyStageControlOwnership(doc, resolvedTab === 'stage');

      if (typeof doc.querySelectorAll === 'function') {
        doc.querySelectorAll('.nav-tab-btn').forEach((btn) => {
          const isCur = btn.getAttribute('data-tab') === resolvedTab;
          if (btn.classList && typeof btn.classList.toggle === 'function') {
            btn.classList.toggle('qc-nav-tab-btn--active', isCur);
          } else {
            btn.className = isCur
              ? 'nav-tab-btn qc-nav-tab-btn qc-nav-tab-btn--active'
              : 'nav-tab-btn qc-nav-tab-btn';
          }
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
    STAGE_ONLY_CONTROL_IDS,
    resolveTabName,
    applyStageControlOwnership,
    switchTab
  });

  QCoach.navigation = navigationModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = navigationModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
