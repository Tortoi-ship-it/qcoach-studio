/**
 * QCoach Studio — Core Configuration & Constants (M1.2 / M2 / M2.3 / M3 / M5.5.4 R1.1 / Visual Fidelity V1)
 * Centralizes non-secret application metadata, storage key conventions,
 * canonical six-instrument ordering, and public Supabase endpoint defaults.
 *
 * Security invariant (M0/M1/M2/M2.3/M3): Never place service_role keys, secret API keys,
 * payment secrets, or hard-coded administrator email allow-lists in browser-accessible files.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  const APP_META = Object.freeze({
    name: 'QCoach Studio',
    displayName: 'QCoach',
    displayVersion: '7.5.5',
    version: '7.5.5-m5',
    releaseId: '7.5.5-m5',
    baselineReleaseId: '7.2.4-m2.3-R1.1',
    previousWorkingReleaseId: '7.4.1-m4',
    milestone: 'M5',
    designSystemMilestone: 'M5.5.1',
    designSystemVersion: '7.5.5-m5.5.1-r1.1',
    stageMilestone: 'M5.5.2',
    stageArchitectureVersion: '7.5.5-m5.5.2',
    stageRevision: 'R1.2',
    learnWorkspaceMilestone: 'M5.5.3',
    learnWorkspaceVersion: '7.5.5-m5.5.3',
    focusedUxMilestone: 'M5.5.4',
    focusedUxRevision: 'R1.3',
    focusedUxVersion: '7.5.5-m5.5.4-r1.3',
    visualFidelityTaskId: 'QCOACH-VISUAL-FIDELITY-V1',
    serviceWorkerCacheName: 'qcoach-studio-v7-5-5-m5-9-r1-4-2-2',
    arrangementVersion: 44,
    defaultInstrument: 'ukulele',
    supportedInstruments: Object.freeze([
      'ukulele',
      'guitar',
      'piano',
      'bass',
      'harmonica',
      'harmonium'
    ])
  });

  const STORAGE_KEYS = Object.freeze({
    activeInstrument: 'qcoach_active_instrument_v1',
    guestActiveInstrument: 'qcoach_guest_active_instrument_v1',
    accountActiveInstrumentPrefix: 'qcoach_acct_',
    cachedCloudUser: 'qcoach_cached_cloud_user_v1',
    supabaseConfig: 'qcoach_supabase_config_v1',
    preferredMix: 'qcoach_preferred_mix_v2',
    themePreference: 'qcoach_theme_pref_v1',
    themePreferenceV2: 'qcoach_theme_pref_v2',
    themePreferenceLegacy: 'qcoach_theme_pref',
    themeAccountCachePrefix: 'qcoach_theme_pref_v2:user:',
    themeAccountPendingPrefix: 'qcoach_theme_sync_pending_v2:user:',
    guitarCapo: 'qcoach_guitar_capo_v1',
    harmoniumLabelMode: 'qcoach_harmonium_label_mode_v1',
    harmoniumSaPc: 'qcoach_harmonium_sa_pc_v1',
    setlist: 'qcoach_group_setlist_v1',
    skillLevel: 'qcoach_skill_level',
    legacyStreakCount: 'qcoach_streak_count',
    legacyStreakLastDate: 'qcoach_streak_last_date',
    legacyStreakMigrated: 'qcoach_legacy_streak_migrated_v1',
    ytCaptionWorker: 'qcoach_yt_caption_worker_url_v1',
    ytBarMapPrefix: 'qcoach_yt_barmap_v1_',
    // M2 & M2.3 storage keys
    onboardingState: 'qcoach_onboarding_state_v2',
    instrumentPreferenceMeta: 'qcoach_instrument_pref_meta_v1',
    guestSnapshot: 'qcoach_guest_snapshot_v1',
    guestMigrationStatusPrefix: 'qcoach_guest_migration_v1_',
    // M3 versioned assessment storage suffixes (account- and instrument-scoped)
    assessmentSuffix: 'assessment_v1',
    assessmentQueueSuffix: 'assessment_queue_v1',
    transferableKnowledgeSuffix: 'transfer_v1',
    // M5 versioned achievement storage prefixes
    m5GuestPrefix: 'qcoach_m5_guest_',
    m5AccountPrefix: 'qcoach_m5_acct_',
    // M5.5.2 account- and instrument-scoped Stage resume suffix
    stageResumeSuffix: 'stage_resume_v1',
    // M5.5.4 guest-local and account-scoped coach modality keys
    coachModalityGuest: 'qcoach_coach_modality_v1',
    coachModalityAccountPrefix: 'qcoach_coach_modality_v1:user:',
    // Visual Fidelity V1 client-local Songbook Favourites & Recent keys
    songbookFavouritesGuest: 'qcoach_vf_songbook_guest_favourites_v1',
    songbookRecentGuest: 'qcoach_vf_songbook_guest_recent_v1',
    songbookAccountPrefix: 'qcoach_vf_songbook_acct_',
    m6OutboxPrefix: 'qcoach_m6_acct_'
  });

  const SUPABASE_PUBLIC_DEFAULTS = Object.freeze({
    url: 'https://ismsbmehuzzgypdovawu.supabase.co',
    publishableKey: 'sb_publishable_q60o_c6oD5fN7u70bB1oBQ_2a3V8r8u',
    schemaPath: './supabase/schema.sql',
    migrationPath: './supabase/migrations/20261201180000_m2_progress_and_entitlements.sql'
  });

  const CONTENT_PATHS = Object.freeze({
    packsManifest: './packs/manifest.json',
    remoteCatalogBase: './packs/'
  });

  const PITCH_CLASSES = Object.freeze(['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B']);
  const ENHARMONIC_MAP = Object.freeze({ Db: 'C#', Eb: 'D#', Gb: 'F#', Ab: 'G#', 'A#': 'Bb' });

  const ANALYTICS_ENABLED = true;

  const configModule = Object.freeze({
    ANALYTICS_ENABLED,
    APP_META,
    STORAGE_KEYS,
    SUPABASE_PUBLIC_DEFAULTS,
    CONTENT_PATHS,
    PITCH_CLASSES,
    ENHARMONIC_MAP
  });

  QCoach.config = configModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = configModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
