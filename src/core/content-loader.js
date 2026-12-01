/**
 * QCoach Studio — Content Loading & Validation Module (M1.2 / M1.4 / M1.5)
 * Loads and validates six-instrument syllabi and song packs with:
 * - Request sequence token guard (prevents stale async fetches from overwriting
 *   after rapid instrument switching).
 * - Contract validation before applying content to live state.
 * - Graceful offline / file:// / missing-asset fallback to embedded syllabi.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  let syllabusRequestSeq = 0;

  function getContracts() {
    if (QCoach.contracts) return QCoach.contracts;
    if (typeof require === 'function') return require('./contracts.js');
    return null;
  }

  function cloneSafe(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  /**
   * Resolves and validates a syllabus for the given instrument.
   * Immediately supplies embedded fallback (when available) for 0ms offline switch,
   * then refreshes from the hosted relative pack URL when online.
   */
  async function loadInstrumentSyllabus(instrumentId, opts) {
    const options = opts || {};
    const contracts = getContracts();
    const registry = options.registry || QCoach.instruments;
    const embeddedBackup = options.embeddedSyllabi || (typeof root.EMBEDDED_ALL_SYLLABI_BACKUP !== 'undefined' ? root.EMBEDDED_ALL_SYLLABI_BACKUP : null);
    const fetchFn = options.fetch || (typeof fetch === 'function' ? fetch.bind(root) : null);
    const protocol = options.protocol || (typeof location !== 'undefined' ? location.protocol : 'https:');
    const onApply = typeof options.onApply === 'function' ? options.onApply : null;

    const inst = (registry && typeof registry.resolveId === 'function')
      ? registry.resolveId(instrumentId)
      : (instrumentId || 'ukulele');

    const reqId = ++syllabusRequestSeq;
    let appliedSource = null;
    let appliedData = null;

    // 1. Apply validated embedded syllabus immediately (0ms offline/file:// readiness)
    if (embeddedBackup && embeddedBackup[inst]) {
      const candidate = embeddedBackup[inst];
      const check = contracts ? contracts.validateSyllabus(candidate, inst) : { valid: true, errors: [] };
      if (check.valid) {
        appliedData = cloneSafe(candidate);
        appliedSource = 'embedded';
        if (onApply) onApply(appliedData, { instrumentId: inst, source: 'embedded' });
      } else if (QCoach.diagnostics) {
        QCoach.diagnostics.warn('content-loader', `Embedded syllabus validation failed for ${inst}`, check.errors);
      }
    }

    // 2. Refresh from hosted relative pack when running over HTTP(S)
    const isLocalFile = protocol === 'file:' || protocol === 'about:' || protocol === 'data:';
    if (isLocalFile || !fetchFn) {
      return { instrumentId: inst, source: appliedSource || 'none', data: appliedData, stale: false };
    }

    const instModule = registry && typeof registry.get === 'function' ? registry.get(inst) : null;
    const url = (instModule && instModule.syllabusUrl) || (inst === 'ukulele' ? './packs/syllabus.json' : `./packs/syllabus_${inst}.json`);

    try {
      const res = await fetchFn(url, { cache: 'no-store' });
      if (!res || !res.ok) {
        if (QCoach.diagnostics) {
          QCoach.diagnostics.warn('content-loader', `Syllabus fetch returned non-OK for ${inst}`, { url, status: res && res.status });
        }
        return { instrumentId: inst, source: appliedSource || 'none', data: appliedData, stale: reqId !== syllabusRequestSeq };
      }

      const remoteData = await res.json();
      // Guard against race condition if learner switched instruments while fetch was in flight
      if (reqId !== syllabusRequestSeq) {
        return { instrumentId: inst, source: 'stale_ignored', data: null, stale: true };
      }

      const check = contracts ? contracts.validateSyllabus(remoteData, inst) : { valid: true, errors: [] };
      if (!check.valid) {
        if (QCoach.diagnostics) {
          QCoach.diagnostics.warn('content-loader', `Remote syllabus failed contract validation for ${inst}`, check.errors);
        }
        return { instrumentId: inst, source: appliedSource || 'none', data: appliedData, stale: false, validationErrors: check.errors };
      }

      appliedData = remoteData;
      appliedSource = 'remote';
      if (onApply) onApply(appliedData, { instrumentId: inst, source: 'remote', url });
      return { instrumentId: inst, source: 'remote', data: appliedData, stale: false };
    } catch (err) {
      if (QCoach.diagnostics) {
        QCoach.diagnostics.info('content-loader', `Offline or fetch error for ${inst} syllabus; using embedded fallback`, { url });
      }
      return { instrumentId: inst, source: appliedSource || 'none', data: appliedData, stale: reqId !== syllabusRequestSeq };
    }
  }

  /**
   * Loads and validates the hosted pack manifest (./packs/manifest.json) with graceful fallback.
   */
  async function loadPackManifest(opts) {
    const options = opts || {};
    const contracts = getContracts();
    const fetchFn = options.fetch || (typeof fetch === 'function' ? fetch.bind(root) : null);
    const url = options.url || './packs/manifest.json';
    if (!fetchFn) return { ok: false, manifest: null, errors: ['Fetch API unavailable'] };

    try {
      const res = await fetchFn(url, { cache: 'no-store' });
      if (!res || !res.ok) {
        return { ok: false, manifest: null, errors: [`HTTP ${res ? res.status : 'error'} loading ${url}`] };
      }
      const data = await res.json();
      const check = contracts ? contracts.validatePackManifest(data) : { valid: true, errors: [] };
      if (!check.valid) {
        return { ok: false, manifest: null, errors: check.errors };
      }
      return { ok: true, manifest: data, errors: [] };
    } catch (err) {
      return { ok: false, manifest: null, errors: [err && err.message ? err.message : 'Network error'] };
    }
  }

  /**
   * Validates an array of song records and returns only valid songs alongside
   * any rejected records for diagnostics.
   */
  function filterValidSongs(songs) {
    const contracts = getContracts();
    const validSongs = [];
    const invalidSongs = [];
    if (!Array.isArray(songs)) return { validSongs, invalidSongs };
    for (const song of songs) {
      const check = contracts ? contracts.validateSongRecord(song) : { valid: true, errors: [] };
      if (check.valid) validSongs.push(song);
      else invalidSongs.push({ song, errors: check.errors });
    }
    return { validSongs, invalidSongs };
  }

  const contentLoaderModule = Object.freeze({
    loadInstrumentSyllabus,
    loadPackManifest,
    filterValidSongs
  });

  QCoach.contentLoader = contentLoaderModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = contentLoaderModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
