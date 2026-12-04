/**
 * QCoach Studio — Shared UI Components & Centralized Appearance Foundation (M1.2 / M5.5.1 R1)
 *
 * Common UI primitives shared across all six instruments plus the centralized M5.5.1 R1
 * appearance and theme subsystem (QCoach.appearance):
 * - Canonical preference enum ('system' | 'light' | 'dark' | 'bright')
 * - Resolved runtime theme enum ('light' | 'dark' | 'bright')
 * - First-run default ('system') and live OS prefers-color-scheme tracking
 * - One-time legacy migration from 'qcoach_theme_pref' ('auto'|'light'|'dark'|'gray')
 * - Explicit startup hydration state machine ('guest' | 'provisional_cached' | 'confirmed_account'):
 *   preserves cached account visual hint without guest flash and without treating cache as auth authority
 * - Strict guest vs. signed-in account preference isolation
 * - Signed-in cross-device sync via Supabase Auth user_metadata
 *   (user_metadata.qcoach_preferences.appearance.themePreference)
 * - Monotonic identityEpoch + separate monotonic intentGeneration + serialized per-UID
 *   latest-value coalescing write queue guaranteeing remote and local latest-selection-wins
 * - Offline/error resilience with UID-scoped cache and safe retry (never replaying obsolete intent)
 *
 * Security & Scope Invariants:
 * - Never uses app_metadata or treats theme preference as an entitlement/security control.
 * - Never writes appearance preferences into profiles.learning_state.
 * - Never logs access tokens, refresh tokens, full user_metadata, or personal data.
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

  /* =========================================================================
     M5.5.1 R1 Centralized Appearance & Theme Subsystem (QCoach.appearance)
     ========================================================================= */
  const PREFERENCES = Object.freeze(['system', 'light', 'dark', 'bright']);
  const RESOLVED_THEMES = Object.freeze(['light', 'dark', 'bright']);
  const DEFAULT_PREFERENCE = 'system';

  const GUEST_STORAGE_KEY = 'qcoach_theme_pref_v2';
  const LEGACY_STORAGE_KEY = 'qcoach_theme_pref';
  const CACHED_CLOUD_USER_KEY = 'qcoach_cached_cloud_user_v1';
  const ACCOUNT_CACHE_PREFIX = 'qcoach_theme_pref_v2:user:';
  const ACCOUNT_PENDING_PREFIX = 'qcoach_theme_sync_pending_v2:user:';
  const METADATA_ROOT_KEY = 'qcoach_preferences';

  const LEGACY_MIGRATION_MAP = Object.freeze({
    auto: 'system',
    light: 'light',
    dark: 'dark',
    gray: 'dark'
  });

  // Stage Visual Reconstruction V1: User-facing labels mapped onto preserved persisted keys:
  // dark -> Dark, light -> Medium (warm cocoa), bright -> Light (warm ivory), system -> System (Dark/Light only).
  const PREFERENCE_LABELS = Object.freeze({
    system: 'System',
    light: 'Medium',
    dark: 'Dark',
    bright: 'Light'
  });

  const THEME_LABELS = Object.freeze({
    light: 'Medium',
    dark: 'Dark',
    bright: 'Light'
  });

  function isPlainObject(val) {
    return !!val && typeof val === 'object' && !Array.isArray(val);
  }

  function cloneJsonSafe(val) {
    if (!isPlainObject(val)) return {};
    try {
      return JSON.parse(JSON.stringify(val));
    } catch (e) {
      return Object.assign({}, val);
    }
  }

  function normalizeThemePreference(value) {
    if (typeof value !== 'string') return null;
    const cleaned = value.trim().toLowerCase();
    return PREFERENCES.includes(cleaned) ? cleaned : null;
  }

  function migrateLegacyThemeValue(legacyValue) {
    if (typeof legacyValue !== 'string') return DEFAULT_PREFERENCE;
    const cleaned = legacyValue.trim().toLowerCase();
    if (Object.prototype.hasOwnProperty.call(LEGACY_MIGRATION_MAP, cleaned)) {
      return LEGACY_MIGRATION_MAP[cleaned];
    }
    return DEFAULT_PREFERENCE;
  }

  function detectSystemTheme(opts) {
    const options = opts || {};
    // System resolves strictly to Dark ('dark') or Light ('bright'), never Medium ('light').
    if (typeof options.systemPrefersDark === 'boolean') {
      return options.systemPrefersDark ? 'dark' : 'bright';
    }
    const mm = options.matchMedia || (typeof root.matchMedia === 'function' ? root.matchMedia.bind(root) : null);
    if (typeof mm === 'function') {
      try {
        const darkQuery = mm('(prefers-color-scheme: dark)');
        if (darkQuery && typeof darkQuery.matches === 'boolean') {
          return darkQuery.matches ? 'dark' : 'bright';
        }
      } catch (e) {}
      try {
        const lightQuery = mm('(prefers-color-scheme: light)');
        if (lightQuery && typeof lightQuery.matches === 'boolean') {
          return lightQuery.matches ? 'bright' : 'dark';
        }
      } catch (e) {}
    }
    return 'bright';
  }

  function resolveTheme(preference, opts) {
    const canonical = normalizeThemePreference(preference) || DEFAULT_PREFERENCE;
    if (canonical === 'system') {
      return detectSystemTheme(opts);
    }
    return canonical;
  }

  function formatPreferenceReadout(preference, resolvedTheme) {
    const canonical = normalizeThemePreference(preference) || DEFAULT_PREFERENCE;
    const resolved = RESOLVED_THEMES.includes(resolvedTheme) ? resolvedTheme : resolveTheme(canonical);
    if (canonical === 'system') {
      return `System \u2014 ${THEME_LABELS[resolved]}`;
    }
    return PREFERENCE_LABELS[canonical];
  }

  function normalizeUserId(userOrId) {
    if (!userOrId) return null;
    if (typeof userOrId === 'string') {
      const s = userOrId.trim();
      return s || null;
    }
    if (typeof userOrId === 'object' && userOrId.id) {
      const s = String(userOrId.id).trim();
      return s || null;
    }
    return null;
  }

  function getAccountCacheKey(uid) {
    const cleanUid = normalizeUserId(uid);
    if (!cleanUid) return null;
    return `${ACCOUNT_CACHE_PREFIX}${cleanUid}`;
  }

  function getAccountPendingKey(uid) {
    const cleanUid = normalizeUserId(uid);
    if (!cleanUid) return null;
    return `${ACCOUNT_PENDING_PREFIX}${cleanUid}`;
  }

  function getDefaultStorage(storageOverride) {
    if (storageOverride) return storageOverride;
    try {
      return typeof root.localStorage !== 'undefined' ? root.localStorage : null;
    } catch (e) {
      return null;
    }
  }

  function safeGetItem(store, key) {
    if (!store || !key) return null;
    try {
      return store.getItem(key);
    } catch (e) {
      return null;
    }
  }

  function safeSetItem(store, key, value) {
    if (!store || !key) return false;
    try {
      store.setItem(key, value);
      return true;
    } catch (e) {
      return false;
    }
  }

  function safeRemoveItem(store, key) {
    if (!store || !key) return false;
    try {
      store.removeItem(key);
      return true;
    } catch (e) {
      return false;
    }
  }

  /**
   * Reads the cached cloud user UID hint stored in localStorage.
   * Strictly a visual startup hint — NEVER authentication authority.
   */
  function readCachedUserIdHint(storageOverride) {
    const store = getDefaultStorage(storageOverride);
    const raw = safeGetItem(store, CACHED_CLOUD_USER_KEY);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      return normalizeUserId(parsed);
    } catch (e) {
      return null;
    }
  }

  /**
   * Reads guest preference from v2 key, or performs one-time migration from legacy key.
   * Writes canonical v2 key after migration so legacy key is only consulted once.
   */
  function readGuestThemePreference(storageOverride) {
    const store = getDefaultStorage(storageOverride);
    const v2Raw = safeGetItem(store, GUEST_STORAGE_KEY);
    if (v2Raw !== null && v2Raw !== undefined && v2Raw !== '') {
      const normalized = normalizeThemePreference(v2Raw);
      if (normalized) {
        return { preference: normalized, source: 'guest_v2', migratedFrom: null };
      }
      return { preference: DEFAULT_PREFERENCE, source: 'invalid_fallback', migratedFrom: null };
    }

    const legacyRaw = safeGetItem(store, LEGACY_STORAGE_KEY);
    if (legacyRaw !== null && legacyRaw !== undefined && legacyRaw !== '') {
      const migrated = migrateLegacyThemeValue(legacyRaw);
      safeSetItem(store, GUEST_STORAGE_KEY, migrated);
      return { preference: migrated, source: 'legacy_migrated', migratedFrom: String(legacyRaw) };
    }

    return { preference: DEFAULT_PREFERENCE, source: 'default', migratedFrom: null };
  }

  function writeGuestThemePreference(preference, storageOverride) {
    const canonical = normalizeThemePreference(preference) || DEFAULT_PREFERENCE;
    const store = getDefaultStorage(storageOverride);
    safeSetItem(store, GUEST_STORAGE_KEY, canonical);
    return canonical;
  }

  function readAccountCachedPreference(uid, storageOverride) {
    const key = getAccountCacheKey(uid);
    if (!key) return null;
    const store = getDefaultStorage(storageOverride);
    const raw = safeGetItem(store, key);
    return normalizeThemePreference(raw);
  }

  function writeAccountCachedPreference(uid, preference, storageOverride) {
    const key = getAccountCacheKey(uid);
    if (!key) return null;
    const canonical = normalizeThemePreference(preference) || DEFAULT_PREFERENCE;
    const store = getDefaultStorage(storageOverride);
    safeSetItem(store, key, canonical);
    return canonical;
  }

  function readAccountPendingSync(uid, storageOverride) {
    const key = getAccountPendingKey(uid);
    if (!key) return null;
    const store = getDefaultStorage(storageOverride);
    const raw = safeGetItem(store, key);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      const pref = normalizeThemePreference(parsed && parsed.preference);
      if (!pref) return null;
      return {
        preference: pref,
        updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
        generation: typeof parsed.generation === 'number' ? parsed.generation : null
      };
    } catch (e) {
      return null;
    }
  }

  function writeAccountPendingSync(uid, preference, storageOverride, updatedAt, generation) {
    const key = getAccountPendingKey(uid);
    if (!key) return false;
    const canonical = normalizeThemePreference(preference) || DEFAULT_PREFERENCE;
    const store = getDefaultStorage(storageOverride);
    const record = {
      preference: canonical,
      updatedAt: updatedAt || new Date().toISOString()
    };
    if (typeof generation === 'number') record.generation = generation;
    return safeSetItem(store, key, JSON.stringify(record));
  }

  function clearAccountPendingSync(uid, storageOverride) {
    const key = getAccountPendingKey(uid);
    if (!key) return false;
    const store = getDefaultStorage(storageOverride);
    return safeRemoveItem(store, key);
  }

  /**
   * Extracts canonical theme preference from a Supabase user object's user_metadata.
   * Strictly ignores app_metadata.
   */
  function extractThemePreferenceFromUser(user) {
    if (!user || typeof user !== 'object') return null;
    const meta = user.user_metadata;
    if (!isPlainObject(meta)) return null;
    const qPrefs = meta[METADATA_ROOT_KEY];
    if (!isPlainObject(qPrefs)) return null;
    const appearance = qPrefs.appearance;
    if (!isPlainObject(appearance)) return null;
    return normalizeThemePreference(appearance.themePreference);
  }

  /**
   * Pure merge of themePreference into existing user_metadata without dropping
   * any unrelated top-level or nested keys.
   */
  function buildMergedUserMetadata(existingUserMetadata, preference, updatedAtIso) {
    const canonical = normalizeThemePreference(preference) || DEFAULT_PREFERENCE;
    const merged = cloneJsonSafe(existingUserMetadata);
    const existingQPrefs = isPlainObject(merged[METADATA_ROOT_KEY])
      ? cloneJsonSafe(merged[METADATA_ROOT_KEY])
      : {};
    const existingAppearance = isPlainObject(existingQPrefs.appearance)
      ? cloneJsonSafe(existingQPrefs.appearance)
      : {};

    existingAppearance.themePreference = canonical;
    existingAppearance.updatedAt = updatedAtIso || new Date().toISOString();
    existingQPrefs.appearance = existingAppearance;
    merged[METADATA_ROOT_KEY] = existingQPrefs;
    return merged;
  }

  function applyThemeToDocument(preference, resolvedTheme, docOverride) {
    const doc = docOverride || (typeof root.document !== 'undefined' ? root.document : null);
    if (!doc || !doc.documentElement) return;
    const htmlEl = doc.documentElement;
    if (typeof htmlEl.setAttribute === 'function') {
      htmlEl.setAttribute('data-theme', resolvedTheme);
      htmlEl.setAttribute('data-theme-pref', preference);
    }
    if (htmlEl.classList && typeof htmlEl.classList.toggle === 'function') {
      htmlEl.classList.toggle('dark', resolvedTheme === 'dark');
    }
  }

  /**
   * Creates an isolated Appearance controller instance.
   *
   * Ordering & Isolation Invariants (R1-01 & R1-02):
   * 1. `identityEpoch` increments on every identity transition (sign-in, switch, logout).
   * 2. `intentGeneration` increments on every preference intent (`setPreference` or identity reset).
   * 3. Remote writes are strictly serialized per UID and coalesced to the latest queued intent:
   *    at most one `getUser()`/`updateUser()` cycle is in flight per UID at any time, ensuring
   *    an older write can NEVER commit after a newer write and can NEVER clear a newer pending marker.
   * 4. Startup uses an explicit state machine:
   *    - 'guest': no cached session hint; guest preference active.
   *    - 'provisional_cached': cached UID hint present; UID-scoped cached theme preserved
   *      provisionally without guest flash and without claiming 'synced' or auth authority.
   *    - 'confirmed_account': confirmed Supabase user active; remote > same-UID cache > system.
   */
  function createAppearanceController(initOpts) {
    const defaults = initOpts || {};
    let storage = getDefaultStorage(defaults.storage);
    let doc = defaults.document || (typeof root.document !== 'undefined' ? root.document : null);
    let matchMediaFn = defaults.matchMedia || (typeof root.matchMedia === 'function' ? root.matchMedia.bind(root) : null);
    let nav = defaults.navigator || (typeof root.navigator !== 'undefined' ? root.navigator : { onLine: true });
    let supabaseClient = defaults.supabaseClient || null;

    let identityStatus = 'guest'; // 'guest' | 'provisional_cached' | 'confirmed_account'
    let activeUserId = null;      // confirmed authenticated UID only
    let provisionalUserId = null; // cached visual hint UID only (never auth authority)
    let activeUserSnapshot = null;
    let activePreference = DEFAULT_PREFERENCE;
    let resolvedTheme = resolveTheme(DEFAULT_PREFERENCE, { matchMedia: matchMediaFn });
    let identityEpoch = 0;
    let intentGeneration = 0;
    let initialized = false;
    let mediaQueryList = null;
    let mediaListener = null;
    let onlineListener = null;
    const listeners = new Set();

    // Per-UID serialized write queue: Map<uid, { running: boolean, nextItem: object|null }>
    const uidQueues = new Map();

    let syncState = {
      status: 'local', // 'local' | 'provisional' | 'idle' | 'syncing' | 'synced' | 'pending' | 'error'
      message: 'Saved on this device',
      pendingPreference: null,
      lastSyncedAt: null
    };

    function getStateSnapshot() {
      return Object.freeze({
        preference: activePreference,
        resolvedTheme,
        readout: formatPreferenceReadout(activePreference, resolvedTheme),
        identityStatus,
        isSignedIn: identityStatus === 'confirmed_account' && !!activeUserId,
        userId: activeUserId,
        provisionalUserId,
        identityEpoch,
        intentGeneration,
        sync: Object.freeze(Object.assign({}, syncState))
      });
    }

    function notifyListeners() {
      const snapshot = getStateSnapshot();
      listeners.forEach((fn) => {
        try { fn(snapshot); } catch (e) {}
      });
    }

    function setSyncState(next) {
      syncState = Object.assign({}, syncState, next);
      notifyListeners();
    }

    function applyCurrentToDom() {
      resolvedTheme = resolveTheme(activePreference, { matchMedia: matchMediaFn });
      applyThemeToDocument(activePreference, resolvedTheme, doc);
      notifyListeners();
      return getStateSnapshot();
    }

    function subscribe(listener) {
      if (typeof listener !== 'function') return () => {};
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    }

    function setRuntimeEnvironment(env) {
      if (!env) return;
      if (env.storage !== undefined) storage = getDefaultStorage(env.storage);
      if (env.document !== undefined) doc = env.document;
      if (env.matchMedia !== undefined) matchMediaFn = env.matchMedia;
      if (env.navigator !== undefined) nav = env.navigator;
      if (env.supabaseClient !== undefined) supabaseClient = env.supabaseClient;
    }

    function isIntentCurrent(uid, capturedEpoch, capturedGen) {
      return (
        identityStatus === 'confirmed_account' &&
        activeUserId === uid &&
        identityEpoch === capturedEpoch &&
        intentGeneration === capturedGen
      );
    }

    function invalidateQueuedIntentsForAllUids() {
      uidQueues.forEach((q) => {
        if (q.nextItem) {
          const staleItem = q.nextItem;
          q.nextItem = null;
          staleItem.resolve({ ok: false, stale: true, superseded: true, status: 'stale' });
        }
      });
    }

    function handleSystemColorSchemeChange() {
      if (activePreference !== 'system') return;
      const nextResolved = resolveTheme('system', { matchMedia: matchMediaFn });
      if (nextResolved !== resolvedTheme) {
        resolvedTheme = nextResolved;
        applyThemeToDocument(activePreference, resolvedTheme, doc);
        notifyListeners();
      }
    }

    function attachSystemListeners() {
      if (typeof matchMediaFn === 'function' && !mediaListener) {
        try {
          mediaQueryList = matchMediaFn('(prefers-color-scheme: dark)');
          mediaListener = () => handleSystemColorSchemeChange();
          if (mediaQueryList && typeof mediaQueryList.addEventListener === 'function') {
            mediaQueryList.addEventListener('change', mediaListener);
          } else if (mediaQueryList && typeof mediaQueryList.addListener === 'function') {
            mediaQueryList.addListener(mediaListener);
          }
        } catch (e) {}
      }
      if (typeof root.addEventListener === 'function' && !onlineListener && defaults.attachWindowOnline !== false) {
        onlineListener = () => {
          if (identityStatus === 'confirmed_account' && activeUserId && syncState.pendingPreference) {
            retryPendingSync().catch(() => {});
          }
        };
        try {
          root.addEventListener('online', onlineListener);
        } catch (e) {}
      }
    }

    function dispose() {
      if (mediaQueryList && mediaListener) {
        try {
          if (typeof mediaQueryList.removeEventListener === 'function') {
            mediaQueryList.removeEventListener('change', mediaListener);
          } else if (typeof mediaQueryList.removeListener === 'function') {
            mediaQueryList.removeListener(mediaListener);
          }
        } catch (e) {}
      }
      if (typeof root.removeEventListener === 'function' && onlineListener) {
        try { root.removeEventListener('online', onlineListener); } catch (e) {}
      }
      invalidateQueuedIntentsForAllUids();
      mediaQueryList = null;
      mediaListener = null;
      onlineListener = null;
      listeners.clear();
    }

    /**
     * Explicit startup initialization (R1-02):
     * - If a cached cloud user hint exists (in opts.cachedUserHint or localStorage),
     *   preserve its UID-scoped cached theme provisionally ('provisional_cached') so
     *   guest preference NEVER flashes over a known cached account theme.
     * - Never treat the cached UID hint as authentication authority or 'synced'.
     * - If no cached user hint exists, resolve guest preference ('guest').
     */
    function init(opts) {
      if (opts) setRuntimeEnvironment(opts);
      const hintedUid = (opts && opts.cachedUserHint !== undefined)
        ? normalizeUserId(opts.cachedUserHint)
        : readCachedUserIdHint(storage);

      activeUserId = null;
      activeUserSnapshot = null;

      if (hintedUid) {
        identityStatus = 'provisional_cached';
        provisionalUserId = hintedUid;
        const cachedPref = readAccountCachedPreference(hintedUid, storage);
        const pendingRec = readAccountPendingSync(hintedUid, storage);
        activePreference = cachedPref || DEFAULT_PREFERENCE;
        syncState = {
          status: pendingRec ? 'pending' : 'provisional',
          message: pendingRec
            ? 'Saved on this device \u2014 cloud sync pending'
            : 'Using saved account preference (offline / verifying session)',
          pendingPreference: pendingRec ? pendingRec.preference : null,
          lastSyncedAt: null
        };
      } else {
        identityStatus = 'guest';
        provisionalUserId = null;
        const guestRead = readGuestThemePreference(storage);
        activePreference = guestRead.preference;
        syncState = {
          status: 'local',
          message: 'Saved on this device',
          pendingPreference: null,
          lastSyncedAt: null
        };
      }

      initialized = true;
      attachSystemListeners();
      return applyCurrentToDom();
    }

    /**
     * Executes one serialized remote write attempt for a single queued item.
     * Re-checks identityEpoch, activeUserId, and intentGeneration after every await.
     */
    async function executeSerializedWriteItem(item) {
      const { uid, preference, generation, epoch, updatedAt, client, runtimeNav } = item;

      // Freshness check before starting
      if (!isIntentCurrent(uid, epoch, generation)) {
        return { ok: false, stale: true, superseded: true, status: 'stale' };
      }

      if (runtimeNav && runtimeNav.onLine === false) {
        if (isIntentCurrent(uid, epoch, generation)) {
          writeAccountPendingSync(uid, preference, storage, updatedAt, generation);
          setSyncState({
            status: 'pending',
            message: 'Saved on this device \u2014 cloud sync pending (offline)',
            pendingPreference: preference
          });
        }
        return { ok: false, offline: true, status: 'pending' };
      }

      if (!client || !client.auth || typeof client.auth.updateUser !== 'function') {
        if (isIntentCurrent(uid, epoch, generation)) {
          writeAccountPendingSync(uid, preference, storage, updatedAt, generation);
          setSyncState({
            status: 'pending',
            message: 'Saved on this device \u2014 cloud sync unavailable',
            pendingPreference: preference
          });
        }
        return { ok: false, unavailable: true, status: 'pending' };
      }

      setSyncState({
        status: 'syncing',
        message: 'Syncing appearance\u2026',
        pendingPreference: preference
      });

      try {
        // 1. Verify authenticated UID & read latest user_metadata before write
        let currentUser = activeUserSnapshot;
        if (typeof client.auth.getUser === 'function') {
          const userRes = await client.auth.getUser();
          // Freshness check after getUser()
          if (!isIntentCurrent(uid, epoch, generation)) {
            return { ok: false, stale: true, superseded: true, status: 'stale' };
          }
          if (userRes && userRes.error) {
            throw userRes.error;
          }
          const fetchedUser = userRes && userRes.data && userRes.data.user;
          if (!fetchedUser || normalizeUserId(fetchedUser.id) !== uid) {
            return { ok: false, stale: true, identityMismatch: true, status: 'stale' };
          }
          currentUser = fetchedUser;
        } else if (!currentUser || normalizeUserId(currentUser.id) !== uid) {
          return { ok: false, stale: true, identityMismatch: true, status: 'stale' };
        }

        // Freshness check immediately before dispatching updateUser()
        if (!isIntentCurrent(uid, epoch, generation)) {
          return { ok: false, stale: true, superseded: true, status: 'stale' };
        }

        const existingMeta = (currentUser && isPlainObject(currentUser.user_metadata))
          ? currentUser.user_metadata
          : {};
        const mergedMetadata = buildMergedUserMetadata(existingMeta, preference, updatedAt);

        const updateRes = await client.auth.updateUser({ data: mergedMetadata });

        // Freshness check after updateUser() — critical R1-01 guard:
        // If a newer intent arrived while updateUser() was in flight, this completion is stale:
        // it MUST NOT update activeUserSnapshot, MUST NOT clear pending storage, and MUST NOT set 'synced'.
        if (!isIntentCurrent(uid, epoch, generation)) {
          return { ok: false, stale: true, superseded: true, status: 'stale' };
        }

        if (updateRes && updateRes.error) {
          throw updateRes.error;
        }
        const updatedUser = updateRes && updateRes.data && updateRes.data.user;
        if (updatedUser && normalizeUserId(updatedUser.id) && normalizeUserId(updatedUser.id) !== uid) {
          return { ok: false, stale: true, identityMismatch: true, status: 'stale' };
        }

        // Re-check immediately before committing snapshot, clearing pending marker, and publishing synced
        if (!isIntentCurrent(uid, epoch, generation)) {
          return { ok: false, stale: true, superseded: true, status: 'stale' };
        }

        if (updatedUser) {
          activeUserSnapshot = updatedUser;
        } else if (activeUserSnapshot) {
          activeUserSnapshot = Object.assign({}, activeUserSnapshot, { user_metadata: mergedMetadata });
        }

        clearAccountPendingSync(uid, storage);
        setSyncState({
          status: 'synced',
          message: 'Synced to your account',
          pendingPreference: null,
          lastSyncedAt: updatedAt
        });
        return { ok: true, status: 'synced', preference, generation };
      } catch (err) {
        if (!isIntentCurrent(uid, epoch, generation)) {
          return { ok: false, stale: true, superseded: true, status: 'stale' };
        }
        writeAccountPendingSync(uid, preference, storage, updatedAt, generation);
        setSyncState({
          status: 'error',
          message: 'Saved on this device \u2014 cloud sync failed',
          pendingPreference: preference
        });
        return { ok: false, status: 'error', error: (err && err.message) ? String(err.message) : 'Sync failed' };
      }
    }

    /**
     * Drains the serialized per-UID write queue.
     * Guarantees at most 1 active remote write per UID and coalesces intermediate intents
     * so remote storage always converges to the latest selection.
     */
    async function drainUidQueue(uid) {
      const q = uidQueues.get(uid);
      if (!q || q.running) return;
      q.running = true;
      try {
        while (q.nextItem) {
          const item = q.nextItem;
          q.nextItem = null;
          let result;
          try {
            result = await executeSerializedWriteItem(item);
          } catch (e) {
            result = { ok: false, status: 'error', error: e && e.message ? String(e.message) : 'Sync failed' };
          }
          item.resolve(result);
        }
      } finally {
        q.running = false;
        if (!q.nextItem) {
          uidQueues.delete(uid);
        } else {
          drainUidQueue(uid);
        }
      }
    }

    function enqueueAccountWrite(uid, preference, generation, epoch, opts) {
      const options = opts || {};
      const client = options.supabaseClient || supabaseClient;
      const runtimeNav = options.navigator || nav;
      const updatedAt = options.updatedAt || new Date().toISOString();

      let q = uidQueues.get(uid);
      if (!q) {
        q = { running: false, nextItem: null };
        uidQueues.set(uid, q);
      }

      // Coalesce: any previously queued (not yet dispatched) older intent is superseded immediately
      if (q.nextItem) {
        const superseded = q.nextItem;
        q.nextItem = null;
        superseded.resolve({ ok: false, stale: true, superseded: true, status: 'stale' });
      }

      return new Promise((resolve) => {
        q.nextItem = {
          uid,
          preference,
          generation,
          epoch,
          updatedAt,
          client,
          runtimeNav,
          resolve
        };
        drainUidQueue(uid);
      });
    }

    /**
     * Updates the user's appearance preference immediately without page reload.
     * - Guest: persists to qcoach_theme_pref_v2 only.
     * - Provisional cached account (offline/verifying): persists to hinted UID cache + pending,
     *   never writes remotely until auth confirms that UID.
     * - Confirmed signed-in account: allocates monotonic intentGeneration, persists UID cache +
     *   pending record, and dispatches through the serialized per-UID coalescing write queue.
     */
    async function setPreference(rawPref, opts) {
      const options = opts || {};
      const canonical = normalizeThemePreference(rawPref) || DEFAULT_PREFERENCE;
      intentGeneration += 1;
      const capturedGen = intentGeneration;
      activePreference = canonical;

      if (identityStatus === 'guest') {
        writeGuestThemePreference(canonical, storage);
        syncState = {
          status: 'local',
          message: 'Saved on this device',
          pendingPreference: null,
          lastSyncedAt: null
        };
        applyCurrentToDom();
        return { ok: true, mode: 'guest', preference: canonical, resolvedTheme, status: 'local', generation: capturedGen };
      }

      if (identityStatus === 'provisional_cached' && provisionalUserId) {
        const pUid = provisionalUserId;
        writeAccountCachedPreference(pUid, canonical, storage);
        writeAccountPendingSync(pUid, canonical, storage, options.updatedAt, capturedGen);
        syncState = {
          status: 'pending',
          message: 'Saved on this device \u2014 cloud sync pending (verifying session)',
          pendingPreference: canonical,
          lastSyncedAt: null
        };
        applyCurrentToDom();
        return { ok: false, mode: 'provisional_cached', preference: canonical, resolvedTheme, status: 'pending', generation: capturedGen };
      }

      const uid = activeUserId;
      const capturedEpoch = identityEpoch;
      writeAccountCachedPreference(uid, canonical, storage);
      writeAccountPendingSync(uid, canonical, storage, options.updatedAt, capturedGen);
      applyCurrentToDom();

      const syncResult = await enqueueAccountWrite(uid, canonical, capturedGen, capturedEpoch, options);
      return Object.assign({
        mode: 'account',
        preference: canonical,
        resolvedTheme,
        generation: capturedGen
      }, syncResult);
    }

    /**
     * Handles confirmed sign-in, account switch, and logout cleanly with zero cross-identity leakage.
     * Immediately increments identityEpoch & intentGeneration and supersedes queued intents
     * for any previous identity.
     */
    async function handleAuthIdentityChange(user, opts) {
      const options = opts || {};
      if (options.supabaseClient !== undefined) supabaseClient = options.supabaseClient;
      if (options.navigator !== undefined) nav = options.navigator;

      identityEpoch += 1;
      intentGeneration += 1;
      const capturedEpoch = identityEpoch;
      const capturedHydrationGen = intentGeneration;
      invalidateQueuedIntentsForAllUids();

      const uid = normalizeUserId(user);

      // Confirmed Logout / Guest state
      if (!uid) {
        identityStatus = 'guest';
        activeUserId = null;
        provisionalUserId = null;
        activeUserSnapshot = null;
        const guestRead = readGuestThemePreference(storage);
        activePreference = guestRead.preference;
        syncState = {
          status: 'local',
          message: 'Saved on this device',
          pendingPreference: null,
          lastSyncedAt: null
        };
        applyCurrentToDom();
        return { ok: true, mode: 'guest', preference: activePreference, resolvedTheme };
      }

      // Confirmed Signed-in state: NEVER read guest storage key
      identityStatus = 'confirmed_account';
      activeUserId = uid;
      provisionalUserId = null;
      activeUserSnapshot = user;

      const remoteFromSession = extractThemePreferenceFromUser(user);
      const cachedForUid = readAccountCachedPreference(uid, storage);
      const pendingForUid = readAccountPendingSync(uid, storage);

      // Immediate synchronous resolution (R1.1 precedence for confirmed UID):
      // 1. Valid pending local preference for this same confirmed UID (authoritative latest local intent)
      // 2. Otherwise valid remote preference from confirmed account user_metadata
      // 3. Otherwise valid same-UID local cache
      // 4. Otherwise System default
      if (pendingForUid && pendingForUid.preference) {
        activePreference = pendingForUid.preference;
        writeAccountCachedPreference(uid, pendingForUid.preference, storage);
        syncState = {
          status: 'pending',
          message: 'Saved on this device \u2014 cloud sync pending',
          pendingPreference: pendingForUid.preference,
          lastSyncedAt: null
        };
      } else if (remoteFromSession) {
        activePreference = remoteFromSession;
        writeAccountCachedPreference(uid, remoteFromSession, storage);
        syncState = {
          status: 'synced',
          message: 'Synced to your account',
          pendingPreference: null,
          lastSyncedAt: null
        };
      } else if (cachedForUid) {
        activePreference = cachedForUid;
        syncState = {
          status: 'idle',
          message: 'Using saved account preference',
          pendingPreference: null,
          lastSyncedAt: null
        };
      } else {
        activePreference = DEFAULT_PREFERENCE;
        syncState = {
          status: 'idle',
          message: 'Synced to your account (System default)',
          pendingPreference: null,
          lastSyncedAt: null
        };
      }
      applyCurrentToDom();

      // Reconcile pending preference against confirmed remote metadata
      const client = options.supabaseClient || supabaseClient;
      const runtimeNav = options.navigator || nav;
      const isOnline = !runtimeNav || runtimeNav.onLine !== false;
      const shouldFetch = options.fetchFreshUser !== false &&
        client && client.auth && typeof client.auth.getUser === 'function' &&
        isOnline;

      if (shouldFetch) {
        try {
          const freshRes = await client.auth.getUser();
          // Reject stale hydration if identity changed OR user made a newer explicit selection
          if (!isIntentCurrent(uid, capturedEpoch, capturedHydrationGen)) {
            return { ok: false, stale: true, mode: 'account' };
          }
          if (freshRes && !freshRes.error && freshRes.data && freshRes.data.user) {
            const freshUser = freshRes.data.user;
            if (normalizeUserId(freshUser.id) !== uid) {
              return { ok: false, stale: true, identityMismatch: true, mode: 'account' };
            }
            activeUserSnapshot = freshUser;
            const freshRemote = extractThemePreferenceFromUser(freshUser);
            const currentPending = readAccountPendingSync(uid, storage);

            if (currentPending && currentPending.preference) {
              // R1.1 Invariant: pending local preference for confirmed UID takes precedence over stale remote
              const pendingPref = currentPending.preference;
              if (freshRemote === pendingPref) {
                // Explicit same-UID equality verified: clear only matching pending record & report synced
                if (!isIntentCurrent(uid, capturedEpoch, capturedHydrationGen)) {
                  return { ok: false, stale: true, mode: 'account' };
                }
                const verifyPending = readAccountPendingSync(uid, storage);
                if (verifyPending && verifyPending.preference === pendingPref &&
                    verifyPending.generation === currentPending.generation) {
                  clearAccountPendingSync(uid, storage);
                }
                activePreference = pendingPref;
                writeAccountCachedPreference(uid, pendingPref, storage);
                syncState = {
                  status: 'synced',
                  message: 'Synced to your account',
                  pendingPreference: null,
                  lastSyncedAt: new Date().toISOString()
                };
                applyCurrentToDom();
              } else {
                // Remote differs (stale) or is absent: preserve pendingPref & pending marker, enqueue via serialized queue
                if (!isIntentCurrent(uid, capturedEpoch, capturedHydrationGen)) {
                  return { ok: false, stale: true, mode: 'account' };
                }
                activePreference = pendingPref;
                writeAccountCachedPreference(uid, pendingPref, storage);
                await enqueueAccountWrite(uid, pendingPref, capturedHydrationGen, capturedEpoch, options);
              }
            } else if (freshRemote) {
              activePreference = freshRemote;
              writeAccountCachedPreference(uid, freshRemote, storage);
              syncState = {
                status: 'synced',
                message: 'Synced to your account',
                pendingPreference: null,
                lastSyncedAt: null
              };
              applyCurrentToDom();
            }
          }
        } catch (e) {
          if (!isIntentCurrent(uid, capturedEpoch, capturedHydrationGen)) {
            return { ok: false, stale: true, mode: 'account' };
          }
          // Network/hydration error: preserve already-applied pending local preference & pending marker
        }
      } else if (pendingForUid && pendingForUid.preference && options.fetchFreshUser === false && isOnline) {
        const pendingPref = pendingForUid.preference;
        if (remoteFromSession === pendingPref) {
          if (isIntentCurrent(uid, capturedEpoch, capturedHydrationGen)) {
            clearAccountPendingSync(uid, storage);
            syncState = {
              status: 'synced',
              message: 'Synced to your account',
              pendingPreference: null,
              lastSyncedAt: new Date().toISOString()
            };
            applyCurrentToDom();
          }
        } else if (client && client.auth && typeof client.auth.updateUser === 'function') {
          await enqueueAccountWrite(uid, pendingPref, capturedHydrationGen, capturedEpoch, options);
        }
      }

      return { ok: true, mode: 'account', userId: uid, preference: activePreference, resolvedTheme };
    }

    /**
     * Safely retries only the latest unsynced preference for the currently confirmed UID.
     * Never replays an obsolete intent.
     */
    async function retryPendingSync(opts) {
      if (identityStatus !== 'confirmed_account' || !activeUserId) {
        return { ok: false, status: identityStatus === 'provisional_cached' ? 'pending' : 'local' };
      }
      const uid = activeUserId;
      const pending = readAccountPendingSync(uid, storage);
      if (!pending && !syncState.pendingPreference) {
        return { ok: true, status: 'synced', noop: true, preference: activePreference };
      }
      // Always sync the latest active preference (never an older stale value)
      const prefToSync = activePreference;
      intentGeneration += 1;
      const retryGen = intentGeneration;
      writeAccountPendingSync(uid, prefToSync, storage, opts && opts.updatedAt, retryGen);
      return enqueueAccountWrite(uid, prefToSync, retryGen, identityEpoch, opts);
    }

    return Object.freeze({
      init,
      dispose,
      setRuntimeEnvironment,
      setPreference,
      handleAuthIdentityChange,
      retryPendingSync,
      handleSystemColorSchemeChange,
      getState: getStateSnapshot,
      subscribe,
      isInitialized: () => initialized
    });
  }

  const defaultController = createAppearanceController();

  const appearanceModule = Object.freeze({
    PREFERENCES,
    RESOLVED_THEMES,
    DEFAULT_PREFERENCE,
    GUEST_STORAGE_KEY,
    LEGACY_STORAGE_KEY,
    CACHED_CLOUD_USER_KEY,
    ACCOUNT_CACHE_PREFIX,
    ACCOUNT_PENDING_PREFIX,
    METADATA_ROOT_KEY,
    LEGACY_MIGRATION_MAP,
    PREFERENCE_LABELS,
    THEME_LABELS,
    normalizeThemePreference,
    migrateLegacyThemeValue,
    detectSystemTheme,
    resolveTheme,
    formatPreferenceReadout,
    readCachedUserIdHint,
    getAccountCacheKey,
    getAccountPendingKey,
    readGuestThemePreference,
    writeGuestThemePreference,
    readAccountCachedPreference,
    writeAccountCachedPreference,
    readAccountPendingSync,
    writeAccountPendingSync,
    clearAccountPendingSync,
    extractThemePreferenceFromUser,
    buildMergedUserMetadata,
    applyThemeToDocument,
    createAppearanceController,
    // Singleton facade for app shell
    init: defaultController.init,
    dispose: defaultController.dispose,
    setRuntimeEnvironment: defaultController.setRuntimeEnvironment,
    setPreference: defaultController.setPreference,
    handleAuthIdentityChange: defaultController.handleAuthIdentityChange,
    retryPendingSync: defaultController.retryPendingSync,
    handleSystemColorSchemeChange: defaultController.handleSystemColorSchemeChange,
    getState: defaultController.getState,
    subscribe: defaultController.subscribe,
    isInitialized: defaultController.isInitialized
  });

  QCoach.appearance = appearanceModule;

  const uiComponentsModule = Object.freeze({
    escapeHtml,
    syncInstrumentButtons,
    appearance: appearanceModule
  });

  QCoach.ui = uiComponentsModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = uiComponentsModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
