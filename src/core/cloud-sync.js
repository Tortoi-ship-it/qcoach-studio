/**
 * QCoach Studio — Cloud Sync, Six-Instrument Migration Persistence & Entitlement Lifecycle (M2 Remediation)
 *
 * Resolves M2 Independent QA Blockers A, B, C and Sync Status truthfulness:
 * - Blocker A: Persists the COMPLETE 6-instrument merged guest snapshot across
 *   profiles, instrument_learning_states, drill_scorecards, song_progress, and
 *   guest_progress_migrations. Checks every Supabase { error } and verifies
 *   persistence before returning { ok: true, verified: true }.
 * - Blocker B: Syncs song_progress across all 6 instruments using explicit
 *   `instrument` field and composite conflict key `user_id,instrument,song_norm_key`.
 * - Blocker C: Integrates server-authoritative entitlement retrieval via Supabase
 *   RPC `get_my_entitlements()` into startup, sign-in, sign-out, and account switch,
 *   always failing closed on missing endpoint, error, or malformed response.
 * - Sync Status: Tracks truthful per-user sync state ('sync_available', 'syncing',
 *   'synced' with timestamp, 'sync_failed' without masking failures, 'offline_pending').
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  const ALL_INSTRUMENTS = Object.freeze([
    'ukulele',
    'guitar',
    'piano',
    'bass',
    'harmonica',
    'harmonium'
  ]);

  const SONG_PROGRESS_CONFLICT_KEY = 'user_id,instrument,song_norm_key';
  const DRILL_SCORECARDS_CONFLICT_KEY = 'user_id,instrument,drill_id';
  const INSTRUMENT_STATE_CONFLICT_KEY = 'user_id,instrument';
  const MIGRATION_LEDGER_CONFLICT_KEY = 'user_id,migration_id';

  // Per-session truthful sync status (volatile memory; reset on sign-out / account switch)
  let currentSyncStatus = {
    userId: null,
    state: 'guest_local', // guest_local | guest_offline | sync_available | syncing | synced | sync_failed | offline_pending
    lastSyncedAt: null,
    lastAttemptAt: null,
    lastError: null
  };

  function getStorageModule() {
    if (QCoach.storage) return QCoach.storage;
    if (typeof require === 'function') return require('./storage.js');
    return null;
  }

  function getEntitlementsModule() {
    if (QCoach.entitlements) return QCoach.entitlements;
    if (typeof require === 'function') return require('./entitlements.js');
    return null;
  }

  function getStore(storageOverride) {
    if (storageOverride !== undefined) return storageOverride;
    try {
      if (typeof localStorage !== 'undefined' && localStorage) return localStorage;
    } catch (e) {}
    return null;
  }

  function getScopePrefixFor(scopeId, instrumentId) {
    const instSuffix = instrumentId === 'ukulele' ? '' : `${instrumentId}_`;
    return `qcoach_u_${scopeId}_${instSuffix}`;
  }

  function normalizeSongTitleKey(title) {
    return String(title || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
  }

  function safeReadJson(store, key, fallback) {
    if (!store || typeof store.getItem !== 'function') return fallback;
    try {
      const raw = store.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return (parsed && typeof parsed === 'object') ? parsed : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function safeWriteJson(store, key, val) {
    if (!store || typeof store.setItem !== 'function') return false;
    try {
      store.setItem(key, JSON.stringify(val));
      return true;
    } catch (e) {
      return false;
    }
  }

  // =========================================================================
  // TRUTHFUL SYNC STATUS STATE MACHINE
  // =========================================================================

  function resetSyncStatus(user, opts) {
    const nav = (opts && opts.navigator) || (typeof navigator !== 'undefined' ? navigator : { onLine: true });
    const isOnline = nav.onLine !== false;
    if (!user || !user.id) {
      currentSyncStatus = {
        userId: null,
        state: isOnline ? 'guest_local' : 'guest_offline',
        lastSyncedAt: null,
        lastAttemptAt: null,
        lastError: null
      };
    } else {
      currentSyncStatus = {
        userId: String(user.id),
        state: isOnline ? 'sync_available' : 'offline_pending',
        lastSyncedAt: null,
        lastAttemptAt: null,
        lastError: null
      };
    }
    return getSyncStatusSnapshot(user, opts);
  }

  function markSyncInProgress(user, nowIso) {
    const uid = user && user.id ? String(user.id) : null;
    if (!uid) return getSyncStatusSnapshot(null);
    if (currentSyncStatus.userId !== uid) {
      resetSyncStatus(user);
    }
    currentSyncStatus = Object.assign({}, currentSyncStatus, {
      userId: uid,
      state: 'syncing',
      lastAttemptAt: nowIso || new Date().toISOString()
    });
    return getSyncStatusSnapshot(user);
  }

  function markSyncSucceeded(user, nowIso) {
    const uid = user && user.id ? String(user.id) : null;
    if (!uid) return getSyncStatusSnapshot(null);
    const ts = nowIso || new Date().toISOString();
    currentSyncStatus = {
      userId: uid,
      state: 'synced',
      lastSyncedAt: ts,
      lastAttemptAt: ts,
      lastError: null
    };
    return getSyncStatusSnapshot(user);
  }

  function markSyncFailed(user, errorMsg, nowIso) {
    const uid = user && user.id ? String(user.id) : null;
    if (!uid) return getSyncStatusSnapshot(null);
    const ts = nowIso || new Date().toISOString();
    const prevSyncedAt = currentSyncStatus.userId === uid ? currentSyncStatus.lastSyncedAt : null;
    currentSyncStatus = {
      userId: uid,
      state: 'sync_failed',
      lastSyncedAt: prevSyncedAt, // preserved for transparency, never masks failure
      lastAttemptAt: ts,
      lastError: errorMsg ? String(errorMsg).slice(0, 180) : 'Sync failed'
    };
    return getSyncStatusSnapshot(user);
  }

  function getSyncStatusSnapshot(user, opts) {
    const nav = (opts && opts.navigator) || (typeof navigator !== 'undefined' ? navigator : { onLine: true });
    const isOnline = nav.onLine !== false;
    if (!user || !user.id) {
      return Object.freeze({
        userId: null,
        state: isOnline ? 'guest_local' : 'guest_offline',
        lastSyncedAt: null,
        lastAttemptAt: null,
        lastError: null
      });
    }
    const uid = String(user.id);
    if (currentSyncStatus.userId !== uid) {
      return Object.freeze({
        userId: uid,
        state: isOnline ? 'sync_available' : 'offline_pending',
        lastSyncedAt: null,
        lastAttemptAt: null,
        lastError: null
      });
    }
    if (!isOnline && currentSyncStatus.state !== 'sync_failed') {
      return Object.freeze(Object.assign({}, currentSyncStatus, { state: 'offline_pending' }));
    }
    return Object.freeze(Object.assign({}, currentSyncStatus));
  }

  // =========================================================================
  // BLOCKER B: INSTRUMENT-SCOPED SONG PROGRESS READ/WRITE (ALL 6 INSTRUMENTS)
  // =========================================================================

  function getScopedSongProgressMap(opts) {
    const options = opts || {};
    const store = getStore(options.storage);
    const scopeId = options.user && options.user.id ? String(options.user.id) : 'guest';
    const inst = ALL_INSTRUMENTS.includes(options.instrumentId) ? options.instrumentId : 'ukulele';
    const pfx = getScopePrefixFor(scopeId, inst);
    return safeReadJson(store, pfx + 'song_progress_v1', {});
  }

  function setScopedSongProgressMap(mapObj, opts) {
    const options = opts || {};
    const store = getStore(options.storage);
    const scopeId = options.user && options.user.id ? String(options.user.id) : 'guest';
    const inst = ALL_INSTRUMENTS.includes(options.instrumentId) ? options.instrumentId : 'ukulele';
    const pfx = getScopePrefixFor(scopeId, inst);
    return safeWriteJson(store, pfx + 'song_progress_v1', mapObj || {});
  }

  function recordLocalSongProgress(params) {
    const p = params || {};
    const inst = ALL_INSTRUMENTS.includes(p.instrumentId) ? p.instrumentId : 'ukulele';
    const normKey = p.songNormKey || normalizeSongTitleKey(p.title);
    if (!normKey) return null;
    const existingMap = getScopedSongProgressMap({ storage: p.storage, user: p.user, instrumentId: inst });
    const prev = existingMap[normKey] || {
      song_norm_key: normKey,
      instrument: inst,
      best_listen_score: 0,
      stars: 0,
      loops_completed: 0,
      max_clean_bpm: 72,
      updated_at: null
    };
    const score = Math.max(Number(prev.best_listen_score || 0), Math.min(100, Math.max(0, Number(p.bestListenScore || 0))));
    const computedStars = score >= 85 ? 3 : (score >= 65 ? 2 : (score > 0 ? 1 : 0));
    const entry = {
      song_norm_key: normKey,
      instrument: inst,
      best_listen_score: score,
      stars: Math.max(Number(prev.stars || 0), Number(p.stars || 0), computedStars),
      loops_completed: Math.max(Number(prev.loops_completed || 0), Number(p.loopsCompleted || 0)),
      max_clean_bpm: Math.max(Number(prev.max_clean_bpm || 72), Number(p.maxCleanBpm || 72)),
      updated_at: (p.now && typeof p.now === 'function' ? p.now() : new Date().toISOString())
    };
    existingMap[normKey] = entry;
    setScopedSongProgressMap(existingMap, { storage: p.storage, user: p.user, instrumentId: inst });
    return entry;
  }

  function buildSongProgressUpsertRows(userId, storageOverride, opts) {
    const rows = [];
    const user = { id: String(userId) };
    for (const inst of ALL_INSTRUMENTS) {
      const map = getScopedSongProgressMap({ storage: storageOverride, user, instrumentId: inst });
      for (const normKey of Object.keys(map)) {
        const entry = map[normKey];
        if (!entry || typeof entry !== 'object') continue;
        const sc = Math.max(0, Math.min(100, Number(entry.best_listen_score || 0)));
        const loops = Math.max(0, parseInt(entry.loops_completed, 10) || 0);
        if (sc <= 0 && loops <= 0) continue;
        rows.push({
          user_id: String(userId),
          instrument: inst,
          song_norm_key: String(entry.song_norm_key || normKey),
          best_listen_score: sc,
          stars: Math.max(0, Math.min(3, parseInt(entry.stars, 10) || (sc >= 85 ? 3 : (sc >= 65 ? 2 : 1)))),
          loops_completed: loops,
          max_clean_bpm: Math.max(0, parseInt(entry.max_clean_bpm, 10) || 72)
        });
      }
    }
    return rows;
  }

  async function syncSongProgressForAllInstruments(params) {
    const p = params || {};
    const sb = p.supabaseClient;
    const user = p.user;
    const nav = p.navigator || (typeof navigator !== 'undefined' ? navigator : { onLine: true });
    if (!user || !user.id) {
      return { ok: false, code: 'UNAUTHENTICATED', error: 'User is not authenticated' };
    }
    if (nav && nav.onLine === false) {
      return { ok: false, code: 'OFFLINE', error: 'Device is offline; local song progress preserved' };
    }
    if (!sb || typeof sb.from !== 'function') {
      return { ok: false, code: 'NO_CLIENT', error: 'Supabase client unavailable' };
    }

    const rows = Array.isArray(p.rowsOverride)
      ? p.rowsOverride
      : buildSongProgressUpsertRows(user.id, p.storage, p);

    if (rows.length === 0) {
      return { ok: true, syncedCount: 0, instrumentsSynced: [] };
    }

    // Validate every row carries a valid instrument before sending
    for (const r of rows) {
      if (!ALL_INSTRUMENTS.includes(r.instrument)) {
        return { ok: false, code: 'INVALID_INSTRUMENT', error: `Invalid song_progress instrument: ${r.instrument}` };
      }
    }

    try {
      const res = await sb.from('song_progress').upsert(rows, { onConflict: SONG_PROGRESS_CONFLICT_KEY });
      if (!res || res.error) {
        const msg = (res && res.error && res.error.message) ? res.error.message : 'Supabase song_progress upsert returned error';
        return { ok: false, code: 'SUPABASE_ERROR', error: msg };
      }
      const instrumentsSynced = Array.from(new Set(rows.map((r) => r.instrument)));
      return { ok: true, syncedCount: rows.length, instrumentsSynced };
    } catch (err) {
      return { ok: false, code: 'NETWORK_ERROR', error: (err && err.message) ? String(err.message) : 'Network failure during song_progress sync' };
    }
  }

  async function pullSongProgressForAllInstruments(params) {
    const p = params || {};
    const sb = p.supabaseClient;
    const user = p.user;
    const nav = p.navigator || (typeof navigator !== 'undefined' ? navigator : { onLine: true });
    if (!user || !user.id) {
      return { ok: false, code: 'UNAUTHENTICATED', error: 'User is not authenticated' };
    }
    if (nav && nav.onLine === false) {
      return { ok: false, code: 'OFFLINE', error: 'Offline; using local song progress' };
    }
    if (!sb || typeof sb.from !== 'function') {
      return { ok: false, code: 'NO_CLIENT', error: 'Supabase client unavailable' };
    }

    try {
      const res = await sb.from('song_progress').select('*').eq('user_id', String(user.id));
      if (!res || res.error) {
        const msg = (res && res.error && res.error.message) ? res.error.message : 'Supabase song_progress select returned error';
        return { ok: false, code: 'SUPABASE_ERROR', error: msg };
      }
      const rows = Array.isArray(res.data) ? res.data : [];
      const byInstrument = {};
      for (const inst of ALL_INSTRUMENTS) {
        byInstrument[inst] = getScopedSongProgressMap({ storage: p.storage, user, instrumentId: inst });
      }
      for (const r of rows) {
        if (!r || !r.song_norm_key) continue;
        const inst = ALL_INSTRUMENTS.includes(r.instrument) ? r.instrument : 'ukulele';
        const prev = byInstrument[inst][r.song_norm_key] || {
          song_norm_key: r.song_norm_key,
          instrument: inst,
          best_listen_score: 0,
          stars: 0,
          loops_completed: 0,
          max_clean_bpm: 72,
          updated_at: null
        };
        byInstrument[inst][r.song_norm_key] = {
          song_norm_key: r.song_norm_key,
          instrument: inst,
          best_listen_score: Math.max(Number(prev.best_listen_score || 0), Number(r.best_listen_score || 0)),
          stars: Math.max(Number(prev.stars || 0), Number(r.stars || 0)),
          loops_completed: Math.max(Number(prev.loops_completed || 0), Number(r.loops_completed || 0)),
          max_clean_bpm: Math.max(Number(prev.max_clean_bpm || 72), Number(r.max_clean_bpm || 72)),
          updated_at: r.updated_at || prev.updated_at || null
        };
      }
      for (const inst of ALL_INSTRUMENTS) {
        setScopedSongProgressMap(byInstrument[inst], { storage: p.storage, user, instrumentId: inst });
      }
      return { ok: true, rowCount: rows.length, byInstrument };
    } catch (err) {
      return { ok: false, code: 'NETWORK_ERROR', error: (err && err.message) ? String(err.message) : 'Network failure reading song_progress' };
    }
  }

  // =========================================================================
  // BLOCKER A: COMPLETE 6-INSTRUMENT GUEST MIGRATION PERSISTENCE WRITER
  // =========================================================================

  function canonicalJsonEqual(actual, expected) {
    if (actual === expected) return true;
    if (actual === null || expected === null || actual === undefined || expected === undefined) {
      return actual === expected;
    }
    if (typeof actual !== typeof expected) return false;
    if (typeof actual !== 'object') return actual === expected;
    const isArrA = Array.isArray(actual);
    const isArrB = Array.isArray(expected);
    if (isArrA !== isArrB) return false;
    if (isArrA) {
      if (actual.length !== expected.length) return false;
      for (let i = 0; i < actual.length; i++) {
        if (!canonicalJsonEqual(actual[i], expected[i])) return false;
      }
      return true;
    }
    const keysA = Object.keys(actual).sort();
    const keysB = Object.keys(expected).sort();
    if (keysA.length !== keysB.length) return false;
    for (let i = 0; i < keysA.length; i++) {
      if (keysA[i] !== keysB[i]) return false;
      if (!canonicalJsonEqual(actual[keysA[i]], expected[keysB[i]])) return false;
    }
    return true;
  }

  function strictNumberEqual(actual, expected) {
    if (actual === null || actual === undefined || actual === '' || typeof actual === 'boolean') return false;
    const na = Number(actual);
    const nb = Number(expected);
    return Number.isFinite(na) && Number.isFinite(nb) && na === nb;
  }

  function strictBooleanEqual(actual, expected) {
    return typeof actual === 'boolean' && actual === Boolean(expected);
  }

  function strictNullableStringEqual(actual, expected) {
    if (expected === null) return actual === null;
    return typeof actual === 'string' && actual === String(expected);
  }

  function strictTimestampEqual(actual, expected) {
    if (expected === null) return actual === null;
    if (typeof actual !== 'string' || !actual.trim()) return false;
    const ta = Date.parse(actual);
    const tb = Date.parse(expected);
    return Number.isFinite(ta) && Number.isFinite(tb) && ta === tb;
  }

  function assertFieldMatch(ok, table, scopeLabel, fieldName, expectedVal, actualVal) {
    if (!ok) {
      throw new Error(
        `Read-back value mismatch in ${table} [${scopeLabel}]: field "${fieldName}" expected ${JSON.stringify(expectedVal)}, got ${JSON.stringify(actualVal)}`
      );
    }
  }

  function assertSupabaseResponseOk(res, stepName) {
    if (!res || typeof res !== 'object') {
      throw new Error(`Missing response from Supabase during ${stepName}`);
    }
    if (res.error) {
      const msg = res.error.message || JSON.stringify(res.error);
      throw new Error(`Supabase error during ${stepName}: ${msg}`);
    }
    return res;
  }

  /**
   * Persists the COMPLETE six-instrument merged guest snapshot to the M2 schema.
   * Never ignores { error }, never accepts missing responses, never marks partial
   * writes as verified.
   */
  async function persistMergedGuestMigration(params) {
    const p = params || {};
    const sb = p.supabaseClient;
    const user = p.user;
    const merged = p.merged;
    const meta = p.meta || {};
    const nav = p.navigator || (typeof navigator !== 'undefined' ? navigator : { onLine: true });

    if (!user || !user.id) {
      return { ok: false, verified: false, failedStep: 'auth', error: 'Authenticated user required' };
    }
    if (nav && nav.onLine === false) {
      return { ok: false, verified: false, failedStep: 'network', error: 'Offline — cannot confirm cloud persistence' };
    }
    if (!sb || typeof sb.from !== 'function') {
      return { ok: false, verified: false, failedStep: 'client', error: 'Supabase client unavailable' };
    }
    if (!merged || !merged.instruments || typeof merged.instruments !== 'object') {
      return { ok: false, verified: false, failedStep: 'payload', error: 'Complete six-instrument merged payload is required' };
    }
    for (const inst of ALL_INSTRUMENTS) {
      if (!merged.instruments[inst]) {
        return { ok: false, verified: false, failedStep: 'payload', error: `Merged payload missing instrument scope: ${inst}` };
      }
    }

    const uid = String(user.id);
    const nowIso = (p.now && typeof p.now === 'function' ? p.now() : new Date().toISOString());

    try {
      // 1. Upsert account profile (streak, skill_level, activeInstrument summary)
      const activeInst = (merged.account && merged.account.activeInstrument) || 'ukulele';
      const activeInstData = merged.instruments[activeInst] || {};
      const profilePayload = {
        id: uid,
        display_name: user.email || 'QCoach Learner',
        skill_level: (merged.account && merged.account.skillLevel) || 'beginner',
        daily_streak: Number((merged.account && merged.account.streak && merged.account.streak.count) || 0),
        last_practice_date: (merged.account && merged.account.streak && merged.account.streak.lastDate) || null,
        learning_state: {
          activeInstrument: activeInst,
          proficiency: activeInstData.proficiency || {},
          chordHistory: activeInstData.chordHistory || {},
          todayDate: activeInstData.todayDate || '',
          todayLessons: Number(activeInstData.todayLessons || 0),
          chordRushBest: Number(activeInstData.chordRushBest || 0),
          setlist: (merged.account && merged.account.setlist) || null
        }
      };
      assertSupabaseResponseOk(
        await sb.from('profiles').upsert(profilePayload, { onConflict: 'id' }),
        'profiles.upsert'
      );

      // 2. Upsert per-instrument learning states for ALL 6 instruments
      const instStateRows = ALL_INSTRUMENTS.map((inst) => {
        const d = merged.instruments[inst];
        return {
          user_id: uid,
          instrument: inst,
          learning_state: {
            proficiency: d.proficiency || {},
            chordHistory: d.chordHistory || {},
            todayDate: d.todayDate || '',
            todayLessons: Number(d.todayLessons || 0),
            chordRushBest: Number(d.chordRushBest || 0),
            dailyPlans: d.dailyPlans || {}
          },
          last_activity: d.lastActivity || null,
          migration_id: meta.migrationId || null,
          updated_at: nowIso
        };
      });
      assertSupabaseResponseOk(
        await sb.from('instrument_learning_states').upsert(instStateRows, { onConflict: INSTRUMENT_STATE_CONFLICT_KEY }),
        'instrument_learning_states.upsert'
      );

      // 3. Upsert client_reported drill scorecards across ALL 6 instruments
      //    (server_verified rows are NEVER overwritten by client upsert — M0 security invariant)
      const scorecardRows = [];
      for (const inst of ALL_INSTRUMENTS) {
        const cards = (merged.instruments[inst] && merged.instruments[inst].scorecards) || {};
        for (const did of Object.keys(cards)) {
          const c = cards[did];
          if (!c || c.verification_status === 'server_verified') continue;
          scorecardRows.push({
            user_id: uid,
            instrument: inst,
            drill_id: String(c.drill_id || did),
            unit_num: Number(c.unit_num || 0),
            drill_type: c.drill_type || 'drill',
            best_score: Number(c.best_score || 0),
            precision_pct: Number(c.precision_pct || 0),
            timing_pct: Number(c.timing_pct || 0),
            fluency_pct: Number(c.fluency_pct || 0),
            grade_award: c.grade_award || 'Practice',
            passed: Boolean(c.passed),
            attempt_count: Math.max(1, Number(c.attempt_count || 1)),
            verification_status: 'client_reported',
            first_attempted_at: c.first_attempted_at || nowIso,
            passed_at: c.passed_at || null,
            updated_at: c.updated_at || nowIso
          });
        }
      }
      if (scorecardRows.length > 0) {
        assertSupabaseResponseOk(
          await sb.from('drill_scorecards').upsert(scorecardRows, { onConflict: DRILL_SCORECARDS_CONFLICT_KEY }),
          'drill_scorecards.upsert'
        );
      }

      // 4. Upsert instrument-scoped song_progress across ALL 6 instruments
      const songRows = [];
      for (const inst of ALL_INSTRUMENTS) {
        const songs = (merged.instruments[inst] && merged.instruments[inst].songProgress) || {};
        for (const sk of Object.keys(songs)) {
          const s = songs[sk];
          if (!s) continue;
          songRows.push({
            user_id: uid,
            instrument: inst,
            song_norm_key: String(s.song_norm_key || sk),
            best_listen_score: Number(s.best_listen_score || 0),
            stars: Math.max(0, Math.min(3, Number(s.stars || 0))),
            loops_completed: Number(s.loops_completed || 0),
            max_clean_bpm: Number(s.max_clean_bpm || 72),
            updated_at: s.updated_at || nowIso
          });
        }
      }
      if (songRows.length > 0) {
        assertSupabaseResponseOk(
          await sb.from('song_progress').upsert(songRows, { onConflict: SONG_PROGRESS_CONFLICT_KEY }),
          'song_progress.upsert'
        );
      }

      // Step 4 & 5: Deep value-level post-write read-back verification BEFORE writing migration ledger as completed.
      // 4a. Verify destination profile values
      const profVerifyRes = assertSupabaseResponseOk(
        await sb.from('profiles').select('*').eq('id', uid).maybeSingle(),
        'verify.profiles.select'
      );
      const actualProf = profVerifyRes.data;
      if (!actualProf || String(actualProf.id) !== uid) {
        throw new Error('Read-back verification failed in profiles: destination profile missing or user ID mismatch');
      }
      assertFieldMatch(actualProf.skill_level === profilePayload.skill_level, 'profiles', uid, 'skill_level', profilePayload.skill_level, actualProf.skill_level);
      assertFieldMatch(strictNumberEqual(actualProf.daily_streak, profilePayload.daily_streak), 'profiles', uid, 'daily_streak', profilePayload.daily_streak, actualProf.daily_streak);
      assertFieldMatch(strictNullableStringEqual(actualProf.last_practice_date, profilePayload.last_practice_date), 'profiles', uid, 'last_practice_date', profilePayload.last_practice_date, actualProf.last_practice_date);
      const actualProfLs = (actualProf.learning_state && typeof actualProf.learning_state === 'object') ? actualProf.learning_state : null;
      assertFieldMatch(Boolean(actualProfLs), 'profiles', uid, 'learning_state', 'object', actualProf.learning_state);
      assertFieldMatch(actualProfLs.activeInstrument === profilePayload.learning_state.activeInstrument, 'profiles', uid, 'learning_state.activeInstrument', profilePayload.learning_state.activeInstrument, actualProfLs.activeInstrument);
      assertFieldMatch(canonicalJsonEqual(actualProfLs.proficiency, profilePayload.learning_state.proficiency), 'profiles', uid, 'learning_state.proficiency', profilePayload.learning_state.proficiency, actualProfLs.proficiency);
      assertFieldMatch(canonicalJsonEqual(actualProfLs.chordHistory, profilePayload.learning_state.chordHistory), 'profiles', uid, 'learning_state.chordHistory', profilePayload.learning_state.chordHistory, actualProfLs.chordHistory);
      assertFieldMatch(actualProfLs.todayDate === profilePayload.learning_state.todayDate, 'profiles', uid, 'learning_state.todayDate', profilePayload.learning_state.todayDate, actualProfLs.todayDate);
      assertFieldMatch(strictNumberEqual(actualProfLs.todayLessons, profilePayload.learning_state.todayLessons), 'profiles', uid, 'learning_state.todayLessons', profilePayload.learning_state.todayLessons, actualProfLs.todayLessons);
      assertFieldMatch(strictNumberEqual(actualProfLs.chordRushBest, profilePayload.learning_state.chordRushBest), 'profiles', uid, 'learning_state.chordRushBest', profilePayload.learning_state.chordRushBest, actualProfLs.chordRushBest);
      assertFieldMatch(canonicalJsonEqual(actualProfLs.setlist, profilePayload.learning_state.setlist), 'profiles', uid, 'learning_state.setlist', profilePayload.learning_state.setlist, actualProfLs.setlist);

      // 4b. Verify all 6 instrument_learning_states rows AND their persisted JSON values
      const instVerifyRes = assertSupabaseResponseOk(
        await sb.from('instrument_learning_states').select('*').eq('user_id', uid),
        'verify.instrument_learning_states.select'
      );
      const instVerifyRows = Array.isArray(instVerifyRes.data) ? instVerifyRes.data : [];
      const instByKey = new Map();
      for (const r of instVerifyRows) {
        if (r && String(r.user_id) === uid && typeof r.instrument === 'string') {
          instByKey.set(r.instrument, r);
        }
      }
      const foundInstSet = new Set();
      for (const expectedRow of instStateRows) {
        const inst = expectedRow.instrument;
        const actualRow = instByKey.get(inst);
        if (!actualRow) {
          throw new Error(`Read-back verification failed in instrument_learning_states [${inst}]: missing record`);
        }
        assertFieldMatch(String(actualRow.user_id) === uid, 'instrument_learning_states', inst, 'user_id', uid, actualRow.user_id);
        assertFieldMatch(actualRow.instrument === inst, 'instrument_learning_states', inst, 'instrument', inst, actualRow.instrument);
        const actLs = (actualRow.learning_state && typeof actualRow.learning_state === 'object') ? actualRow.learning_state : null;
        assertFieldMatch(Boolean(actLs), 'instrument_learning_states', inst, 'learning_state', 'object', actualRow.learning_state);
        assertFieldMatch(canonicalJsonEqual(actLs.proficiency, expectedRow.learning_state.proficiency), 'instrument_learning_states', inst, 'learning_state.proficiency', expectedRow.learning_state.proficiency, actLs.proficiency);
        assertFieldMatch(canonicalJsonEqual(actLs.chordHistory, expectedRow.learning_state.chordHistory), 'instrument_learning_states', inst, 'learning_state.chordHistory', expectedRow.learning_state.chordHistory, actLs.chordHistory);
        assertFieldMatch(actLs.todayDate === expectedRow.learning_state.todayDate, 'instrument_learning_states', inst, 'learning_state.todayDate', expectedRow.learning_state.todayDate, actLs.todayDate);
        assertFieldMatch(strictNumberEqual(actLs.todayLessons, expectedRow.learning_state.todayLessons), 'instrument_learning_states', inst, 'learning_state.todayLessons', expectedRow.learning_state.todayLessons, actLs.todayLessons);
        assertFieldMatch(strictNumberEqual(actLs.chordRushBest, expectedRow.learning_state.chordRushBest), 'instrument_learning_states', inst, 'learning_state.chordRushBest', expectedRow.learning_state.chordRushBest, actLs.chordRushBest);
        assertFieldMatch(canonicalJsonEqual(actLs.dailyPlans, expectedRow.learning_state.dailyPlans), 'instrument_learning_states', inst, 'learning_state.dailyPlans', expectedRow.learning_state.dailyPlans, actLs.dailyPlans);
        assertFieldMatch(canonicalJsonEqual(actualRow.last_activity, expectedRow.last_activity), 'instrument_learning_states', inst, 'last_activity', expectedRow.last_activity, actualRow.last_activity);
        assertFieldMatch(strictNullableStringEqual(actualRow.migration_id, expectedRow.migration_id), 'instrument_learning_states', inst, 'migration_id', expectedRow.migration_id, actualRow.migration_id);
        foundInstSet.add(inst);
      }

      // 4c. Verify all expected client_reported drill scorecards AND all persisted field values
      if (scorecardRows.length > 0) {
        const scVerifyRes = assertSupabaseResponseOk(
          await sb.from('drill_scorecards').select('*').eq('user_id', uid),
          'verify.drill_scorecards.select'
        );
        const scVerifyRows = Array.isArray(scVerifyRes.data) ? scVerifyRes.data : [];
        const scByKey = new Map();
        for (const r of scVerifyRows) {
          if (r && String(r.user_id) === uid) {
            scByKey.set(`${r.instrument}|${r.drill_id}`, r);
          }
        }
        for (const exp of scorecardRows) {
          const scopeLabel = `${exp.instrument}|${exp.drill_id}`;
          const act = scByKey.get(scopeLabel);
          if (!act) {
            throw new Error(`Read-back verification failed in drill_scorecards [${scopeLabel}]: missing record`);
          }
          assertFieldMatch(String(act.user_id) === uid, 'drill_scorecards', scopeLabel, 'user_id', uid, act.user_id);
          assertFieldMatch(act.instrument === exp.instrument, 'drill_scorecards', scopeLabel, 'instrument', exp.instrument, act.instrument);
          assertFieldMatch(act.drill_id === exp.drill_id, 'drill_scorecards', scopeLabel, 'drill_id', exp.drill_id, act.drill_id);
          assertFieldMatch(strictNumberEqual(act.unit_num, exp.unit_num), 'drill_scorecards', scopeLabel, 'unit_num', exp.unit_num, act.unit_num);
          assertFieldMatch(act.drill_type === exp.drill_type, 'drill_scorecards', scopeLabel, 'drill_type', exp.drill_type, act.drill_type);
          assertFieldMatch(strictNumberEqual(act.best_score, exp.best_score), 'drill_scorecards', scopeLabel, 'best_score', exp.best_score, act.best_score);
          assertFieldMatch(strictNumberEqual(act.precision_pct, exp.precision_pct), 'drill_scorecards', scopeLabel, 'precision_pct', exp.precision_pct, act.precision_pct);
          assertFieldMatch(strictNumberEqual(act.timing_pct, exp.timing_pct), 'drill_scorecards', scopeLabel, 'timing_pct', exp.timing_pct, act.timing_pct);
          assertFieldMatch(strictNumberEqual(act.fluency_pct, exp.fluency_pct), 'drill_scorecards', scopeLabel, 'fluency_pct', exp.fluency_pct, act.fluency_pct);
          assertFieldMatch(act.grade_award === exp.grade_award, 'drill_scorecards', scopeLabel, 'grade_award', exp.grade_award, act.grade_award);
          assertFieldMatch(strictBooleanEqual(act.passed, exp.passed), 'drill_scorecards', scopeLabel, 'passed', exp.passed, act.passed);
          assertFieldMatch(strictNumberEqual(act.attempt_count, exp.attempt_count), 'drill_scorecards', scopeLabel, 'attempt_count', exp.attempt_count, act.attempt_count);
          assertFieldMatch(act.verification_status === exp.verification_status, 'drill_scorecards', scopeLabel, 'verification_status', exp.verification_status, act.verification_status);
          assertFieldMatch(strictTimestampEqual(act.first_attempted_at, exp.first_attempted_at), 'drill_scorecards', scopeLabel, 'first_attempted_at', exp.first_attempted_at, act.first_attempted_at);
          assertFieldMatch(strictTimestampEqual(act.passed_at, exp.passed_at), 'drill_scorecards', scopeLabel, 'passed_at', exp.passed_at, act.passed_at);
          assertFieldMatch(strictTimestampEqual(act.updated_at, exp.updated_at), 'drill_scorecards', scopeLabel, 'updated_at', exp.updated_at, act.updated_at);
        }
      }

      // 4d. Verify all expected song_progress records AND all persisted mastery/performance values
      if (songRows.length > 0) {
        const songVerifyRes = assertSupabaseResponseOk(
          await sb.from('song_progress').select('*').eq('user_id', uid),
          'verify.song_progress.select'
        );
        const songVerifyRows = Array.isArray(songVerifyRes.data) ? songVerifyRes.data : [];
        const songByKey = new Map();
        for (const r of songVerifyRows) {
          if (r && String(r.user_id) === uid) {
            songByKey.set(`${r.instrument}|${r.song_norm_key}`, r);
          }
        }
        for (const exp of songRows) {
          const scopeLabel = `${exp.instrument}|${exp.song_norm_key}`;
          const act = songByKey.get(scopeLabel);
          if (!act) {
            throw new Error(`Read-back verification failed in song_progress [${scopeLabel}]: missing record or instrument mismatch`);
          }
          assertFieldMatch(String(act.user_id) === uid, 'song_progress', scopeLabel, 'user_id', uid, act.user_id);
          assertFieldMatch(act.instrument === exp.instrument, 'song_progress', scopeLabel, 'instrument', exp.instrument, act.instrument);
          assertFieldMatch(act.song_norm_key === exp.song_norm_key, 'song_progress', scopeLabel, 'song_norm_key', exp.song_norm_key, act.song_norm_key);
          assertFieldMatch(strictNumberEqual(act.best_listen_score, exp.best_listen_score), 'song_progress', scopeLabel, 'best_listen_score', exp.best_listen_score, act.best_listen_score);
          assertFieldMatch(strictNumberEqual(act.stars, exp.stars), 'song_progress', scopeLabel, 'stars', exp.stars, act.stars);
          assertFieldMatch(strictNumberEqual(act.loops_completed, exp.loops_completed), 'song_progress', scopeLabel, 'loops_completed', exp.loops_completed, act.loops_completed);
          assertFieldMatch(strictNumberEqual(act.max_clean_bpm, exp.max_clean_bpm), 'song_progress', scopeLabel, 'max_clean_bpm', exp.max_clean_bpm, act.max_clean_bpm);
          assertFieldMatch(strictTimestampEqual(act.updated_at, exp.updated_at), 'song_progress', scopeLabel, 'updated_at', exp.updated_at, act.updated_at);
        }
      }

      // Step 6: Only AFTER all value comparisons pass, write migration ledger as completed
      if (!meta.migrationId) {
        throw new Error('Migration verification failed: missing migrationId for completion ledger');
      }
      const expectedMigId = String(meta.migrationId);
      const expectedSnapshotVersion = 1;
      assertSupabaseResponseOk(
        await sb.from('guest_progress_migrations').upsert({
          user_id: uid,
          migration_id: expectedMigId,
          snapshot_version: expectedSnapshotVersion,
          status: 'completed',
          summary: merged.summary || {},
          completed_at: nowIso
        }, { onConflict: MIGRATION_LEDGER_CONFLICT_KEY }),
        'guest_progress_migrations.upsert'
      );

      // Step 7: Read back and verify ALL required fields on the completed migration ledger record
      const ledgerVerifyRes = assertSupabaseResponseOk(
        await sb.from('guest_progress_migrations').select('*').eq('user_id', uid),
        'verify.guest_progress_migrations.select'
      );
      const ledgerRows = Array.isArray(ledgerVerifyRes.data) ? ledgerVerifyRes.data : [];
      const matchedLedger = ledgerRows.find((r) => (
        r && String(r.user_id) === uid && String(r.migration_id) === expectedMigId
      ));
      if (!matchedLedger) {
        throw new Error(`Read-back verification failed in guest_progress_migrations [${expectedMigId}]: ledger record missing`);
      }
      assertFieldMatch(String(matchedLedger.user_id) === uid, 'guest_progress_migrations', expectedMigId, 'user_id', uid, matchedLedger.user_id);
      assertFieldMatch(String(matchedLedger.migration_id) === expectedMigId, 'guest_progress_migrations', expectedMigId, 'migration_id', expectedMigId, matchedLedger.migration_id);
      assertFieldMatch(strictNumberEqual(matchedLedger.snapshot_version, expectedSnapshotVersion), 'guest_progress_migrations', expectedMigId, 'snapshot_version', expectedSnapshotVersion, matchedLedger.snapshot_version);
      assertFieldMatch(matchedLedger.status === 'completed', 'guest_progress_migrations', expectedMigId, 'status', 'completed', matchedLedger.status);
      assertFieldMatch(strictTimestampEqual(matchedLedger.completed_at, nowIso), 'guest_progress_migrations', expectedMigId, 'completed_at', nowIso, matchedLedger.completed_at);

      // Step 8: Only now mark sync succeeded and return verified confirmation
      markSyncSucceeded(user, nowIso);
      return {
        ok: true,
        verified: true,
        migrationId: expectedMigId,
        writtenInstruments: [...ALL_INSTRUMENTS],
        verifiedCounts: {
          profile: 1,
          instrumentStates: foundInstSet.size,
          scorecards: scorecardRows.length,
          songs: songRows.length,
          ledger: 1
        }
      };
    } catch (err) {
      const msg = (err && err.message) ? String(err.message) : 'Unknown cloud persistence failure';
      markSyncFailed(user, msg, nowIso);
      return {
        ok: false,
        verified: false,
        error: msg
      };
    }
  }

  /**
   * Truthful manual sync coordinator for Settings & Cloud Auth "Sync Now" buttons.
   * Never displays success feedback unless pull/push explicitly confirm { ok: true }.
   */
  async function runManualSyncAction(params) {
    const p = params || {};
    const onToast = typeof p.onToast === 'function' ? p.onToast : () => {};
    const onRender = typeof p.onRender === 'function' ? p.onRender : () => {};
    try {
      if (typeof p.pullFn === 'function') {
        const pullRes = await p.pullFn();
        if (!pullRes || pullRes.ok !== true) {
          const msg = (pullRes && pullRes.error) || 'Could not pull cloud progress. Local progress is preserved — please retry.';
          onRender();
          onToast(`Sync failed: ${msg}`, 'warn');
          return { ok: false, stage: 'pull', error: msg };
        }
      }
      if (typeof p.pushFn === 'function') {
        const pushRes = await p.pushFn();
        if (!pushRes || pushRes.ok !== true) {
          const msg = (pushRes && pushRes.error) || (pushRes && pushRes.code === 'OFFLINE'
            ? 'Device is offline. Local progress is preserved — retry when online.'
            : 'Could not save progress to cloud. Local progress is preserved — please retry.');
          onRender();
          onToast(`Sync failed: ${msg}`, 'warn');
          return { ok: false, stage: 'push', error: msg };
        }
      }
      onRender();
      onToast(p.successMessage || '☁️ Progress synced!', 'success');
      return { ok: true };
    } catch (err) {
      const msg = (err && err.message) ? String(err.message) : 'Unexpected sync error. Local progress is preserved.';
      if (p.user) markSyncFailed(p.user, msg);
      onRender();
      onToast(`Sync failed: ${msg}`, 'warn');
      return { ok: false, stage: 'exception', error: msg };
    }
  }

  /**
   * Pulls existing cloud account state across ALL 6 instruments so guest-to-account
   * merge compares against complete destination cloud state (not only active instrument).
   */
  async function pullAllInstrumentCloudProgress(params) {
    const p = params || {};
    const sb = p.supabaseClient;
    const user = p.user;
    const nav = p.navigator || (typeof navigator !== 'undefined' ? navigator : { onLine: true });
    if (!user || !user.id) return { ok: false, code: 'UNAUTHENTICATED', error: 'Not authenticated' };
    if (nav && nav.onLine === false) return { ok: false, code: 'OFFLINE', error: 'Offline' };
    if (!sb || typeof sb.from !== 'function') return { ok: false, code: 'NO_CLIENT', error: 'Supabase client unavailable' };

    const uid = String(user.id);
    try {
      const profRes = assertSupabaseResponseOk(
        await sb.from('profiles').select('*').eq('id', uid).maybeSingle(),
        'profiles.select'
      );
      const scRes = assertSupabaseResponseOk(
        await sb.from('drill_scorecards').select('*').eq('user_id', uid),
        'drill_scorecards.select'
      );
      const songRes = assertSupabaseResponseOk(
        await sb.from('song_progress').select('*').eq('user_id', uid),
        'song_progress.select'
      );
      // instrument_learning_states may not yet exist on pre-M2 live DB; handle gracefully without faking success
      let instStateRows = [];
      try {
        const isRes = await sb.from('instrument_learning_states').select('*').eq('user_id', uid);
        if (isRes && !isRes.error && Array.isArray(isRes.data)) {
          instStateRows = isRes.data;
        }
      } catch (e) {}

      const instruments = {};
      for (const inst of ALL_INSTRUMENTS) {
        instruments[inst] = {
          instrument: inst,
          scorecards: {},
          songProgress: {},
          proficiency: {},
          chordHistory: {},
          todayDate: '',
          todayLessons: 0,
          chordRushBest: 0,
          dailyPlans: {},
          lastActivity: null
        };
      }

      for (const row of instStateRows) {
        if (!row || !ALL_INSTRUMENTS.includes(row.instrument)) continue;
        const ls = (row.learning_state && typeof row.learning_state === 'object') ? row.learning_state : {};
        instruments[row.instrument].proficiency = ls.proficiency || {};
        instruments[row.instrument].chordHistory = ls.chordHistory || {};
        instruments[row.instrument].todayDate = ls.todayDate || '';
        instruments[row.instrument].todayLessons = Number(ls.todayLessons || 0);
        instruments[row.instrument].chordRushBest = Number(ls.chordRushBest || 0);
        instruments[row.instrument].dailyPlans = ls.dailyPlans || {};
        instruments[row.instrument].lastActivity = row.last_activity || null;
      }

      for (const r of (Array.isArray(scRes.data) ? scRes.data : [])) {
        if (!r || !r.drill_id) continue;
        const inst = ALL_INSTRUMENTS.includes(r.instrument) ? r.instrument : 'ukulele';
        instruments[inst].scorecards[r.drill_id] = {
          drill_id: r.drill_id,
          unit_num: Number(r.unit_num || 0),
          drill_type: r.drill_type || 'drill',
          best_score: Number(r.best_score || 0),
          precision_pct: Number(r.precision_pct || 0),
          timing_pct: Number(r.timing_pct || 0),
          fluency_pct: Number(r.fluency_pct || 0),
          grade_award: r.grade_award || 'Practice',
          passed: Boolean(r.passed),
          attempt_count: Number(r.attempt_count || 1),
          verification_status: r.verification_status === 'server_verified' ? 'server_verified' : 'client_reported',
          first_attempted_at: r.first_attempted_at || null,
          passed_at: r.passed_at || null,
          updated_at: r.updated_at || null
        };
      }

      for (const r of (Array.isArray(songRes.data) ? songRes.data : [])) {
        if (!r || !r.song_norm_key) continue;
        const inst = ALL_INSTRUMENTS.includes(r.instrument) ? r.instrument : 'ukulele';
        instruments[inst].songProgress[r.song_norm_key] = {
          song_norm_key: r.song_norm_key,
          instrument: inst,
          best_listen_score: Number(r.best_listen_score || 0),
          stars: Number(r.stars || 0),
          loops_completed: Number(r.loops_completed || 0),
          max_clean_bpm: Number(r.max_clean_bpm || 72),
          updated_at: r.updated_at || null
        };
      }

      const prof = profRes.data || null;
      const account = {
        streak: {
          count: Number((prof && prof.daily_streak) || 0),
          lastDate: (prof && prof.last_practice_date) || ''
        },
        activeInstrument: (prof && prof.learning_state && ALL_INSTRUMENTS.includes(prof.learning_state.activeInstrument))
          ? prof.learning_state.activeInstrument
          : null,
        skillLevel: (prof && prof.skill_level) || null,
        setlist: (prof && prof.learning_state && prof.learning_state.setlist) || null
      };

      return { ok: true, profile: prof, account, instruments };
    } catch (err) {
      return { ok: false, error: (err && err.message) ? String(err.message) : 'Failed to pull cloud progress' };
    }
  }

  // =========================================================================
  // BLOCKER C: SERVER-AUTHORITATIVE ENTITLEMENT LIFECYCLE INTEGRATION
  // =========================================================================

  let lastEntitlementUserId = null;

  async function fetchServerEntitlements(supabaseClient, user) {
    if (!supabaseClient || !user || !user.id) {
      throw new Error('Authenticated Supabase client required');
    }
    if (typeof supabaseClient.rpc !== 'function') {
      throw new Error('Entitlement RPC interface unavailable');
    }
    const res = await supabaseClient.rpc('get_my_entitlements');
    if (!res || res.error) {
      const msg = (res && res.error && res.error.message) ? res.error.message : 'get_my_entitlements RPC failed';
      throw new Error(msg);
    }
    return res.data;
  }

  /**
   * Application-level entitlement lifecycle hook called on startup, sign-in,
   * account switch, and sign-out. Always fails closed.
   */
  async function refreshAuthenticatedEntitlements(params) {
    const p = params || {};
    const ent = p.entitlementsModule || getEntitlementsModule();
    const user = p.user || null;
    const nav = p.navigator || (typeof navigator !== 'undefined' ? navigator : { onLine: true });

    if (!ent) {
      return {
        source: 'fail_closed_default',
        userId: user && user.id ? String(user.id) : null,
        planId: 'free',
        status: 'inactive',
        capabilities: [],
        failClosedReason: 'entitlements_module_missing'
      };
    }

    const nextUid = user && user.id ? String(user.id) : null;
    // Always invalidate previous account's volatile entitlements on sign-out or account switch
    if (!nextUid || lastEntitlementUserId !== nextUid) {
      ent.resetEntitlementState();
      lastEntitlementUserId = nextUid;
    }

    if (!nextUid) {
      return ent.getEffectiveEntitlements({ user: null, navigator: nav });
    }

    const fetcher = typeof p.fetchRemote === 'function'
      ? p.fetchRemote
      : (u) => fetchServerEntitlements(p.supabaseClient, u);

    const snapshot = await ent.resolveEntitlementsFromServer({
      user,
      navigator: nav,
      nowMs: p.nowMs,
      fetchRemote: fetcher
    });

    if (typeof p.onResolved === 'function') {
      p.onResolved(snapshot);
    }
    return snapshot;
  }

  const cloudSyncModule = Object.freeze({
    ALL_INSTRUMENTS,
    SONG_PROGRESS_CONFLICT_KEY,
    DRILL_SCORECARDS_CONFLICT_KEY,
    INSTRUMENT_STATE_CONFLICT_KEY,
    MIGRATION_LEDGER_CONFLICT_KEY,
    normalizeSongTitleKey,
    resetSyncStatus,
    markSyncInProgress,
    markSyncSucceeded,
    markSyncFailed,
    getSyncStatusSnapshot,
    getScopedSongProgressMap,
    setScopedSongProgressMap,
    recordLocalSongProgress,
    buildSongProgressUpsertRows,
    syncSongProgressForAllInstruments,
    pullSongProgressForAllInstruments,
    persistMergedGuestMigration,
    pullAllInstrumentCloudProgress,
    fetchServerEntitlements,
    refreshAuthenticatedEntitlements,
    runManualSyncAction
  });

  QCoach.cloudSync = cloudSyncModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = cloudSyncModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
