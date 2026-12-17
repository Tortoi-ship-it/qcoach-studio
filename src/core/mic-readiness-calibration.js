/**
 * QCoach Studio — FW-01 CAL-01 Two-Note Microphone Input-Readiness Calibration
 *
 * Bounded audio-input readiness check integrated into QCoach Studio.
 * - Verifies that the active browser microphone path can capture and identify
 *   two authoritative reference notes (one lower, one higher) for the active instrument.
 * - Reuses existing QCoach pitch detection (`assessment-audio.js`) and existing
 *   confidence/note-identification semantics (`assessment-contracts.js`).
 * - Introduces ZERO new pitch thresholds, ZERO DSP changes, ZERO assessment score
 *   or competency mutations, ZERO cloud sync, and ZERO raw audio persistence.
 * - Adapts the accepted FW-01 R1.6 local IndexedDB profile lifecycle, best-effort
 *   browser deviceId + basic capture signature matching, SHA-256 integrity checks,
 *   30-day refresh policy, and safe deferred `devicechange` handling.
 * - Scope disclaimer: This is an audio-input readiness check only — NOT laboratory-grade
 *   microphone sensitivity, SPL, SNR, or frequency-response calibration.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  function getMod(name, relPath) {
    if (QCoach[name]) return QCoach[name];
    if (typeof require === 'function') {
      try { return require(relPath); } catch (_) { return null; }
    }
    return null;
  }

  // =========================================================================
  // 1. CONSTANTS & GOVERNANCE BOUNDARIES
  // =========================================================================

  const CAL01_METHOD_ID = 'qcoach_cal01_two_note_input_readiness';
  const CAL01_METHOD_VERSION = '1.0.0';
  const CAL01_RESULT_VERSION = '1.0.0';
  const PROFILE_SCHEMA_VERSION = '1.0.0';
  const PROFILE_DB_NAME = 'qcoach_fw01_mic_calibration_profiles';
  const PROFILE_DB_VERSION = 1;
  const PROFILE_STORE_NAME = 'profiles';

  const PROFILE_REFRESH_INTERVAL_DAYS = 30;
  const PROFILE_REFRESH_INTERVAL_MS = PROFILE_REFRESH_INTERVAL_DAYS * 24 * 60 * 60 * 1000;
  const MAX_VALIDATION_HISTORY_ENTRIES = 50;
  const MAX_PROFILE_PAYLOAD_BYTES = 65536;
  const MAX_RETRIES_PER_NOTE = 1;
  const MIN_CAPTURE_WINDOWS = 12;
  const MIN_MATCHING_WINDOWS = 6;

  const UNKNOWN_SETTING = 'unknown';
  const DEFAULT_CAPTURE_SIGNATURE_KEYS = Object.freeze([
    'sampleRate',
    'channelCount',
    'autoGainControl',
    'noiseSuppression',
    'echoCancellation',
    'audio_context_sample_rate'
  ]);

  const PROFILE_STATUSES = Object.freeze([
    'VALID',
    'REVALIDATION_REQUIRED',
    'INVALID',
    'RECALIBRATION_REQUIRED'
  ]);

  const MATCH_OUTCOMES = Object.freeze({
    EXACT_MATCH_REUSE: 'EXACT_MATCH_REUSE',
    REVALIDATION_REQUIRED: 'REVALIDATION_REQUIRED',
    NO_MATCH_NEW_DEVICE: 'NO_MATCH_NEW_DEVICE',
    IDENTITY_UNAVAILABLE: 'IDENTITY_UNAVAILABLE',
    PROFILE_INVALID: 'PROFILE_INVALID',
    NO_PROFILE: 'NO_PROFILE'
  });

  const LIFECYCLE_STATES = Object.freeze({
    NO_PROFILE: 'NO_PROFILE',
    CHECKING: 'CHECKING',
    PROFILE_VALID: 'PROFILE_VALID',
    EXACT_MATCH_REUSE: 'EXACT_MATCH_REUSE',
    NO_MATCH_NEW_DEVICE: 'NO_MATCH_NEW_DEVICE',
    RECALIBRATION_REQUIRED: 'RECALIBRATION_REQUIRED',
    PROFILE_INVALID: 'PROFILE_INVALID',
    USER_DELETED: 'USER_DELETED',
    MICROPHONE_UNAVAILABLE: 'MICROPHONE_UNAVAILABLE',
    STORAGE_UNAVAILABLE: 'STORAGE_UNAVAILABLE'
  });

  const UI_COPY = Object.freeze({
    INTRO: "Let's check that QCoach can hear your instrument. Play two notes when prompted.",
    PLAY_INSTRUCTION: 'Play this note and let it ring for 2–3 seconds.',
    RETRY_TIP: 'Play one note clearly, let it ring, and move slightly closer to the microphone.',
    SUCCESS: 'Microphone ready. QCoach will remember this device.',
    FAILURE: "QCoach couldn't hear that note clearly right now. Room noise or distance can affect detection—your microphone isn't necessarily broken. You can retry later or continue practicing without the microphone.",
    MIC_UNAVAILABLE: 'Microphone is unavailable. You can still use lessons, the tuning simulator, and non-microphone self-check practice.',
    HARMONICA_DISABLED: 'Two-note microphone readiness check is temporarily disabled for Harmonica pending octave-map alignment (FW-02). Your lessons and non-microphone practice continue normally.',
    READINESS_DISCLAIMER: 'Confirms QCoach can hear your microphone input path. Normal per-activity pitch checks still apply.'
  });

  const FORBIDDEN_KEYS = new Set([
    '__proto__',
    'constructor',
    'prototype',
    'raw_audio',
    'rawAudio',
    'pcm_samples',
    'pcmSamples',
    'wav_bytes',
    'wavBytes',
    'audio_buffer',
    'audioBuffer',
    'audio_samples',
    'audioSamples',
    'recording_blob',
    'recordingBlob'
  ]);

  const ISO_UTC_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?Z$/;
  const SHA256_HEX_RE = /^[a-f0-9]{64}$/;
  const PITCH_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];

  function midiToCanonicalNoteName(midi) {
    if (!Number.isFinite(midi)) return null;
    const rounded = Math.round(midi);
    const octave = Math.floor(rounded / 12) - 1;
    const pc = ((rounded % 12) + 12) % 12;
    return `${PITCH_NAMES[pc]}${octave}`;
  }

  function isValidIsoUtc(value) {
    if (typeof value !== 'string' || !ISO_UTC_RE.test(value)) return false;
    return !Number.isNaN(Date.parse(value));
  }

  function isPlainObject(val) {
    if (val === null || typeof val !== 'object' || Array.isArray(val)) return false;
    const proto = Object.getPrototypeOf(val);
    return proto === Object.prototype || proto === null;
  }

  function scanForForbiddenContent(value, path, depth) {
    const curPath = path || '<root>';
    const curDepth = depth || 0;
    const errors = [];
    if (curDepth > 20) {
      errors.push(`Object nesting exceeds maximum depth at ${curPath}`);
      return errors;
    }
    if (value === null || value === undefined) return errors;
    if (typeof value === 'number') {
      if (!Number.isFinite(value)) errors.push(`Non-finite number at ${curPath}`);
      return errors;
    }
    if (typeof value === 'boolean' || typeof value === 'string') return errors;
    if (typeof value === 'function' || typeof value === 'symbol' || typeof value === 'bigint') {
      errors.push(`Unsupported value type (${typeof value}) at ${curPath}`);
      return errors;
    }
    if (ArrayBuffer.isView(value) || value instanceof ArrayBuffer) {
      errors.push(`Binary/raw audio buffer is forbidden in readiness profile at ${curPath}`);
      return errors;
    }
    if (typeof Blob !== 'undefined' && value instanceof Blob) {
      errors.push(`Blob/raw audio is forbidden in readiness profile at ${curPath}`);
      return errors;
    }
    if (Array.isArray(value)) {
      for (let i = 0; i < value.length; i += 1) {
        errors.push(...scanForForbiddenContent(value[i], `${curPath}[${i}]`, curDepth + 1));
      }
      return errors;
    }
    if (!isPlainObject(value)) {
      errors.push(`Non-plain object is forbidden at ${curPath}`);
      return errors;
    }
    const keys = Object.keys(value);
    for (let i = 0; i < keys.length; i += 1) {
      const k = keys[i];
      if (FORBIDDEN_KEYS.has(k)) {
        errors.push(`Forbidden key '${k}' detected at ${curPath}`);
        continue;
      }
      errors.push(...scanForForbiddenContent(value[k], `${curPath}.${k}`, curDepth + 1));
    }
    return errors;
  }

  function canonicalStringify(value) {
    if (value === null || typeof value !== 'object') {
      if (typeof value === 'number' && !Number.isFinite(value)) {
        throw new Error('Cannot canonicalize non-finite number');
      }
      return JSON.stringify(value);
    }
    if (Array.isArray(value)) {
      return `[${value.map((item) => canonicalStringify(item)).join(',')}]`;
    }
    const keys = Object.keys(value).sort();
    const entries = [];
    for (let i = 0; i < keys.length; i += 1) {
      const k = keys[i];
      if (value[k] !== undefined) {
        entries.push(`${JSON.stringify(k)}:${canonicalStringify(value[k])}`);
      }
    }
    return `{${entries.join(',')}}`;
  }

  function resolveCrypto(cryptoImpl) {
    if (cryptoImpl) return cryptoImpl;
    if (typeof globalThis !== 'undefined' && globalThis.crypto) return globalThis.crypto;
    if (typeof require === 'function') {
      try {
        const nodeCrypto = require('crypto');
        if (nodeCrypto && nodeCrypto.webcrypto) return nodeCrypto.webcrypto;
      } catch (_) {}
    }
    return null;
  }

  async function computeSha256Hex(text, cryptoImpl) {
    const c = resolveCrypto(cryptoImpl);
    if (!c || !c.subtle || typeof c.subtle.digest !== 'function') {
      const err = new Error('Web Crypto API (crypto.subtle.digest) is unavailable.');
      err.code = 'CRYPTO_UNAVAILABLE';
      throw err;
    }
    const data = new TextEncoder().encode(String(text));
    const digest = await c.subtle.digest('SHA-256', data);
    const bytes = new Uint8Array(digest);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  function generateProfileId(cryptoImpl) {
    const c = resolveCrypto(cryptoImpl);
    if (!c) {
      const err = new Error('Web Crypto API is unavailable for profile ID generation.');
      err.code = 'CRYPTO_UNAVAILABLE';
      throw err;
    }
    if (typeof c.randomUUID === 'function') {
      return `calprof_${c.randomUUID()}`;
    }
    if (typeof c.getRandomValues === 'function') {
      const buf = new Uint8Array(16);
      c.getRandomValues(buf);
      const hex = Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('');
      return `calprof_${hex}`;
    }
    const err = new Error('Web Crypto API has neither randomUUID nor getRandomValues.');
    err.code = 'CRYPTO_UNAVAILABLE';
    throw err;
  }

  // =========================================================================
  // 2. BEST-EFFORT MICROPHONE IDENTITY & BASIC CAPTURE SIGNATURE (R1.6)
  // =========================================================================

  function normalizeOpaqueId(val) {
    if (typeof val !== 'string') return null;
    const trimmed = val.trim();
    if (!trimmed || trimmed === 'default' || trimmed === 'communications') return null;
    return trimmed;
  }

  function normalizeBooleanOrUnknown(val) {
    return typeof val === 'boolean' ? val : UNKNOWN_SETTING;
  }

  function normalizePositiveNumberOrUnknown(val) {
    return typeof val === 'number' && Number.isFinite(val) && val > 0 ? val : UNKNOWN_SETTING;
  }

  function collectBrowserCaptureIdentity(opts) {
    const o = opts || {};
    const mediaDeviceInfo = o.mediaDeviceInfo || null;
    const mediaStreamTrack = o.mediaStreamTrack || null;
    const audioContext = o.audioContext || null;

    const settings = (mediaStreamTrack && typeof mediaStreamTrack.getSettings === 'function')
      ? (mediaStreamTrack.getSettings() || {})
      : {};

    const rawDeviceId = settings.deviceId !== undefined ? settings.deviceId : (mediaDeviceInfo && mediaDeviceInfo.deviceId);
    const rawGroupId = settings.groupId !== undefined ? settings.groupId : (mediaDeviceInfo && mediaDeviceInfo.groupId);

    const browserDeviceId = normalizeOpaqueId(rawDeviceId);
    const browserGroupId = normalizeOpaqueId(rawGroupId);

    const trackSettings = {
      sampleRate: normalizePositiveNumberOrUnknown(settings.sampleRate),
      channelCount: normalizePositiveNumberOrUnknown(settings.channelCount),
      autoGainControl: normalizeBooleanOrUnknown(settings.autoGainControl),
      noiseSuppression: normalizeBooleanOrUnknown(settings.noiseSuppression),
      echoCancellation: normalizeBooleanOrUnknown(settings.echoCancellation)
    };

    const audioContextSampleRate = normalizePositiveNumberOrUnknown(audioContext && audioContext.sampleRate);

    const diagnosticLabel =
      (typeof (mediaStreamTrack && mediaStreamTrack.label) === 'string' && mediaStreamTrack.label.trim()) ||
      (typeof (mediaDeviceInfo && mediaDeviceInfo.label) === 'string' && mediaDeviceInfo.label.trim()) ||
      UNKNOWN_SETTING;

    return {
      identity_source: 'browser_media_devices_api',
      identity_scope_note: 'Opaque origin-scoped browser identifiers only; not hardware serial numbers.',
      browser_device_id: browserDeviceId,
      browser_group_id: browserGroupId,
      is_virtual_default_route: rawDeviceId === 'default' || rawDeviceId === 'communications',
      track_settings: trackSettings,
      audio_context_sample_rate: audioContextSampleRate,
      diagnostic_context: {
        device_label_diagnostic: diagnosticLabel
      }
    };
  }

  async function buildCaptureSignature(captureIdentity, relevantKeys, cryptoImpl) {
    const keys = Array.from(new Set(Array.isArray(relevantKeys) && relevantKeys.length ? relevantKeys : DEFAULT_CAPTURE_SIGNATURE_KEYS)).sort();
    const settings = {};
    const ts = (captureIdentity && captureIdentity.track_settings) || {};

    for (let i = 0; i < keys.length; i += 1) {
      const key = keys[i];
      if (key === 'audio_context_sample_rate') {
        settings[key] = (captureIdentity && captureIdentity.audio_context_sample_rate !== undefined)
          ? captureIdentity.audio_context_sample_rate
          : UNKNOWN_SETTING;
      } else if (Object.prototype.hasOwnProperty.call(ts, key)) {
        settings[key] = ts[key];
      } else {
        settings[key] = UNKNOWN_SETTING;
      }
    }

    const signatureSha256 = await computeSha256Hex(canonicalStringify({ relevant_keys: keys, settings }), cryptoImpl);
    return {
      relevant_keys: keys,
      settings,
      signature_sha256: signatureSha256
    };
  }

  // =========================================================================
  // 3. PROFILE ENVELOPE, SHA-256 INTEGRITY & INDEXEDDB STORE (R1.6)
  // =========================================================================

  function stripIntegrityField(envelope) {
    const clone = {};
    const keys = Object.keys(envelope);
    for (let i = 0; i < keys.length; i += 1) {
      if (keys[i] !== 'profile_integrity_sha256') clone[keys[i]] = envelope[keys[i]];
    }
    return clone;
  }

  async function computeProfileIntegrityDigest(envelope, cryptoImpl) {
    return computeSha256Hex(canonicalStringify(stripIntegrityField(envelope)), cryptoImpl);
  }

  async function createReadinessProfileEnvelope(params) {
    const p = params || {};
    const nowUtc = p.nowUtc || new Date().toISOString();
    const cryptoImpl = p.cryptoImpl;

    if (!isPlainObject(p.calibrationPayload) || Object.keys(p.calibrationPayload).length === 0) {
      throw new Error('calibrationPayload must be a non-empty plain JSON object');
    }
    if (!isPlainObject(p.captureIdentity)) {
      throw new Error('captureIdentity must be a plain object');
    }
    if (!isPlainObject(p.captureSignature)) {
      throw new Error('captureSignature must be a plain object');
    }
    if (!isValidIsoUtc(nowUtc)) {
      throw new Error('nowUtc must be a valid ISO-8601 UTC timestamp');
    }

    const forbiddenErrors = [
      ...scanForForbiddenContent(p.calibrationPayload, 'calibration_payload'),
      ...scanForForbiddenContent(p.captureIdentity, 'capture_identity'),
      ...scanForForbiddenContent(p.captureSignature, 'capture_signature')
    ];
    if (forbiddenErrors.length > 0) {
      throw new Error(`Profile content policy violation: ${forbiddenErrors.join('; ')}`);
    }

    const canonicalPayload = canonicalStringify(p.calibrationPayload);
    const payloadBytes = new TextEncoder().encode(canonicalPayload).byteLength;
    if (payloadBytes > MAX_PROFILE_PAYLOAD_BYTES) {
      throw new Error(`calibration_payload exceeds MAX_PROFILE_PAYLOAD_BYTES (${MAX_PROFILE_PAYLOAD_BYTES})`);
    }

    const payloadSha = await computeSha256Hex(canonicalPayload, cryptoImpl);
    const profileId = generateProfileId(cryptoImpl);

    const envelope = {
      profile_id: profileId,
      profile_schema_version: PROFILE_SCHEMA_VERSION,
      profile_status: 'VALID',
      created_at_utc: nowUtc,
      updated_at_utc: nowUtc,
      last_validated_at_utc: nowUtc,
      calibration_method_id: CAL01_METHOD_ID,
      calibration_method_version: CAL01_METHOD_VERSION,
      calibration_result_version: CAL01_RESULT_VERSION,
      calibration_evidence_label: 'APPROVED_CALIBRATION_METHOD',
      is_synthetic_fixture: false,
      supersedes_profile_id: p.supersedesProfileId ? String(p.supersedesProfileId).trim() : null,
      calibration_payload: JSON.parse(canonicalPayload),
      calibration_payload_sha256: payloadSha,
      capture_identity: JSON.parse(canonicalStringify(p.captureIdentity)),
      capture_signature: JSON.parse(canonicalStringify(p.captureSignature)),
      validation_history: [
        {
          timestamp_utc: nowUtc,
          validation_type: 'PROFILE_CREATED',
          result: 'VALID',
          reason_code: 'CAL01_TWO_NOTE_READINESS_PASSED',
          software_version: String(p.softwareVersion || '7.5.5')
        }
      ],
      profile_integrity_sha256: ''
    };

    envelope.profile_integrity_sha256 = await computeProfileIntegrityDigest(envelope, cryptoImpl);
    return envelope;
  }

  async function validateReadinessProfileEnvelope(record, opts) {
    const o = opts || {};
    const errors = [];
    if (!isPlainObject(record)) {
      return { valid: false, errorCode: 'CORRUPT_RECORD', errors: ['Profile record must be a plain JSON object'] };
    }
    const forbidden = scanForForbiddenContent(record, '<profile>');
    if (forbidden.length > 0) {
      return { valid: false, errorCode: 'FORBIDDEN_CONTENT', errors: forbidden };
    }
    if (record.profile_schema_version !== PROFILE_SCHEMA_VERSION) {
      return {
        valid: false,
        errorCode: 'UNSUPPORTED_SCHEMA_VERSION',
        errors: [`Unsupported profile_schema_version '${String(record.profile_schema_version)}'`]
      };
    }
    if (typeof record.profile_id !== 'string' || !record.profile_id.startsWith('calprof_') || record.profile_id.length < 16) {
      errors.push('Invalid profile_id');
    }
    if (!PROFILE_STATUSES.includes(record.profile_status)) {
      errors.push(`Unknown profile_status '${record.profile_status}'`);
    }
    ['created_at_utc', 'updated_at_utc', 'last_validated_at_utc'].forEach((f) => {
      if (!isValidIsoUtc(record[f])) errors.push(`Malformed ISO-8601 UTC timestamp in ${f}`);
    });
    ['calibration_method_id', 'calibration_method_version', 'calibration_result_version'].forEach((f) => {
      if (typeof record[f] !== 'string' || !record[f].trim()) errors.push(`Missing or invalid ${f}`);
    });
    if (!isPlainObject(record.calibration_payload) || Object.keys(record.calibration_payload).length === 0) {
      errors.push('calibration_payload must be a non-empty object');
    }
    if (!isPlainObject(record.capture_identity) || typeof record.capture_identity.identity_source !== 'string') {
      errors.push('capture_identity.identity_source is required');
    }
    if (!isPlainObject(record.capture_signature) || !isPlainObject(record.capture_signature.settings)) {
      errors.push('capture_signature.settings must be an object');
    }
    if (!Array.isArray(record.validation_history) || record.validation_history.length === 0 || record.validation_history.length > MAX_VALIDATION_HISTORY_ENTRIES) {
      errors.push('validation_history must be a non-empty bounded array');
    }
    if (typeof record.calibration_payload_sha256 !== 'string' || !SHA256_HEX_RE.test(record.calibration_payload_sha256)) {
      errors.push('Missing or malformed calibration_payload_sha256');
    }
    if (typeof record.profile_integrity_sha256 !== 'string' || !SHA256_HEX_RE.test(record.profile_integrity_sha256)) {
      errors.push('Missing or malformed profile_integrity_sha256');
    }

    if (errors.length > 0) {
      return { valid: false, errorCode: 'SCHEMA_VALIDATION_FAILED', errors };
    }

    const canonicalPayload = canonicalStringify(record.calibration_payload);
    if (new TextEncoder().encode(canonicalPayload).byteLength > MAX_PROFILE_PAYLOAD_BYTES) {
      return { valid: false, errorCode: 'PAYLOAD_TOO_LARGE', errors: ['calibration_payload exceeds size bound'] };
    }

    const expectedPayloadSha = await computeSha256Hex(canonicalPayload, o.cryptoImpl);
    if (expectedPayloadSha !== record.calibration_payload_sha256) {
      return { valid: false, errorCode: 'INTEGRITY_MISMATCH', errors: ['calibration_payload_sha256 mismatch'] };
    }

    const expectedProfileSha = await computeProfileIntegrityDigest(record, o.cryptoImpl);
    if (expectedProfileSha !== record.profile_integrity_sha256) {
      return { valid: false, errorCode: 'INTEGRITY_MISMATCH', errors: ['profile_integrity_sha256 mismatch'] };
    }

    return { valid: true, errorCode: null, errors: [] };
  }

  function classifyStorageError(err) {
    const name = (err && err.name) || '';
    const msg = String((err && err.message) || err || 'Unknown IndexedDB error');
    if (name === 'QuotaExceededError' || /quota/i.test(msg)) {
      return { errorCode: 'QUOTA_EXCEEDED', message: `Local profile storage quota exceeded: ${msg}` };
    }
    if (name === 'AbortError' || /abort/i.test(msg)) {
      return { errorCode: 'TRANSACTION_ABORTED', message: `Local profile storage transaction aborted: ${msg}` };
    }
    if (name === 'SecurityError' || /blocked|denied|permission/i.test(msg)) {
      return { errorCode: 'STORAGE_BLOCKED', message: `Local profile storage is blocked by browser privacy settings: ${msg}` };
    }
    return { errorCode: 'STORAGE_UNAVAILABLE', message: `Local profile storage unavailable: ${msg}` };
  }

  function openProfileDatabase(indexedDBImpl) {
    return new Promise((resolve, reject) => {
      if (!indexedDBImpl || typeof indexedDBImpl.open !== 'function') {
        const err = new Error('IndexedDB API is not available in this browser context.');
        err.name = 'StorageUnavailableError';
        reject(err);
        return;
      }
      let req;
      try {
        req = indexedDBImpl.open(PROFILE_DB_NAME, PROFILE_DB_VERSION);
      } catch (err) {
        reject(err);
        return;
      }
      req.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(PROFILE_STORE_NAME)) {
          const store = db.createObjectStore(PROFILE_STORE_NAME, { keyPath: 'profile_id' });
          if (typeof store.createIndex === 'function') {
            store.createIndex('by_updated_at', 'updated_at_utc', { unique: false });
          }
        }
      };
      req.onblocked = () => {
        const err = new Error('IndexedDB open request was blocked by another tab or browser restriction.');
        err.name = 'SecurityError';
        reject(err);
      };
      req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB profile store.'));
      req.onsuccess = () => resolve(req.result);
    });
  }

  function runTx(db, mode, operation) {
    return new Promise((resolve, reject) => {
      let tx;
      try {
        tx = db.transaction(PROFILE_STORE_NAME, mode);
      } catch (err) {
        reject(err);
        return;
      }
      let opResult;
      let settled = false;
      tx.oncomplete = () => {
        if (!settled) { settled = true; resolve(opResult); }
      };
      tx.onabort = () => {
        if (!settled) {
          settled = true;
          const err = tx.error || new Error('IndexedDB transaction aborted');
          if (!err.name) err.name = 'AbortError';
          reject(err);
        }
      };
      tx.onerror = () => {
        if (!settled) {
          settled = true;
          reject(tx.error || new Error('IndexedDB transaction error'));
        }
      };
      try {
        const store = tx.objectStore(PROFILE_STORE_NAME);
        const req = operation(store);
        if (req && typeof req === 'object') {
          req.onsuccess = () => { opResult = req.result; };
          req.onerror = () => {
            if (!settled) {
              settled = true;
              reject(req.error || new Error('IndexedDB request failed'));
            }
          };
        }
      } catch (err) {
        if (!settled) { settled = true; reject(err); }
      }
    });
  }

  class MicReadinessProfileStore {
    constructor(opts) {
      const o = opts || {};
      this.indexedDBImpl = o.indexedDBImpl !== undefined
        ? o.indexedDBImpl
        : (typeof globalThis !== 'undefined' ? (globalThis.indexedDB || null) : null);
      this.cryptoImpl = o.cryptoImpl !== undefined ? o.cryptoImpl : resolveCrypto(null);
      this.softwareVersion = String(o.softwareVersion || '7.5.5');
    }

    async _withDb(fn) {
      let db = null;
      try {
        db = await openProfileDatabase(this.indexedDBImpl);
        return await fn(db);
      } catch (err) {
        return Object.assign({ ok: false }, classifyStorageError(err));
      } finally {
        if (db && typeof db.close === 'function') {
          try { db.close(); } catch (_) {}
        }
      }
    }

    async saveProfile(envelope) {
      const check = await validateReadinessProfileEnvelope(envelope, { cryptoImpl: this.cryptoImpl });
      if (!check.valid) {
        return { ok: false, errorCode: check.errorCode, message: check.errors.join('; ') };
      }
      return this._withDb(async (db) => {
        const existing = await runTx(db, 'readonly', (store) => store.get(envelope.profile_id));
        if (existing) {
          return { ok: false, errorCode: 'DUPLICATE_PROFILE_ID', message: `Profile '${envelope.profile_id}' already exists.` };
        }
        await runTx(db, 'readwrite', (store) => store.add(envelope));
        return { ok: true, profile: envelope };
      });
    }

    async loadAllValidatedProfiles() {
      return this._withDb(async (db) => {
        const rawList = (await runTx(db, 'readonly', (store) => store.getAll())) || [];
        const validProfiles = [];
        const invalidRecords = [];
        for (let i = 0; i < rawList.length; i += 1) {
          const raw = rawList[i];
          const check = await validateReadinessProfileEnvelope(raw, { cryptoImpl: this.cryptoImpl });
          if (!check.valid) {
            invalidRecords.push({
              profile_id: typeof (raw && raw.profile_id) === 'string' ? raw.profile_id : 'UNKNOWN',
              errorCode: check.errorCode,
              errors: check.errors
            });
            continue;
          }
          validProfiles.push(raw);
        }
        validProfiles.sort((a, b) => {
          if (a.updated_at_utc !== b.updated_at_utc) return b.updated_at_utc.localeCompare(a.updated_at_utc);
          return a.profile_id.localeCompare(b.profile_id);
        });
        return { ok: true, profiles: validProfiles, invalidRecords };
      });
    }

    async deleteProfile(profileId) {
      if (typeof profileId !== 'string' || !profileId.trim()) {
        return { ok: false, errorCode: 'INVALID_PROFILE_ID', message: 'profileId must be a non-empty string' };
      }
      return this._withDb(async (db) => {
        await runTx(db, 'readwrite', (store) => store.delete(profileId.trim()));
        return { ok: true, deletedProfileId: profileId.trim() };
      });
    }

    async clearAllProfiles() {
      return this._withDb(async (db) => {
        await runTx(db, 'readwrite', (store) => store.clear());
        return { ok: true };
      });
    }
  }

  // =========================================================================
  // 4. MATCHING, 30-DAY REFRESH & SIGNAL HEALTH POLICY (R1.6)
  // =========================================================================

  function computeProfileAgeMs(profile, nowUtc) {
    const refIso = (profile && (profile.last_validated_at_utc || profile.created_at_utc)) || '';
    const refMs = Date.parse(refIso);
    const nowMs = Date.parse(nowUtc);
    if (!Number.isFinite(refMs) || !Number.isFinite(nowMs)) return Infinity;
    return Math.max(0, nowMs - refMs);
  }

  function compareKnownBasicSignature(savedSettings, activeSettings, relevantKeys) {
    const prev = savedSettings || {};
    const curr = activeSettings || {};
    const keys = Array.isArray(relevantKeys) && relevantKeys.length ? relevantKeys : DEFAULT_CAPTURE_SIGNATURE_KEYS;
    const changedFields = [];
    for (let i = 0; i < keys.length; i += 1) {
      const key = keys[i];
      const prevVal = Object.prototype.hasOwnProperty.call(prev, key) ? prev[key] : UNKNOWN_SETTING;
      const currVal = Object.prototype.hasOwnProperty.call(curr, key) ? curr[key] : UNKNOWN_SETTING;
      if (prevVal !== UNKNOWN_SETTING && currVal !== UNKNOWN_SETTING && prevVal !== currVal) {
        changedFields.push(key);
      }
    }
    return changedFields;
  }

  function matchReadinessProfile(params) {
    const p = params || {};
    const storedProfiles = Array.isArray(p.storedProfiles) ? p.storedProfiles : [];
    const invalidRecords = Array.isArray(p.invalidRecords) ? p.invalidRecords : [];
    const activeIdentity = p.activeIdentity || {};
    const activeSignature = p.activeSignature || { settings: {} };
    const nowUtc = p.nowUtc || new Date().toISOString();

    if (storedProfiles.length === 0) {
      if (invalidRecords.length > 0) {
        return {
          outcome: MATCH_OUTCOMES.PROFILE_INVALID,
          state: LIFECYCLE_STATES.PROFILE_INVALID,
          reasonCode: invalidRecords[0].errorCode || 'CORRUPT_STORED_PROFILE',
          userExplanation: 'The saved microphone readiness profile failed integrity validation. Please run the quick two-note check.',
          profile: null,
          requiresPrompt: true,
          changedFields: []
        };
      }
      return {
        outcome: MATCH_OUTCOMES.NO_PROFILE,
        state: LIFECYCLE_STATES.NO_PROFILE,
        reasonCode: 'NO_SAVED_PROFILE',
        userExplanation: 'No saved microphone readiness profile yet for this browser.',
        profile: null,
        requiresPrompt: true,
        changedFields: []
      };
    }

    const activeDeviceId = activeIdentity.browser_device_id || null;

    if (!activeDeviceId) {
      const validCandidates = storedProfiles.filter((item) => item && item.profile_status === 'VALID');
      if (validCandidates.length === 0) {
        return {
          outcome: MATCH_OUTCOMES.IDENTITY_UNAVAILABLE,
          state: LIFECYCLE_STATES.RECALIBRATION_REQUIRED,
          reasonCode: 'BROWSER_DEVICE_ID_UNAVAILABLE_NO_VALID_PROFILE',
          userExplanation: 'Microphone details are unavailable and no valid readiness profile is saved.',
          profile: null,
          requiresPrompt: true,
          changedFields: []
        };
      }
      const candidate = validCandidates[0];
      const ageMs = computeProfileAgeMs(candidate, nowUtc);
      if (ageMs >= PROFILE_REFRESH_INTERVAL_MS) {
        return {
          outcome: MATCH_OUTCOMES.REVALIDATION_REQUIRED,
          state: LIFECYCLE_STATES.RECALIBRATION_REQUIRED,
          reasonCode: 'REFRESH_INTERVAL_30_DAYS_REACHED',
          userExplanation: "It's been 30 days since your last microphone check. Please refresh it.",
          profile: candidate,
          requiresPrompt: true,
          changedFields: []
        };
      }
      const changedFields = compareKnownBasicSignature(
        candidate.capture_signature && candidate.capture_signature.settings,
        activeSignature.settings,
        candidate.capture_signature && candidate.capture_signature.relevant_keys
      );
      if (changedFields.length > 0) {
        return {
          outcome: MATCH_OUTCOMES.NO_MATCH_NEW_DEVICE,
          state: LIFECYCLE_STATES.RECALIBRATION_REQUIRED,
          reasonCode: 'CAPTURE_SIGNATURE_CHANGED',
          userExplanation: 'Microphone settings changed. Please run the quick two-note check.',
          profile: candidate,
          requiresPrompt: true,
          changedFields
        };
      }
      return {
        outcome: MATCH_OUTCOMES.EXACT_MATCH_REUSE,
        state: LIFECYCLE_STATES.EXACT_MATCH_REUSE,
        reasonCode: 'IDENTITY_UNAVAILABLE_REUSE_UNDER_30_DAYS',
        userExplanation: 'Reusing saved microphone readiness profile (refreshed every 30 days).',
        profile: candidate,
        requiresPrompt: false,
        changedFields: []
      };
    }

    const deviceMatches = storedProfiles.filter(
      (item) => item && item.capture_identity && item.capture_identity.browser_device_id === activeDeviceId
    );
    if (deviceMatches.length === 0) {
      return {
        outcome: MATCH_OUTCOMES.NO_MATCH_NEW_DEVICE,
        state: LIFECYCLE_STATES.NO_MATCH_NEW_DEVICE,
        reasonCode: 'DIFFERENT_MICROPHONE_SELECTED',
        userExplanation: 'Microphone changed. Please run the quick two-note check.',
        profile: null,
        requiresPrompt: true,
        changedFields: ['browser_device_id']
      };
    }

    const candidate = deviceMatches[0];
    if (candidate.profile_status !== 'VALID') {
      return {
        outcome: MATCH_OUTCOMES.PROFILE_INVALID,
        state: candidate.profile_status === 'INVALID' ? LIFECYCLE_STATES.PROFILE_INVALID : LIFECYCLE_STATES.RECALIBRATION_REQUIRED,
        reasonCode: `STORED_PROFILE_${candidate.profile_status}`,
        userExplanation: 'Your saved microphone readiness profile needs a quick refresh.',
        profile: candidate,
        requiresPrompt: true,
        changedFields: []
      };
    }

    const ageMs = computeProfileAgeMs(candidate, nowUtc);
    if (ageMs >= PROFILE_REFRESH_INTERVAL_MS) {
      return {
        outcome: MATCH_OUTCOMES.REVALIDATION_REQUIRED,
        state: LIFECYCLE_STATES.RECALIBRATION_REQUIRED,
        reasonCode: 'REFRESH_INTERVAL_30_DAYS_REACHED',
        userExplanation: "It's been 30 days since your last microphone check. Please refresh it.",
        profile: candidate,
        requiresPrompt: true,
        changedFields: []
      };
    }

    const changedFields = compareKnownBasicSignature(
      candidate.capture_signature && candidate.capture_signature.settings,
      activeSignature.settings,
      candidate.capture_signature && candidate.capture_signature.relevant_keys
    );
    if (changedFields.length > 0) {
      return {
        outcome: MATCH_OUTCOMES.NO_MATCH_NEW_DEVICE,
        state: LIFECYCLE_STATES.RECALIBRATION_REQUIRED,
        reasonCode: 'CAPTURE_SIGNATURE_CHANGED',
        userExplanation: 'Microphone settings changed. Please run the quick two-note check.',
        profile: candidate,
        requiresPrompt: true,
        changedFields
      };
    }

    return {
      outcome: MATCH_OUTCOMES.EXACT_MATCH_REUSE,
      state: LIFECYCLE_STATES.EXACT_MATCH_REUSE,
      reasonCode: 'EXACT_IDENTITY_AND_SIGNATURE_MATCH',
      userExplanation: 'Microphone ready. Reusing saved device automatically.',
      profile: candidate,
      requiresPrompt: false,
      changedFields: []
    };
  }

  function runSessionSignalHealthCheck(opts) {
    const o = opts || {};
    const activeTrack = o.activeTrack || null;
    const signalDiagnostics = o.signalDiagnostics || null;
    const captureIssues = [];
    const qualityWarnings = [];

    if (!activeTrack) {
      captureIssues.push('NO_ACTIVE_AUDIO_TRACK');
    } else {
      if (activeTrack.readyState && activeTrack.readyState !== 'live') captureIssues.push('AUDIO_TRACK_NOT_LIVE');
      if (activeTrack.muted === true) captureIssues.push('AUDIO_TRACK_MUTED');
      if (activeTrack.enabled === false) captureIssues.push('AUDIO_TRACK_DISABLED');
    }

    if (signalDiagnostics) {
      if (signalDiagnostics.isEmpty === true || signalDiagnostics.sampleCount === 0) {
        captureIssues.push('EMPTY_AUDIO_STREAM');
      } else {
        if (signalDiagnostics.isClipping === true || (typeof signalDiagnostics.clipRatio === 'number' && signalDiagnostics.clipRatio >= 0.04)) {
          qualityWarnings.push('SESSION_CLIPPING_DETECTED');
        }
        if (signalDiagnostics.isNearSilence === true || (Array.isArray(signalDiagnostics.reasons) && signalDiagnostics.reasons.includes('silence'))) {
          qualityWarnings.push('SESSION_NEAR_SILENCE_DETECTED');
        }
        if (signalDiagnostics.highRoomNoise === true || (Array.isArray(signalDiagnostics.reasons) && signalDiagnostics.reasons.includes('high_noise'))) {
          qualityWarnings.push('SESSION_HIGH_ROOM_NOISE');
        }
      }
    }

    const captureHealthStatus = captureIssues.length > 0
      ? 'CAPTURE_ERROR'
      : (qualityWarnings.length > 0 ? 'SESSION_QUALITY_WARNING' : 'HEALTHY');

    return {
      check_scope: 'LIGHTWEIGHT_SESSION_SIGNAL_HEALTH_ONLY',
      is_healthy_active_capture: captureIssues.length === 0,
      capture_health_status: captureHealthStatus,
      capture_issues: captureIssues,
      session_quality_warnings: qualityWarnings,
      should_invalidate_profile: false
    };
  }

  // =========================================================================
  // 5. AUTHORITATIVE INSTRUMENT REFERENCE-NOTE PAIR RESOLVER
  // =========================================================================

  function getInstrumentModule(instrumentId) {
    const id = String(instrumentId || '').trim().toLowerCase();
    if (QCoach.instruments && typeof QCoach.instruments.get === 'function') {
      const found = QCoach.instruments.get(id);
      if (found) return found;
    }
    if (QCoach.instrumentModules && QCoach.instrumentModules[id]) {
      return QCoach.instrumentModules[id];
    }
    return null;
  }

  function resolveReferenceNotePair(instrumentId, opts) {
    const o = opts || {};
    const id = String(instrumentId || '').trim().toLowerCase();
    const contracts = getMod('assessmentContracts', './assessment-contracts.js');
    const audio = getMod('assessmentAudio', './assessment-audio.js');
    const bp = contracts && typeof contracts.getInstrumentBlueprint === 'function'
      ? contracts.getInstrumentBlueprint(id)
      : null;

    if (!id || !bp || !audio) {
      return {
        supported: false,
        instrumentId: id || 'unknown',
        reasonCode: 'UNSUPPORTED_INSTRUMENT_OR_TUNING',
        message: 'Two-note microphone readiness check is not available for this instrument configuration.',
        notes: []
      };
    }

    // CAL01-AC17: Do NOT resolve or guess around the known Harmonica octave conflict (FW-02).
    if (id === 'harmonica') {
      return {
        supported: false,
        instrumentId: 'harmonica',
        reasonCode: 'HARMONICA_OCTAVE_CONFLICT_PENDING_FW02',
        message: UI_COPY.HARMONICA_DISABLED,
        sourceMetadata: 'Conflict between src/instruments/harmonica.js (C4-C5) and src/core/assessment-contracts.js (C5-C6); reserved for FW-02.',
        notes: []
      };
    }

    const instMod = getInstrumentModule(id);
    const minHz = bp.pitchRangeHz.minHz;
    const maxHz = bp.pitchRangeHz.maxHz;

    function validatePair(lowNote, highNote, sourceMetadata, tuningContext) {
      if (!lowNote || !highNote) {
        return {
          supported: false,
          instrumentId: id,
          reasonCode: 'UNSUPPORTED_INSTRUMENT_OR_TUNING',
          message: 'Could not derive two safe reference notes from the active tuning configuration.',
          notes: []
        };
      }
      if (lowNote.midi >= highNote.midi || lowNote.hz < minHz || highNote.hz > maxHz) {
        return {
          supported: false,
          instrumentId: id,
          reasonCode: 'REFERENCE_NOTES_OUT_OF_CONTRACT_RANGE',
          message: 'The active custom tuning falls outside the supported pitch range for this check.',
          notes: []
        };
      }
      return {
        supported: true,
        instrumentId: id,
        reasonCode: 'AUTHORITATIVE_PAIR_RESOLVED',
        sourceMetadata,
        tuningContext,
        pitchRangeHz: { minHz, maxHz },
        notes: [lowNote, highNote]
      };
    }

    // Stringed instruments with authoritative `tunerTargets` (ukulele, guitar, bass)
    if (id === 'ukulele' || id === 'guitar' || id === 'bass') {
      if (!instMod || !Array.isArray(instMod.tunerTargets) || instMod.tunerTargets.length < 2) {
        return {
          supported: false,
          instrumentId: id,
          reasonCode: 'MISSING_AUTHORITATIVE_TUNER_TARGETS',
          message: 'Authoritative tuning metadata is unavailable for this instrument.',
          notes: []
        };
      }

      let targets = instMod.tunerTargets.map((t) => {
        const midi = audio.noteNameToMidi(t.name);
        return {
          name: t.name,
          displayLabel: t.name,
          midi,
          hz: Number(t.hz) || (midi !== null ? Math.round(audio.midiToHz(midi) * 100) / 100 : null)
        };
      }).filter((t) => t.midi !== null && Number.isFinite(t.hz));

      let tuningContext = 'standard';
      let sourceMetadata = `src/instruments/${id}.js (tunerTargets)`;

      if (id === 'ukulele' && String(o.ukuleleGMode || 'high').toLowerCase() === 'low') {
        // Active Low-G mode in QCoach shifts G4 (392 Hz) down one octave to G3 (196 Hz)
        targets = targets.map((t) => (t.name === 'G4'
          ? { name: 'G3', displayLabel: 'G3', midi: audio.noteNameToMidi('G3'), hz: 196.0 }
          : t));
        tuningContext = 'low_g';
        sourceMetadata = 'src/instruments/ukulele.js (tunerTargets with active Low-G mode)';
      }

      if (id === 'guitar' && Number(o.capoFret) > 0) {
        const capo = Math.round(Number(o.capoFret));
        if (!Number.isFinite(capo) || capo < 0 || capo > 12) {
          return {
            supported: false,
            instrumentId: 'guitar',
            reasonCode: 'UNSUPPORTED_CAPO_CONFIGURATION',
            message: 'Could not derive two safe reference notes for this capo setting.',
            notes: []
          };
        }
        targets = targets.map((t) => {
          const shiftedMidi = t.midi + capo;
          const shiftedName = midiToCanonicalNoteName(shiftedMidi);
          return {
            name: shiftedName,
            displayLabel: shiftedName,
            midi: shiftedMidi,
            hz: Math.round(audio.midiToHz(shiftedMidi) * 100) / 100
          };
        });
        tuningContext = `standard_capo_${capo}`;
        sourceMetadata = `src/instruments/guitar.js (tunerTargets shifted by active capo fret ${capo})`;
      }

      targets.sort((a, b) => a.hz - b.hz);
      const low = targets[0];
      const high = targets[targets.length - 1];
      return validatePair(low, high, sourceMetadata, tuningContext);
    }

    // Keyboard instruments (piano, harmonium) using authoritative VERIFIED_SEQUENCE_TARGETS
    if (id === 'piano' || id === 'harmonium') {
      const seqMap = contracts.VERIFIED_SEQUENCE_TARGETS && contracts.VERIFIED_SEQUENCE_TARGETS[id];
      const scaleSeq = seqMap && Array.isArray(seqMap['drill-sc-cmaj']) ? seqMap['drill-sc-cmaj'] : null;
      if (!scaleSeq || scaleSeq.length < 2) {
        return {
          supported: false,
          instrumentId: id,
          reasonCode: 'MISSING_AUTHORITATIVE_SEQUENCE_METADATA',
          message: 'Authoritative note metadata is unavailable for this keyboard instrument.',
          notes: []
        };
      }

      let lowMidi = audio.noteNameToMidi(scaleSeq[0]);
      let highMidi = audio.noteNameToMidi(scaleSeq[scaleSeq.length - 1]);
      let tuningContext = 'standard_c_major_octave';
      let sourceMetadata = `src/core/assessment-contracts.js (VERIFIED_SEQUENCE_TARGETS.${id}['drill-sc-cmaj'])`;

      if (id === 'harmonium' && o.harmoniumSaPc !== undefined && o.harmoniumSaPc !== null) {
        const saPc = Math.round(Number(o.harmoniumSaPc));
        if (!Number.isFinite(saPc) || saPc < 0 || saPc > 11) {
          return {
            supported: false,
            instrumentId: 'harmonium',
            reasonCode: 'UNSUPPORTED_SHRUTI_CONFIGURATION',
            message: 'Could not derive two safe reference notes for this Harmonium Sa setting.',
            notes: []
          };
        }
        lowMidi += saPc;
        highMidi += saPc;
        tuningContext = `movable_sa_pc_${saPc}`;
        sourceMetadata = `src/core/assessment-contracts.js (VERIFIED_SEQUENCE_TARGETS.harmonium['drill-sc-cmaj']) + src/instruments/harmonium.js (movable-Sa pc=${saPc})`;
      }

      const lowName = midiToCanonicalNoteName(lowMidi);
      const highName = midiToCanonicalNoteName(highMidi);
      const lowSargam = (id === 'harmonium' && instMod && typeof instMod.getSargamForPitchClass === 'function')
        ? instMod.getSargamForPitchClass(((lowMidi % 12) + 12) % 12, Number(o.harmoniumSaPc) || 0)
        : null;
      const highSargam = (id === 'harmonium' && instMod && typeof instMod.getSargamForPitchClass === 'function')
        ? instMod.getSargamForPitchClass(((highMidi % 12) + 12) % 12, Number(o.harmoniumSaPc) || 0)
        : null;

      const lowNote = {
        name: lowName,
        displayLabel: lowSargam ? `${lowName} (${lowSargam})` : lowName,
        midi: lowMidi,
        hz: Math.round(audio.midiToHz(lowMidi) * 100) / 100
      };
      const highNote = {
        name: highName,
        displayLabel: highSargam ? `${highName} (${highSargam} upper)` : highName,
        midi: highMidi,
        hz: Math.round(audio.midiToHz(highMidi) * 100) / 100
      };

      return validatePair(lowNote, highNote, sourceMetadata, tuningContext);
    }

    return {
      supported: false,
      instrumentId: id,
      reasonCode: 'UNSUPPORTED_INSTRUMENT_OR_TUNING',
      message: 'Two-note microphone readiness check is not available for this instrument.',
      notes: []
    };
  }

  // =========================================================================
  // 6. EXISTING DETECTOR & CONFIDENCE EVALUATOR (ZERO NEW THRESHOLDS)
  // =========================================================================

  function normalizeWindows(windowsOrPcm, windowSize) {
    const winLen = Number(windowSize) || 4096;
    if (Array.isArray(windowsOrPcm)) {
      return windowsOrPcm.filter((w) => w && typeof w.length === 'number' && w.length >= 512);
    }
    if (windowsOrPcm && typeof windowsOrPcm.length === 'number' && windowsOrPcm.length >= 512) {
      if (windowsOrPcm.length <= winLen) return [windowsOrPcm];
      const frames = [];
      for (let offset = 0; offset + winLen <= windowsOrPcm.length; offset += winLen) {
        frames.push(windowsOrPcm.subarray ? windowsOrPcm.subarray(offset, offset + winLen) : windowsOrPcm.slice(offset, offset + winLen));
      }
      return frames;
    }
    return [];
  }

  /**
   * Evaluates one sustained note capture using ONLY existing QCoach pitch detection
   * (`assessmentAudio.assessInstrumentAttempt` -> `analyzeSignalQuality` + `estimatePitchYIN`)
   * and existing confidence semantics (`assessmentContracts.meetsConfidenceThreshold`).
   * Never mutates assessment stores, scores, or competency state, and never retains PCM.
   */
  function evaluateNoteCapture(params) {
    const p = params || {};
    const audio = getMod('assessmentAudio', './assessment-audio.js');
    const contracts = getMod('assessmentContracts', './assessment-contracts.js');
    if (!audio || !contracts) {
      return {
        passed: false,
        reasonCode: 'AUDIO_ENGINE_UNAVAILABLE',
        targetNote: p.targetNote ? p.targetNote.name : null,
        matchedWindows: 0,
        usableWindows: 0,
        totalWindows: 0,
        bestConfidence: 'unassessable'
      };
    }

    const instrumentId = String(p.instrumentId || '').trim().toLowerCase();
    const targetNote = p.targetNote || null;
    const expectedMidi = targetNote && Number.isFinite(targetNote.midi)
      ? targetNote.midi
      : (targetNote && targetNote.name ? audio.noteNameToMidi(targetNote.name) : null);
    const expectedHz = targetNote && Number.isFinite(targetNote.hz)
      ? targetNote.hz
      : (expectedMidi !== null ? audio.midiToHz(expectedMidi) : null);
    const sampleRate = Number(p.sampleRate) || 44100;

    if (expectedMidi === null || !expectedHz) {
      return {
        passed: false,
        reasonCode: 'INVALID_TARGET_NOTE',
        targetNote: targetNote ? targetNote.name : null,
        matchedWindows: 0,
        usableWindows: 0,
        totalWindows: 0,
        bestConfidence: 'unassessable'
      };
    }

    const frames = normalizeWindows(p.windows || p.pcm, p.windowSize || 4096);
    if (frames.length === 0) {
      return {
        passed: false,
        reasonCode: 'NO_CLEAR_SIGNAL',
        targetNote: targetNote.name,
        matchedWindows: 0,
        usableWindows: 0,
        totalWindows: 0,
        bestConfidence: 'unassessable'
      };
    }

    let usableWindows = 0;
    let confidentWindows = 0;
    let matchedWindows = 0;
    let wrongOctaveWindows = 0;
    let wrongPitchClassWindows = 0;
    let bestConfidence = 'unassessable';
    const confRank = { unassessable: 0, low: 1, medium: 2, high: 3 };
    const expectedPc = ((expectedMidi % 12) + 12) % 12;

    for (let i = 0; i < frames.length; i += 1) {
      const res = audio.assessInstrumentAttempt(
        instrumentId,
        {
          taskId: `cal01-readiness-${instrumentId}-${targetNote.name}`,
          taskType: 'monophonic_note',
          expectedNote: targetNote.name,
          expectedHz
        },
        {
          pcm: frames[i],
          sampleRate
        },
        { isIndependent: false }
      );

      const conf = contracts.normalizeConfidence(res.confidence);
      if (confRank[conf] > confRank[bestConfidence]) bestConfidence = conf;

      if (res.signalQuality && res.signalQuality.usable) {
        usableWindows += 1;
      }

      const confOk = contracts.meetsConfidenceThreshold(conf, 'medium');
      const detHz = res.metrics && typeof res.metrics.detectedHz === 'number' && res.metrics.detectedHz > 0
        ? res.metrics.detectedHz
        : null;

      if (confOk && detHz !== null) {
        confidentWindows += 1;
        const detMidi = Math.round(audio.hzToMidi(detHz));
        const detPc = ((detMidi % 12) + 12) % 12;
        // Exact pitch class + octave match AND existing assessmentAudio pass semantics
        if (detMidi === expectedMidi && res.musicalOutcome === 'passed') {
          matchedWindows += 1;
        } else if (detPc === expectedPc && detMidi !== expectedMidi) {
          wrongOctaveWindows += 1;
        } else {
          wrongPitchClassWindows += 1;
        }
      }
    }

    if (frames.length < MIN_CAPTURE_WINDOWS) {
      return {
        passed: false,
        reasonCode: 'INSUFFICIENT_CAPTURE_FRAMES',
        targetNote: targetNote.name,
        matchedWindows,
        usableWindows,
        confidentWindows,
        totalWindows: frames.length,
        requiredMatches: MIN_MATCHING_WINDOWS,
        bestConfidence
      };
    }

    if (usableWindows === 0) {
      return {
        passed: false,
        reasonCode: 'NO_CLEAR_SIGNAL',
        targetNote: targetNote.name,
        matchedWindows: 0,
        usableWindows: 0,
        confidentWindows: 0,
        totalWindows: frames.length,
        requiredMatches: Math.max(MIN_MATCHING_WINDOWS, Math.ceil(frames.length / 2)),
        bestConfidence
      };
    }

    if (confidentWindows === 0) {
      return {
        passed: false,
        reasonCode: 'LOW_CONFIDENCE_SIGNAL',
        targetNote: targetNote.name,
        matchedWindows: 0,
        usableWindows,
        confidentWindows: 0,
        totalWindows: frames.length,
        requiredMatches: Math.max(MIN_MATCHING_WINDOWS, Math.ceil(frames.length / 2)),
        bestConfidence
      };
    }

    // R1.1 Evidence-sufficiency rule (CAL-01 only; detector/YIN/confidence unchanged):
    // 1) At least max(6, ceil(totalWindows / 2)) exact matching frames out of >=12 total frames, AND
    // 2) At least ceil(confidentWindows / 2) exact matching frames among medium-or-higher confidence frames.
    const minRequiredMatches = Math.max(MIN_MATCHING_WINDOWS, Math.ceil(frames.length / 2));
    const majorityRequiredMatches = Math.ceil(confidentWindows / 2);
    const requiredMatches = Math.max(minRequiredMatches, majorityRequiredMatches);
    const passed = matchedWindows >= minRequiredMatches && matchedWindows >= majorityRequiredMatches;

    let reasonCode = 'NOTE_RECOGNISED';
    if (!passed) {
      if (wrongOctaveWindows > 0 && wrongOctaveWindows >= wrongPitchClassWindows) {
        reasonCode = 'WRONG_OCTAVE';
      } else if (wrongPitchClassWindows > 0) {
        reasonCode = 'WRONG_PITCH_CLASS';
      } else {
        reasonCode = 'INSUFFICIENT_SUSTAINED_MATCH';
      }
    }

    return {
      passed,
      reasonCode,
      targetNote: targetNote.name,
      matchedWindows,
      usableWindows,
      confidentWindows,
      totalWindows: frames.length,
      requiredMatches,
      bestConfidence
    };
  }

  // =========================================================================
  // 7. TWO-NOTE SESSION STATE MACHINE (1 OF 2, 2 OF 2, AT MOST 1 RETRY/NOTE)
  // =========================================================================

  class TwoNoteReadinessSession {
    constructor(params) {
      const p = params || {};
      this.instrumentId = String(p.instrumentId || '').trim().toLowerCase();
      this.resolution = resolveReferenceNotePair(this.instrumentId, p.instrumentOptions || {});
      this.currentStepIndex = 0; // 0 => Note 1 of 2, 1 => Note 2 of 2
      this.retriesUsed = [0, 0];
      this.noteResults = [null, null];
      this.status = this.resolution.supported ? 'AWAITING_NOTE' : 'UNSUPPORTED';
      this.lastEvaluation = null;
    }

    getCurrentPrompt() {
      if (!this.resolution.supported) {
        return {
          supported: false,
          status: 'UNSUPPORTED',
          reasonCode: this.resolution.reasonCode,
          message: this.resolution.message
        };
      }
      if (this.status === 'PASSED') {
        return {
          supported: true,
          status: 'PASSED',
          stepNumber: 2,
          totalSteps: 2,
          progressLabel: '2 of 2',
          message: UI_COPY.SUCCESS
        };
      }
      if (this.status === 'FAILED') {
        return {
          supported: true,
          status: 'FAILED',
          stepNumber: this.currentStepIndex + 1,
          totalSteps: 2,
          progressLabel: `${this.currentStepIndex + 1} of 2`,
          message: UI_COPY.FAILURE
        };
      }
      const note = this.resolution.notes[this.currentStepIndex];
      const isRetry = this.status === 'RETRY_NEEDED';
      return {
        supported: true,
        status: this.status,
        stepNumber: this.currentStepIndex + 1,
        totalSteps: 2,
        progressLabel: `${this.currentStepIndex + 1} of 2`,
        targetNote: note,
        instruction: isRetry ? UI_COPY.RETRY_TIP : UI_COPY.PLAY_INSTRUCTION,
        retriesRemaining: Math.max(0, MAX_RETRIES_PER_NOTE - this.retriesUsed[this.currentStepIndex])
      };
    }

    submitNoteCapture(captureParams) {
      if (!this.resolution.supported || this.status === 'PASSED' || this.status === 'FAILED') {
        return {
          status: this.status,
          prompt: this.getCurrentPrompt(),
          evaluation: this.lastEvaluation
        };
      }

      const idx = this.currentStepIndex;
      const targetNote = this.resolution.notes[idx];
      const evaluation = evaluateNoteCapture({
        instrumentId: this.instrumentId,
        targetNote,
        sampleRate: captureParams && captureParams.sampleRate,
        windows: captureParams && captureParams.windows,
        pcm: captureParams && captureParams.pcm
      });
      this.lastEvaluation = evaluation;

      if (evaluation.passed) {
        this.noteResults[idx] = {
          step: idx + 1,
          note: targetNote.name,
          hz: targetNote.hz,
          passed: true,
          confidence: evaluation.bestConfidence,
          matched_windows: evaluation.matchedWindows,
          usable_windows: evaluation.usableWindows,
          retries_used: this.retriesUsed[idx]
        };
        if (idx === 0) {
          this.currentStepIndex = 1;
          this.status = 'AWAITING_NOTE';
        } else {
          this.status = 'PASSED';
        }
        return {
          status: this.status,
          advanced: idx === 0,
          completed: this.status === 'PASSED',
          evaluation,
          prompt: this.getCurrentPrompt()
        };
      }

      if (this.retriesUsed[idx] < MAX_RETRIES_PER_NOTE) {
        this.retriesUsed[idx] += 1;
        this.status = 'RETRY_NEEDED';
        return {
          status: this.status,
          retryOffered: true,
          evaluation,
          prompt: this.getCurrentPrompt()
        };
      }

      this.status = 'FAILED';
      return {
        status: this.status,
        retryOffered: false,
        completed: false,
        evaluation,
        prompt: this.getCurrentPrompt()
      };
    }

    buildProfilePayload() {
      if (this.status !== 'PASSED' || !this.noteResults[0] || !this.noteResults[1]) {
        return null;
      }
      return {
        readiness_scope: 'INPUT_PATH_READINESS_ONLY',
        is_laboratory_calibration: false,
        is_frequency_response_calibration: false,
        does_not_certify_all_instruments_or_ranges: true,
        instrument_id: this.instrumentId,
        tuning_context: this.resolution.tuningContext,
        reference_note_source: this.resolution.sourceMetadata,
        notes_tested: [this.noteResults[0], this.noteResults[1]]
      };
    }
  }

  // =========================================================================
  // 8. LIFECYCLE CONTROLLER (COORDINATES STORE, MATCHING, DEVICECHANGE)
  // =========================================================================

  class MicReadinessController {
    constructor(opts) {
      const o = opts || {};
      this.store = o.store || new MicReadinessProfileStore({
        indexedDBImpl: o.indexedDBImpl,
        cryptoImpl: o.cryptoImpl,
        softwareVersion: o.softwareVersion
      });
      this.cryptoImpl = o.cryptoImpl !== undefined ? o.cryptoImpl : resolveCrypto(null);
      this.softwareVersion = String(o.softwareVersion || '7.5.5');
      this.state = LIFECYCLE_STATES.NO_PROFILE;
      this.reasonCode = 'INITIALIZED';
      this.userExplanation = 'Microphone readiness not checked yet.';
      this.activeProfile = null;
      this.lastMatchResult = null;
      this.lastHealthCheck = null;
      this.deferredDeviceChangePending = false;
      this.storageUnavailable = false;
      this.micPermissionDenied = false;
    }

    async evaluateActiveInput(params) {
      const p = params || {};
      if (p.permissionDenied) {
        this.micPermissionDenied = true;
        this.state = LIFECYCLE_STATES.MICROPHONE_UNAVAILABLE;
        this.reasonCode = 'MICROPHONE_PERMISSION_DENIED';
        this.userExplanation = UI_COPY.MIC_UNAVAILABLE;
        return this.getSnapshot();
      }
      this.micPermissionDenied = false;
      if (p.activeTrack && p.activeTrack.readyState && p.activeTrack.readyState !== 'live') {
        this.lastHealthCheck = runSessionSignalHealthCheck({
          activeTrack: p.activeTrack,
          signalDiagnostics: p.signalDiagnostics || null
        });
        this.state = LIFECYCLE_STATES.MICROPHONE_UNAVAILABLE;
        this.reasonCode = 'AUDIO_TRACK_NOT_LIVE';
        this.userExplanation = UI_COPY.MIC_UNAVAILABLE;
        this.activeProfile = null;
        this.lastMatchResult = null;
        return this.getSnapshot();
      }
      this.deferredDeviceChangePending = false;
      this.state = LIFECYCLE_STATES.CHECKING;

      const activeIdentity = p.activeIdentity || collectBrowserCaptureIdentity({
        mediaDeviceInfo: p.mediaDeviceInfo,
        mediaStreamTrack: p.activeTrack,
        audioContext: p.audioContext
      });
      const activeSignature = await buildCaptureSignature(
        activeIdentity,
        DEFAULT_CAPTURE_SIGNATURE_KEYS,
        this.cryptoImpl
      );

      const loadRes = await this.store.loadAllValidatedProfiles();
      if (!loadRes.ok) {
        this.storageUnavailable = true;
        this.state = LIFECYCLE_STATES.STORAGE_UNAVAILABLE;
        this.reasonCode = loadRes.errorCode || 'STORAGE_UNAVAILABLE';
        this.userExplanation = 'Local browser storage is unavailable. Microphone readiness reuse is disabled for this session.';
        this.activeProfile = null;
        return this.getSnapshot();
      }

      this.storageUnavailable = false;
      const match = matchReadinessProfile({
        storedProfiles: loadRes.profiles,
        invalidRecords: loadRes.invalidRecords,
        activeIdentity,
        activeSignature,
        nowUtc: p.nowUtc || new Date().toISOString()
      });
      this.lastMatchResult = match;

      if (p.activeTrack !== undefined || p.signalDiagnostics !== undefined) {
        this.lastHealthCheck = runSessionSignalHealthCheck({
          activeTrack: p.activeTrack || null,
          signalDiagnostics: p.signalDiagnostics || null
        });
      }

      this.state = match.state;
      this.reasonCode = match.reasonCode;
      this.userExplanation = match.userExplanation;
      this.activeProfile = match.profile || null;
      return this.getSnapshot();
    }

    async saveFromCompletedSession(params) {
      const p = params || {};
      const session = p.session;
      if (!session || session.status !== 'PASSED') {
        return {
          ok: false,
          errorCode: 'SESSION_NOT_PASSED',
          message: 'Both target notes must pass before saving a microphone readiness profile.',
          snapshot: this.getSnapshot()
        };
      }
      const payload = session.buildProfilePayload();
      if (!payload) {
        return {
          ok: false,
          errorCode: 'INVALID_SESSION_PAYLOAD',
          message: 'Completed session produced no valid payload.',
          snapshot: this.getSnapshot()
        };
      }

      const activeIdentity = p.activeIdentity || collectBrowserCaptureIdentity({
        mediaDeviceInfo: p.mediaDeviceInfo,
        mediaStreamTrack: p.activeTrack,
        audioContext: p.audioContext
      });
      const captureSignature = await buildCaptureSignature(
        activeIdentity,
        DEFAULT_CAPTURE_SIGNATURE_KEYS,
        this.cryptoImpl
      );

      const envelope = await createReadinessProfileEnvelope({
        calibrationPayload: payload,
        captureIdentity: activeIdentity,
        captureSignature,
        softwareVersion: this.softwareVersion,
        supersedesProfileId: this.activeProfile ? this.activeProfile.profile_id : null,
        nowUtc: p.nowUtc || new Date().toISOString(),
        cryptoImpl: this.cryptoImpl
      });

      const saveRes = await this.store.saveProfile(envelope);
      if (!saveRes.ok) {
        this.storageUnavailable = saveRes.errorCode === 'STORAGE_UNAVAILABLE' || saveRes.errorCode === 'STORAGE_BLOCKED' || saveRes.errorCode === 'QUOTA_EXCEEDED';
        this.state = this.storageUnavailable ? LIFECYCLE_STATES.STORAGE_UNAVAILABLE : LIFECYCLE_STATES.NO_PROFILE;
        this.reasonCode = saveRes.errorCode;
        this.userExplanation = `Could not save microphone readiness locally (${saveRes.errorCode}).`;
        return { ok: false, errorCode: saveRes.errorCode, snapshot: this.getSnapshot() };
      }

      this.storageUnavailable = false;
      this.state = LIFECYCLE_STATES.PROFILE_VALID;
      this.reasonCode = 'PROFILE_SAVED_VALID';
      this.userExplanation = UI_COPY.SUCCESS;
      this.activeProfile = saveRes.profile;
      this.lastMatchResult = {
        outcome: MATCH_OUTCOMES.EXACT_MATCH_REUSE,
        state: LIFECYCLE_STATES.PROFILE_VALID,
        reasonCode: 'PROFILE_SAVED_VALID',
        requiresPrompt: false,
        profile: saveRes.profile,
        changedFields: []
      };
      return { ok: true, profile: saveRes.profile, snapshot: this.getSnapshot() };
    }

    handleDeviceChange(opts) {
      const o = opts || {};
      if (o.isRecording) {
        this.deferredDeviceChangePending = true;
        return {
          deferred: true,
          reasonCode: 'DEVICECHANGE_DEFERRED_DURING_RECORDING',
          message: 'Microphone change detected during active recording; recheck deferred safely.'
        };
      }
      this.deferredDeviceChangePending = false;
      return {
        deferred: false,
        reasonCode: 'DEVICECHANGE_RECHECK_READY',
        message: 'Microphone change detected at safe boundary; ready to recheck.'
      };
    }

    async flushDeferredDeviceChange(evalArgs) {
      if (!this.deferredDeviceChangePending) {
        return { flushed: false, retainedPending: false, snapshot: this.getSnapshot() };
      }
      const track = evalArgs && evalArgs.activeTrack ? evalArgs.activeTrack : null;
      const isLiveTrack = Boolean(track && (!track.readyState || track.readyState === 'live'));
      if (!isLiveTrack) {
        // Retain safe pending state until next legitimate live microphone activation
        this.deferredDeviceChangePending = true;
        return {
          flushed: false,
          retainedPending: true,
          reasonCode: 'NO_LIVE_INPUT_AT_SAFE_BOUNDARY',
          snapshot: this.getSnapshot()
        };
      }
      this.deferredDeviceChangePending = false;
      const snapshot = await this.evaluateActiveInput(evalArgs);
      return { flushed: true, retainedPending: false, snapshot };
    }

    async forgetSavedProfile(profileId) {
      const targetId = profileId || (this.activeProfile && this.activeProfile.profile_id);
      if (targetId) {
        const delRes = await this.store.deleteProfile(targetId);
        if (!delRes.ok) return { ok: false, errorCode: delRes.errorCode, snapshot: this.getSnapshot() };
      } else {
        const clrRes = await this.store.clearAllProfiles();
        if (!clrRes.ok) return { ok: false, errorCode: clrRes.errorCode, snapshot: this.getSnapshot() };
      }
      this.activeProfile = null;
      this.lastMatchResult = null;
      this.state = LIFECYCLE_STATES.USER_DELETED;
      this.reasonCode = 'USER_DELETED_PROFILE';
      this.userExplanation = 'Saved microphone readiness profile was forgotten.';
      return { ok: true, snapshot: this.getSnapshot() };
    }

    getSnapshot() {
      const blockedStates = new Set([
        LIFECYCLE_STATES.PROFILE_VALID,
        LIFECYCLE_STATES.EXACT_MATCH_REUSE,
        LIFECYCLE_STATES.MICROPHONE_UNAVAILABLE,
        LIFECYCLE_STATES.STORAGE_UNAVAILABLE,
        LIFECYCLE_STATES.CHECKING
      ]);
      const requiresPrompt = blockedStates.has(this.state)
        ? false
        : (this.lastMatchResult ? Boolean(this.lastMatchResult.requiresPrompt) : true);
      return {
        state: this.state,
        reasonCode: this.reasonCode,
        userExplanation: this.userExplanation,
        requiresPrompt,
        activeProfileId: this.activeProfile ? this.activeProfile.profile_id : null,
        readinessScope: 'INPUT_PATH_READINESS_ONLY',
        disclaimer: UI_COPY.READINESS_DISCLAIMER,
        deferredDeviceChangePending: this.deferredDeviceChangePending,
        storageUnavailable: this.storageUnavailable,
        micPermissionDenied: this.micPermissionDenied,
        lastHealthCheck: this.lastHealthCheck
      };
    }
  }

  const micReadiness = Object.freeze({
    CAL01_METHOD_ID,
    CAL01_METHOD_VERSION,
    CAL01_RESULT_VERSION,
    PROFILE_SCHEMA_VERSION,
    PROFILE_DB_NAME,
    PROFILE_DB_VERSION,
    PROFILE_STORE_NAME,
    PROFILE_REFRESH_INTERVAL_DAYS,
    PROFILE_REFRESH_INTERVAL_MS,
    MAX_RETRIES_PER_NOTE,
    MIN_CAPTURE_WINDOWS,
    MIN_MATCHING_WINDOWS,
    UNKNOWN_SETTING,
    DEFAULT_CAPTURE_SIGNATURE_KEYS,
    MATCH_OUTCOMES,
    LIFECYCLE_STATES,
    UI_COPY,
    scanForForbiddenContent,
    canonicalStringify,
    computeSha256Hex,
    collectBrowserCaptureIdentity,
    buildCaptureSignature,
    createReadinessProfileEnvelope,
    validateReadinessProfileEnvelope,
    MicReadinessProfileStore,
    matchReadinessProfile,
    runSessionSignalHealthCheck,
    resolveReferenceNotePair,
    evaluateNoteCapture,
    TwoNoteReadinessSession,
    MicReadinessController
  });

  QCoach.micReadiness = micReadiness;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = micReadiness;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
