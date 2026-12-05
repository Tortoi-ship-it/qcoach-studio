/**
 * QCoach Studio — Visual Fidelity V1 Presentation & Client-Storage Adapter
 * Task ID: QCOACH-VISUAL-FIDELITY-V1
 *
 * Pure presentation & client-side storage helpers that reuse QCoach's existing
 * storage identity boundary (QCoach.storage.getActiveAccountScopeId) and
 * song/progression data without modifying protected Stage, instrument, or sync contracts.
 *
 * Includes:
 * 1. Local six-instrument sketch illustration metadata & resolver.
 * 2. Supported chromatic string tuner instrument list (Guitar, Bass, Ukulele only).
 * 3. Account/guest-partitioned Songbook Favourites & Recent Play History (client-local only,
 *    bounded at 20 unique song IDs, newest-first, genuine learner-initiated play events only).
 * 4. Four-chord rolling-window / final-four progression window calculator.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  const MAX_RECENT_SONGS = 20;

  const INSTRUMENT_ILLUSTRATIONS = Object.freeze({
    ukulele: Object.freeze({
      id: 'ukulele',
      label: 'Ukulele',
      src: './assets/illustrations/ukulele.svg',
      heroArt: './assets/instruments/ukulele.png',
      alt: 'Concert Ukulele'
    }),
    guitar: Object.freeze({
      id: 'guitar',
      label: 'Guitar',
      src: './assets/illustrations/guitar.svg',
      heroArt: './assets/instruments/guitar.png',
      alt: 'Acoustic Guitar'
    }),
    piano: Object.freeze({
      id: 'piano',
      label: 'Piano',
      src: './assets/illustrations/piano.svg',
      heroArt: './assets/instruments/piano.png',
      alt: 'Upright Piano'
    }),
    bass: Object.freeze({
      id: 'bass',
      label: 'Bass',
      src: './assets/illustrations/bass.svg',
      heroArt: './assets/instruments/bass.png',
      alt: '4-String Bass Guitar'
    }),
    harmonica: Object.freeze({
      id: 'harmonica',
      label: 'Harmonica',
      src: './assets/illustrations/harmonica.svg',
      heroArt: './assets/instruments/harmonica.png',
      alt: '10-Hole Diatonic Harmonica'
    }),
    harmonium: Object.freeze({
      id: 'harmonium',
      label: 'Harmonium',
      src: './assets/illustrations/harmonium.svg',
      heroArt: './assets/instruments/harmonium.png',
      alt: 'Worship Harmonium'
    })
  });

  // Chromatic string tuner boundary: Guitar, Bass, Ukulele ONLY.
  const SUPPORTED_TUNER_INSTRUMENTS = Object.freeze(['guitar', 'bass', 'ukulele']);

  function getInstrumentIllustration(instrumentId) {
    const norm = typeof instrumentId === 'string' ? instrumentId.trim().toLowerCase() : 'ukulele';
    return INSTRUMENT_ILLUSTRATIONS[norm] || INSTRUMENT_ILLUSTRATIONS.ukulele;
  }

  function isSupportedTunerInstrument(instrumentId) {
    const norm = typeof instrumentId === 'string' ? instrumentId.trim().toLowerCase() : '';
    return SUPPORTED_TUNER_INSTRUMENTS.includes(norm);
  }

  function getStorageBackend(storageOverride) {
    if (storageOverride) return storageOverride;
    try {
      if (typeof localStorage !== 'undefined' && localStorage) return localStorage;
    } catch (_) {}
    return null;
  }

  function getScopeId(userOverride) {
    if (QCoach.storage && typeof QCoach.storage.getActiveAccountScopeId === 'function') {
      return QCoach.storage.getActiveAccountScopeId(userOverride);
    }
    const user = userOverride !== undefined
      ? userOverride
      : (typeof root.qcoachCloudUser !== 'undefined' ? root.qcoachCloudUser : null);
    return (user && user.id) ? String(user.id) : 'guest';
  }

  function getFavouritesStorageKey(userOverride) {
    const scopeId = getScopeId(userOverride);
    return scopeId === 'guest'
      ? 'qcoach_vf_songbook_guest_favourites_v1'
      : `qcoach_vf_songbook_acct_${scopeId}_favourites_v1`;
  }

  function getRecentStorageKey(userOverride) {
    const scopeId = getScopeId(userOverride);
    return scopeId === 'guest'
      ? 'qcoach_vf_songbook_guest_recent_v1'
      : `qcoach_vf_songbook_acct_${scopeId}_recent_v1`;
  }

  function getFavourites(opts) {
    const options = opts || {};
    const store = getStorageBackend(options.storage);
    if (!store || typeof store.getItem !== 'function') return [];
    try {
      const raw = store.getItem(getFavouritesStorageKey(options.user));
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      const seen = new Set();
      const out = [];
      for (const item of parsed) {
        const id = typeof item === 'string' ? item.trim() : '';
        if (id && !seen.has(id)) {
          seen.add(id);
          out.push(id);
        }
      }
      return out;
    } catch (_) {
      return [];
    }
  }

  function saveFavourites(ids, opts) {
    const options = opts || {};
    const store = getStorageBackend(options.storage);
    if (!store || typeof store.setItem !== 'function') return false;
    const seen = new Set();
    const clean = [];
    for (const item of (Array.isArray(ids) ? ids : [])) {
      const id = typeof item === 'string' ? item.trim() : '';
      if (id && !seen.has(id)) {
        seen.add(id);
        clean.push(id);
      }
    }
    try {
      store.setItem(getFavouritesStorageKey(options.user), JSON.stringify(clean));
      return true;
    } catch (_) {
      return false;
    }
  }

  function isFavourite(songId, opts) {
    const id = typeof songId === 'string' ? songId.trim() : '';
    if (!id) return false;
    return getFavourites(opts).includes(id);
  }

  function toggleFavourite(songId, opts) {
    const id = typeof songId === 'string' ? songId.trim() : '';
    if (!id) return { isFavourite: false, favourites: getFavourites(opts) };
    const current = getFavourites(opts);
    const idx = current.indexOf(id);
    let next;
    let nowFav;
    if (idx >= 0) {
      next = current.filter((x) => x !== id);
      nowFav = false;
    } else {
      next = [id, ...current];
      nowFav = true;
    }
    saveFavourites(next, opts);
    return { isFavourite: nowFav, favourites: next };
  }

  function getRecentSongs(opts) {
    const options = opts || {};
    const store = getStorageBackend(options.storage);
    if (!store || typeof store.getItem !== 'function') return [];
    try {
      const raw = store.getItem(getRecentStorageKey(options.user));
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      const seen = new Set();
      const out = [];
      for (const entry of parsed) {
        if (!entry || typeof entry !== 'object') continue;
        const id = typeof entry.id === 'string' ? entry.id.trim() : '';
        const playedAt = Number(entry.playedAt) || 0;
        if (id && !seen.has(id)) {
          seen.add(id);
          out.push({ id, playedAt });
        }
      }
      out.sort((a, b) => b.playedAt - a.playedAt);
      return out.slice(0, MAX_RECENT_SONGS);
    } catch (_) {
      return [];
    }
  }

  /**
   * Records a genuine learner-initiated song play/practice start event.
   * NEVER call from app startup, song hydration, preload, silent selectSongById(), or auto-resume.
   */
  function recordGenuineSongPlay(songId, opts) {
    const options = opts || {};
    const id = typeof songId === 'string' ? songId.trim() : '';
    if (!id) return getRecentSongs(options);
    const now = typeof options.now === 'number' ? options.now : Date.now();
    const existing = getRecentSongs(options).filter((entry) => entry.id !== id);
    const next = [{ id, playedAt: now }, ...existing].slice(0, MAX_RECENT_SONGS);
    const store = getStorageBackend(options.storage);
    if (store && typeof store.setItem === 'function') {
      try {
        store.setItem(getRecentStorageKey(options.user), JSON.stringify(next));
      } catch (_) {}
    }
    return next;
  }

  /**
   * Resolves stored favourite or recent IDs against the live song library,
   * safely skipping stale/unavailable IDs without duplicating song metadata in storage.
   */
  function resolveSongsByIds(idsOrEntries, songLibrary) {
    if (!Array.isArray(idsOrEntries) || !Array.isArray(songLibrary)) return [];
    const byId = new Map();
    for (const s of songLibrary) {
      if (s && s.id) byId.set(String(s.id), s);
    }
    const resolved = [];
    for (const item of idsOrEntries) {
      const id = typeof item === 'string' ? item : (item && item.id ? String(item.id) : '');
      const song = byId.get(id);
      if (song) {
        resolved.push(song);
      }
    }
    return resolved;
  }

  /**
   * Builds the ordered chord-event list from a section's real bars.
   * Preserves consecutive repeated chords; skips empty/rest-only bars.
   */
  function buildChordProgressionEvents(bars, getChordForBar) {
    if (!Array.isArray(bars) || bars.length === 0) return [];
    const events = [];
    for (let idx = 0; idx < bars.length; idx++) {
      const bar = bars[idx];
      if (!bar) continue;
      let rawChord = '';
      if (typeof getChordForBar === 'function') {
        rawChord = getChordForBar(bar, idx) || '';
      } else {
        rawChord = bar.chordBeginner || bar.chordIntermediate || bar.chordExpert || bar.chord || '';
      }
      const chord = String(rawChord).trim();
      if (!chord || chord === '-' || chord.toUpperCase() === 'N.C.' || chord.toUpperCase() === 'REST') {
        continue;
      }
      events.push({
        eventIndex: events.length,
        barIndex: idx,
        chord
      });
    }
    return events;
  }

  /**
   * Computes the exact four-chord progression window for song practice:
   * - Let N = events.length, i = zero-based active event index.
   * - If N === 0: empty window.
   * - If N < 4: show only available N events (no filler), activeSlot = i.
   * - If i <= N - 4: show [i, i+1, i+2, i+3], activeSlot = 0 (leading slot 1).
   * - If i > N - 4: pin to [N-4, N-3, N-2, N-1], activeSlot = i - (N - 4) (slots 1..4).
   */
  function computeFourChordWindow(events, activeEventIndex) {
    if (!Array.isArray(events) || events.length === 0) {
      return {
        items: [],
        activeSlot: -1,
        activeEventIndex: -1,
        windowStart: 0,
        total: 0,
        isPinnedFinalFour: false
      };
    }
    const N = events.length;
    const rawIdx = typeof activeEventIndex === 'number' && Number.isFinite(activeEventIndex)
      ? Math.floor(activeEventIndex)
      : 0;
    const i = Math.max(0, Math.min(N - 1, rawIdx));

    if (N < 4) {
      return {
        items: events.slice(0, N),
        activeSlot: i,
        activeEventIndex: i,
        windowStart: 0,
        total: N,
        isPinnedFinalFour: false
      };
    }

    if (i <= N - 4) {
      return {
        items: events.slice(i, i + 4),
        activeSlot: 0,
        activeEventIndex: i,
        windowStart: i,
        total: N,
        isPinnedFinalFour: false
      };
    }

    const start = N - 4;
    return {
      items: events.slice(start, N),
      activeSlot: i - start,
      activeEventIndex: i,
      windowStart: start,
      total: N,
      isPinnedFinalFour: true
    };
  }

  /**
   * Deterministic colour-blocked thumbnail palette for Songbook rows (no fake album art).
   */
  const SONGBOOK_THUMB_PALETTES = Object.freeze([
    { bg: '#9C5B33', fg: '#F7C96B', band: '#6B3A1E' },
    { bg: '#305B72', fg: '#F7C96B', band: '#1E3C4C' },
    { bg: '#6E4735', fg: '#F7C96B', band: '#4B2E21' },
    { bg: '#7E5438', fg: '#FAD37A', band: '#543522' },
    { bg: '#4A5D4E', fg: '#F7C96B', band: '#2F3E32' }
  ]);

  function getDeterministicThumbPalette(songId) {
    const str = String(songId || '');
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = ((hash << 5) - hash + str.charCodeAt(i)) | 0;
    }
    return SONGBOOK_THUMB_PALETTES[Math.abs(hash) % SONGBOOK_THUMB_PALETTES.length];
  }

  const visualFidelityModule = Object.freeze({
    MAX_RECENT_SONGS,
    INSTRUMENT_ILLUSTRATIONS,
    SUPPORTED_TUNER_INSTRUMENTS,
    getInstrumentIllustration,
    isSupportedTunerInstrument,
    getFavouritesStorageKey,
    getRecentStorageKey,
    getFavourites,
    isFavourite,
    toggleFavourite,
    getRecentSongs,
    recordGenuineSongPlay,
    resolveSongsByIds,
    buildChordProgressionEvents,
    computeFourChordWindow,
    getDeterministicThumbPalette
  });

  QCoach.visualFidelity = visualFidelityModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = visualFidelityModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
