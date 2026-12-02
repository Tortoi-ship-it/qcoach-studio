/**
 * QCoach Studio — Six-Instrument Registry (M1.3 / M2.3-R1)
 * Single discovery, validation, selection, and safe-switching mechanism for
 * all six first-class instruments (Ukulele, Guitar, Piano, Bass, Harmonica, Harmonium).
 *
 * Each instrument retains its own syllabus, tuning/layout, notation model,
 * technique terminology, exam pools, placement stages, and stage sync behavior.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  const CANONICAL_ORDER = Object.freeze([
    'ukulele',
    'guitar',
    'piano',
    'bass',
    'harmonica',
    'harmonium'
  ]);

  const DEFAULT_EXAM_POOLS = Object.freeze({
    'mile-1': ['This Little Light of Mine', 'Kumbaya, My Lord', 'I Have Decided to Follow Jesus', 'Lead Me, Guide Me', 'I Am the Bread of Life'],
    'mile-2': ['Holy God, We Praise Thy Name', 'Be Not Afraid', "On Eagle's Wings", 'Take and Receive (Suscipe)', 'Table of Plenty'],
    'mile-3': ['Here I Am, Lord', 'The Lord Is My Hope', 'Silent Night', 'Hail Mary: Gentle Woman', 'Away in a Manger'],
    'mile-4': ['Khrist Guru Mauli', 'Prabhu Tu Maza Rakshanhar', 'Yeshu Maza Raja (Yeshu Maza Prabhu)', 'Dhanyavad Prabhu (Kiti Karu Tujhe)', 'Aaradhana Karu Ya (Prabhuchi)'],
    'mile-hindi-bonus': ['Aradhana (Yeshu Tera Naam)', 'Tu Hi Mera (Yeshu Tu Hai Mahan)', 'Aa Pavitra Aatma (Pavitra Aatma Aa)', 'Stuti Aradhana Upar Jaati Hai', 'Dhanyavaad Ke Saath Stuti Gaoonga'],
    'mile-5': ['In Christ Alone', 'Seek Ye First', 'Christ Be Our Light', 'Mary, Did You Know?', 'Abide With Me'],
    'mile-6': ['Days of Elijah', 'Forever (Give Thanks to the Lord)', 'Your Grace Is Enough', 'What Child Is This', 'Ave Maria (Schubert)'],
    'mile-7': ['How Great Thou Art', 'Prayer of St. Francis (Make Me)', 'I Could Sing of Your Love Forever', 'Change My Heart, O God', 'When the Saints Go Marching In'],
    'mile-8': ['Be Thou My Vision', 'Emmanuel (His Name Is Called)', "He's Got the Whole World in His Hands", 'How Great Thou Art', 'Prayer of St. Francis (Make Me)']
  });

  function createInstrumentRegistry() {
    const modules = new Map();

    function getContracts() {
      if (QCoach.contracts) return QCoach.contracts;
      if (typeof require === 'function') return require('../core/contracts.js');
      return null;
    }

    function getStorageModule() {
      if (QCoach.storage) return QCoach.storage;
      if (typeof require === 'function') {
        try { return require('../core/storage.js'); } catch (e) {}
      }
      return null;
    }

    function register(instrumentDef) {
      if (!instrumentDef || typeof instrumentDef.id !== 'string' || !instrumentDef.id.trim()) {
        throw new Error('Instrument definition must include a non-empty string id');
      }
      const contracts = getContracts();
      if (contracts) {
        const check = contracts.validateInstrumentMetadata(instrumentDef);
        if (!check.valid) {
          throw new Error(`Invalid instrument metadata for "${instrumentDef.id}": ${check.errors.join('; ')}`);
        }
      }
      modules.set(instrumentDef.id, instrumentDef);
      return instrumentDef;
    }

    function get(id) {
      return modules.get(id) || null;
    }

    function has(id) {
      return modules.has(id);
    }

    function isActive(id) {
      const mod = modules.get(id);
      return Boolean(mod && mod.status === 'active');
    }

    function resolveId(id) {
      if (id && isActive(id)) return id;
      return 'ukulele';
    }

    function listIds() {
      const registered = Array.from(modules.keys());
      const ordered = CANONICAL_ORDER.filter((id) => modules.has(id));
      for (const id of registered) {
        if (!ordered.includes(id)) ordered.push(id);
      }
      return ordered;
    }

    function list() {
      return listIds().map((id) => modules.get(id));
    }

    function getActiveId(storageOverride, userOverride) {
      const st = getStorageModule();
      if (st && typeof st.getActiveInstrumentId === 'function') {
        return st.getActiveInstrumentId(storageOverride, api, userOverride);
      }
      const store = storageOverride || (typeof localStorage !== 'undefined' ? localStorage : null);
      try {
        const saved = (store && store.getItem('qcoach_active_instrument_v1')) || 'ukulele';
        return resolveId(saved);
      } catch (e) {
        return 'ukulele';
      }
    }

    function getActive(storageOverride, userOverride) {
      return get(getActiveId(storageOverride, userOverride)) || get('ukulele');
    }

    /**
     * Switches the active instrument safely within the active persistence context (Account or Guest):
     * - Validates instrument exists and is active.
     * - Persists selection strictly to the active account's key (signed-in) or guest key (signed-out).
     * - Clears transient session/drill/plan/tuner state to prevent cross-instrument leakage.
     * - Emits 'instrument:changed' on the shared state bus.
     */
    function selectInstrument(instrumentId, opts) {
      const options = opts || {};
      const target = get(instrumentId);
      if (!target) {
        return { ok: false, reason: 'not_found', instrumentId };
      }
      if (target.status !== 'active') {
        return { ok: false, reason: 'not_active', instrument: target };
      }

      const previousId = getActiveId(options.storage, options.user);
      const store = options.storage || (typeof localStorage !== 'undefined' ? localStorage : null);
      const st = getStorageModule();
      if (st && typeof st.setActiveInstrumentId === 'function') {
        st.setActiveInstrumentId(target.id, store, api, options.user);
      } else {
        try {
          if (store) store.setItem('qcoach_active_instrument_v1', target.id);
        } catch (e) {}
      }

      if (previousId !== target.id && QCoach.stateStore && typeof QCoach.stateStore.resetTransientInstrumentSession === 'function') {
        QCoach.stateStore.resetTransientInstrumentSession('instrument_switch', options.state);
      }

      if (QCoach.stateStore && typeof QCoach.stateStore.emit === 'function') {
        QCoach.stateStore.emit('instrument:changed', {
          previousId,
          instrumentId: target.id,
          instrument: target
        });
      }

      return { ok: true, previousId, instrumentId: target.id, instrument: target };
    }

    function getExamPool(instrumentId, drillId) {
      const mod = get(resolveId(instrumentId));
      const poolMap = (mod && mod.examPools) || DEFAULT_EXAM_POOLS;
      return poolMap[drillId] || DEFAULT_EXAM_POOLS[drillId] || [];
    }

    function toLegacyProfilesMap() {
      const out = {};
      for (const mod of list()) {
        out[mod.id] = {
          id: mod.id,
          label: mod.label,
          status: mod.status,
          tuning: mod.tuning.slice(),
          minHz: mod.minHz,
          maxHz: mod.maxHz,
          syllabusUrl: mod.syllabusUrl
        };
      }
      return out;
    }

    function toLegacyExamPoolsMap() {
      const out = {};
      for (const mod of list()) {
        out[mod.id] = Object.assign({}, DEFAULT_EXAM_POOLS, mod.examPools || {});
      }
      return out;
    }

    const api = Object.freeze({
      CANONICAL_ORDER,
      DEFAULT_EXAM_POOLS,
      register,
      get,
      has,
      isActive,
      resolveId,
      listIds,
      list,
      getActiveId,
      getActive,
      selectInstrument,
      getExamPool,
      toLegacyProfilesMap,
      toLegacyExamPoolsMap
    });

    return api;
  }

  const registry = createInstrumentRegistry();
  QCoach.createInstrumentRegistry = createInstrumentRegistry;
  QCoach.instruments = registry;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      createInstrumentRegistry,
      registry,
      CANONICAL_ORDER,
      DEFAULT_EXAM_POOLS
    };
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
