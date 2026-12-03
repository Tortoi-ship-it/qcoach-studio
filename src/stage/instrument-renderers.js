/**
 * QCoach Studio — Six-Instrument & Four-Activity Stage Renderer Registry (M5.5.2)
 * Maps every supported (instrumentId × activityType) combination to an explicit,
 * instrument-appropriate renderer adapter backed by the authoritative instrument
 * modules in src/instruments/*.js.
 *
 * Parity principle:
 * - All six instruments (Ukulele, Guitar, Piano, Bass, Harmonica, Harmonium) are
 *   first-class with distinct playing surfaces, notation models, controls, and
 *   audio/pitch assumptions.
 * - Never silently route an unsupported or unknown instrument to another instrument.
 * - Renderers own instrument/activity presentation; existing engines own scoring,
 *   progression, assessment trust, adaptive plans, and achievements.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  function getDescriptorModule() {
    if (QCoach.activityDescriptor) return QCoach.activityDescriptor;
    if (typeof require === 'function') return require('./activity-descriptor.js');
    return null;
  }

  function getInstrumentRegistry() {
    if (QCoach.instruments) return QCoach.instruments;
    if (typeof require === 'function') {
      try { return require('../instruments/index.js').registry; } catch (e) {}
    }
    return null;
  }

  /**
   * Explicit instrument-specific playing surface profiles.
   * Each instrument defines its own playing surface, notation model, control set,
   * cue verb, and pitch/input assumptions — never a lowest-common-denominator clone.
   */
  const INSTRUMENT_RENDERER_PROFILES = Object.freeze({
    ukulele: Object.freeze({
      instrumentId: 'ukulele',
      displayName: 'Concert Ukulele',
      shortName: 'Ukulele',
      surfaceType: 'fretboard_4_string_reentrant',
      notationModel: 'chord_diagram_tab_highway',
      tuningSummary: 'G4 · C4 · E4 · A4 (High-G / Low-G)',
      actionVerb: 'Strum',
      primaryControls: Object.freeze(['chord_melody_toggle', 'high_low_g_toggle', 'wait_mode', 'auto_slowdown', 'tab_highway']),
      hiddenControls: Object.freeze(['guitar_capo_selector', 'harmonium_sargam_toggle', 'harmonium_shruti_selector']),
      sightReadingClef: 'treble',
      supportsChordMode: true,
      supportsScaleMode: true,
      supportsSightReading: true,
      inputAssumptions: Object.freeze({ polyphonicChords: true, minHz: 185, maxHz: 1100, octaveTranspose: false })
    }),
    guitar: Object.freeze({
      instrumentId: 'guitar',
      displayName: 'Acoustic Guitar',
      shortName: 'Guitar',
      surfaceType: 'fretboard_6_string_capo',
      notationModel: 'six_string_chord_voicing_tab',
      tuningSummary: 'E2 · A2 · D3 · G3 · B3 · E4 (+ Capo)',
      actionVerb: 'Strum',
      primaryControls: Object.freeze(['chord_melody_toggle', 'guitar_capo_selector', 'wait_mode', 'auto_slowdown', 'tab_highway']),
      hiddenControls: Object.freeze(['high_low_g_toggle', 'harmonium_sargam_toggle', 'harmonium_shruti_selector']),
      sightReadingClef: 'treble_8vb',
      supportsChordMode: true,
      supportsScaleMode: true,
      supportsSightReading: true,
      inputAssumptions: Object.freeze({ polyphonicChords: true, minHz: 75, maxHz: 1320, octaveTranspose: true })
    }),
    piano: Object.freeze({
      instrumentId: 'piano',
      displayName: 'Worship Piano',
      shortName: 'Piano',
      surfaceType: 'two_hand_keyboard_c2_c6',
      notationModel: 'lh_root_fifth_rh_triad_grand_staff',
      tuningSummary: 'C2 – C6 (LH Root/5th + RH Triad/Pad)',
      actionVerb: 'Play',
      primaryControls: Object.freeze(['two_hand_voicing_view', 'sustain_pedal_cues', 'pad_comping_mode', 'wait_mode', 'auto_slowdown']),
      hiddenControls: Object.freeze(['high_low_g_toggle', 'guitar_capo_selector', 'tab_highway', 'harmonium_sargam_toggle', 'harmonium_shruti_selector']),
      sightReadingClef: 'grand_staff',
      supportsChordMode: true,
      supportsScaleMode: true,
      supportsSightReading: true,
      inputAssumptions: Object.freeze({ polyphonicChords: true, minHz: 60, maxHz: 2100, octaveTranspose: false })
    }),
    bass: Object.freeze({
      instrumentId: 'bass',
      displayName: '4-String Bass',
      shortName: 'Bass',
      surfaceType: 'fretboard_4_string_bass_pocket',
      notationModel: 'root_fifth_octave_walking_bass_clef',
      tuningSummary: 'E1 · A1 · D2 · G2 (Root–5th–Octave)',
      actionVerb: 'Pluck',
      primaryControls: Object.freeze(['bass_pocket_mode', 'bass_clef_view', 'wait_mode', 'auto_slowdown']),
      hiddenControls: Object.freeze(['high_low_g_toggle', 'guitar_capo_selector', 'harmonium_sargam_toggle', 'harmonium_shruti_selector']),
      sightReadingClef: 'bass',
      supportsChordMode: true,
      supportsScaleMode: true,
      supportsSightReading: true,
      inputAssumptions: Object.freeze({ polyphonicChords: false, minHz: 38, maxHz: 350, octaveTranspose: true })
    }),
    harmonica: Object.freeze({
      instrumentId: 'harmonica',
      displayName: 'Diatonic Harmonica',
      shortName: 'Harmonica',
      surfaceType: 'diatonic_10_hole_blow_draw_comb',
      notationModel: 'blow_draw_hole_tab',
      tuningSummary: '10-Hole Diatonic (Key of C · Blow + / Draw -)',
      actionVerb: 'Blow / Draw',
      primaryControls: Object.freeze(['blow_draw_hole_map', 'breath_fill_cues', 'wait_mode', 'auto_slowdown']),
      hiddenControls: Object.freeze(['high_low_g_toggle', 'guitar_capo_selector', 'tab_highway', 'harmonium_sargam_toggle', 'harmonium_shruti_selector']),
      sightReadingClef: 'treble',
      supportsChordMode: true,
      supportsScaleMode: true,
      supportsSightReading: true,
      inputAssumptions: Object.freeze({ polyphonicChords: false, minHz: 240, maxHz: 2200, octaveTranspose: false })
    }),
    harmonium: Object.freeze({
      instrumentId: 'harmonium',
      displayName: 'Worship Harmonium',
      shortName: 'Harmonium',
      surfaceType: 'bellows_keyboard_sargam_western',
      notationModel: 'keyboard_sargam_western',
      tuningSummary: 'C3 – C6 (Sa–Re–Ga / C–D–E · Movable Sa)',
      actionVerb: 'Play',
      primaryControls: Object.freeze(['harmonium_sargam_toggle', 'harmonium_shruti_selector', 'bellows_sustain_cues', 'wait_mode', 'auto_slowdown']),
      hiddenControls: Object.freeze(['high_low_g_toggle', 'guitar_capo_selector', 'tab_highway']),
      sightReadingClef: 'treble',
      supportsChordMode: true,
      supportsScaleMode: true,
      supportsSightReading: true,
      inputAssumptions: Object.freeze({ polyphonicChords: true, minHz: 110, maxHz: 1800, octaveTranspose: false })
    })
  });

  /**
   * Activity-family framing profiles (shared structure, distinct intent).
   */
  const ACTIVITY_FAMILY_PROFILES = Object.freeze({
    'guided-lesson': Object.freeze({
      activityType: 'guided-lesson',
      badgeLabel: 'Guided Lesson',
      icon: '🎓',
      focusMode: 'curriculum_mastery',
      showsPassGate: true,
      mutatesGuidedPath: true,
      delegatedEngine: 'launchInteractiveDrill + recordProficiencySession + saveDrillScore'
    }),
    'skill-gym': Object.freeze({
      activityType: 'skill-gym',
      badgeLabel: 'Skill Gym',
      icon: '🏋️',
      focusMode: 'focused_drill',
      showsPassGate: false,
      mutatesGuidedPath: false,
      delegatedEngine: 'launchInteractiveDrill(isSkillGym=true) + saveDrillScore(gym:*)'
    }),
    'song-practice': Object.freeze({
      activityType: 'song-practice',
      badgeLabel: 'Song Practice',
      icon: '🎵',
      focusMode: 'song_rehearsal',
      showsPassGate: false,
      mutatesGuidedPath: false,
      delegatedEngine: 'selectSongById + finishListenSession + Songbook library reference'
    }),
    'assessment': Object.freeze({
      activityType: 'assessment',
      badgeLabel: 'Assessment',
      icon: '🎯',
      focusMode: 'competency_verification',
      showsPassGate: true,
      mutatesGuidedPath: true,
      delegatedEngine: 'QCoach.assessmentRuntime + QCoach.assessmentEngine + QCoach.assessmentPlacement'
    })
  });

  function createRendererAdapter(instrumentId, activityType) {
    const instProfile = INSTRUMENT_RENDERER_PROFILES[instrumentId];
    const famProfile = ACTIVITY_FAMILY_PROFILES[activityType];
    if (!instProfile || !famProfile) return null;

    const rendererKey = `${instrumentId}:${activityType}`;

    return Object.freeze({
      rendererKey,
      instrumentId,
      activityType,
      instrumentProfile: instProfile,
      activityProfile: famProfile,
      describeSurface(descriptor) {
        const reg = getInstrumentRegistry();
        const mod = reg && typeof reg.get === 'function' ? reg.get(instrumentId) : null;
        return {
          rendererKey,
          instrumentId,
          instrumentLabel: (mod && mod.label) || instProfile.displayName,
          activityType,
          activityLabel: famProfile.badgeLabel,
          surfaceType: instProfile.surfaceType,
          notationModel: instProfile.notationModel,
          tuningSummary: instProfile.tuningSummary,
          actionVerb: instProfile.actionVerb,
          sightReadingClef: instProfile.sightReadingClef,
          primaryControls: instProfile.primaryControls.slice(),
          hiddenControls: instProfile.hiddenControls.slice(),
          inputAssumptions: Object.assign({}, instProfile.inputAssumptions),
          delegatedEngine: famProfile.delegatedEngine,
          sourceRef: descriptor ? descriptor.sourceRef : null
        };
      },
      mount(containerEl, descriptor, runtimeDeps) {
        const deps = runtimeDeps || {};
        const surface = this.describeSurface(descriptor);
        if (containerEl && typeof containerEl.setAttribute === 'function') {
          containerEl.setAttribute('data-qc-stage-renderer', rendererKey);
          containerEl.setAttribute('data-qc-instrument', instrumentId);
          containerEl.setAttribute('data-qc-activity-type', activityType);
          containerEl.setAttribute('data-qc-surface-type', instProfile.surfaceType);
          containerEl.setAttribute('data-qc-notation-model', instProfile.notationModel);
        }
        if (typeof deps.onSurfaceMounted === 'function') {
          deps.onSurfaceMounted(surface, descriptor);
        }
        return {
          ok: true,
          rendererKey,
          surface
        };
      },
      unmount(containerEl, runtimeDeps) {
        const deps = runtimeDeps || {};
        if (containerEl && typeof containerEl.removeAttribute === 'function') {
          containerEl.removeAttribute('data-qc-stage-renderer');
          containerEl.removeAttribute('data-qc-surface-type');
          containerEl.removeAttribute('data-qc-notation-model');
        }
        if (typeof deps.onSurfaceUnmounted === 'function') {
          deps.onSurfaceUnmounted(rendererKey);
        }
        return { ok: true, rendererKey };
      }
    });
  }

  // Build explicit 6 × 4 renderer map (24 concrete, instrument-specific adapters)
  const RENDERER_MAP = new Map();
  Object.keys(INSTRUMENT_RENDERER_PROFILES).forEach((instId) => {
    Object.keys(ACTIVITY_FAMILY_PROFILES).forEach((actType) => {
      const adapter = createRendererAdapter(instId, actType);
      if (adapter) {
        RENDERER_MAP.set(adapter.rendererKey, adapter);
      }
    });
  });

  function hasRenderer(instrumentId, activityType) {
    return RENDERER_MAP.has(`${instrumentId}:${activityType}`);
  }

  function getRendererByKey(rendererKey) {
    if (typeof rendererKey !== 'string') return null;
    return RENDERER_MAP.get(rendererKey.trim()) || null;
  }

  function resolveRenderer(descriptor) {
    const dm = getDescriptorModule();
    if (!dm) {
      return {
        ok: false,
        code: 'DESCRIPTOR_MODULE_MISSING',
        reason: 'Activity descriptor module is not loaded',
        renderer: null,
        fallback: {
          title: 'Stage unavailable',
          message: 'Activity descriptor validation is unavailable. Return to Learn.',
          recoveryTab: 'learn'
        }
      };
    }

    const check = dm.validateActivityDescriptor(descriptor);
    if (!check.ok) {
      return {
        ok: false,
        code: check.code || 'INVALID_DESCRIPTOR',
        reason: check.errors.join('; '),
        renderer: null,
        fallback: {
          title: 'Unsupported activity',
          message: 'This activity could not be validated for Stage. Return to Learn to choose a valid activity.',
          recoveryTab: 'learn'
        }
      };
    }

    const adapter = getRendererByKey(descriptor.rendererKey);
    if (!adapter || adapter.instrumentId !== descriptor.instrumentId || adapter.activityType !== descriptor.activityType) {
      return {
        ok: false,
        code: 'UNSUPPORTED_RENDERER',
        reason: `No registered Stage renderer for "${descriptor.rendererKey}"`,
        renderer: null,
        fallback: {
          title: 'Renderer not available',
          message: `Stage does not have a registered renderer for ${descriptor.instrumentId} (${descriptor.activityType}).`,
          recoveryTab: 'learn'
        }
      };
    }

    return {
      ok: true,
      code: null,
      reason: null,
      renderer: adapter,
      fallback: null
    };
  }

  function listRegisteredKeys() {
    return Array.from(RENDERER_MAP.keys());
  }

  function getInstrumentProfile(instrumentId) {
    return INSTRUMENT_RENDERER_PROFILES[instrumentId] || null;
  }

  function getActivityProfile(activityType) {
    return ACTIVITY_FAMILY_PROFILES[activityType] || null;
  }

  const stageRenderersModule = Object.freeze({
    INSTRUMENT_RENDERER_PROFILES,
    ACTIVITY_FAMILY_PROFILES,
    hasRenderer,
    getRendererByKey,
    resolveRenderer,
    listRegisteredKeys,
    getInstrumentProfile,
    getActivityProfile
  });

  QCoach.stageRenderers = stageRenderersModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = stageRenderersModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
