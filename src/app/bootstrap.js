/**
 * QCoach Studio — Application Shell Bootstrapper (M1.2 / M1.5 / M2 / M3)
 * Verifies module readiness, installs global diagnostics hooks, registers the
 * PWA service worker cleanly (without injecting a duplicate data: manifest),
 * and exposes a structured health snapshot at window.QCoach.bootstrap.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  let initialized = false;

  function verifyCoreArchitecture() {
    const missing = [];
    const requiredNamespaces = [
      'config',
      'diagnostics',
      'dateUtils',
      'contracts',
      'storage',
      'stateStore',
      'navigation',
      'appearance',
      'auth',
      'practiceSession',
      'contentLoader',
      'ui',
      'onboarding',
      'dashboard',
      'progressMigration',
      'planCatalogue',
      'entitlements',
      'billingBoundary',
      'cloudSync',
      'assessmentContracts',
      'assessmentAudio',
      'assessmentPlacement',
      'assessmentEngine',
      'assessmentStore',
      'assessmentRuntime',
      'achievementCatalogue',
      'achievementEngine',
      'achievementStore',
      'achievementUi',
      'instruments'
    ];

    for (const ns of requiredNamespaces) {
      if (!QCoach[ns]) missing.push(ns);
    }

    const expectedInstruments = ['ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium'];
    const missingInstruments = [];
    if (QCoach.instruments && typeof QCoach.instruments.has === 'function') {
      for (const id of expectedInstruments) {
        if (!QCoach.instruments.has(id)) missingInstruments.push(id);
      }
    } else {
      missingInstruments.push(...expectedInstruments);
    }

    const stageNamespaces = ['activityDescriptor', 'stageRenderers', 'activityRegistry', 'stageShell'];
    const missingStageNamespaces = stageNamespaces.filter((ns) => !QCoach[ns]);

    return {
      ok: missing.length === 0 && missingInstruments.length === 0,
      missingNamespaces: missing,
      missingInstruments,
      stageArchitectureReady: missingStageNamespaces.length === 0,
      missingStageNamespaces,
      registeredInstruments: QCoach.instruments && typeof QCoach.instruments.listIds === 'function'
        ? QCoach.instruments.listIds()
        : []
    };
  }

  function registerServiceWorkerIfSupported(opts) {
    const options = opts || {};
    const nav = options.navigator || (typeof navigator !== 'undefined' ? navigator : null);
    const loc = options.location || (typeof location !== 'undefined' ? location : null);
    if (!nav || !('serviceWorker' in nav) || !loc) return false;
    const isSecure = loc.protocol === 'https:' || loc.hostname === 'localhost' || loc.hostname === '127.0.0.1';
    if (!isSecure) return false;
    try {
      nav.serviceWorker.register('./sw.js').catch((err) => {
        if (QCoach.diagnostics) {
          QCoach.diagnostics.warn('pwa', 'Service worker registration skipped or failed', err);
        }
      });
      return true;
    } catch (e) {
      return false;
    }
  }

  function initShell(opts) {
    if (initialized) return verifyCoreArchitecture();
    initialized = true;
    if (QCoach.diagnostics && typeof QCoach.diagnostics.installGlobalErrorHandlers === 'function') {
      QCoach.diagnostics.installGlobalErrorHandlers();
    }
    const status = verifyCoreArchitecture();
    if (!status.ok && QCoach.diagnostics) {
      QCoach.diagnostics.error('bootstrap', 'Architecture verification reported missing modules', status);
    } else if (QCoach.diagnostics) {
      QCoach.diagnostics.info('bootstrap', 'QCoach Studio M3 modular shell initialized', {
        version: QCoach.config && QCoach.config.APP_META ? QCoach.config.APP_META.version : 'unknown',
        instruments: status.registeredInstruments
      });
    }
    registerServiceWorkerIfSupported(opts);
    return status;
  }

  const bootstrapModule = Object.freeze({
    verifyCoreArchitecture,
    registerServiceWorkerIfSupported,
    initShell
  });

  QCoach.bootstrap = bootstrapModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = bootstrapModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
