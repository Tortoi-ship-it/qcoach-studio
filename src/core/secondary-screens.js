/**
 * QCoach Studio — M5.9 Secondary & Onboarding Screens Controller & Renderers
 *
 * Implements the eight bounded M5.9 secondary/onboarding screens as a faithful,
 * data-truthful presentation layer over existing authoritative engines:
 *   1. welcome               — Welcome / Onboarding (first-run guest-first entry)
 *   2. instrument-selection  — Instrument Selection (6 QCoach instruments only, local SVGs)
 *   3. my-journey            — My Journey (Grade 1–8 curriculum & prerequisite truth)
 *   4. level-readiness       — Level Readiness / Next Level Readiness (authoritative readiness ring & checklist)
 *   5. my-progress           — My Progress (Overview/Skills/Practice/Tests, real metrics & chronological trend)
 *   6. achievements          — Achievements (catalogue, real counts, family filters, honest trust/sync badges)
 *   7. settings              — Settings (recomposed existing Settings drawer behind three-dot menu)
 *   8. coach-preferences     — Coach Preferences (dedicated surface inside Settings, account/guest isolated)
 *
 * Non-negotiable guardrails:
 * - Four primary destinations only (Learn, Songs, Stage, Tuner). Never modifies VALID_TABS or TAB_VIEW_IDS.
 * - Zero new localStorage keys, zero derived metric caches, zero DB/schema/RLS/RPC changes.
 * - Zero fabricated metrics, readiness percentages, achievements, milestones, or chart points.
 * - Preserves originating primary tab, return context, focus restoration, and Stage playback/audio lifecycle.
 * - Marks background views inert & aria-hidden while a secondary screen is active; never exposes Stage controls.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  function getPracticeInsightsModule() {
    if (QCoach && QCoach.practiceInsights) return QCoach.practiceInsights;
    if (typeof require === 'function') {
      try { return require('./practice-insights.js'); } catch (_) {}
    }
    return null;
  }

  const SECONDARY_SCREEN_IDS = Object.freeze([
    'welcome',
    'instrument-selection',
    'my-journey',
    'level-readiness',
    'my-progress',
    'achievements',
    'settings',
    'coach-preferences',
    'guided-path',
    'skill-gym',
    'challenges'
  ]);

  // M5.9 R1.3 Reviewed deterministic Triads allowlist (explicit triad-focused drills only; zero loose substring matching)
  const TRIAD_DRILL_ALLOWLIST_BY_INSTRUMENT = Object.freeze({
    piano: Object.freeze(['drill-ch-c', 'drill-ch-am', 'drill-ch-f', 'drill-ch-g', 'drill-ch-dm', 'drill-wu-buzz']),
    harmonium: Object.freeze(['drill-ch-c', 'drill-ch-am', 'drill-ch-f', 'drill-ch-g', 'drill-ch-dm', 'drill-wu-buzz']),
    ukulele: Object.freeze([]),
    guitar: Object.freeze([]),
    bass: Object.freeze([]),
    harmonica: Object.freeze([])
  });

  const SKILL_GYM_CATEGORY_META = Object.freeze({
    chords: Object.freeze({ label: 'Chords', icon: '◈', desc: 'Chord shapes, voicings and clean tone' }),
    transitions: Object.freeze({ label: 'Transitions', icon: '⇄', desc: 'Smooth chord-to-chord changes in time' }),
    strumming: Object.freeze({ label: 'Strumming', bassLabel: 'Plucking & Groove', keysLabel: 'Rhythm & Groove', icon: '≋', desc: 'Beat-aligned rhythm and groove patterns' }),
    warmup: Object.freeze({ label: 'Warm-Up', icon: '☀', desc: 'Finger dexterity, control and tone prep' }),
    scales: Object.freeze({ label: 'Scales & Melody', icon: '♪', desc: 'Melodic accuracy, scales and phrasing' }),
    earkeys: Object.freeze({ label: 'Ear & Keys', icon: '◉', desc: 'Ear training, intervals and musical keys' }),
    songs: Object.freeze({ label: 'Song Practice', icon: '♫', desc: 'Applied musical phrases and song drills' }),
    triads: Object.freeze({ label: 'Triads', icon: '△', desc: 'Focused major and minor triad voicings' })
  });

  const SUPPORTED_INSTRUMENTS = Object.freeze([
    Object.freeze({ id: 'ukulele', name: 'Ukulele', fullName: 'Concert Ukulele', subtitle: '4-String · G-C-E-A', svg: './assets/illustrations/ukulele.svg', artwork: './assets/instruments/ukulele.png' }),
    Object.freeze({ id: 'guitar', name: 'Guitar', fullName: 'Acoustic Guitar', subtitle: '6-String · Capo & TAB', svg: './assets/illustrations/guitar.svg', artwork: './assets/instruments/guitar.png' }),
    Object.freeze({ id: 'piano', name: 'Piano', fullName: 'Worship Piano', subtitle: '2-Octave Keys · LH+RH', svg: './assets/illustrations/piano.svg', artwork: './assets/instruments/piano.png' }),
    Object.freeze({ id: 'bass', name: 'Bass', fullName: '4-String Bass', subtitle: 'E-A-D-G · Root & 5th', svg: './assets/illustrations/bass.svg', artwork: './assets/instruments/bass.png' }),
    Object.freeze({ id: 'harmonica', name: 'Harmonica', fullName: 'Diatonic Harmonica', subtitle: '10-Hole Blow/Draw · C', svg: './assets/illustrations/harmonica.svg', artwork: './assets/instruments/harmonica.png' }),
    Object.freeze({ id: 'harmonium', name: 'Harmonium', fullName: 'Worship Harmonium', subtitle: 'Keys + Sargam · Bellows', svg: './assets/illustrations/harmonium.svg', artwork: './assets/instruments/harmonium.png' })
  ]);

  const ACHIEVEMENT_FAMILY_FILTERS = Object.freeze([
    Object.freeze({ id: 'all', label: 'All', families: null }),
    Object.freeze({ id: 'learning', label: 'Learning', families: Object.freeze(['musical_milestone']) }),
    Object.freeze({ id: 'practice', label: 'Practice', families: Object.freeze(['practice_consistency']) }),
    Object.freeze({ id: 'improvement', label: 'Improvement', families: Object.freeze(['improvement']) }),
    Object.freeze({ id: 'personal_best', label: 'Personal Bests', families: Object.freeze(['personal_best']) })
  ]);

  const PROGRESS_TABS = Object.freeze([
    Object.freeze({ id: 'overview', label: 'Overview' }),
    Object.freeze({ id: 'skills', label: 'Skills' }),
    Object.freeze({ id: 'practice', label: 'Practice' }),
    Object.freeze({ id: 'tests', label: 'Tests' })
  ]);

  const SCREEN_TRACEABILITY = Object.freeze({
    welcome: Object.freeze({
      screenId: 'welcome',
      title: 'Welcome',
      entryPoint: 'Genuine first-run onboarding (QCoach.onboarding.shouldShowOnboarding)',
      dataOwner: 'QCoach.onboarding',
      storageScope: 'Existing onboarding keys (guest-local / account-scoped)',
      classification: 'A'
    }),
    'instrument-selection': Object.freeze({
      screenId: 'instrument-selection',
      title: 'Choose your instrument',
      entryPoint: 'First-run Get Started CTA & Settings -> My Learning Setup',
      dataOwner: 'QCoach.onboarding + QCoach.storage + QCoach.instruments',
      storageScope: 'qcoach_guest_active_instrument_v1 (guest) / qcoach_acct_<uid>_active_instrument_v1 (account)',
      classification: 'A'
    }),
    'my-journey': Object.freeze({
      screenId: 'my-journey',
      title: 'My Journey',
      entryPoint: 'Learn -> My Journey shortcut tile & Your Progress disclosure',
      dataOwner: 'QCOACH_GRADE_SPECS + QCoach.dashboard + proficiency_v6 + drill_scorecards_v2',
      storageScope: 'Account- and instrument-scoped',
      classification: 'A'
    }),
    'level-readiness': Object.freeze({
      screenId: 'level-readiness',
      title: 'Next Level Readiness',
      entryPoint: 'Learn -> Next Level Readiness shortcut tile & readiness bar card',
      dataOwner: 'getLearnStats() (authoritative readinessPct, pillars, gradeSpec, cleanRuns) + QCoach.dashboard.computeNextRecommendedAction',
      storageScope: 'Account- and instrument-scoped',
      classification: 'A'
    }),
    'my-progress': Object.freeze({
      screenId: 'my-progress',
      title: 'My Progress',
      entryPoint: 'Learn -> Your Progress card (View All) & Your Progress disclosure',
      dataOwner: 'QCoach.dashboard + song_progress_v1 + QCoach.achievementEngine + QCoach.assessmentStore + QCoach.coach.longitudinalEngine',
      storageScope: 'Account- and instrument-scoped',
      classification: 'A/C (chronological trend requires >=2 real timestamped attempts; honest empty state otherwise)'
    }),
    achievements: Object.freeze({
      screenId: 'achievements',
      title: 'Achievements',
      entryPoint: 'Learn -> Achievements & Milestones shortcut tile & disclosure View Details',
      dataOwner: 'QCoach.achievementCatalogue + QCoach.achievementEngine + QCoach.achievementStore + QCoach.achievementUi',
      storageScope: 'qcoach_m5_guest_* (guest) / qcoach_m5_acct_<uid>_* (account)',
      classification: 'A'
    }),
    settings: Object.freeze({
      screenId: 'settings',
      title: 'Settings',
      entryPoint: 'Shared top header three-dot menu (#btnOpenSettingsDrawer)',
      dataOwner: 'Existing Settings drawer controls, QCoach.config.APP_META, QCoach.onboarding, QCoach.coachSpeech',
      storageScope: 'Existing preference keys (no new keys)',
      classification: 'B'
    }),
    'coach-preferences': Object.freeze({
      screenId: 'coach-preferences',
      title: 'Coach Preferences',
      entryPoint: 'Settings -> Coach Preferences section',
      dataOwner: 'QCoach.coachSpeech (getModality / setModality / speechEngine)',
      storageScope: 'qcoach_coach_modality_v1 (guest) / qcoach_coach_modality_v1:user:<uid> (account)',
      classification: 'B'
    }),
    'guided-path': Object.freeze({
      screenId: 'guided-path',
      title: 'Guided Path',
      entryPoint: 'Learn -> Guided Path shortcut tile',
      dataOwner: 'QCOACH_GRADE_SPECS + active syllabus guidedUnits/drillLibrary + QCoach.dashboard + drill_scorecards_v2',
      storageScope: 'Account- and instrument-scoped',
      classification: 'A'
    }),
    'skill-gym': Object.freeze({
      screenId: 'skill-gym',
      title: 'Skill Gym',
      entryPoint: 'Learn -> Skill Gym shortcut tile',
      dataOwner: 'Active instrument syllabus drillLibrary + reviewed TRIAD_DRILL_ALLOWLIST_BY_INSTRUMENT + drill_scorecards_v2',
      storageScope: 'Account- and instrument-scoped',
      classification: 'A'
    }),
    challenges: Object.freeze({
      screenId: 'challenges',
      title: 'Challenges',
      entryPoint: 'Learn -> Challenges shortcut tile',
      dataOwner: 'QCoach.challenges + QCoach.rhythmGrid + active instrument syllabus (session-local results only)',
      storageScope: 'In-memory session only (zero new persistence keys)',
      classification: 'A'
    })
  });

  // Active controller state (in-memory only — zero localStorage persistence)
  const controllerState = {
    activeScreenId: null,
    fromTab: 'learn',
    returnContext: null,
    triggerEl: null,
    selectedInstrumentDraft: 'ukulele',
    activeProgressTab: 'overview',
    activeAchievementFilter: 'all',
    selectedSkillGymCategory: null,
    lastSkillGymReturn: null,
    lastGuidedPathReturn: null,
    selectedChallengeId: null,
    challengeUiMode: 'index', // 'index' | 'detail' | 'active' | 'result'
    challengeTimerId: null,
    challengePromptIndex: 0,
    lastChallengeResult: null,
    backgroundSnapshots: [],
    historyPushed: false,
    keyHandler: null,
    popstateHandler: null
  };

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function isValidScreenId(screenId) {
    return typeof screenId === 'string' && SECONDARY_SCREEN_IDS.includes(screenId.trim().toLowerCase());
  }

  function getScreenTraceability() {
    return SCREEN_TRACEABILITY;
  }

  function getActiveSecondaryScreen() {
    if (!controllerState.activeScreenId) return null;
    return {
      screenId: controllerState.activeScreenId,
      fromTab: controllerState.fromTab,
      returnContext: controllerState.returnContext
    };
  }

  // =========================================================================
  // PURE VIEW-MODEL BUILDERS (100% READ-ONLY OVER AUTHORITATIVE SOURCES)
  // =========================================================================

  function buildWelcomeViewModel(ctx) {
    const c = ctx || {};
    const isSignedIn = Boolean(c.user && c.user.id);
    const shouldShowFirstRun = typeof c.shouldShowOnboarding === 'boolean'
      ? c.shouldShowOnboarding
      : Boolean(QCoach.onboarding && typeof QCoach.onboarding.shouldShowOnboarding === 'function'
        ? QCoach.onboarding.shouldShowOnboarding({
            user: c.user || null,
            storage: c.storage,
            cloudLearningState: c.cloudLearningState || null,
            cloudHasScorecards: Boolean(c.cloudHasScorecards)
          })
        : false);

    return {
      screenId: 'welcome',
      brandTitle: (QCoach.config && QCoach.config.APP_META && QCoach.config.APP_META.displayName) || 'QCoach',
      headline: 'Your Personal Music Learning Companion',
      heroIllustration: './assets/illustrations/guitar.svg',
      benefits: [
        { id: 'step-by-step', icon: 'cap', text: 'Step-by-step learning' },
        { id: 'songs', icon: 'note', text: 'Practise and play songs' },
        { id: 'progress', icon: 'chart', text: 'Track your progress' },
        { id: 'coach', icon: 'coach', text: 'Guidance from your Coach' }
      ],
      primaryCtaLabel: 'Get Started',
      skipCtaLabel: isSignedIn ? 'Skip for Now' : 'Continue as Guest (Skip)',
      showSignInLink: !isSignedIn,
      isSignedIn,
      shouldShowFirstRun
    };
  }

  function buildInstrumentSelectionViewModel(ctx) {
    const c = ctx || {};
    const activeInst = (typeof c.activeInstrumentId === 'string' && c.activeInstrumentId.trim())
      ? c.activeInstrumentId.trim().toLowerCase()
      : 'ukulele';
    const validIds = SUPPORTED_INSTRUMENTS.map((i) => i.id);
    const selectedId = validIds.includes(activeInst) ? activeInst : 'ukulele';
    const isSignedIn = Boolean(c.user && c.user.id);
    return {
      screenId: 'instrument-selection',
      brandTitle: (QCoach.config && QCoach.config.APP_META && QCoach.config.APP_META.displayName) || 'QCoach',
      heading: 'Choose your instrument',
      subtitle: 'Pick the instrument you want to learn or practise.',
      instruments: SUPPORTED_INSTRUMENTS.map((inst) => ({
        ...inst,
        selected: inst.id === selectedId
      })),
      selectedInstrumentId: selectedId,
      continueCtaLabel: 'Continue',
      isSignedIn,
      scopeNote: isSignedIn
        ? 'Saved to your account. You can change instruments anytime in Settings → My Learning Setup.'
        : 'Saved on this device in guest mode. No account required to start learning.'
    };
  }

  function hasCanonicalGradeSpecs(specs) {
    if (!specs || typeof specs !== 'object') return false;
    for (let g = 1; g <= 8; g++) {
      const entry = specs[g] || specs[String(g)];
      if (!entry || typeof entry !== 'object' || typeof entry.label !== 'string' || !entry.label.trim()) {
        return false;
      }
    }
    return true;
  }

  function buildMyJourneyViewModel(ctx) {
    const c = ctx || {};
    const gradeSpecs = (c.gradeSpecs && typeof c.gradeSpecs === 'object')
      ? c.gradeSpecs
      : ((typeof root.QCOACH_GRADE_SPECS !== 'undefined' && root.QCOACH_GRADE_SPECS && typeof root.QCOACH_GRADE_SPECS === 'object')
        ? root.QCOACH_GRADE_SPECS
        : null);

    if (!hasCanonicalGradeSpecs(gradeSpecs)) {
      return {
        screenId: 'my-journey',
        title: 'My Journey',
        instrumentId: c.instrumentId || 'ukulele',
        instrumentLabel: c.instrumentLabel || 'Ukulele',
        hasCanonicalCurriculum: false,
        unavailableReason: 'Canonical Grade 1–8 curriculum data is unavailable for this session. Reload QCoach or switch to an active instrument syllabus to view your grade journey.',
        verifiedGrade: null,
        currentMilestone: null,
        milestones: [],
        totalLessons: 0,
        doneLessons: 0,
        hasSyllabusUnits: false
      };
    }

    const stats = c.learnStats || {};
    const verifiedGrade = Math.max(1, Math.min(8, Number(stats.verifiedGrade) || 1));
    const gradeAttainments = (stats.gradeAttainments && typeof stats.gradeAttainments === 'object')
      ? stats.gradeAttainments
      : {};
    const syllabus = c.syllabus || null;
    const scorecards = (c.scorecards && typeof c.scorecards === 'object') ? c.scorecards : {};
    const dash = QCoach.dashboard || null;

    const guidedUnits = (syllabus && Array.isArray(syllabus.guidedUnits))
      ? [...syllabus.guidedUnits].sort((a, b) => (Number(a.unit) || 0) - (Number(b.unit) || 0))
      : [];

    const milestones = [];
    for (let g = 1; g <= 8; g++) {
      const spec = gradeSpecs[g] || gradeSpecs[String(g)];
      const parts = String(spec.label || `Grade ${g}`).split('·').map((s) => s.trim());
      const gradeLabel = parts[0] || `Grade ${g}`;
      const rankTitle = parts[1] || '';
      const unitObj = guidedUnits.find((u) => Number(u.unit) === g) || null;
      const lessonIds = (unitObj && Array.isArray(unitObj.lessonIds)) ? unitObj.lessonIds : [];
      let passedLessons = 0;
      for (const lid of lessonIds) {
        if (dash && typeof dash.isDrillPassed === 'function') {
          if (dash.isDrillPassed(lid, scorecards)) passedLessons += 1;
        } else if (scorecards[lid] && scorecards[lid].passed === true) {
          passedLessons += 1;
        }
      }
      const unitCompleted = unitObj && dash && typeof dash.isUnitCompleted === 'function'
        ? dash.isUnitCompleted(unitObj, syllabus, scorecards, verifiedGrade)
        : (g < verifiedGrade);

      const isCompleted = g < verifiedGrade || Boolean(unitCompleted && g < verifiedGrade);
      const isCurrent = g === verifiedGrade;
      const status = isCompleted ? 'completed' : (isCurrent ? 'current' : 'locked');
      const attainment = gradeAttainments[String(g)] || gradeAttainments[g] || null;

      milestones.push({
        grade: g,
        gradeLabel,
        rankTitle,
        fullLabel: spec.label || `Grade ${g}`,
        unitTitle: unitObj && unitObj.title ? unitObj.title : null,
        lessonsDone: passedLessons,
        lessonsTotal: lessonIds.length,
        status,
        attainment: typeof attainment === 'string' ? attainment : (attainment && attainment.band ? attainment.band : null),
        prerequisiteSatisfied: g <= verifiedGrade
      });
    }

    const totalLessons = milestones.reduce((acc, m) => acc + m.lessonsTotal, 0);
    const doneLessons = milestones.reduce((acc, m) => acc + m.lessonsDone, 0);

    return {
      screenId: 'my-journey',
      title: 'My Journey',
      instrumentId: c.instrumentId || 'ukulele',
      instrumentLabel: c.instrumentLabel || 'Ukulele',
      hasCanonicalCurriculum: true,
      unavailableReason: null,
      verifiedGrade,
      currentMilestone: milestones.find((m) => m.grade === verifiedGrade) || milestones[0],
      milestones,
      totalLessons,
      doneLessons,
      hasSyllabusUnits: guidedUnits.length > 0
    };
  }

  function flattenDrillLibrary(drillLibrary) {
    const byId = new Map();
    if (!drillLibrary || typeof drillLibrary !== 'object') return byId;
    Object.keys(drillLibrary).forEach((catKey) => {
      const list = drillLibrary[catKey];
      if (!Array.isArray(list)) return;
      list.forEach((d) => {
        if (d && d.id) byId.set(String(d.id), { ...d, _categoryKey: catKey });
      });
    });
    return byId;
  }

  function buildGuidedPathViewModel(ctx) {
    const c = ctx || {};
    const instId = (typeof c.instrumentId === 'string' && c.instrumentId.trim()) ? c.instrumentId.trim().toLowerCase() : 'ukulele';
    const instLabel = c.instrumentLabel || (SUPPORTED_INSTRUMENTS.find((i) => i.id === instId)?.name) || 'Ukulele';
    const gradeSpecs = (c.gradeSpecs && typeof c.gradeSpecs === 'object')
      ? c.gradeSpecs
      : ((typeof root.QCOACH_GRADE_SPECS !== 'undefined' && root.QCOACH_GRADE_SPECS) ? root.QCOACH_GRADE_SPECS : null);
    const syllabus = c.syllabus || null;
    const guidedUnits = (syllabus && Array.isArray(syllabus.guidedUnits))
      ? [...syllabus.guidedUnits].sort((a, b) => (Number(a.unit) || 0) - (Number(b.unit) || 0))
      : [];

    if (!hasCanonicalGradeSpecs(gradeSpecs) || guidedUnits.length === 0) {
      return {
        screenId: 'guided-path',
        title: 'Guided Path',
        instrumentId: instId,
        instrumentLabel: instLabel,
        hasCanonicalCurriculum: false,
        unavailableReason: 'Canonical Grade 1–8 Guided Path curriculum is currently unavailable for this instrument.',
        verifiedGrade: null,
        units: [],
        doneLessons: 0,
        totalLessons: 0
      };
    }

    const stats = c.learnStats || {};
    const verifiedGrade = Math.max(1, Math.min(8, Number(stats.verifiedGrade) || 1));
    const gradeAttainments = (stats.gradeAttainments && typeof stats.gradeAttainments === 'object') ? stats.gradeAttainments : {};
    const scorecards = (c.scorecards && typeof c.scorecards === 'object') ? c.scorecards : {};
    const dash = QCoach.dashboard || null;
    const drillsById = flattenDrillLibrary(syllabus.drillLibrary);

    let totalLessons = 0;
    let doneLessons = 0;
    const units = guidedUnits.map((u) => {
      const unitNum = Number(u.unit) || 1;
      const spec = gradeSpecs[unitNum] || gradeSpecs[String(unitNum)] || { label: `Grade ${unitNum}` };
      const lessonIds = Array.isArray(u.lessonIds) ? u.lessonIds : [];
      const unlocked = unitNum <= verifiedGrade;
      const attainmentRaw = gradeAttainments[String(unitNum)] || gradeAttainments[unitNum] || null;
      const attainment = typeof attainmentRaw === 'string' ? attainmentRaw : (attainmentRaw && attainmentRaw.band ? attainmentRaw.band : null);

      let unitDone = 0;
      const lessons = lessonIds.map((lid, idx) => {
        const drillObj = drillsById.get(String(lid)) || null;
        const passed = (dash && typeof dash.isDrillPassed === 'function')
          ? Boolean(dash.isDrillPassed(lid, scorecards))
          : Boolean(scorecards[lid] && scorecards[lid].passed === true);
        if (passed) unitDone += 1;
        return {
          id: String(lid),
          order: idx + 1,
          title: (drillObj && drillObj.title) ? drillObj.title : String(lid),
          focus: (drillObj && drillObj.focus) ? drillObj.focus : '',
          bpm: (drillObj && drillObj.bpm) ? Number(drillObj.bpm) : null,
          meter: (drillObj && drillObj.meter) ? String(drillObj.meter) : '4/4',
          passed,
          launchable: unlocked && Boolean(drillObj),
          drill: drillObj
        };
      });
      totalLessons += lessons.length;
      doneLessons += unitDone;

      const status = unitNum < verifiedGrade ? 'completed' : (unitNum === verifiedGrade ? 'current' : 'locked');
      return {
        unit: unitNum,
        gradeLabel: spec.label || `Grade ${unitNum}`,
        title: u.title || `Unit ${unitNum}`,
        status,
        unlocked,
        attainment,
        doneCount: unitDone,
        totalCount: lessons.length,
        lessons
      };
    });

    return {
      screenId: 'guided-path',
      title: 'Guided Path',
      instrumentId: instId,
      instrumentLabel: instLabel,
      hasCanonicalCurriculum: true,
      unavailableReason: null,
      verifiedGrade,
      units,
      doneLessons,
      totalLessons
    };
  }

  function resolveCategoryDisplayLabel(catKey, instrumentId) {
    const meta = SKILL_GYM_CATEGORY_META[catKey];
    if (!meta) return catKey.charAt(0).toUpperCase() + catKey.slice(1);
    if (catKey === 'strumming') {
      if (instrumentId === 'bass') return meta.bassLabel;
      if (instrumentId === 'piano' || instrumentId === 'harmonium' || instrumentId === 'harmonica') return meta.keysLabel;
    }
    return meta.label;
  }

  function buildSkillGymCategoriesViewModel(ctx) {
    const c = ctx || {};
    const instId = (typeof c.instrumentId === 'string' && c.instrumentId.trim()) ? c.instrumentId.trim().toLowerCase() : 'ukulele';
    const instLabel = c.instrumentLabel || (SUPPORTED_INSTRUMENTS.find((i) => i.id === instId)?.name) || 'Ukulele';
    const syllabus = c.syllabus || null;
    const drillLibrary = (syllabus && syllabus.drillLibrary && typeof syllabus.drillLibrary === 'object') ? syllabus.drillLibrary : null;
    const scorecards = (c.scorecards && typeof c.scorecards === 'object') ? c.scorecards : {};
    const dash = QCoach.dashboard || null;

    if (!drillLibrary) {
      return {
        screenId: 'skill-gym',
        title: 'Skill Gym',
        instrumentId: instId,
        instrumentLabel: instLabel,
        hasDrillLibrary: false,
        unavailableReason: 'Skill Gym drills are currently unavailable for this instrument.',
        categories: []
      };
    }

    const categories = [];
    const drillsById = flattenDrillLibrary(drillLibrary);

    Object.keys(drillLibrary).forEach((catKey) => {
      const list = drillLibrary[catKey];
      if (!Array.isArray(list) || list.length === 0) return;
      const validDrills = list.filter((d) => d && d.id);
      if (validDrills.length === 0) return;
      const meta = SKILL_GYM_CATEGORY_META[catKey] || { icon: '◆', desc: 'Practice drills' };
      let passedCount = 0;
      validDrills.forEach((d) => {
        const ok = (dash && typeof dash.isDrillPassed === 'function')
          ? Boolean(dash.isDrillPassed(d.id, scorecards))
          : Boolean(scorecards[d.id] && scorecards[d.id].passed === true);
        if (ok) passedCount += 1;
      });
      categories.push({
        key: catKey,
        label: resolveCategoryDisplayLabel(catKey, instId),
        icon: meta.icon,
        description: meta.desc,
        drillCount: validDrills.length,
        passedCount,
        isDerivedFilter: false
      });
    });

    const triadAllowlist = TRIAD_DRILL_ALLOWLIST_BY_INSTRUMENT[instId] || [];
    const triadDrills = triadAllowlist.map((id) => drillsById.get(id)).filter(Boolean);
    if (triadDrills.length > 0) {
      let triadPassed = 0;
      triadDrills.forEach((d) => {
        const ok = (dash && typeof dash.isDrillPassed === 'function')
          ? Boolean(dash.isDrillPassed(d.id, scorecards))
          : Boolean(scorecards[d.id] && scorecards[d.id].passed === true);
        if (ok) triadPassed += 1;
      });
      const tMeta = SKILL_GYM_CATEGORY_META.triads;
      categories.push({
        key: 'triads',
        label: tMeta.label,
        icon: tMeta.icon,
        description: tMeta.desc,
        drillCount: triadDrills.length,
        passedCount: triadPassed,
        isDerivedFilter: true,
        includedDrillIds: triadDrills.map((d) => d.id)
      });
    }

    return {
      screenId: 'skill-gym',
      title: 'Skill Gym',
      instrumentId: instId,
      instrumentLabel: instLabel,
      hasDrillLibrary: categories.length > 0,
      unavailableReason: categories.length > 0 ? null : 'No Skill Gym categories are available for this instrument.',
      categories
    };
  }

  function buildSkillGymCategoryDrillsViewModel(ctx, categoryKey) {
    const c = ctx || {};
    const instId = (typeof c.instrumentId === 'string' && c.instrumentId.trim()) ? c.instrumentId.trim().toLowerCase() : 'ukulele';
    const instLabel = c.instrumentLabel || (SUPPORTED_INSTRUMENTS.find((i) => i.id === instId)?.name) || 'Ukulele';
    const syllabus = c.syllabus || null;
    const drillLibrary = (syllabus && syllabus.drillLibrary && typeof syllabus.drillLibrary === 'object') ? syllabus.drillLibrary : null;
    const scorecards = (c.scorecards && typeof c.scorecards === 'object') ? c.scorecards : {};
    const dash = QCoach.dashboard || null;
    const normCat = typeof categoryKey === 'string' ? categoryKey.trim().toLowerCase() : '';

    if (!drillLibrary || !normCat) {
      return {
        screenId: 'skill-gym',
        categoryKey: normCat,
        categoryLabel: resolveCategoryDisplayLabel(normCat || 'drills', instId),
        instrumentId: instId,
        instrumentLabel: instLabel,
        hasDrills: false,
        unavailableReason: 'No drills are available in this category for the active instrument.',
        drills: []
      };
    }

    let rawList = [];
    if (normCat === 'triads') {
      const drillsById = flattenDrillLibrary(drillLibrary);
      const allowlist = TRIAD_DRILL_ALLOWLIST_BY_INSTRUMENT[instId] || [];
      rawList = allowlist.map((id) => drillsById.get(id)).filter(Boolean);
    } else if (Array.isArray(drillLibrary[normCat])) {
      rawList = drillLibrary[normCat].filter((d) => d && d.id);
    }

    const drills = rawList.map((d) => {
      const passed = (dash && typeof dash.isDrillPassed === 'function')
        ? Boolean(dash.isDrillPassed(d.id, scorecards))
        : Boolean(scorecards[d.id] && scorecards[d.id].passed === true);
      return {
        id: String(d.id),
        title: d.title || String(d.id),
        focus: d.focus || '',
        bpm: d.bpm ? Number(d.bpm) : null,
        meter: d.meter ? String(d.meter) : '4/4',
        strumCode: d.strumCode ? String(d.strumCode) : null,
        passed,
        drill: d
      };
    });

    return {
      screenId: 'skill-gym',
      categoryKey: normCat,
      categoryLabel: resolveCategoryDisplayLabel(normCat, instId),
      instrumentId: instId,
      instrumentLabel: instLabel,
      hasDrills: drills.length > 0,
      unavailableReason: drills.length > 0 ? null : `No ${resolveCategoryDisplayLabel(normCat, instId)} drills are available for ${instLabel}.`,
      drills
    };
  }

  function buildLevelReadinessViewModel(ctx) {
    const c = ctx || {};
    const stats = c.learnStats || null;
    const nextAction = c.nextAction || null;

    if (!stats || typeof stats !== 'object' || !stats.gradeSpec) {
      return {
        screenId: 'level-readiness',
        title: 'Next Level Readiness',
        hasAuthoritativeData: false,
        readinessPct: null,
        statusLabel: 'Unavailable',
        targetExplanation: 'Complete a guided practice run to begin measuring your readiness for the next grade.',
        checklist: [],
        ctaLabel: (nextAction && nextAction.ctaLabel) || 'Continue Learning',
        nextActionTitle: (nextAction && nextAction.title) || null
      };
    }

    const verifiedGrade = Math.max(1, Math.min(8, Number(stats.verifiedGrade) || 1));
    const rPct = Math.max(0, Math.min(100, Math.round(Number(stats.readinessPct) || 0)));
    const spec = stats.gradeSpec;
    const req = spec.req || { precision: 65, timing: 60, fluency: 60, reading: 0 };
    const pillars = stats.pillars || { precision: 0, timing: 0, fluency: 0, reading: 0, samples: 0 };
    const hasSamples = Number(pillars.samples) > 0;
    const cleanRuns = Math.max(0, Number(stats.cleanRuns) || 0);
    const minCleanRuns = Math.max(1, Number(spec.minCleanRuns) || 6);

    const rawNextLabel = (stats.tier && stats.tier.nextLabel) ? String(stats.tier.nextLabel).trim() : '';
    const formattedNextTarget = rawNextLabel
      ? (/^Grade\s+\d/i.test(rawNextLabel) ? rawNextLabel : `Grade ${Math.min(8, verifiedGrade + 1)} · ${rawNextLabel}`)
      : `Grade ${Math.min(8, verifiedGrade + 1)}`;
    const targetExplanation = verifiedGrade >= 8
      ? 'Grade 8 · Maestro — Building Distinction mastery'
      : (hasSamples || cleanRuns > 0
        ? `Working toward ${formattedNextTarget}`
        : `Complete guided drills in Grade ${verifiedGrade} to measure readiness for ${formattedNextTarget}.`);

    const checklist = [
      {
        id: 'coursework',
        label: `Grade ${verifiedGrade} Coursework (${cleanRuns} / ${minCleanRuns} clean runs)`,
        met: cleanRuns >= minCleanRuns,
        currentValue: `${cleanRuns}/${minCleanRuns}`,
        targetValue: `${minCleanRuns} clean runs`
      },
      {
        id: 'precision',
        label: `Precision (${hasSamples ? `${pillars.precision}%` : 'No data yet'} · Target ≥${req.precision}%)`,
        met: hasSamples && Number(pillars.precision) >= Number(req.precision),
        currentValue: hasSamples ? `${pillars.precision}%` : '—',
        targetValue: `≥${req.precision}%`
      },
      {
        id: 'timing',
        label: `Timing (${hasSamples ? `${pillars.timing}%` : 'No data yet'} · Target ≥${req.timing}%)`,
        met: hasSamples && Number(pillars.timing) >= Number(req.timing),
        currentValue: hasSamples ? `${pillars.timing}%` : '—',
        targetValue: `≥${req.timing}%`
      },
      {
        id: 'fluency',
        label: `Fluency (${hasSamples ? `${pillars.fluency}%` : 'No data yet'} · Target ≥${req.fluency}%)`,
        met: hasSamples && Number(pillars.fluency) >= Number(req.fluency),
        currentValue: hasSamples ? `${pillars.fluency}%` : '—',
        targetValue: `≥${req.fluency}%`
      }
    ];

    if (Number(req.reading) > 0) {
      const readVal = Number(pillars.reading) || 0;
      checklist.push({
        id: 'reading',
        label: `Sight-Reading (${readVal > 0 ? `${readVal}%` : 'No data yet'} · Target ≥${req.reading}%)`,
        met: readVal >= Number(req.reading),
        currentValue: readVal > 0 ? `${readVal}%` : '—',
        targetValue: `≥${req.reading}%`
      });
    }

    return {
      screenId: 'level-readiness',
      title: 'Next Level Readiness',
      hasAuthoritativeData: true,
      hasSamples: hasSamples || cleanRuns > 0,
      verifiedGrade,
      readinessPct: rPct,
      statusLabel: (hasSamples || cleanRuns > 0) ? 'Ready' : 'Not started',
      targetExplanation,
      promotionBlocker: stats.promotionBlocker
        ? (typeof stats.promotionBlocker === 'string'
          ? stats.promotionBlocker
          : (Array.isArray(stats.promotionBlocker.missing) && stats.promotionBlocker.missing.length
            ? `To advance to ${stats.promotionBlocker.targetLabel || formattedNextTarget}: ${stats.promotionBlocker.missing.join(' · ')}`
            : null))
        : null,
      checklist,
      ctaLabel: (nextAction && nextAction.ctaLabel) || 'Continue Learning',
      nextActionTitle: (nextAction && nextAction.title) || null
    };
  }

  function buildMyProgressViewModel(ctx) {
    const c = ctx || {};
    const instrumentId = c.instrumentId || 'ukulele';
    const progressSnap = c.progressSnapshot || { completedGuidedDrills: 0, totalGuidedDrills: 0 };
    const doneLessons = Math.max(0, Number(progressSnap.completedGuidedDrills) || 0);
    const totalLessons = Math.max(0, Number(progressSnap.totalGuidedDrills) || 0);
    const overallPct = totalLessons > 0 ? Math.min(100, Math.round((doneLessons / totalLessons) * 100)) : 0;

    const songProgressMap = (c.songProgressMap && typeof c.songProgressMap === 'object') ? c.songProgressMap : {};
    const songsPlayedCount = Object.keys(songProgressMap).filter((k) => {
      const entry = songProgressMap[k];
      if (!entry) return false;
      if (typeof entry === 'number') return entry > 0;
      if (typeof entry === 'object') return Boolean(entry.plays > 0 || entry.bestScore > 0 || entry.completed || entry.lastPlayedAt);
      return Boolean(entry);
    }).length;

    const m5Snapshot = c.achievementSnapshot || {};
    const consistency = m5Snapshot.consistency || {};
    const learnStats = c.learnStats || {};
    const piMod = getPracticeInsightsModule();
    const canonicalInsights = (piMod && typeof piMod.computePracticeRetentionInsights === 'function')
      ? piMod.computePracticeRetentionInsights({
          instrumentId,
          user: c.user || null,
          qualifyingEvents: Array.isArray(c.qualifyingEvents) ? c.qualifyingEvents : [],
          achievementConsistency: consistency,
          fallbackStreakDays: learnStats.streak,
          longitudinalSnapshot: c.longitudinalSnapshot || null,
          now: c.now,
          todayKey: c.todayKey
        })
      : null;
    const pSum = canonicalInsights ? canonicalInsights.practiceSummary : null;
    const streakDays = pSum
      ? pSum.currentStreakDays
      : (Number.isFinite(Number(consistency.currentStreakDays))
        ? Math.max(0, Number(consistency.currentStreakDays))
        : Math.max(0, Number(learnStats.streak) || 0));

    const assessments = Array.isArray(c.assessmentAttempts) ? c.assessmentAttempts : [];
    const testsTakenCount = assessments.length;

    // Chronological trend points: strictly derived from real timestamped assessment attempts
    // or M5.8 longitudinal engine snapshot — NEVER fabricated.
    const validDatedAttempts = assessments
      .filter((a) => a && typeof a === 'object' && (a.completedAt || a.timestamp || a.createdAt))
      .map((a) => {
        const tsRaw = a.completedAt || a.timestamp || a.createdAt;
        const ms = Date.parse(tsRaw);
        const score = Number.isFinite(Number(a.overallScore))
          ? Number(a.overallScore)
          : (Number.isFinite(Number(a.scorePct)) ? Number(a.scorePct) : (Number.isFinite(Number(a.score)) ? Number(a.score) : null));
        return {
          ms,
          iso: Number.isFinite(ms) ? new Date(ms).toISOString() : null,
          dateLabel: Number.isFinite(ms) ? new Date(ms).toISOString().slice(5, 10) : '',
          score: score !== null ? Math.max(0, Math.min(100, Math.round(score))) : null,
          label: a.taskTitle || a.drillTitle || a.rubricId || 'Assessment',
          mode: a.mode || 'guided',
          confidence: a.confidenceLevel || a.confidence || null
        };
      })
      .filter((p) => Number.isFinite(p.ms) && p.score !== null)
      .sort((a, b) => a.ms - b.ms);

    // Optional M5.8 longitudinal trend status (read-only)
    let longitudinalStatus = null;
    if (c.longitudinalSnapshot && typeof c.longitudinalSnapshot === 'object') {
      longitudinalStatus = c.longitudinalSnapshot.overallStatus || c.longitudinalSnapshot.status || null;
    }

    const pillars = (learnStats && learnStats.pillars) || { precision: 0, timing: 0, fluency: 0, reading: 0, samples: 0 };

    return {
      screenId: 'my-progress',
      title: 'My Progress',
      instrumentId,
      instrumentLabel: c.instrumentLabel || 'Ukulele',
      scopeLabel: (c.user && c.user.id) ? 'Account · Instrument-scoped' : 'Guest (This device) · Instrument-scoped',
      metrics: {
        lessonsDone: doneLessons,
        lessonsTotal: totalLessons,
        lessonsText: totalLessons > 0 ? `${doneLessons} / ${totalLessons}` : '0 / 0',
        songsPlayed: songsPlayedCount,
        streakDays,
        testsTaken: testsTakenCount,
        overallPct
      },
      trend: {
        points: validDatedAttempts.slice(-10),
        hasEnoughPoints: validDatedAttempts.length >= 2,
        unit: 'Score (%)',
        timeBasis: 'Chronological assessment attempts (UTC date)',
        longitudinalStatus
      },
      skills: {
        hasSamples: Number(pillars.samples) > 0,
        samples: Number(pillars.samples) || 0,
        precision: Number(pillars.precision) || 0,
        timing: Number(pillars.timing) || 0,
        fluency: Number(pillars.fluency) || 0,
        reading: Number(pillars.reading) || 0,
        verifiedGrade: Number(learnStats.verifiedGrade) || 1,
        tierLabel: (learnStats.tier && learnStats.tier.label) || 'Grade 1 · Novice'
      },
      practice: {
        currentStreakDays: streakDays,
        bestStreakDays: pSum ? pSum.bestStreakDays : (consistency.bestStreakDays != null ? Number(consistency.bestStreakDays) : null),
        qualifyingDaysLast7: pSum ? pSum.qualifyingDaysLast7 : (Number(consistency.qualifyingDaysLast7) || 0),
        qualifyingDaysLast30: pSum ? pSum.qualifyingDaysLast30 : (Number(consistency.qualifyingDaysLast30) || 0),
        totalQualifyingDays: pSum ? pSum.totalQualifyingDays : (Number(consistency.totalQualifyingDays) || 0),
        completedActivitiesLast7: pSum ? pSum.completedActivitiesLast7 : 0,
        completedActivitiesLast30: pSum ? pSum.completedActivitiesLast30 : 0,
        totalCompletedActivities: pSum ? pSum.totalCompletedActivities : 0,
        lastPracticedDate: pSum ? pSum.lastPracticedDate : null,
        effortPoints: Number(learnStats.effortPoints) || 0,
        dailyRuns: Math.min(3, Number(learnStats.dailyRuns) || 0)
      },
      insights: canonicalInsights,
      tests: validDatedAttempts.slice().reverse().slice(0, 12)
    };
  }

  function buildAchievementsViewModel(ctx) {
    const c = ctx || {};
    const snapshot = c.achievementSnapshot || { isGuest: !(c.user && c.user.id), awards: [], progress: [], consistency: {} };
    const awards = Array.isArray(snapshot.awards) ? snapshot.awards : [];
    const progress = Array.isArray(snapshot.progress) ? snapshot.progress : [];
    const cat = QCoach.achievementCatalogue || null;
    const defs = (cat && Array.isArray(cat.ACHIEVEMENT_DEFINITIONS)) ? cat.ACHIEVEMENT_DEFINITIONS : [];
    const defById = new Map(defs.map((d) => [d.id, d]));

    const activeFilter = ACHIEVEMENT_FAMILY_FILTERS.some((f) => f.id === c.filterId) ? c.filterId : 'all';
    const filterDef = ACHIEVEMENT_FAMILY_FILTERS.find((f) => f.id === activeFilter) || ACHIEVEMENT_FAMILY_FILTERS[0];

    const enrichedAwards = awards.map((a) => {
      const def = defById.get(a.achievementId) || null;
      const family = a.family || (def && def.family) || 'musical_milestone';
      const trustInfo = (cat && typeof cat.getTrustDisplay === 'function')
        ? cat.getTrustDisplay(a.trustClass)
        : { code: a.trustClass || 'guest_local', label: 'On this device', icon: '📱', isVerifiedPerformance: false };
      let trustLabel = trustInfo.label;
      if (a.trustClass === 'client_reported' && a.syncState === 'local_pending') {
        trustLabel = 'Pending sync (self-reported)';
      }
      return {
        awardKey: a.awardKey || a.achievementId,
        achievementId: a.achievementId,
        title: a.title || (def && def.title) || 'Achievement',
        rationale: a.rationale || (def && def.explanationTemplate) || '',
        family,
        instrumentId: a.instrumentId || null,
        trustClass: a.trustClass || (snapshot.isGuest ? 'guest_local' : 'client_reported'),
        trustLabel,
        trustIcon: trustInfo.icon,
        isVerifiedPerformance: Boolean(trustInfo.isVerifiedPerformance),
        syncState: a.syncState || null,
        origin: a.origin || null,
        localDate: a.localDate || (a.awardedAt ? String(a.awardedAt).slice(0, 10) : ''),
        unlocked: true
      };
    });

    const filteredAwards = filterDef.families
      ? enrichedAwards.filter((a) => filterDef.families.includes(a.family))
      : enrichedAwards;

    const unlockedIds = new Set(enrichedAwards.map((a) => a.achievementId));
    const lockedCatalog = defs
      .filter((d) => !unlockedIds.has(d.id))
      .filter((d) => !filterDef.families || filterDef.families.includes(d.family))
      .map((d) => ({
        achievementId: d.id,
        title: d.title,
        family: d.family,
        scope: d.scope,
        unlocked: false,
        hint: d.family === 'practice_consistency'
          ? (d.explanationTemplate || 'Complete qualifying practice days.')
          : 'Earned from qualifying practice and assessment evidence.'
      }));

    const syncBanner = (QCoach.achievementUi && typeof QCoach.achievementUi.formatSyncStatusBanner === 'function')
      ? QCoach.achievementUi.formatSyncStatusBanner(snapshot, null)
      : {
          state: snapshot.isGuest ? 'guest_local' : 'synced',
          icon: snapshot.isGuest ? '📱' : '☁️',
          text: snapshot.isGuest
            ? 'On this device — guest achievements stay local unless you sign in and choose to import them.'
            : 'Account achievements synced.'
        };

    return {
      screenId: 'achievements',
      title: 'Achievements',
      isGuest: Boolean(snapshot.isGuest),
      totalUnlocked: enrichedAwards.length,
      unlockedSummaryText: `${enrichedAwards.length} Achievement${enrichedAwards.length === 1 ? '' : 's'} Unlocked`,
      activeFilter,
      filters: ACHIEVEMENT_FAMILY_FILTERS,
      syncBanner,
      awards: filteredAwards,
      lockedCatalog,
      nextMilestones: progress.slice(0, 5)
    };
  }

  function buildCoachPreferencesViewModel(ctx) {
    const c = ctx || {};
    const cs = QCoach.coachSpeech || null;
    const modality = (cs && typeof cs.getModality === 'function')
      ? cs.getModality({ user: c.user || null, storage: c.storage })
      : 'voice_text';
    const isSignedIn = Boolean(c.user && c.user.id);
    return {
      screenId: 'coach-preferences',
      title: 'Coach Preferences',
      modality,
      options: [
        { value: 'voice_text', label: 'Voice + Text', badge: 'Default', description: 'Spoken guidance paired with matching visible captions.' },
        { value: 'voice_only', label: 'Voice Only', badge: null, description: 'Spoken cues with screen-reader transcript preserved.' },
        { value: 'text_only', label: 'Text Only', badge: null, description: 'Quiet visual captions only — no device speech.' }
      ],
      scopeNote: isSignedIn
        ? 'Account-scoped preference — isolated from guest mode and other accounts.'
        : 'Saved locally on this device for guest mode.',
      parityNote: 'One primary QCoach teacher across all six instruments. Every spoken cue has matching visible text and never interrupts active playing.'
    };
  }

  // =========================================================================
  // SVG ARTWORK HELPERS (100% LOCAL, ZERO REMOTE NETWORK CALLS)
  // =========================================================================

  function renderBenefitIconSvg(kind) {
    if (kind === 'cap') {
      return '<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M12 3L2 8.5l10 5.5 10-5.5L12 3z"/><path stroke-linecap="round" stroke-linejoin="round" d="M6 11v5.5c0 1.7 2.7 3 6 3s6-1.3 6-3V11"/></svg>';
    }
    if (kind === 'note') {
      return '<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>';
    }
    if (kind === 'chart') {
      return '<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M4 19h16M7 16v-5M12 16V8M17 16v-8"/></svg>';
    }
    return '<svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path stroke-linecap="round" stroke-linejoin="round" d="M5 20a7 7 0 0114 0"/></svg>';
  }

  function renderTrophySvg() {
    return `
      <svg class="qc-sec-trophy-svg" viewBox="0 0 120 96" role="img" aria-label="Achievements trophy" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="qcTrophyGold" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#FDE047"/>
            <stop offset="55%" stop-color="#F59E0B"/>
            <stop offset="100%" stop-color="#B45309"/>
          </linearGradient>
        </defs>
        <path d="M26 70c-10-10-12-26-4-38M22 60c-6-6-7-16-2-24M94 70c10-10 12-26 4-38M98 60c6-6 7-16 2-24" fill="none" stroke="#D97706" stroke-width="3" stroke-linecap="round" opacity="0.85"/>
        <path d="M40 20h40v18c0 12-8.5 21-20 21s-20-9-20-21V20z" fill="url(#qcTrophyGold)" stroke="#92400E" stroke-width="2"/>
        <path d="M40 26h-9c0 10 4 16 11 16M80 26h9c0 10-4 16-11 16" fill="none" stroke="#F59E0B" stroke-width="4" stroke-linecap="round"/>
        <rect x="54" y="58" width="12" height="14" rx="2" fill="url(#qcTrophyGold)"/>
        <rect x="42" y="72" width="36" height="8" rx="4" fill="url(#qcTrophyGold)" stroke="#92400E" stroke-width="1.5"/>
        <path d="M48 26c0 9 3 18 8 23" fill="none" stroke="#FEF9C3" stroke-width="2.5" stroke-linecap="round" opacity="0.7"/>
      </svg>
    `;
  }

  function renderJourneyMountainSvg(vm) {
    // Winding mountain trail with real Grade 1..8 nodes along the ascent
    const nodeCoords = [
      { x: 96,  y: 356 }, // Grade 1
      { x: 186, y: 316 }, // Grade 2
      { x: 112, y: 274 }, // Grade 3
      { x: 214, y: 232 }, // Grade 4
      { x: 126, y: 188 }, // Grade 5
      { x: 220, y: 146 }, // Grade 6
      { x: 144, y: 102 }, // Grade 7
      { x: 188, y: 58  }  // Grade 8
    ];

    const nodesHtml = vm.milestones.map((m, idx) => {
      const pt = nodeCoords[idx] || { x: 160, y: 60 };
      const isCur = m.status === 'current';
      const isDone = m.status === 'completed';
      const fill = isCur ? 'var(--qc-color-success)' : (isDone ? 'var(--qc-color-accent)' : 'var(--qc-color-surface-raised)');
      const stroke = isCur ? '#FEF08A' : (isDone ? 'var(--qc-color-accent-hover)' : 'var(--qc-color-border-strong)');
      const textX = pt.x < 160 ? pt.x + 22 : pt.x - 22;
      const anchor = pt.x < 160 ? 'start' : 'end';
      const symbol = isDone ? '✓' : (isCur ? '●' : '🔒');
      const statusSuffix = m.attainment ? ` · ${m.attainment}` : (isCur ? ' · Current' : '');
      return `
        <g class="qc-journey-node qc-journey-node--${m.status}" data-grade="${m.grade}">
          ${isCur ? `<circle cx="${pt.x}" cy="${pt.y}" r="20" fill="var(--qc-color-accent)" opacity="0.28"/>` : ''}
          <circle cx="${pt.x}" cy="${pt.y}" r="${isCur ? 14 : 11}" fill="${fill}" stroke="${stroke}" stroke-width="${isCur ? 3 : 2}"/>
          <text x="${pt.x}" y="${pt.y + 4}" text-anchor="middle" font-size="${isCur ? 11 : 10}" font-weight="800" fill="${isCur || isDone ? '#111111' : 'var(--qc-color-text-muted)'}">${symbol}</text>
          <text x="${textX}" y="${pt.y - 2}" text-anchor="${anchor}" font-size="11" font-weight="800" fill="var(--qc-color-text)">${escapeHtml(m.gradeLabel)}</text>
          <text x="${textX}" y="${pt.y + 12}" text-anchor="${anchor}" font-size="9.5" font-weight="600" fill="var(--qc-color-text-muted)">${escapeHtml(m.rankTitle + statusSuffix)}</text>
        </g>
      `;
    }).join('');

    return `
      <svg class="qc-journey-svg" viewBox="0 0 320 400" role="img" aria-label="Grade 1 to Grade 8 musical journey path" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="qcJourneySky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--qc-journey-sky-top, #1e293b)"/>
            <stop offset="55%" stop-color="var(--qc-journey-sky-mid, #7c2d12)"/>
            <stop offset="100%" stop-color="var(--qc-journey-sky-bot, #f59e0b)" stop-opacity="0.35"/>
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="320" height="400" rx="18" fill="url(#qcJourneySky)"/>
        <path d="M0 240 L72 155 L146 218 L234 118 L320 205 L320 400 L0 400 Z" fill="var(--qc-journey-mtn-far, rgba(15,23,42,0.42))"/>
        <path d="M0 305 L88 232 L166 286 L252 212 L320 278 L320 400 L0 400 Z" fill="var(--qc-journey-mtn-near, rgba(15,23,42,0.68))"/>
        <path d="M96 356 C150 342, 200 330, 186 316 C172 300, 92 292, 112 274 C132 256, 228 248, 214 232 C200 214, 108 206, 126 188 C144 170, 232 162, 220 146 C208 128, 126 120, 144 102 C158 86, 180 74, 188 58"
              fill="none" stroke="var(--qc-color-accent)" stroke-width="4" stroke-linecap="round" stroke-dasharray="6 6" opacity="0.88"/>
        ${nodesHtml}
      </svg>
    `;
  }

  function renderReadinessRingSvg(vm) {
    const pct = vm.hasAuthoritativeData && vm.readinessPct !== null ? vm.readinessPct : 0;
    const r = 64;
    const circ = 2 * Math.PI * r;
    const dashOffset = circ * (1 - pct / 100);
    const displayPct = vm.hasAuthoritativeData && vm.readinessPct !== null ? `${pct}%` : '—';
    return `
      <svg class="qc-readiness-ring-svg" viewBox="0 0 164 164" role="img" aria-label="Next Level Readiness ${escapeHtml(displayPct)}" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="qcReadinessGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="var(--qc-color-success)"/>
            <stop offset="100%" stop-color="var(--qc-color-accent)"/>
          </linearGradient>
        </defs>
        <circle cx="82" cy="82" r="${r}" fill="none" stroke="var(--qc-color-border)" stroke-width="14"/>
        <circle cx="82" cy="82" r="${r}" fill="none" stroke="url(#qcReadinessGrad)" stroke-width="14" stroke-linecap="round"
                stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${dashOffset.toFixed(1)}"
                transform="rotate(-90 82 82)"/>
        <text x="82" y="79" text-anchor="middle" font-size="30" font-weight="900" fill="var(--qc-color-text)">${escapeHtml(displayPct)}</text>
        <text x="82" y="101" text-anchor="middle" font-size="12" font-weight="700" fill="var(--qc-color-text-muted)">${escapeHtml(vm.statusLabel)}</text>
      </svg>
    `;
  }

  function renderProgressTrendSvg(trend) {
    if (!trend || !trend.hasEnoughPoints || !Array.isArray(trend.points) || trend.points.length < 2) {
      return `
        <div class="qc-sec-empty-chart" data-progress-chart-state="insufficient">
          <p class="text-xs font-bold" style="color: var(--qc-color-text);">Not enough chronological data yet</p>
          <p class="text-[11px]" style="color: var(--qc-color-text-muted);">Complete at least 2 dated practice assessments on this instrument to plot a real score trend. No sample points are simulated.</p>
        </div>
      `;
    }
    const pts = trend.points;
    const w = 320;
    const h = 132;
    const padX = 24;
    const padY = 18;
    const innerW = w - padX * 2;
    const innerH = h - padY * 2 - 14;
    const coords = pts.map((p, i) => {
      const x = padX + (pts.length === 1 ? innerW / 2 : (i / (pts.length - 1)) * innerW);
      const y = padY + innerH - (p.score / 100) * innerH;
      return { x, y, score: p.score, dateLabel: p.dateLabel };
    });
    const polyline = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
    const circles = coords.map((c) => `
      <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="4" fill="var(--qc-color-accent)" stroke="var(--qc-color-surface)" stroke-width="1.5">
        <title>${escapeHtml(c.dateLabel)}: ${c.score}%</title>
      </circle>
    `).join('');
    const labels = coords.filter((_, idx) => idx === 0 || idx === coords.length - 1 || idx === Math.floor(coords.length / 2))
      .map((c) => `<text x="${c.x.toFixed(1)}" y="${h - 4}" text-anchor="middle" font-size="9" fill="var(--qc-color-text-muted)">${escapeHtml(c.dateLabel)}</text>`)
      .join('');

    return `
      <div data-progress-chart-state="plotted" data-point-count="${pts.length}">
        <svg class="w-full h-36" viewBox="0 0 ${w} ${h}" role="img" aria-label="Chronological score trend across ${pts.length} attempts" xmlns="http://www.w3.org/2000/svg">
          <line x1="${padX}" y1="${padY}" x2="${w - padX}" y2="${padY}" stroke="var(--qc-color-border)" stroke-dasharray="3 3"/>
          <line x1="${padX}" y1="${padY + innerH / 2}" x2="${w - padX}" y2="${padY + innerH / 2}" stroke="var(--qc-color-border)" stroke-dasharray="3 3"/>
          <line x1="${padX}" y1="${padY + innerH}" x2="${w - padX}" y2="${padY + innerH}" stroke="var(--qc-color-border)"/>
          <polyline fill="none" stroke="var(--qc-color-accent)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" points="${polyline}"/>
          ${circles}
          ${labels}
        </svg>
        <p class="text-[10px] font-mono" style="color: var(--qc-color-text-muted);">${escapeHtml(trend.unit)} · ${escapeHtml(trend.timeBasis)}</p>
      </div>
    `;
  }

  // =========================================================================
  // SCREEN HTML RENDERERS
  // =========================================================================

  function renderSecondaryTopBar(title, opts) {
    const o = opts || {};
    const showBack = o.showBack !== false;
    return `
      <header class="qc-sec-topbar">
        ${showBack
          ? `<button type="button" id="btnQcSecondaryBack" class="qc-sec-back-btn" aria-label="Go back">
               <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7"/></svg>
             </button>`
          : '<span class="w-10" aria-hidden="true"></span>'}
        <h2 id="qcSecondaryScreenHeading" tabindex="-1" class="qc-sec-title">${escapeHtml(title)}</h2>
        <span class="w-10 shrink-0" aria-hidden="true"></span>
      </header>
    `;
  }

  function renderWelcomeHtml(vm) {
    const benefitsHtml = vm.benefits.map((b) => `
      <li class="qc-welcome-benefit-row">
        <span class="qc-welcome-benefit-icon">${renderBenefitIconSvg(b.icon)}</span>
        <span class="text-sm font-semibold" style="color: var(--qc-color-text);">${escapeHtml(b.text)}</span>
      </li>
    `).join('');

    return `
      <div class="qc-sec-screen qc-sec-welcome" data-secondary-screen="welcome">
        <div class="qc-welcome-shell">
          <div class="qc-welcome-brand">
            <span class="qc-brand-wordmark text-xl">${escapeHtml(vm.brandTitle)}<svg class="w-5 h-5" style="color: var(--qc-color-accent);" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3v10.55A4 4 0 1014 17V7h4V3h-6z"/></svg></span>
          </div>
          <div class="qc-welcome-layout">
            <div class="qc-welcome-hero-col">
              <h2 id="qcSecondaryScreenHeading" tabindex="-1" class="qc-welcome-headline">${escapeHtml(vm.headline)}</h2>
              <div class="qc-welcome-art-wrap">
                <img src="${escapeHtml(vm.heroIllustration)}" alt="Acoustic instrument illustration" class="qc-welcome-art" width="180" height="180"/>
              </div>
            </div>
            <div class="qc-welcome-copy-col">
              <ul class="qc-welcome-benefits" aria-label="What you can do with QCoach">${benefitsHtml}</ul>
              <div class="space-y-2.5 pt-2">
                <button type="button" id="btnQcWelcomeGetStarted" class="qc-sec-primary-cta w-full">${escapeHtml(vm.primaryCtaLabel)}</button>
                <div class="flex flex-wrap items-center justify-between gap-2 text-xs pt-1">
                  <button type="button" id="btnQcWelcomeSkip" class="qc-sec-subtle-btn">${escapeHtml(vm.skipCtaLabel)}</button>
                  ${vm.showSignInLink ? '<button type="button" id="btnQcWelcomeSignIn" class="qc-sec-link-btn">Sign In to Sync Progress</button>' : ''}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderInstrumentSelectionHtml(vm) {
    const cardsHtml = vm.instruments.map((inst) => `
      <button type="button"
              class="qc-inst-choice-card ${inst.selected ? 'qc-inst-choice-card--selected' : ''}"
              data-sec-inst="${escapeHtml(inst.id)}"
              aria-pressed="${inst.selected ? 'true' : 'false'}"
              aria-label="Select ${escapeHtml(inst.fullName)}">
        <span class="qc-inst-check-badge" aria-hidden="true">✓</span>
        <img src="${escapeHtml(inst.svg)}" alt="" class="qc-inst-choice-svg" width="68" height="68"/>
        <span class="qc-inst-choice-name">${escapeHtml(inst.name)}</span>
        <span class="qc-inst-choice-sub">${escapeHtml(inst.subtitle)}</span>
      </button>
    `).join('');

    return `
      <div class="qc-sec-screen qc-sec-inst-selection" data-secondary-screen="instrument-selection">
        ${renderSecondaryTopBar(vm.brandTitle, { showBack: true })}
        <div class="qc-sec-body space-y-4">
          <div class="text-center space-y-1">
            <h3 class="text-xl font-black tracking-tight" style="color: var(--qc-color-text);">${escapeHtml(vm.heading)}</h3>
            <p class="text-xs sm:text-sm" style="color: var(--qc-color-text-muted);">${escapeHtml(vm.subtitle)}</p>
          </div>
          <div class="qc-inst-choice-grid" role="group" aria-label="Choose your instrument">
            ${cardsHtml}
          </div>
          <div class="space-y-2 pt-1 max-w-md mx-auto w-full">
            <button type="button" id="btnQcInstContinue" class="qc-sec-primary-cta w-full">${escapeHtml(vm.continueCtaLabel)}</button>
            <p class="text-[11px] text-center" style="color: var(--qc-color-text-muted);">${escapeHtml(vm.scopeNote)}</p>
          </div>
        </div>
      </div>
    `;
  }

  function renderMyJourneyHtml(vm) {
    if (!vm || vm.hasCanonicalCurriculum === false || !Array.isArray(vm.milestones) || vm.milestones.length === 0) {
      return `
        <div class="qc-sec-screen qc-sec-journey" data-secondary-screen="my-journey" data-canonical-curriculum="unavailable">
          ${renderSecondaryTopBar((vm && vm.title) || 'My Journey')}
          <div class="qc-sec-body">
            <div class="qc-sec-card space-y-2 py-6 text-center" role="status" data-journey-unavailable="true">
              <div class="text-xs font-mono font-bold uppercase" style="color: var(--qc-color-warning-text);">Curriculum Unavailable</div>
              <div class="text-base font-black" style="color: var(--qc-color-text);">Canonical Grade 1–8 curriculum data is not loaded</div>
              <p class="text-xs max-w-md mx-auto" style="color: var(--qc-color-text-muted);">${escapeHtml((vm && vm.unavailableReason) || 'Canonical Grade 1–8 curriculum data is currently unavailable.')}</p>
            </div>
          </div>
        </div>
      `;
    }
    const listHtml = vm.milestones.map((m) => {
      const badgeText = m.status === 'completed'
        ? (m.attainment || 'Completed')
        : (m.status === 'current' ? 'Current Grade' : 'Locked');
      const lessonInfo = m.lessonsTotal > 0 ? `${m.lessonsDone}/${m.lessonsTotal} lessons` : 'Curriculum stage';
      return `
        <li class="qc-journey-row qc-journey-row--${m.status}" data-journey-grade="${m.grade}" data-journey-status="${m.status}">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="qc-journey-row-dot" aria-hidden="true">${m.status === 'completed' ? '✓' : (m.status === 'current' ? '●' : '🔒')}</span>
            <div class="min-w-0">
              <div class="text-xs sm:text-sm font-black truncate" style="color: var(--qc-color-text);">${escapeHtml(m.fullLabel)}</div>
              <div class="text-[11px] truncate" style="color: var(--qc-color-text-muted);">${escapeHtml(m.unitTitle ? `${m.unitTitle} · ${lessonInfo}` : lessonInfo)}</div>
            </div>
          </div>
          <span class="qc-journey-status-pill qc-journey-status-pill--${m.status}">${escapeHtml(badgeText)}</span>
        </li>
      `;
    }).join('');

    return `
      <div class="qc-sec-screen qc-sec-journey" data-secondary-screen="my-journey">
        ${renderSecondaryTopBar(vm.title)}
        <div class="qc-sec-body qc-sec-split-layout">
          <div class="qc-sec-card qc-journey-canvas-card">
            <div class="flex items-center justify-between gap-2 pb-2">
              <span class="text-xs font-mono font-bold uppercase" style="color: var(--qc-color-text-muted);">${escapeHtml(vm.instrumentLabel)} · Grade 1–8</span>
              <span class="text-xs font-mono font-bold" style="color: var(--qc-color-accent-text);" data-journey-lessons="${vm.doneLessons}/${vm.totalLessons}">${vm.doneLessons} / ${vm.totalLessons} lessons</span>
            </div>
            ${renderJourneyMountainSvg(vm)}
          </div>
          <div class="space-y-3 min-w-0">
            <div class="qc-sec-card space-y-1.5">
              <div class="text-xs font-mono font-bold uppercase" style="color: var(--qc-color-text-muted);">Where You Are Now</div>
              <div class="text-base font-black" style="color: var(--qc-color-text);" data-journey-current-grade="${vm.verifiedGrade}">${escapeHtml(vm.currentMilestone.fullLabel)}</div>
              <p class="text-xs" style="color: var(--qc-color-text-muted);">Future grades unlock only when prerequisite units or grade checks are genuinely passed.</p>
            </div>
            <ul class="space-y-2" aria-label="Grade 1 to Grade 8 milestones">${listHtml}</ul>
          </div>
        </div>
      </div>
    `;
  }

  function renderGuidedPathHtml(vm) {
    if (!vm || !vm.hasCanonicalCurriculum || !Array.isArray(vm.units) || vm.units.length === 0) {
      return `
        <div class="qc-sec-screen qc-sec-guided-path" data-secondary-screen="guided-path" data-guided-path-unavailable="true">
          ${renderSecondaryTopBar((vm && vm.title) || 'Guided Path')}
          <div class="qc-sec-body">
            <div class="qc-sec-card space-y-2 py-6 text-center" role="status">
              <div class="text-xs font-mono font-bold uppercase" style="color: var(--qc-color-warning-text);">Curriculum Unavailable</div>
              <div class="text-base font-black" style="color: var(--qc-color-text);">Guided Path data is not loaded</div>
              <p class="text-xs max-w-md mx-auto" style="color: var(--qc-color-text-muted);">${escapeHtml((vm && vm.unavailableReason) || 'Canonical curriculum data is unavailable.')}</p>
            </div>
          </div>
        </div>
      `;
    }

    const unitsHtml = vm.units.map((u) => {
      const statusText = u.status === 'completed'
        ? (u.attainment || 'Completed')
        : (u.status === 'current' ? 'Current Grade' : 'Locked');
      const lessonsHtml = u.lessons.map((l) => `
        <li class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border" style="background: var(--qc-color-surface-subtle); border-color: var(--qc-color-border);">
          <div class="min-w-0 flex-1">
            <div class="text-xs sm:text-sm font-bold truncate" style="color: var(--qc-color-text);">${l.order}. ${escapeHtml(l.title)}</div>
            <div class="text-[11px] truncate" style="color: var(--qc-color-text-muted);">${escapeHtml([l.focus, l.bpm ? `${l.bpm} BPM` : '', l.meter].filter(Boolean).join(' · '))}</div>
          </div>
          ${l.launchable
            ? `<button type="button" class="min-h-[36px] px-3 py-1 rounded-full text-xs font-extrabold shrink-0" style="background: var(--qc-color-accent); color: var(--qc-color-accent-contrast);" data-guided-lesson-id="${escapeHtml(l.id)}">${l.passed ? 'Replay' : 'Start'}</button>`
            : `<span class="text-[11px] font-mono font-bold shrink-0" style="color: var(--qc-color-text-muted);">🔒 Locked</span>`
          }
        </li>
      `).join('');

      return `
        <section class="qc-sec-card space-y-2.5" data-guided-unit="${u.unit}" data-unit-status="${u.status}">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="min-w-0">
              <div class="text-xs font-mono font-bold uppercase" style="color: var(--qc-color-accent-text);">${escapeHtml(u.gradeLabel)}</div>
              <h2 class="text-sm sm:text-base font-black" style="color: var(--qc-color-text);">${escapeHtml(u.title)}</h2>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              <span class="text-xs font-mono font-bold" style="color: var(--qc-color-text-muted);">${u.doneCount}/${u.totalCount}</span>
              <span class="qc-journey-status-pill qc-journey-status-pill--${u.status}">${escapeHtml(statusText)}</span>
            </div>
          </div>
          <ul class="space-y-1.5" aria-label="${escapeHtml(u.gradeLabel)} lessons">${lessonsHtml}</ul>
        </section>
      `;
    }).join('');

    return `
      <div class="qc-sec-screen qc-sec-guided-path" data-secondary-screen="guided-path" data-instrument="${escapeHtml(vm.instrumentId)}">
        ${renderSecondaryTopBar(`${vm.title} · ${vm.instrumentLabel}`)}
        <div class="qc-sec-body space-y-3">
          <div class="qc-sec-card flex flex-wrap items-center justify-between gap-2">
            <div>
              <div class="text-xs font-mono font-bold uppercase" style="color: var(--qc-color-text-muted);">Canonical Grade 1–8 Curriculum</div>
              <div class="text-sm sm:text-base font-black" style="color: var(--qc-color-text);">${escapeHtml(vm.instrumentLabel)} · Grade ${vm.verifiedGrade}</div>
            </div>
            <span class="text-xs font-mono font-bold" style="color: var(--qc-color-accent-text);">${vm.doneLessons} / ${vm.totalLessons} lessons passed</span>
          </div>
          ${unitsHtml}
        </div>
      </div>
    `;
  }

  function renderSkillGymHtml(catVm, drillsVm) {
    if (drillsVm && drillsVm.categoryKey) {
      const listHtml = drillsVm.hasDrills
        ? drillsVm.drills.map((d) => `
            <li class="qc-sec-card flex items-center justify-between gap-3" data-skill-drill-row="${escapeHtml(d.id)}">
              <div class="min-w-0 flex-1 space-y-0.5">
                <div class="flex items-center gap-2">
                  <span class="text-sm font-black truncate" style="color: var(--qc-color-text);">${escapeHtml(d.title)}</span>
                  ${d.passed ? `<span class="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full" style="background: var(--qc-color-success-soft); color: var(--qc-color-success-text);">Passed</span>` : ''}
                </div>
                <p class="text-xs" style="color: var(--qc-color-text-muted);">${escapeHtml([d.focus, d.bpm ? `${d.bpm} BPM` : '', d.meter].filter(Boolean).join(' · '))}</p>
              </div>
              <button type="button" class="min-h-[40px] px-3.5 py-1.5 rounded-full text-xs font-extrabold shrink-0" style="background: var(--qc-color-accent); color: var(--qc-color-accent-contrast);" data-skill-drill-id="${escapeHtml(d.id)}" data-skill-category="${escapeHtml(drillsVm.categoryKey)}">▶ Practice</button>
            </li>
          `).join('')
        : `<li class="qc-sec-card text-xs text-center py-6" data-skill-gym-unavailable="true" style="color: var(--qc-color-text-muted);">${escapeHtml(drillsVm.unavailableReason || 'No drills available.')}</li>`;

      return `
        <div class="qc-sec-screen qc-sec-skill-gym" data-secondary-screen="skill-gym" data-skill-gym-view="category-drills" data-skill-category="${escapeHtml(drillsVm.categoryKey)}" data-instrument="${escapeHtml(drillsVm.instrumentId)}">
          <header class="qc-sec-topbar">
            <button type="button" id="btnQcSkillGymBackToIndex" class="qc-sec-back-btn" aria-label="Back to Skill Gym categories" title="Back to Skill Gym categories">‹</button>
            <h1 id="qcSecondaryScreenHeading" tabindex="-1" class="qc-sec-topbar-title">${escapeHtml(drillsVm.categoryLabel)} · ${escapeHtml(drillsVm.instrumentLabel)}</h1>
            <button type="button" id="btnQcSecondaryBack" class="qc-sec-back-btn" aria-label="Close Skill Gym">✕</button>
          </header>
          <div class="qc-sec-body space-y-3">
            <div class="text-xs font-mono font-bold uppercase" style="color: var(--qc-color-text-muted);">${drillsVm.drills.length} ${drillsVm.drills.length === 1 ? 'drill' : 'drills'} in ${escapeHtml(drillsVm.categoryLabel)}</div>
            <ul class="space-y-2" aria-label="${escapeHtml(drillsVm.categoryLabel)} drills">${listHtml}</ul>
          </div>
        </div>
      `;
    }

    if (!catVm || !catVm.hasDrillLibrary || !Array.isArray(catVm.categories) || catVm.categories.length === 0) {
      return `
        <div class="qc-sec-screen qc-sec-skill-gym" data-secondary-screen="skill-gym" data-skill-gym-view="index" data-skill-gym-unavailable="true">
          ${renderSecondaryTopBar((catVm && catVm.title) || 'Skill Gym')}
          <div class="qc-sec-body">
            <div class="qc-sec-card space-y-2 py-6 text-center" role="status">
              <div class="text-xs font-mono font-bold uppercase" style="color: var(--qc-color-warning-text);">Unavailable</div>
              <div class="text-base font-black" style="color: var(--qc-color-text);">No Skill Gym drills available</div>
              <p class="text-xs max-w-md mx-auto" style="color: var(--qc-color-text-muted);">${escapeHtml((catVm && catVm.unavailableReason) || 'Active instrument drill library is empty.')}</p>
            </div>
          </div>
        </div>
      `;
    }

    const cardsHtml = catVm.categories.map((cat) => `
      <button type="button" class="qc-sec-card text-left space-y-1.5 transition hover:opacity-95" data-skill-category-btn="${escapeHtml(cat.key)}" data-drill-count="${cat.drillCount}">
        <div class="flex items-center justify-between gap-2">
          <span class="text-lg" aria-hidden="true" style="color: var(--qc-color-accent);">${escapeHtml(cat.icon)}</span>
          <span class="text-xs font-mono font-bold px-2 py-0.5 rounded-full" style="background: var(--qc-color-surface-subtle); color: var(--qc-color-text-muted);">${cat.drillCount} drills</span>
        </div>
        <div class="text-sm sm:text-base font-black" style="color: var(--qc-color-text);">${escapeHtml(cat.label)}</div>
        <p class="text-xs" style="color: var(--qc-color-text-muted);">${escapeHtml(cat.description)}</p>
        <div class="text-[11px] font-mono font-bold" style="color: var(--qc-color-accent-text);">${cat.passedCount} / ${cat.drillCount} passed →</div>
      </button>
    `).join('');

    return `
      <div class="qc-sec-screen qc-sec-skill-gym" data-secondary-screen="skill-gym" data-skill-gym-view="index" data-instrument="${escapeHtml(catVm.instrumentId)}">
        ${renderSecondaryTopBar(`${catVm.title} · ${catVm.instrumentLabel}`)}
        <div class="qc-sec-body space-y-3">
          <p class="text-xs sm:text-sm" style="color: var(--qc-color-text-muted);">Choose a practice category for <strong>${escapeHtml(catVm.instrumentLabel)}</strong>. Every category below comes directly from your instrument's drill library.</p>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3" role="list" aria-label="Skill Gym categories">${cardsHtml}</div>
        </div>
      </div>
    `;
  }

  function buildChallengesViewModel(ctx) {
    const c = ctx || {};
    const instId = (typeof c.instrumentId === 'string' && c.instrumentId.trim()) ? c.instrumentId.trim().toLowerCase() : 'ukulele';
    const instLabel = c.instrumentLabel || (SUPPORTED_INSTRUMENTS.find((i) => i.id === instId)?.name) || 'Ukulele';
    const chMod = QCoach.challenges || null;
    const catalogue = (chMod && typeof chMod.getChallengeCatalogue === 'function')
      ? chMod.getChallengeCatalogue({ instrumentId: instId, syllabus: c.syllabus || null })
      : [];
    const ctrl = chMod && chMod.defaultController;
    const enriched = catalogue.map((item) => ({
      ...item,
      sessionResult: ctrl ? ctrl.getSessionResult(instId, item.id) : null
    }));
    return {
      screenId: 'challenges',
      title: 'Challenges',
      instrumentId: instId,
      instrumentLabel: instLabel,
      challenges: enriched,
      activeAttempt: ctrl ? ctrl.getAttemptSnapshot() : null
    };
  }

  function renderChallengesHtml(vm) {
    const selected = controllerState.selectedChallengeId
      ? vm.challenges.find((ch) => ch.id === controllerState.selectedChallengeId) || null
      : null;

    // 1. Active Attempt View
    if (selected && controllerState.challengeUiMode === 'active' && vm.activeAttempt && vm.activeAttempt.challengeId === selected.id) {
      const att = vm.activeAttempt;
      const isPaused = att.state === 'paused';
      const pIdx = controllerState.challengePromptIndex || 0;
      let promptHtml = '';
      if (selected.id === 'chord-play-60s') {
        const pool = selected.promptPool || ['C', 'G', 'Am', 'F'];
        const target = pool[pIdx % pool.length];
        const choices = pool.slice(0, 4).includes(target) ? pool.slice(0, 4) : [target, ...pool.filter((x) => x !== target).slice(0, 3)];
        promptHtml = `
          <div class="qc-sec-card space-y-3 text-center">
            <div class="text-[11px] font-mono uppercase font-bold" style="color: var(--qc-color-text-muted);">${escapeHtml(selected.measurementLabel)}</div>
            <div class="text-xs font-mono uppercase font-bold" style="color: var(--qc-color-accent-text);">Chord Identification Prompt #${pIdx + 1}</div>
            <div class="text-4xl font-black" style="color: var(--qc-color-text);" data-challenge-target="${escapeHtml(target)}">${escapeHtml(target)}</div>
            <p class="text-xs" style="color: var(--qc-color-text-muted);">Select the matching chord. Measures selected identification answers only (not acoustic instrument sound).</p>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
              ${choices.map((ch) => `<button type="button" ${isPaused ? 'disabled' : ''} class="min-h-[44px] rounded-xl border font-black text-sm" style="background: var(--qc-color-surface-subtle); border-color: var(--qc-color-border-strong); color: var(--qc-color-text);" data-challenge-choice="${escapeHtml(ch)}" data-challenge-expected="${escapeHtml(target)}" data-challenge-correct="${ch === target ? 'true' : 'false'}">${escapeHtml(ch)}</button>`).join('')}
            </div>
          </div>
        `;
      } else if (selected.id === 'rhythm-challenge') {
        const rg = QCoach.rhythmGrid;
        const model = rg ? rg.buildRhythmEvents(selected.pattern, { beatsPerBar: selected.beatsPerBar, subdivisionsPerBeat: selected.subdivisionsPerBeat, bpm: selected.bpm, instrumentId: vm.instrumentId }) : null;
        const gridHtml = model && model.supported
          ? `<div class="grid gap-1.5" style="grid-template-columns: repeat(${model.events.length}, minmax(0, 1fr));">${model.events.map((ev) => `<div class="p-1.5 rounded-lg border text-center" style="background: var(--qc-color-surface-subtle); border-color: var(--qc-color-border);"><div class="text-[10px] font-mono font-bold" style="color: ${ev.isBeat ? 'var(--qc-color-accent)' : 'var(--qc-color-text-muted)'};">${ev.countLabel}</div><div class="text-sm font-black" style="color: var(--qc-color-text);">${ev.displaySymbol}</div></div>`).join('')}</div>`
          : '';
        promptHtml = `
          <div class="qc-sec-card space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="text-xs font-mono uppercase font-bold" style="color: var(--qc-color-accent-text);">Canonical Stage Rhythm Grid · ${selected.bpm} BPM (±${selected.toleranceMs || 150}ms)</div>
              ${isPaused ? '<span class="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full" style="background: var(--qc-color-warning-soft); color: var(--qc-color-warning-text);" data-challenge-paused="true">Paused · Scoring Suspended</span>' : ''}
            </div>
            ${gridHtml}
            <p class="text-[11px]" style="color: var(--qc-color-text-muted);">Tap once per active stroke slot (skip rests). Duplicate taps on the same slot are ignored; rest or off-beat taps count as errors.</p>
            <div class="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button type="button" id="btnQcChallengeRhythmTap" ${isPaused ? 'disabled' : ''} class="min-h-[48px] px-6 py-2.5 rounded-full font-black text-sm" style="background: var(--qc-color-accent); color: var(--qc-color-accent-contrast); opacity: ${isPaused ? '0.5' : '1'};">Tap Active Stroke</button>
              <button type="button" id="btnQcChallengePauseResume" class="min-h-[44px] px-4 py-2 rounded-full border font-bold text-xs" style="background: var(--qc-color-surface-subtle); border-color: var(--qc-color-border-strong); color: var(--qc-color-text);">${isPaused ? '▶ Resume' : '⏸ Pause'}</button>
            </div>
          </div>
        `;
      } else if (selected.id === 'sight-reading-challenge') {
        const pool = selected.promptPool || [];
        const targetObj = pool[pIdx % Math.max(1, pool.length)] || { note: 'E4', clef: 'treble', staffStep: 0, ledgerSteps: [] };
        const choices = pool.slice(0, 4).some((x) => x.note === targetObj.note)
          ? pool.slice(0, 4)
          : [targetObj, ...pool.filter((x) => x.note !== targetObj.note).slice(0, 3)];
        const staffSvg = (QCoach.challenges && typeof QCoach.challenges.renderStaffNotationSvg === 'function')
          ? QCoach.challenges.renderStaffNotationSvg(targetObj)
          : '';
        const prevFb = att.lastFeedback
          ? `<div class="text-xs font-semibold px-3 py-1.5 rounded-lg" data-sight-post-feedback="true" style="background: var(--qc-color-surface-subtle); color: var(--qc-color-text-muted);">Previous prompt: ${att.lastFeedback.correct ? '✓ Correct' : '✕ Incorrect'} — Answer was <strong>${escapeHtml(att.lastFeedback.expected)}</strong></div>`
          : '';
        promptHtml = `
          <div class="qc-sec-card space-y-3 text-center">
            <div class="text-xs font-mono uppercase font-bold" style="color: var(--qc-color-accent-text);">${escapeHtml(selected.clefScopeLabel || (targetObj.clef === 'bass' ? 'Bass · Bass Clef' : 'Piano · Treble Staff'))} · Prompt ${pIdx + 1} / ${selected.targetPrompts || 6}</div>
            <div class="py-1" data-staff-notation-container="true">${staffSvg}</div>
            <p class="text-[11px]" style="color: var(--qc-color-text-muted);">Identify the note shown on the five-line staff. Answer is revealed only after you respond.</p>
            ${prevFb}
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
              ${choices.map((item) => `<button type="button" class="min-h-[44px] rounded-xl border font-black text-sm" style="background: var(--qc-color-surface-subtle); border-color: var(--qc-color-border-strong); color: var(--qc-color-text);" data-challenge-choice="${escapeHtml(item.note)}" data-challenge-expected="${escapeHtml(targetObj.note)}" data-challenge-correct="${item.note === targetObj.note ? 'true' : 'false'}">${escapeHtml(item.note)}</button>`).join('')}
            </div>
          </div>
        `;
      } else {
        promptHtml = `
          <div class="qc-sec-card space-y-3 text-center">
            <div class="inline-block text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full" data-self-reported-badge="true" style="background: var(--qc-color-warning-soft); color: var(--qc-color-warning-text);">Self-Reported Checkpoint · Not Verified Mastery</div>
            <div class="text-xs font-mono uppercase font-bold" style="color: var(--qc-color-accent-text);">Skill Checkpoint ${Math.min(att.promptsAttempted + 1, selected.targetReps || 4)} / ${selected.targetReps || 4}</div>
            <div class="text-base font-black" style="color: var(--qc-color-text);">${escapeHtml(selected.sourceDrillTitle || selected.title)}</div>
            <p class="text-xs" style="color: var(--qc-color-text-muted);">Self-reported checkpoints track your personal practice honesty only and do not create verified mastery, readiness, or achievement evidence.</p>
            <div class="flex flex-wrap justify-center gap-2 pt-1">
              <button type="button" class="min-h-[44px] px-4 py-2 rounded-full font-extrabold text-xs" style="background: var(--qc-color-accent); color: var(--qc-color-accent-contrast);" data-challenge-choice="clean" data-challenge-expected="clean" data-challenge-correct="true">✓ Self-Report: Clean</button>
              <button type="button" class="min-h-[44px] px-4 py-2 rounded-full border font-bold text-xs" style="background: var(--qc-color-surface-subtle); border-color: var(--qc-color-border-strong); color: var(--qc-color-text);" data-challenge-choice="miss" data-challenge-expected="clean" data-challenge-correct="false">✕ Self-Report: Retry Needed</button>
            </div>
          </div>
        `;
      }

      const metricsStrip = selected.id === 'rhythm-challenge'
        ? `<span>On-Time Slots: <strong>${att.scoredActiveSlotsCount || 0}</strong></span>
           <span>Off-Beat/Rest Errors: <strong>${att.restOrOffBeatTaps || 0}</strong></span>
           <span>Duplicates Ignored: <strong>${att.duplicateTapsIgnored || 0}</strong></span>`
        : `<span>Attempted: <strong>${att.promptsAttempted}</strong></span>
           <span>Correct: <strong>${att.correctResponses}</strong></span>
           <span>Errors: <strong>${att.errors}</strong></span>`;

      return `
        <div class="qc-sec-screen qc-sec-challenges" data-secondary-screen="challenges" data-challenge-view="active" data-challenge-id="${escapeHtml(selected.id)}" data-challenge-state="${escapeHtml(att.state)}" data-instrument="${escapeHtml(vm.instrumentId)}">
          <header class="qc-sec-topbar">
            <button type="button" id="btnQcChallengeCancel" class="qc-sec-back-btn" aria-label="Cancel challenge" title="Cancel challenge">✕</button>
            <h1 id="qcSecondaryScreenHeading" tabindex="-1" class="qc-sec-topbar-title">${escapeHtml(selected.title)}</h1>
            <span id="qcChallengeTimerReadout" class="text-xs font-mono font-black" style="color: var(--qc-color-accent-text);">${selected.durationMs ? (isPaused ? 'Paused' : `${Math.round(selected.durationMs / 1000)}s`) : `${att.promptsAttempted} done`}</span>
          </header>
          <div class="qc-sec-body space-y-3">
            <div class="qc-sec-card flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              ${metricsStrip}
            </div>
            ${promptHtml}
            <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button type="button" id="btnQcChallengeCancelFooter" class="min-h-[40px] px-4 py-1.5 rounded-full border text-xs font-bold" style="background: var(--qc-color-surface-subtle); border-color: var(--qc-color-border-strong); color: var(--qc-color-text);">Cancel Attempt</button>
              <button type="button" id="btnQcChallengeFinish" class="min-h-[40px] px-4 py-1.5 rounded-full text-xs font-extrabold" style="background: var(--qc-color-accent); color: var(--qc-color-accent-contrast);">Finish &amp; View Result</button>
            </div>
          </div>
        </div>
      `;
    }

    // 2. Result Summary View
    if (selected && controllerState.challengeUiMode === 'result' && controllerState.lastChallengeResult) {
      const res = controllerState.lastChallengeResult;
      const isRhythm = res.challengeId === 'rhythm-challenge';
      const isIncomplete = Boolean(res.incomplete || res.state === 'incomplete');
      const metricCardsHtml = isRhythm
        ? (isIncomplete
            ? `
            <div class="p-2.5 rounded-xl border text-center" style="background: var(--qc-color-surface-subtle); border-color: var(--qc-color-border);"><div class="text-[11px]" style="color: var(--qc-color-text-muted);">On-Time Hits</div><div class="text-lg font-black">${res.correctResponses}</div></div>
            <div class="p-2.5 rounded-xl border text-center" style="background: var(--qc-color-surface-subtle); border-color: var(--qc-color-border);"><div class="text-[11px]" style="color: var(--qc-color-text-muted);">Observed / Full</div><div class="text-sm font-black">${res.elapsedActiveSlots != null ? res.elapsedActiveSlots : 0} / ${res.expectedActiveSlots != null ? res.expectedActiveSlots : 24}</div></div>
            <div class="p-2.5 rounded-xl border text-center" style="background: var(--qc-color-surface-subtle); border-color: var(--qc-color-border);"><div class="text-[11px]" style="color: var(--qc-color-text-muted);">Missed / Errors</div><div class="text-sm font-black">${res.missedElapsedSlots != null ? res.missedElapsedSlots : 0} / ${res.restOrOffBeatTaps || 0}</div></div>
            <div class="p-2.5 rounded-xl border text-center" style="background: var(--qc-color-surface-subtle); border-color: var(--qc-color-border);"><div class="text-[11px]" style="color: var(--qc-color-text-muted);">Result Status</div><div class="text-sm font-black" style="color: var(--qc-color-warning-text);">Incomplete</div></div>
          `
            : `
            <div class="p-2.5 rounded-xl border text-center" style="background: var(--qc-color-surface-subtle); border-color: var(--qc-color-border);"><div class="text-[11px]" style="color: var(--qc-color-text-muted);">On-Time Slots</div><div class="text-lg font-black">${res.correctResponses}</div></div>
            <div class="p-2.5 rounded-xl border text-center" style="background: var(--qc-color-surface-subtle); border-color: var(--qc-color-border);"><div class="text-[11px]" style="color: var(--qc-color-text-muted);">Expected Active</div><div class="text-lg font-black">${res.expectedActiveSlots != null ? res.expectedActiveSlots : 24}</div></div>
            <div class="p-2.5 rounded-xl border text-center" style="background: var(--qc-color-surface-subtle); border-color: var(--qc-color-border);"><div class="text-[11px]" style="color: var(--qc-color-text-muted);">Missed / Errors</div><div class="text-sm font-black">${res.missedSlots || 0} / ${res.restOrOffBeatTaps || 0}</div></div>
            <div class="p-2.5 rounded-xl border text-center" style="background: var(--qc-color-surface-subtle); border-color: var(--qc-color-border);"><div class="text-[11px]" style="color: var(--qc-color-text-muted);">Accuracy</div><div class="text-lg font-black">${res.accuracyPct !== null ? `${res.accuracyPct}%` : 'No responses'}</div></div>
          `)
        : `
            <div class="p-2.5 rounded-xl border text-center" style="background: var(--qc-color-surface-subtle); border-color: var(--qc-color-border);"><div class="text-[11px]" style="color: var(--qc-color-text-muted);">Attempted</div><div class="text-lg font-black">${res.promptsAttempted}</div></div>
            <div class="p-2.5 rounded-xl border text-center" style="background: var(--qc-color-surface-subtle); border-color: var(--qc-color-border);"><div class="text-[11px]" style="color: var(--qc-color-text-muted);">Correct</div><div class="text-lg font-black">${res.correctResponses}</div></div>
            <div class="p-2.5 rounded-xl border text-center" style="background: var(--qc-color-surface-subtle); border-color: var(--qc-color-border);"><div class="text-[11px]" style="color: var(--qc-color-text-muted);">Accuracy</div><div class="text-lg font-black">${res.accuracyPct !== null ? `${res.accuracyPct}%` : 'No responses'}</div></div>
            <div class="p-2.5 rounded-xl border text-center" style="background: var(--qc-color-surface-subtle); border-color: var(--qc-color-border);"><div class="text-[11px]" style="color: var(--qc-color-text-muted);">Elapsed</div><div class="text-lg font-black">${(res.elapsedMs / 1000).toFixed(1)}s</div></div>
          `;

      return `
        <div class="qc-sec-screen qc-sec-challenges" data-secondary-screen="challenges" data-challenge-view="result" data-challenge-id="${escapeHtml(selected.id)}" data-measurement-type="${escapeHtml(res.measurementType || '')}" data-instrument="${escapeHtml(vm.instrumentId)}">
          <header class="qc-sec-topbar">
            <button type="button" id="btnQcChallengeBackToIndex" class="qc-sec-back-btn" aria-label="Back to Challenges">‹</button>
            <h1 id="qcSecondaryScreenHeading" tabindex="-1" class="qc-sec-topbar-title">Challenge Result</h1>
            <button type="button" id="btnQcSecondaryBack" class="qc-sec-back-btn" aria-label="Close Challenges">✕</button>
          </header>
          <div class="qc-sec-body space-y-3">
            <div class="qc-sec-card space-y-2.5" role="status" data-challenge-result-state="${isIncomplete ? 'incomplete' : 'completed'}">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="text-xs font-mono font-bold uppercase" style="color: ${isIncomplete ? 'var(--qc-color-warning-text)' : 'var(--qc-color-success-text)'};">${isIncomplete ? 'Incomplete Attempt' : (res.expired ? 'Time Up · Completed' : 'Attempt Completed')}</div>
                ${res.selfReported ? '<span class="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full" data-self-reported-result="true" style="background: var(--qc-color-warning-soft); color: var(--qc-color-warning-text);">Self-Reported Only</span>' : ''}
              </div>
              <h2 class="text-base font-black" style="color: var(--qc-color-text);">${escapeHtml(res.challengeTitle)} · ${escapeHtml(vm.instrumentLabel)}</h2>
              ${isIncomplete && res.incompleteNotice ? `<div class="p-2.5 rounded-xl border text-xs font-semibold" data-incomplete-notice="true" style="background: var(--qc-color-warning-soft); border-color: var(--qc-color-warning); color: var(--qc-color-warning-text);">${escapeHtml(res.incompleteNotice)}</div>` : ''}
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                ${metricCardsHtml}
              </div>
              <div class="space-y-1 pt-2 border-t text-[11px]" style="border-color: var(--qc-color-border); color: var(--qc-color-text-muted);">
                <p><strong>Measurement Type:</strong> ${escapeHtml(res.measurementLabel || res.measurementType || 'Observed Response')}</p>
                <p><strong>Score Breakdown:</strong> ${escapeHtml(res.denominatorLabel || '')}</p>
                <p><strong>What Was Measured:</strong> ${escapeHtml(res.measurementMethod || '')}</p>
                <p><strong>Limitations:</strong> ${escapeHtml(res.limitation || 'Session-local in-memory result only.')}</p>
              </div>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <button type="button" id="btnQcChallengeRetry" class="min-h-[42px] px-5 py-2 rounded-full text-xs font-extrabold" style="background: var(--qc-color-accent); color: var(--qc-color-accent-contrast);">↻ Try Again</button>
              <button type="button" id="btnQcChallengeDoneIndex" class="min-h-[42px] px-4 py-2 rounded-full border text-xs font-bold" style="background: var(--qc-color-surface-subtle); border-color: var(--qc-color-border-strong); color: var(--qc-color-text);">Back to Challenges</button>
            </div>
          </div>
        </div>
      `;
    }

    // 3. Challenge Detail / Instructions View
    if (selected && controllerState.challengeUiMode === 'detail') {
      return `
        <div class="qc-sec-screen qc-sec-challenges" data-secondary-screen="challenges" data-challenge-view="detail" data-challenge-id="${escapeHtml(selected.id)}" data-instrument="${escapeHtml(vm.instrumentId)}">
          <header class="qc-sec-topbar">
            <button type="button" id="btnQcChallengeBackToIndex" class="qc-sec-back-btn" aria-label="Back to Challenges">‹</button>
            <h1 id="qcSecondaryScreenHeading" tabindex="-1" class="qc-sec-topbar-title">${escapeHtml(selected.title)}</h1>
            <button type="button" id="btnQcSecondaryBack" class="qc-sec-back-btn" aria-label="Close Challenges">✕</button>
          </header>
          <div class="qc-sec-body space-y-3">
            <div class="qc-sec-card space-y-2.5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="text-xs font-mono font-bold uppercase" style="color: var(--qc-color-accent-text);">${escapeHtml(vm.instrumentLabel)} Challenge</div>
                <span class="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full" style="background: var(--qc-color-surface-subtle); color: var(--qc-color-text-muted);">${escapeHtml(selected.measurementLabel || '')}</span>
              </div>
              <p class="text-sm font-semibold" style="color: var(--qc-color-text);">${escapeHtml(selected.instructions)}</p>
              <p class="text-xs" style="color: var(--qc-color-text-muted);"><strong>What is measured:</strong> ${escapeHtml(selected.measurementMethod)}</p>
              <p class="text-xs" style="color: var(--qc-color-text-muted);"><strong>Limitations:</strong> ${escapeHtml(selected.limitation || '')}</p>
              ${selected.supported
                ? `<div class="pt-2"><button type="button" id="btnQcChallengeStart" class="qc-sec-primary-cta w-full">▶ Start Challenge</button></div>`
                : `<div class="p-3 rounded-xl border text-xs font-semibold" data-challenge-unavailable="true" role="status" style="background: var(--qc-color-warning-soft); border-color: var(--qc-color-warning); color: var(--qc-color-warning-text);">${escapeHtml(selected.unavailableReason || 'Not yet supported for this instrument.')}</div>`
              }
            </div>
          </div>
        </div>
      `;
    }

    // 4. Challenges Index View
    const cardsHtml = vm.challenges.map((ch) => `
      <button type="button" class="qc-sec-card text-left space-y-1.5 transition" data-challenge-select="${escapeHtml(ch.id)}" data-challenge-supported="${ch.supported ? 'true' : 'false'}">
        <div class="flex items-center justify-between gap-2">
          <span class="text-sm sm:text-base font-black" style="color: var(--qc-color-text);">${escapeHtml(ch.title)}</span>
          <span class="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full" style="background: ${ch.supported ? 'var(--qc-color-success-soft)' : 'var(--qc-color-surface-subtle)'}; color: ${ch.supported ? 'var(--qc-color-success-text)' : 'var(--qc-color-text-muted)'};">${ch.supported ? 'Available' : 'Unavailable'}</span>
        </div>
        <p class="text-xs" style="color: var(--qc-color-text-muted);">${escapeHtml(ch.supported ? ch.subtitle : (ch.unavailableReason || ch.subtitle))}</p>
        <div class="text-[10px] font-mono" style="color: var(--qc-color-text-muted);">${escapeHtml(ch.measurementLabel || '')}</div>
        ${ch.sessionResult ? `<div class="text-[11px] font-mono font-bold" style="color: var(--qc-color-accent-text);">Last session result: ${escapeHtml(ch.sessionResult.denominatorLabel || `${ch.sessionResult.correctResponses}/${ch.sessionResult.promptsAttempted}`)}${ch.sessionResult.accuracyPct !== null ? ` (${ch.sessionResult.accuracyPct}%)` : ''}</div>` : ''}
      </button>
    `).join('');

    return `
      <div class="qc-sec-screen qc-sec-challenges" data-secondary-screen="challenges" data-challenge-view="index" data-instrument="${escapeHtml(vm.instrumentId)}">
        ${renderSecondaryTopBar(`${vm.title} · ${vm.instrumentLabel}`)}
        <div class="qc-sec-body space-y-3">
          <p class="text-xs sm:text-sm" style="color: var(--qc-color-text-muted);">Demonstrate your proficiency in bounded, measured attempts for <strong>${escapeHtml(vm.instrumentLabel)}</strong>. Separate from low-pressure Skill Gym practice.</p>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3" role="list" aria-label="Challenges list">${cardsHtml}</div>
        </div>
      </div>
    `;
  }
  function renderLevelReadinessHtml(vm) {
    const checklistHtml = vm.checklist.length > 0
      ? vm.checklist.map((item) => `
          <li class="qc-readiness-row ${item.met ? 'qc-readiness-row--met' : ''}" data-readiness-criterion="${escapeHtml(item.id)}" data-met="${item.met ? 'true' : 'false'}">
            <span class="qc-readiness-check" aria-hidden="true">${item.met ? '✓' : '○'}</span>
            <span class="text-xs sm:text-sm font-semibold flex-1" style="color: var(--qc-color-text);">${escapeHtml(item.label)}</span>
            <span class="qc-readiness-check-end" aria-hidden="true">${item.met ? '✓' : '○'}</span>
          </li>
        `).join('')
      : `<li class="qc-sec-card text-xs" style="color: var(--qc-color-text-muted);">No authoritative readiness criteria available yet for this state.</li>`;

    return `
      <div class="qc-sec-screen qc-sec-readiness" data-secondary-screen="level-readiness">
        ${renderSecondaryTopBar(vm.title)}
        <div class="qc-sec-body qc-sec-split-layout">
          <div class="qc-sec-card flex flex-col items-center justify-center text-center space-y-3 py-6">
            <div data-readiness-pct="${vm.readinessPct === null ? '' : vm.readinessPct}">
              ${renderReadinessRingSvg(vm)}
            </div>
            <p class="text-sm font-bold max-w-xs" style="color: var(--qc-color-text);">${escapeHtml(vm.targetExplanation)}</p>
            ${vm.promotionBlocker ? `<p class="text-xs px-3 py-1.5 rounded-lg border" style="background: var(--qc-color-warning-soft); border-color: var(--qc-color-warning); color: var(--qc-color-warning-text);">${escapeHtml(vm.promotionBlocker)}</p>` : ''}
          </div>
          <div class="space-y-3 flex flex-col justify-between min-w-0">
            <ul class="space-y-2" aria-label="Readiness criteria">${checklistHtml}</ul>
            <div class="pt-2">
              <button type="button" id="btnQcReadinessContinue" class="qc-sec-primary-cta w-full">${escapeHtml(vm.ctaLabel)}</button>
              ${vm.nextActionTitle ? `<p class="text-[11px] text-center mt-1.5" style="color: var(--qc-color-text-muted);">Next up: ${escapeHtml(vm.nextActionTitle)}</p>` : ''}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderMyProgressHtml(vm, activeTab) {
    const tab = PROGRESS_TABS.some((t) => t.id === activeTab) ? activeTab : 'overview';
    const tabsHtml = PROGRESS_TABS.map((t) => `
      <button type="button" role="tab" aria-selected="${t.id === tab ? 'true' : 'false'}"
              data-progress-tab="${t.id}"
              class="qc-sec-pill-tab ${t.id === tab ? 'qc-sec-pill-tab--active' : ''}">${escapeHtml(t.label)}</button>
    `).join('');

    let panelHtml = '';
    if (tab === 'overview') {
      panelHtml = `
        <div class="qc-sec-split-layout">
          <div class="space-y-3">
            <div class="grid grid-cols-2 gap-2.5">
              <div class="qc-sec-metric-card" data-progress-metric="lessons">
                <div class="text-base font-black font-mono" style="color: var(--qc-color-text);">${escapeHtml(vm.metrics.lessonsText)}</div>
                <div class="text-[11px]" style="color: var(--qc-color-text-muted);">Lessons</div>
              </div>
              <div class="qc-sec-metric-card" data-progress-metric="songs">
                <div class="text-base font-black font-mono" style="color: var(--qc-color-text);">${vm.metrics.songsPlayed}</div>
                <div class="text-[11px]" style="color: var(--qc-color-text-muted);">Songs Played</div>
              </div>
              <div class="qc-sec-metric-card" data-progress-metric="streak">
                <div class="text-base font-black font-mono" style="color: var(--qc-color-text);">${vm.metrics.streakDays} ${vm.metrics.streakDays === 1 ? 'day' : 'days'}</div>
                <div class="text-[11px]" style="color: var(--qc-color-text-muted);">Practice Streak</div>
              </div>
              <div class="qc-sec-metric-card" data-progress-metric="tests">
                <div class="text-base font-black font-mono" style="color: var(--qc-color-text);">${vm.metrics.testsTaken}</div>
                <div class="text-[11px]" style="color: var(--qc-color-text-muted);">Tests Taken</div>
              </div>
            </div>
            <div class="qc-sec-card space-y-2">
              <div class="flex items-center justify-between text-xs font-bold">
                <span style="color: var(--qc-color-text);">Overall Progress</span>
                <span class="font-mono" style="color: var(--qc-color-accent-text);" data-progress-metric="overall-pct">${vm.metrics.overallPct}%</span>
              </div>
              <div class="qc-progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${vm.metrics.overallPct}" aria-label="Overall lesson progress">
                <div class="qc-progress-fill" style="width: ${vm.metrics.overallPct}%;"></div>
              </div>
            </div>
            ${vm.insights ? `
              <div class="qc-sec-card space-y-1.5" data-progress-section="overview-practice-retention">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-xs font-mono font-bold uppercase" style="color: var(--qc-color-text-muted);">Practice &amp; Retention</span>
                  <span class="text-xs font-mono font-bold" style="color: var(--qc-color-accent-text);" data-insights-days-7-30="${vm.practice.qualifyingDaysLast7}/${vm.practice.qualifyingDaysLast30}">${vm.practice.qualifyingDaysLast7}d / 7d · ${vm.practice.qualifyingDaysLast30}d / 30d</span>
                </div>
                <div class="text-xs font-bold" style="color: var(--qc-color-text);" data-insights-habit="${escapeHtml(vm.insights.retentionInsights.weeklyHabitCode)}">${escapeHtml(vm.insights.retentionInsights.weeklyHabitLabel)}</div>
                <div class="text-[11px]" style="color: var(--qc-color-text-muted);" data-insights-recurrence="true">${escapeHtml(vm.insights.retentionInsights.recurrenceLabel)}</div>
                <div class="text-[11px]" style="color: var(--qc-color-text-muted);" data-insights-cadence-status="${escapeHtml(vm.insights.trendState.cadenceTrendStatus)}">${escapeHtml(vm.insights.trendState.cadenceTrendLabel)}</div>
              </div>
            ` : ''}
          </div>
          <div class="qc-sec-card space-y-2">
            <div class="text-xs font-mono font-bold uppercase" style="color: var(--qc-color-text-muted);">Score Trend</div>
            ${renderProgressTrendSvg(vm.trend)}
          </div>
        </div>
      `;
    } else if (tab === 'skills') {
      panelHtml = `
        <div class="qc-sec-card space-y-3">
          <div class="flex items-center justify-between">
            <span class="text-sm font-black" style="color: var(--qc-color-text);">${escapeHtml(vm.skills.tierLabel)}</span>
            <span class="text-xs font-mono" style="color: var(--qc-color-text-muted);">${vm.skills.samples} guided run${vm.skills.samples === 1 ? '' : 's'}</span>
          </div>
          ${vm.skills.hasSamples ? `
            <div class="grid grid-cols-2 gap-2.5">
              <div class="qc-sec-metric-card"><div class="text-base font-black font-mono">${vm.skills.precision}%</div><div class="text-[11px]" style="color: var(--qc-color-text-muted);">Precision</div></div>
              <div class="qc-sec-metric-card"><div class="text-base font-black font-mono">${vm.skills.timing}%</div><div class="text-[11px]" style="color: var(--qc-color-text-muted);">Timing</div></div>
              <div class="qc-sec-metric-card"><div class="text-base font-black font-mono">${vm.skills.fluency}%</div><div class="text-[11px]" style="color: var(--qc-color-text-muted);">Fluency</div></div>
              <div class="qc-sec-metric-card"><div class="text-base font-black font-mono">${vm.skills.reading > 0 ? `${vm.skills.reading}%` : '—'}</div><div class="text-[11px]" style="color: var(--qc-color-text-muted);">Reading</div></div>
            </div>
          ` : `<p class="text-xs" style="color: var(--qc-color-text-muted);">No guided skill runs recorded yet for ${escapeHtml(vm.instrumentLabel)}. Complete a lesson in Stage to build your four-pillar skill profile.</p>`}
        </div>
      `;
    } else if (tab === 'practice') {
      const ins = vm.insights;
      const histDays = (ins && ins.practiceHistory && Array.isArray(ins.practiceHistory.last14Days)) ? ins.practiceHistory.last14Days : [];
      const recentItems = (ins && ins.practiceHistory && Array.isArray(ins.practiceHistory.recentItems)) ? ins.practiceHistory.recentItems : [];
      const historyStripHtml = (ins && ins.practiceHistory && ins.practiceHistory.hasHistory)
        ? `<div style="display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 0.375rem;" role="list" aria-label="Last 14 days practice history" data-practice-history-state="populated">
            ${histDays.map((d) => `
              <div role="listitem" title="${escapeHtml(d.localDate)}: ${d.eventCount} qualifying ${d.eventCount === 1 ? 'activity' : 'activities'}"
                   class="rounded-md border px-1 py-1.5 text-center font-mono text-[10px]"
                   style="background: ${d.hasPractice ? 'var(--qc-color-accent-soft)' : 'var(--qc-color-surface-subtle)'}; border-color: ${d.hasPractice ? 'var(--qc-color-accent)' : 'var(--qc-color-border)'}; color: ${d.hasPractice ? 'var(--qc-color-text)' : 'var(--qc-color-text-muted)'};">
                <div class="font-bold">${d.hasPractice ? d.eventCount : '·'}</div>
                <div class="text-[9px] opacity-80">${escapeHtml(d.shortLabel.slice(3))}</div>
              </div>
            `).join('')}
          </div>`
        : `<p class="text-xs" style="color: var(--qc-color-text-muted);" data-practice-history-state="empty">No qualifying practice history recorded yet on ${escapeHtml(vm.instrumentLabel)}. Complete a lesson, song, or assessment in Stage to start building your practice record.</p>`;

      const recentListHtml = recentItems.length > 0
        ? `<ul class="space-y-1.5" data-practice-recent-list="populated">${recentItems.map((item) => `
            <li class="flex items-center justify-between gap-2 text-xs py-1 border-b last:border-b-0" style="border-color: var(--qc-color-border);">
              <div class="min-w-0">
                <span class="font-bold" style="color: var(--qc-color-text);">${escapeHtml(item.label)}</span>
                <span class="ml-1.5 text-[11px] font-mono" style="color: var(--qc-color-text-muted);">${escapeHtml(item.localDate)}</span>
              </div>
              <span class="text-xs font-mono font-bold shrink-0" style="color: var(--qc-color-accent-text);">${item.score !== null ? `${item.score}%` : 'Done'}</span>
            </li>
          `).join('')}</ul>`
        : `<p class="text-[11px]" style="color: var(--qc-color-text-muted);" data-practice-recent-list="empty">Completed lessons, songs, and assessments on ${escapeHtml(vm.instrumentLabel)} will appear here chronologically.</p>`;

      panelHtml = `
        <div class="space-y-3" data-progress-section="practice-retention-insights">
          <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <div class="qc-sec-metric-card"><div class="text-base font-black font-mono" data-practice-metric="streak">${vm.practice.currentStreakDays}d</div><div class="text-[11px]" style="color: var(--qc-color-text-muted);">Current Streak</div></div>
            <div class="qc-sec-metric-card"><div class="text-base font-black font-mono" data-practice-metric="best-streak">${vm.practice.bestStreakDays !== null ? `${vm.practice.bestStreakDays}d` : '—'}</div><div class="text-[11px]" style="color: var(--qc-color-text-muted);">Best Streak</div></div>
            <div class="qc-sec-metric-card"><div class="text-base font-black font-mono" data-insights-days-7-30="${vm.practice.qualifyingDaysLast7}/${vm.practice.qualifyingDaysLast30}">${vm.practice.qualifyingDaysLast7} / ${vm.practice.qualifyingDaysLast30}</div><div class="text-[11px]" style="color: var(--qc-color-text-muted);">Last 7 / 30 Days</div></div>
            <div class="qc-sec-metric-card"><div class="text-base font-black font-mono">${vm.practice.totalQualifyingDays}</div><div class="text-[11px]" style="color: var(--qc-color-text-muted);">Total Qualifying Days</div></div>
            <div class="qc-sec-metric-card"><div class="text-base font-black font-mono">${vm.practice.effortPoints}</div><div class="text-[11px]" style="color: var(--qc-color-text-muted);">Effort Points</div></div>
            <div class="qc-sec-metric-card"><div class="text-base font-black font-mono">${vm.practice.dailyRuns} / 3</div><div class="text-[11px]" style="color: var(--qc-color-text-muted);">Daily Ring</div></div>
          </div>
          ${ins ? `
            <div class="qc-sec-card space-y-2" data-practice-card="retention-cadence">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="text-xs font-mono font-bold uppercase" style="color: var(--qc-color-text-muted);">Consistency &amp; Recurrence</span>
                <span class="text-[11px] font-mono font-bold" style="color: var(--qc-color-accent-text);" data-insights-habit="${escapeHtml(ins.retentionInsights.weeklyHabitCode)}">${escapeHtml(ins.retentionInsights.weeklyHabitLabel)}</span>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div class="rounded-lg border p-2.5 space-y-0.5" style="background: var(--qc-color-surface-subtle); border-color: var(--qc-color-border);">
                  <div class="text-[10px] font-mono uppercase" style="color: var(--qc-color-text-muted);">4-Week Recurrence</div>
                  <div class="font-bold" style="color: var(--qc-color-text);" data-insights-recurrence="true">${escapeHtml(ins.retentionInsights.recurrenceLabel)}</div>
                </div>
                <div class="rounded-lg border p-2.5 space-y-0.5" style="background: var(--qc-color-surface-subtle); border-color: var(--qc-color-border);">
                  <div class="text-[10px] font-mono uppercase" style="color: var(--qc-color-text-muted);">Weekly Cadence Trend</div>
                  <div class="font-bold" style="color: var(--qc-color-text);" data-insights-cadence-status="${escapeHtml(ins.trendState.cadenceTrendStatus)}">${escapeHtml(ins.trendState.cadenceTrendLabel)}</div>
                </div>
              </div>
            </div>
            <div class="qc-sec-card space-y-2" data-practice-card="14-day-history">
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-mono font-bold uppercase" style="color: var(--qc-color-text-muted);">Last 14 Days (${escapeHtml(vm.instrumentLabel)})</span>
                <span class="text-[11px] font-mono" style="color: var(--qc-color-text-muted);">${vm.practice.completedActivitiesLast30} completed in 30d</span>
              </div>
              ${historyStripHtml}
            </div>
            <div class="qc-sec-card space-y-2" data-practice-card="recent-history">
              <div class="text-xs font-mono font-bold uppercase" style="color: var(--qc-color-text-muted);">Recent Qualifying Practice</div>
              ${recentListHtml}
            </div>
          ` : ''}
        </div>
      `;
    } else {
      panelHtml = vm.tests.length > 0
        ? `<ul class="space-y-2">${vm.tests.map((t) => `
            <li class="qc-sec-card flex items-center justify-between gap-2">
              <div class="min-w-0">
                <div class="text-xs font-bold truncate" style="color: var(--qc-color-text);">${escapeHtml(t.label)}</div>
                <div class="text-[11px] font-mono" style="color: var(--qc-color-text-muted);">${escapeHtml(t.dateLabel)} · ${escapeHtml(t.mode)}</div>
              </div>
              <span class="text-sm font-black font-mono" style="color: var(--qc-color-accent-text);">${t.score}%</span>
            </li>
          `).join('')}</ul>`
        : `<div class="qc-sec-card space-y-2 text-center py-5">
             <p class="text-xs font-bold" style="color: var(--qc-color-text);">No tests recorded yet on ${escapeHtml(vm.instrumentLabel)}</p>
             <p class="text-[11px]" style="color: var(--qc-color-text-muted);">Run a Quick Placement or 2-Minute Check from Learn when you're ready.</p>
           </div>`;
    }

    return `
      <div class="qc-sec-screen qc-sec-progress" data-secondary-screen="my-progress">
        ${renderSecondaryTopBar(vm.title)}
        <div class="qc-sec-body space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="qc-sec-pill-bar" role="tablist" aria-label="Progress sections">${tabsHtml}</div>
            <span class="text-[11px] font-mono" style="color: var(--qc-color-text-muted);">${escapeHtml(vm.instrumentLabel)} · ${escapeHtml(vm.scopeLabel)}</span>
          </div>
          <div role="tabpanel" data-progress-panel="${tab}">${panelHtml}</div>
        </div>
      </div>
    `;
  }

  function renderAchievementsHtml(vm) {
    const filtersHtml = vm.filters.map((f) => `
      <button type="button" role="tab" aria-selected="${f.id === vm.activeFilter ? 'true' : 'false'}"
              data-ach-filter="${f.id}"
              class="qc-sec-pill-tab ${f.id === vm.activeFilter ? 'qc-sec-pill-tab--active' : ''}">${escapeHtml(f.label)}</button>
    `).join('');

    const unlockedRows = vm.awards.map((a) => `
      <article class="qc-ach-row qc-ach-row--unlocked" data-award-key="${escapeHtml(a.awardKey)}" data-trust-class="${escapeHtml(a.trustClass)}">
        <span class="qc-ach-badge-icon" aria-hidden="true">🏅</span>
        <div class="min-w-0 flex-1 space-y-0.5">
          <div class="flex flex-wrap items-center gap-1.5">
            <h3 class="text-xs sm:text-sm font-black" style="color: var(--qc-color-text);">${escapeHtml(a.title)}</h3>
            <span class="qc-ach-trust-chip" title="${escapeHtml(a.trustLabel)}">${escapeHtml(a.trustIcon)} ${escapeHtml(a.trustLabel)}</span>
          </div>
          <p class="text-[11px] leading-snug" style="color: var(--qc-color-text-muted);">${escapeHtml(a.rationale)}</p>
        </div>
        <span class="qc-ach-status-mark" aria-label="${escapeHtml(a.trustLabel)}">${a.isVerifiedPerformance ? '★' : '✓'}</span>
      </article>
    `).join('');

    const emptyUnlocked = vm.awards.length === 0
      ? `<div class="qc-sec-card text-center py-4 space-y-1">
           <p class="text-xs font-bold" style="color: var(--qc-color-text);">No achievements unlocked in this view yet.</p>
           <p class="text-[11px]" style="color: var(--qc-color-text-muted);">Complete guided lessons, practice blocks, or qualifying practice days to earn transparent milestones.</p>
         </div>`
      : '';

    const lockedRows = vm.lockedCatalog.slice(0, 6).map((item) => `
      <article class="qc-ach-row qc-ach-row--locked" data-locked-achievement="${escapeHtml(item.achievementId)}">
        <span class="qc-ach-badge-icon opacity-50" aria-hidden="true">○</span>
        <div class="min-w-0 flex-1 space-y-0.5">
          <h4 class="text-xs font-bold" style="color: var(--qc-color-text);">${escapeHtml(item.title)}</h4>
          <p class="text-[11px]" style="color: var(--qc-color-text-muted);">${escapeHtml(item.hint)}</p>
        </div>
        <span class="text-[10px] font-mono" style="color: var(--qc-color-text-muted);">Locked</span>
      </article>
    `).join('');

    return `
      <div class="qc-sec-screen qc-sec-achievements" data-secondary-screen="achievements">
        ${renderSecondaryTopBar(vm.title)}
        <div class="qc-sec-body space-y-4">
          <div class="qc-sec-card flex flex-col items-center text-center space-y-2 py-4">
            ${renderTrophySvg()}
            <div class="text-base font-black" style="color: var(--qc-color-text);" data-achievements-unlocked-count="${vm.totalUnlocked}">${escapeHtml(vm.unlockedSummaryText)}</div>
            <p class="text-[11px] max-w-md" style="color: var(--qc-color-text-muted);" data-achievements-sync-state="${escapeHtml(vm.syncBanner.state)}">${escapeHtml(vm.syncBanner.icon)} ${escapeHtml(vm.syncBanner.text)}</p>
          </div>
          <div class="qc-sec-pill-bar" role="tablist" aria-label="Achievement categories">${filtersHtml}</div>
          <div class="space-y-2" aria-label="Unlocked achievements">
            ${unlockedRows || emptyUnlocked}
          </div>
          ${lockedRows ? `
            <div class="space-y-2 pt-1">
              <div class="text-[11px] font-mono font-bold uppercase" style="color: var(--qc-color-text-muted);">Available Milestones</div>
              <div class="space-y-1.5">${lockedRows}</div>
            </div>
          ` : ''}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // RUNTIME OVERLAY HOST, FOCUS TRAP, INERTNESS & RETURN-CONTEXT CONTROLLER
  // =========================================================================

  function setBackgroundInert(doc, makeInert) {
    if (!doc || typeof doc.getElementById !== 'function') return;
    const bgIds = ['zoneHeader', 'zoneMain', 'zoneStickyBeatBar', 'zoneBottomDock'];
    if (makeInert) {
      controllerState.backgroundSnapshots = [];
      for (const id of bgIds) {
        const el = doc.getElementById(id);
        if (!el) continue;
        controllerState.backgroundSnapshots.push({
          el,
          hadAriaHidden: el.hasAttribute && el.hasAttribute('aria-hidden'),
          prevAriaHidden: el.getAttribute ? el.getAttribute('aria-hidden') : null,
          hadInert: el.hasAttribute && el.hasAttribute('inert')
        });
        if (typeof el.setAttribute === 'function') {
          el.setAttribute('aria-hidden', 'true');
          el.setAttribute('inert', '');
        }
        try { el.inert = true; } catch (_) {}
      }
    } else {
      for (const snap of controllerState.backgroundSnapshots) {
        const el = snap.el;
        if (!el) continue;
        if (snap.hadAriaHidden && snap.prevAriaHidden !== null) {
          el.setAttribute('aria-hidden', snap.prevAriaHidden);
        } else if (typeof el.removeAttribute === 'function') {
          el.removeAttribute('aria-hidden');
        }
        if (!snap.hadInert) {
          if (typeof el.removeAttribute === 'function') el.removeAttribute('inert');
          try { el.inert = false; } catch (_) {}
        }
      }
      controllerState.backgroundSnapshots = [];
    }
  }

  function ensureHostElement(doc) {
    if (!doc) return null;
    let host = doc.getElementById('qcSecondaryScreenHost');
    if (!host && doc.body && typeof doc.createElement === 'function') {
      host = doc.createElement('div');
      host.id = 'qcSecondaryScreenHost';
      host.className = 'qc-sec-host hidden';
      host.setAttribute('role', 'dialog');
      host.setAttribute('aria-modal', 'true');
      host.setAttribute('aria-labelledby', 'qcSecondaryScreenHeading');
      doc.body.appendChild(host);
    }
    return host;
  }

  function collectLiveContext(overrides) {
    const o = overrides || {};
    const user = o.user !== undefined ? o.user : (typeof root.qcoachCloudUser !== 'undefined' ? root.qcoachCloudUser : null);
    const activeInst = o.instrumentId
      || (QCoach.storage && typeof QCoach.storage.getActiveInstrumentId === 'function'
        ? QCoach.storage.getActiveInstrumentId(o.storage, QCoach.instruments, user)
        : 'ukulele');
    const instMeta = SUPPORTED_INSTRUMENTS.find((i) => i.id === activeInst) || SUPPORTED_INSTRUMENTS[0];
    const learnStats = o.learnStats !== undefined
      ? o.learnStats
      : (typeof root.getLearnStats === 'function' ? root.getLearnStats() : null);
    const unifiedVm = o.unifiedVm !== undefined
      ? o.unifiedVm
      : (typeof root.getUnifiedLearnViewModel === 'function' ? root.getUnifiedLearnViewModel() : null);
    const syllabus = o.syllabus !== undefined
      ? o.syllabus
      : (typeof root.getActiveSyllabus === 'function'
        ? root.getActiveSyllabus()
        : (typeof root.QCOACH_GUIDED_UNITS !== 'undefined' && Array.isArray(root.QCOACH_GUIDED_UNITS)
          ? { guidedUnits: root.QCOACH_GUIDED_UNITS, drillLibrary: (typeof root.QCOACH_DRILL_LIBRARY !== 'undefined' ? root.QCOACH_DRILL_LIBRARY : {}) }
          : null));
    const scorecards = o.scorecards !== undefined
      ? o.scorecards
      : (typeof root.getDrillScorecardsMap === 'function' ? root.getDrillScorecardsMap() : {});
    const songProgressMap = o.songProgressMap !== undefined
      ? o.songProgressMap
      : (QCoach.storage && typeof QCoach.storage.readJson === 'function'
        ? QCoach.storage.readJson(QCoach.storage.getActiveUserScopePrefix({ user, instrumentId: activeInst }) + 'song_progress_v1', {}, o.storage)
        : {});

    let achievementSnapshot = o.achievementSnapshot;
    if (!achievementSnapshot && QCoach.achievementStore && typeof QCoach.achievementStore.buildAchievementSnapshot === 'function') {
      try {
        achievementSnapshot = QCoach.achievementStore.buildAchievementSnapshot({ user, instrumentId: activeInst, storage: o.storage });
      } catch (_) {}
    } else if (!achievementSnapshot && QCoach.achievementEngine && typeof QCoach.achievementEngine.getDashboardSnapshot === 'function') {
      try {
        achievementSnapshot = QCoach.achievementEngine.getDashboardSnapshot({ user, instrumentId: activeInst, storage: o.storage });
      } catch (_) {}
    }

    let qualifyingEvents = o.qualifyingEvents;
    if (!qualifyingEvents && QCoach.achievementStore && typeof QCoach.achievementStore.loadAccountQualifyingEvents === 'function') {
      try {
        qualifyingEvents = QCoach.achievementStore.loadAccountQualifyingEvents({ user, storage: o.storage });
      } catch (_) {
        qualifyingEvents = [];
      }
    }

    let assessmentAttempts = o.assessmentAttempts;
    if (!assessmentAttempts && QCoach.assessmentStore) {
      try {
        const aStore = typeof QCoach.assessmentStore.loadInstrumentAssessmentState === 'function'
          ? QCoach.assessmentStore.loadInstrumentAssessmentState({ user, instrumentId: activeInst, storage: o.storage })
          : (typeof QCoach.assessmentStore.readStore === 'function'
            ? QCoach.assessmentStore.readStore({ user, instrumentId: activeInst, storage: o.storage })
            : null);
        assessmentAttempts = (aStore && Array.isArray(aStore.attempts)) ? aStore.attempts : [];
      } catch (_) {
        assessmentAttempts = [];
      }
    }

    let longitudinalSnapshot = o.longitudinalSnapshot || null;
    if (!longitudinalSnapshot && QCoach.coach && QCoach.coach.longitudinalEngine && typeof QCoach.coach.longitudinalEngine.getLongitudinalSnapshot === 'function') {
      try {
        longitudinalSnapshot = QCoach.coach.longitudinalEngine.getLongitudinalSnapshot({
          instrumentId: activeInst,
          user,
          records: Array.isArray(assessmentAttempts) ? assessmentAttempts : []
        });
      } catch (_) {}
    }

    return {
      user,
      storage: o.storage,
      instrumentId: activeInst,
      instrumentLabel: instMeta.name,
      activeInstrumentId: activeInst,
      learnStats,
      gradeSpecs: typeof root.QCOACH_GRADE_SPECS !== 'undefined' ? root.QCOACH_GRADE_SPECS : null,
      syllabus,
      scorecards,
      songProgressMap,
      progressSnapshot: (unifiedVm && unifiedVm.progressSnapshot) || { completedGuidedDrills: 0, totalGuidedDrills: 0 },
      nextAction: (unifiedVm && unifiedVm.nextAction) || null,
      achievementSnapshot,
      qualifyingEvents: Array.isArray(qualifyingEvents) ? qualifyingEvents : [],
      assessmentAttempts: assessmentAttempts || [],
      longitudinalSnapshot,
      filterId: controllerState.activeAchievementFilter
    };
  }

  function renderActiveScreenIntoHost(doc, screenId, ctxOverrides) {
    const host = ensureHostElement(doc);
    if (!host) return null;
    const ctx = collectLiveContext(ctxOverrides);
    let html = '';
    if (screenId === 'welcome') {
      html = renderWelcomeHtml(buildWelcomeViewModel(ctx));
    } else if (screenId === 'instrument-selection') {
      const vm = buildInstrumentSelectionViewModel({ ...ctx, activeInstrumentId: controllerState.selectedInstrumentDraft || ctx.instrumentId });
      html = renderInstrumentSelectionHtml(vm);
    } else if (screenId === 'my-journey') {
      html = renderMyJourneyHtml(buildMyJourneyViewModel(ctx));
    } else if (screenId === 'level-readiness') {
      html = renderLevelReadinessHtml(buildLevelReadinessViewModel(ctx));
    } else if (screenId === 'my-progress') {
      html = renderMyProgressHtml(buildMyProgressViewModel(ctx), controllerState.activeProgressTab);
    } else if (screenId === 'achievements') {
      html = renderAchievementsHtml(buildAchievementsViewModel(ctx));
    } else if (screenId === 'guided-path') {
      html = renderGuidedPathHtml(buildGuidedPathViewModel(ctx));
    } else if (screenId === 'skill-gym') {
      const catVm = buildSkillGymCategoriesViewModel(ctx);
      const selCat = controllerState.selectedSkillGymCategory;
      const validCat = selCat && catVm.categories.some((c) => c.key === selCat) ? selCat : null;
      if (selCat && !validCat) controllerState.selectedSkillGymCategory = null;
      const drillsVm = validCat ? buildSkillGymCategoryDrillsViewModel(ctx, validCat) : null;
      html = renderSkillGymHtml(catVm, drillsVm);
    } else if (screenId === 'challenges') {
      html = renderChallengesHtml(buildChallengesViewModel(ctx));
    }
    host.innerHTML = html;
    bindScreenInteractions(doc, host, screenId, ctxOverrides);
    return host;
  }

  function bindScreenInteractions(doc, host, screenId, ctxOverrides) {
    const backBtn = host.querySelector('#btnQcSecondaryBack');
    if (backBtn) {
      backBtn.addEventListener('click', () => closeSecondaryScreen({ document: doc, restoreFocus: true }));
    }

    if (screenId === 'welcome') {
      const startBtn = host.querySelector('#btnQcWelcomeGetStarted');
      if (startBtn) {
        startBtn.addEventListener('click', () => {
          const user = typeof root.qcoachCloudUser !== 'undefined' ? root.qcoachCloudUser : null;
          if (QCoach.onboarding && typeof QCoach.onboarding.markOnboardingJourneyStarted === 'function') {
            QCoach.onboarding.markOnboardingJourneyStarted({ user, appSurface: 'secondary' });
          }
          controllerState.selectedInstrumentDraft = collectLiveContext(ctxOverrides).instrumentId || 'ukulele';
          controllerState.activeScreenId = 'instrument-selection';
          renderActiveScreenIntoHost(doc, 'instrument-selection', ctxOverrides);
          focusHeading(host);
        });
      }
      const skipBtn = host.querySelector('#btnQcWelcomeSkip');
      if (skipBtn) {
        skipBtn.addEventListener('click', () => {
          const user = typeof root.qcoachCloudUser !== 'undefined' ? root.qcoachCloudUser : null;
          if (QCoach.onboarding && typeof QCoach.onboarding.dismissOnboarding === 'function') {
            QCoach.onboarding.dismissOnboarding({ user });
          }
          closeSecondaryScreen({ document: doc, restoreFocus: true });
          if (typeof root.renderLearnPathView === 'function') root.renderLearnPathView();
        });
      }
      const signInBtn = host.querySelector('#btnQcWelcomeSignIn');
      if (signInBtn) {
        signInBtn.addEventListener('click', () => {
          closeSecondaryScreen({ document: doc, restoreFocus: false });
          const authBtn = doc.getElementById('btnOpenCloudAuth') || doc.getElementById('btnSettingsSignIn');
          if (authBtn) authBtn.click();
        });
      }
    }

    if (screenId === 'guided-path') {
      const ctxNow = collectLiveContext(ctxOverrides);
      const drillsById = flattenDrillLibrary(ctxNow.syllabus && ctxNow.syllabus.drillLibrary);
      host.querySelectorAll('[data-guided-lesson-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const lid = btn.getAttribute('data-guided-lesson-id');
          const drill = lid ? drillsById.get(lid) : null;
          if (!drill) return;
          controllerState.lastGuidedPathReturn = { instrumentId: ctxNow.instrumentId };
          closeSecondaryScreen({ document: doc, restoreFocus: false });
          if (typeof root.launchInteractiveDrill === 'function') {
            root.launchInteractiveDrill({ ...drill, isSkillGym: false });
          }
        });
      });
    }

    if (screenId === 'skill-gym') {
      const backToIdxBtn = host.querySelector('#btnQcSkillGymBackToIndex');
      if (backToIdxBtn) {
        backToIdxBtn.addEventListener('click', () => {
          controllerState.selectedSkillGymCategory = null;
          renderActiveScreenIntoHost(doc, 'skill-gym', ctxOverrides);
          focusHeading(host);
        });
      }
      host.querySelectorAll('[data-skill-category-btn]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const catKey = btn.getAttribute('data-skill-category-btn');
          if (!catKey) return;
          controllerState.selectedSkillGymCategory = catKey;
          renderActiveScreenIntoHost(doc, 'skill-gym', ctxOverrides);
          focusHeading(host);
        });
      });
      const ctxNow = collectLiveContext(ctxOverrides);
      const drillsById = flattenDrillLibrary(ctxNow.syllabus && ctxNow.syllabus.drillLibrary);
      host.querySelectorAll('[data-skill-drill-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const did = btn.getAttribute('data-skill-drill-id');
          const catKey = btn.getAttribute('data-skill-category') || controllerState.selectedSkillGymCategory;
          const drill = did ? drillsById.get(did) : null;
          if (!drill) return;
          controllerState.lastSkillGymReturn = {
            categoryKey: catKey,
            instrumentId: ctxNow.instrumentId
          };
          closeSecondaryScreen({ document: doc, restoreFocus: false });
          if (typeof root.launchInteractiveDrill === 'function') {
            root.launchInteractiveDrill({ ...drill, isSkillGym: true, skillGymCategory: catKey });
          }
        });
      });
    }

    if (screenId === 'challenges') {
      const chMod = QCoach.challenges;
      const ctrl = chMod && chMod.defaultController;
      const ctxNow = collectLiveContext(ctxOverrides);
      const vmNow = buildChallengesViewModel(ctxNow);
      const clearChallengeTimer = () => {
        if (controllerState.challengeTimerId) {
          clearInterval(controllerState.challengeTimerId);
          controllerState.challengeTimerId = null;
        }
      };

      host.querySelectorAll('[data-challenge-select]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const cid = btn.getAttribute('data-challenge-select');
          if (!cid) return;
          controllerState.selectedChallengeId = cid;
          controllerState.challengeUiMode = 'detail';
          renderActiveScreenIntoHost(doc, 'challenges', ctxOverrides);
          focusHeading(host);
        });
      });

      const backIdx = host.querySelector('#btnQcChallengeBackToIndex') || host.querySelector('#btnQcChallengeDoneIndex');
      if (backIdx) {
        backIdx.addEventListener('click', () => {
          clearChallengeTimer();
          controllerState.selectedChallengeId = null;
          controllerState.challengeUiMode = 'index';
          renderActiveScreenIntoHost(doc, 'challenges', ctxOverrides);
          focusHeading(host);
        });
      }
      const doneIdx = host.querySelector('#btnQcChallengeDoneIndex');
      if (doneIdx && doneIdx !== backIdx) {
        doneIdx.addEventListener('click', () => {
          clearChallengeTimer();
          controllerState.selectedChallengeId = null;
          controllerState.challengeUiMode = 'index';
          renderActiveScreenIntoHost(doc, 'challenges', ctxOverrides);
          focusHeading(host);
        });
      }

      const startBtn = host.querySelector('#btnQcChallengeStart') || host.querySelector('#btnQcChallengeRetry');
      if (startBtn && ctrl) {
        startBtn.addEventListener('click', () => {
          const def = vmNow.challenges.find((c) => c.id === controllerState.selectedChallengeId);
          const started = ctrl.startAttempt(def, ctxNow.instrumentId);
          if (!started.ok) return;
          controllerState.challengeUiMode = 'active';
          controllerState.challengePromptIndex = 0;
          controllerState.lastChallengeResult = null;
          const activeId = started.attempt.attemptId;
          clearChallengeTimer();
          if (def.durationMs) {
            controllerState.challengeTimerId = setInterval(() => {
              const exp = ctrl.checkExpiry(activeId);
              if (!exp.ok) { clearChallengeTimer(); return; }
              if (exp.expired) {
                clearChallengeTimer();
                controllerState.lastChallengeResult = exp.result;
                controllerState.challengeUiMode = 'result';
                if (controllerState.activeScreenId === 'challenges') {
                  renderActiveScreenIntoHost(doc, 'challenges', ctxOverrides);
                  focusHeading(host);
                }
              } else {
                const tr = host.querySelector('#qcChallengeTimerReadout');
                if (tr) tr.textContent = `${Math.ceil((exp.remainingMs || 0) / 1000)}s`;
              }
            }, 250);
          }
          renderActiveScreenIntoHost(doc, 'challenges', ctxOverrides);
          focusHeading(host);
        });
      }

      [host.querySelector('#btnQcChallengeCancel'), host.querySelector('#btnQcChallengeCancelFooter')].filter(Boolean).forEach((cBtn) => {
        cBtn.addEventListener('click', () => {
          clearChallengeTimer();
          const cur = ctrl && ctrl.getAttemptSnapshot();
          if (cur) ctrl.cancelAttempt(cur.attemptId);
          controllerState.challengeUiMode = 'detail';
          renderActiveScreenIntoHost(doc, 'challenges', ctxOverrides);
          focusHeading(host);
        });
      });

      const finishBtn = host.querySelector('#btnQcChallengeFinish');
      if (finishBtn && ctrl) {
        finishBtn.addEventListener('click', () => {
          clearChallengeTimer();
          const cur = ctrl.getAttemptSnapshot();
          if (!cur) return;
          const fin = ctrl.completeAttempt(cur.attemptId);
          if (fin.ok) {
            controllerState.lastChallengeResult = fin.result;
            controllerState.challengeUiMode = 'result';
            renderActiveScreenIntoHost(doc, 'challenges', ctxOverrides);
            focusHeading(host);
          }
        });
      }

      host.querySelectorAll('[data-challenge-choice]').forEach((choiceBtn) => {
        choiceBtn.addEventListener('click', () => {
          const cur = ctrl && ctrl.getAttemptSnapshot();
          if (!cur) return;
          const isCorrect = choiceBtn.getAttribute('data-challenge-correct') === 'true';
          const selectedLabel = choiceBtn.getAttribute('data-challenge-choice') || null;
          const expectedLabel = choiceBtn.getAttribute('data-challenge-expected') || null;
          const res = ctrl.recordResponse(cur.attemptId, { correct: isCorrect, selectedLabel, expectedLabel });
          if (!res.ok) return;
          controllerState.challengePromptIndex = (controllerState.challengePromptIndex || 0) + 1;
          if (res.result) {
            clearChallengeTimer();
            controllerState.lastChallengeResult = res.result;
            controllerState.challengeUiMode = 'result';
          } else if (cur.targetCount && res.attempt && res.attempt.promptsAttempted >= cur.targetCount) {
            clearChallengeTimer();
            const fin = ctrl.completeAttempt(cur.attemptId);
            if (fin.ok) {
              controllerState.lastChallengeResult = fin.result;
              controllerState.challengeUiMode = 'result';
            }
          }
          renderActiveScreenIntoHost(doc, 'challenges', ctxOverrides);
        });
      });

      const tapBtn = host.querySelector('#btnQcChallengeRhythmTap');
      if (tapBtn && ctrl) {
        tapBtn.addEventListener('click', () => {
          const cur = ctrl.getAttemptSnapshot();
          if (!cur || cur.state !== 'in_progress') return;
          const tapRes = ctrl.recordRhythmTap(cur.attemptId);
          if (tapRes && tapRes.result) {
            clearChallengeTimer();
            controllerState.lastChallengeResult = tapRes.result;
            controllerState.challengeUiMode = 'result';
          }
          renderActiveScreenIntoHost(doc, 'challenges', ctxOverrides);
        });
      }

      const pauseBtn = host.querySelector('#btnQcChallengePauseResume');
      if (pauseBtn && ctrl) {
        pauseBtn.addEventListener('click', () => {
          const cur = ctrl.getAttemptSnapshot();
          if (!cur) return;
          if (cur.state === 'in_progress') {
            clearChallengeTimer();
            ctrl.pauseAttempt(cur.attemptId);
          } else if (cur.state === 'paused') {
            const resumed = ctrl.resumeAttempt(cur.attemptId);
            if (resumed.ok && cur.durationMs) {
              const activeId = cur.attemptId;
              clearChallengeTimer();
              controllerState.challengeTimerId = setInterval(() => {
                const exp = ctrl.checkExpiry(activeId);
                if (!exp.ok) { clearChallengeTimer(); return; }
                if (exp.expired) {
                  clearChallengeTimer();
                  controllerState.lastChallengeResult = exp.result;
                  controllerState.challengeUiMode = 'result';
                  if (controllerState.activeScreenId === 'challenges') {
                    renderActiveScreenIntoHost(doc, 'challenges', ctxOverrides);
                    focusHeading(host);
                  }
                } else {
                  const tr = host.querySelector('#qcChallengeTimerReadout');
                  if (tr) tr.textContent = `${Math.ceil((exp.remainingMs || 0) / 1000)}s`;
                }
              }, 250);
            }
          }
          renderActiveScreenIntoHost(doc, 'challenges', ctxOverrides);
        });
      }
    }
    if (screenId === 'instrument-selection') {
      host.querySelectorAll('[data-sec-inst]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-sec-inst');
          if (!id) return;
          controllerState.selectedInstrumentDraft = id;
          host.querySelectorAll('[data-sec-inst]').forEach((b) => {
            const sel = b.getAttribute('data-sec-inst') === id;
            b.classList.toggle('qc-inst-choice-card--selected', sel);
            b.setAttribute('aria-pressed', sel ? 'true' : 'false');
          });
        });
      });
      const contBtn = host.querySelector('#btnQcInstContinue');
      if (contBtn) {
        contBtn.addEventListener('click', () => {
          const instId = controllerState.selectedInstrumentDraft || 'ukulele';
          const user = typeof root.qcoachCloudUser !== 'undefined' ? root.qcoachCloudUser : null;
          if (QCoach.onboarding && typeof QCoach.onboarding.invalidateAccountHydration === 'function') {
            QCoach.onboarding.invalidateAccountHydration(user);
          }
          let done = null;
          if (QCoach.onboarding && typeof QCoach.onboarding.completeOnboarding === 'function') {
            done = QCoach.onboarding.completeOnboarding({
              instrumentId: instId,
              optionalGoal: 'basics',
              user,
              state: typeof root.state !== 'undefined' ? root.state : undefined
            });
          }
          closeSecondaryScreen({ document: doc, restoreFocus: true });
          if (typeof root.syncInstrumentUi === 'function') root.syncInstrumentUi(true);
          if (typeof root.renderAll === 'function') root.renderAll();
          if (done && done.recommendedTab && typeof root.switchTab === 'function') {
            root.switchTab(done.recommendedTab);
          }
          if (typeof root.syncCloudProgressQuietly === 'function') root.syncCloudProgressQuietly();
        });
      }
    }

    if (screenId === 'level-readiness') {
      const contBtn = host.querySelector('#btnQcReadinessContinue');
      if (contBtn) {
        contBtn.addEventListener('click', () => {
          closeSecondaryScreen({ document: doc, restoreFocus: false });
          const primaryCta = doc.getElementById('btnLearnPrimaryCta');
          if (primaryCta && typeof primaryCta.click === 'function') {
            primaryCta.click();
          }
        });
      }
    }

    if (screenId === 'my-progress') {
      host.querySelectorAll('[data-progress-tab]').forEach((tabBtn) => {
        tabBtn.addEventListener('click', () => {
          const nextTab = tabBtn.getAttribute('data-progress-tab') || 'overview';
          controllerState.activeProgressTab = nextTab;
          renderActiveScreenIntoHost(doc, 'my-progress', ctxOverrides);
          const activeEl = host.querySelector(`[data-progress-tab="${nextTab}"]`);
          if (activeEl && typeof activeEl.focus === 'function') activeEl.focus();
        });
      });
    }

    if (screenId === 'achievements') {
      host.querySelectorAll('[data-ach-filter]').forEach((fBtn) => {
        fBtn.addEventListener('click', () => {
          const nextFilter = fBtn.getAttribute('data-ach-filter') || 'all';
          controllerState.activeAchievementFilter = nextFilter;
          renderActiveScreenIntoHost(doc, 'achievements', ctxOverrides);
          const activeEl = host.querySelector(`[data-ach-filter="${nextFilter}"]`);
          if (activeEl && typeof activeEl.focus === 'function') activeEl.focus();
        });
      });
    }
  }

  function focusHeading(host) {
    if (!host) return;
    const target = host.querySelector('#qcSecondaryScreenHeading') || host.querySelector('button');
    if (target && typeof target.focus === 'function') {
      setTimeout(() => { try { target.focus(); } catch (_) {} }, 0);
    }
  }

  function openSecondaryScreen(screenId, opts) {
    const norm = typeof screenId === 'string' ? screenId.trim().toLowerCase() : '';
    if (!isValidScreenId(norm)) {
      return { ok: false, error: `Unknown secondary screen: ${screenId}` };
    }
    const o = opts || {};
    const doc = o.document || (typeof document !== 'undefined' ? document : null);
    const appState = o.state || (QCoach.stateStore && typeof QCoach.stateStore.getAppState === 'function' ? QCoach.stateStore.getAppState() : null);

    // M5.9 R1.3.1 Mandatory Stage Exit Auto-Pause on any secondary screen activation
    if (typeof root.pauseStageOnExit === 'function') {
      root.pauseStageOnExit('secondary_screen:' + norm);
    } else if (typeof o.onStageExit === 'function') {
      o.onStageExit('secondary_screen:' + norm);
    } else if (appState && (appState.isPlaying || appState.isCountingDown)) {
      appState.isPlaying = false;
      appState.isCountingDown = false;
      appState.isPaused = true;
      appState.pausedReason = 'secondary_screen:' + norm;
    }

    // Settings and Coach Preferences reuse the existing Settings drawer (#settingsModalBackdrop)
    if (norm === 'settings' || norm === 'coach-preferences') {
      if (controllerState.activeScreenId) {
        closeSecondaryScreen({ document: doc, restoreFocus: false });
      }
      const settingsModal = doc && doc.getElementById('settingsModalBackdrop');
      const triggerBtn = doc && doc.getElementById('btnOpenSettingsDrawer');
      if (settingsModal && settingsModal.classList.contains('hidden')) {
        if (triggerBtn && typeof triggerBtn.click === 'function') {
          triggerBtn.click();
        } else {
          settingsModal.classList.remove('hidden');
        }
      }
      if (norm === 'coach-preferences' && doc) {
        const practiceTab = doc.querySelector('[data-settings-tab="practice"]');
        if (practiceTab && typeof practiceTab.click === 'function') practiceTab.click();
        const coachSec = doc.getElementById('settingsCoachPreferencesSection');
        if (coachSec) {
          if (typeof coachSec.scrollIntoView === 'function') {
            try { coachSec.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (_) {}
          }
          const focusEl = coachSec.querySelector('[data-coach-modality-btn]') || doc.getElementById('settingsCoachModalitySelect');
          if (focusEl && typeof focusEl.focus === 'function') {
            setTimeout(() => { try { focusEl.focus(); } catch (_) {} }, 50);
          }
        }
      }
      return { ok: true, screenId: norm, surface: 'settings_drawer' };
    }

    // Prevent duplicate overlays on rapid repeated taps of the same secondary screen
    if (controllerState.activeScreenId === norm && !o.forceRefresh) {
      return { ok: true, screenId: norm, alreadyOpen: true, fromTab: controllerState.fromTab, returnContext: controllerState.returnContext };
    }

    // Overlay secondary screen
    const fromTab = o.fromTab || (appState && appState.activeTab) || 'learn';
    controllerState.activeScreenId = norm;
    controllerState.fromTab = fromTab;
    controllerState.returnContext = o.returnContext || null;
    controllerState.triggerEl = o.triggerEl || (doc && doc.activeElement) || null;
    if (norm === 'instrument-selection') {
      controllerState.selectedInstrumentDraft = collectLiveContext(o.context).instrumentId || 'ukulele';
    }
    if (norm === 'my-progress' && o.initialTab) {
      controllerState.activeProgressTab = o.initialTab;
    }
    if (norm === 'skill-gym') {
      controllerState.selectedSkillGymCategory = o.initialCategory ? String(o.initialCategory).trim().toLowerCase() : null;
    }
    if (norm === 'challenges') {
      controllerState.selectedChallengeId = o.initialChallengeId ? String(o.initialChallengeId).trim().toLowerCase() : null;
      controllerState.challengeUiMode = controllerState.selectedChallengeId ? 'detail' : 'index';
    }

    const host = renderActiveScreenIntoHost(doc, norm, o.context);
    if (!host) {
      return { ok: true, screenId: norm, headless: true, fromTab };
    }

    setBackgroundInert(doc, true);
    host.classList.remove('hidden');
    host.removeAttribute('aria-hidden');
    host.removeAttribute('inert');
    try { host.inert = false; } catch (_) {}

    // Focus trap & Escape handling
    if (controllerState.keyHandler && doc && typeof doc.removeEventListener === 'function') {
      doc.removeEventListener('keydown', controllerState.keyHandler);
    }
    controllerState.keyHandler = function (ev) {
      if (!controllerState.activeScreenId) return;
      if (ev.key === 'Escape') {
        ev.preventDefault();
        closeSecondaryScreen({ document: doc, restoreFocus: true });
        return;
      }
      if (ev.key === 'Tab') {
        const focusables = Array.from(host.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'))
          .filter((el) => el.offsetParent !== null);
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (ev.shiftKey && doc.activeElement === first) {
          ev.preventDefault();
          last.focus();
        } else if (!ev.shiftKey && doc.activeElement === last) {
          ev.preventDefault();
          first.focus();
        }
      }
    };
    if (doc && typeof doc.addEventListener === 'function') {
      doc.addEventListener('keydown', controllerState.keyHandler);
    }

    focusHeading(host);

    if (QCoach.stateStore && typeof QCoach.stateStore.emit === 'function') {
      QCoach.stateStore.emit('navigation:secondaryOpened', { screenId: norm, fromTab });
    }

    return { ok: true, screenId: norm, fromTab, returnContext: controllerState.returnContext };
  }

  function closeSecondaryScreen(opts) {
    const o = opts || {};
    const doc = o.document || (typeof document !== 'undefined' ? document : null);
    const prevScreen = controllerState.activeScreenId;
    const fromTab = controllerState.fromTab;
    const returnContext = controllerState.returnContext;
    const triggerEl = controllerState.triggerEl;

    if (controllerState.challengeTimerId) {
      clearInterval(controllerState.challengeTimerId);
      controllerState.challengeTimerId = null;
    }
    if (QCoach.challenges && QCoach.challenges.defaultController) {
      const activeCh = QCoach.challenges.defaultController.getAttemptSnapshot();
      if (activeCh) QCoach.challenges.defaultController.cancelAttempt(activeCh.attemptId);
    }
    controllerState.activeScreenId = null;
    controllerState.returnContext = null;
    controllerState.triggerEl = null;

    if (controllerState.keyHandler && doc && typeof doc.removeEventListener === 'function') {
      doc.removeEventListener('keydown', controllerState.keyHandler);
      controllerState.keyHandler = null;
    }

    if (doc) {
      const host = doc.getElementById('qcSecondaryScreenHost');
      if (host) {
        host.classList.add('hidden');
        host.setAttribute('aria-hidden', 'true');
        host.setAttribute('inert', '');
        try { host.inert = true; } catch (_) {}
      }
      setBackgroundInert(doc, false);
    }

    if (o.restoreFocus !== false && triggerEl && typeof triggerEl.focus === 'function') {
      try { triggerEl.focus(); } catch (_) {}
    }

    if (QCoach.stateStore && typeof QCoach.stateStore.emit === 'function') {
      QCoach.stateStore.emit('navigation:secondaryClosed', { screenId: prevScreen, fromTab });
    }

    return { ok: true, closedScreenId: prevScreen, restoredTab: fromTab, returnContext };
  }

  function syncCoachPreferencesUi(doc, user) {
    if (!doc || !QCoach.coachSpeech) return;
    const mode = QCoach.coachSpeech.getModality({ user: user || null });
    if (typeof doc.querySelectorAll === 'function') doc.querySelectorAll('[data-coach-modality-btn]').forEach((btn) => {
      const active = btn.getAttribute('data-coach-modality-btn') === mode;
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
      btn.classList.toggle('qc-coach-mod-btn--active', active);
    });
    const scopeEl = doc.getElementById('settingsCoachScopeNote');
    if (scopeEl) {
      scopeEl.textContent = (user && user.id)
        ? 'Account-scoped preference · synced separately from guest mode.'
        : 'Saved locally on this device (guest mode).';
    }
  }

  function consumeLastSkillGymReturn(activeInstrumentId) {
    const ret = controllerState.lastSkillGymReturn;
    controllerState.lastSkillGymReturn = null;
    if (!ret || (activeInstrumentId && ret.instrumentId && ret.instrumentId !== activeInstrumentId)) return null;
    return ret;
  }

  function consumeLastGuidedPathReturn(activeInstrumentId) {
    const ret = controllerState.lastGuidedPathReturn;
    controllerState.lastGuidedPathReturn = null;
    if (!ret || (activeInstrumentId && ret.instrumentId && ret.instrumentId !== activeInstrumentId)) return null;
    return ret;
  }

  function suspendOrCancelActiveChallenge() {
    if (controllerState.challengeTimerId) {
      clearInterval(controllerState.challengeTimerId);
      controllerState.challengeTimerId = null;
    }
    if (QCoach.challenges && QCoach.challenges.defaultController) {
      const activeCh = QCoach.challenges.defaultController.getAttemptSnapshot();
      if (activeCh && (activeCh.state === 'in_progress' || activeCh.state === 'paused')) {
        QCoach.challenges.defaultController.cancelAttempt(activeCh.attemptId);
      }
    }
  }

  if (QCoach.stateStore && typeof QCoach.stateStore.on === 'function') {
    try {
      QCoach.stateStore.on('stage:autoPausedOnExit', suspendOrCancelActiveChallenge);
    } catch (_) {}
  }
  if (typeof root.addEventListener === 'function') {
    try {
      root.addEventListener('pagehide', suspendOrCancelActiveChallenge);
      root.addEventListener('hashchange', suspendOrCancelActiveChallenge);
      root.addEventListener('popstate', suspendOrCancelActiveChallenge);
    } catch (_) {}
  }


  /**
   * QCOACH-CORE-001 (Phase 1): Concise, plain-language learner-facing unit label mapper.
   * Exposes ZERO internal provenance enums, confidence ranks, or technical jargon.
   */
  function formatUnitProgressionCopy(unitState) {
    const u = unitState || {};
    if (u.unitProgressionStatus === 'verified') {
      return { badge: 'Skill demonstrated', detail: 'Completed through independent checks.' };
    }
    if (u.unitProgressionStatus === 'partially_accessible') {
      const k = Number(u.accessibleDrillCount) || 0;
      const n = Number(u.totalDrillCount) || 0;
      return {
        badge: 'Partially available',
        detail: `${k} of ${n} activities available to practise.`
      };
    }
    if (u.unitProgressionStatus === 'current') {
      if (u.unitAccessSource === 'placement_access') {
        return { badge: 'Suggested starting point', detail: 'Available to practise based on your starting-point check.' };
      }
      if (u.unitAccessSource === 'legacy_access') {
        return { badge: 'Available from earlier practice', detail: 'Continue practising or complete an independent check.' };
      }
      return { badge: 'Current unit', detail: 'Available to practise.' };
    }
    if (u.unitProgressionStatus === 'accessible_unverified') {
      if (u.unitAccessSource === 'placement_access') {
        return { badge: 'Available to practise', detail: 'Unlocked from your suggested starting point.' };
      }
      return { badge: 'Available to practise', detail: 'Open for review or practice.' };
    }
    return { badge: 'Locked', detail: 'Complete earlier steps to unlock.' };
  }

  /**
   * QCOACH-CORE-001 (Account Deletion Addendum): Settings / Account Delete Account View Model.
   */
  function buildAccountDeletionSettingsViewModel(ctx) {
    const c = ctx || {};
    const isSignedIn = Boolean(c.user && c.user.id && String(c.user.id) !== 'guest');
    const delMod = QCoach.accountDeletion || (typeof require === 'function' ? (() => { try { return require('./account-deletion.js'); } catch (_) { return null; } })() : null);
    const consequences = delMod ? delMod.CONSEQUENCE_SUMMARY_ITEMS : [];
    const currentStep = c.deletionState || 'idle';
    return Object.freeze({
      sectionId: 'settings-account-deletion',
      visible: isSignedIn,
      actionLabel: 'Delete account',
      cancelLabel: 'Cancel / Keep my account',
      step1ContinueLabel: 'Continue to delete account',
      step2FinalLabel: 'Permanently delete my account',
      destructivePreselected: false,
      requiresTwoConfirmations: true,
      requiresRecentReauth: true,
      currentStep,
      ariaRole: 'region',
      ariaLabel: 'Account deletion settings',
      consequences
    });
  }

  const secondaryScreensModule = Object.freeze({
    SECONDARY_SCREEN_IDS,
    SUPPORTED_INSTRUMENTS,
    ACHIEVEMENT_FAMILY_FILTERS,
    PROGRESS_TABS,
    TRIAD_DRILL_ALLOWLIST_BY_INSTRUMENT,
    SKILL_GYM_CATEGORY_META,
    getScreenTraceability,
    getActiveSecondaryScreen,
    buildWelcomeViewModel,
    buildInstrumentSelectionViewModel,
    buildMyJourneyViewModel,
    buildGuidedPathViewModel,
    buildSkillGymCategoriesViewModel,
    buildSkillGymCategoryDrillsViewModel,
    buildChallengesViewModel,
    buildLevelReadinessViewModel,
    buildMyProgressViewModel,
    renderMyProgressHtml,
    buildAchievementsViewModel,
    buildCoachPreferencesViewModel,
    openSecondaryScreen,
    closeSecondaryScreen,
    consumeLastSkillGymReturn,
    consumeLastGuidedPathReturn,
    syncCoachPreferencesUi,
    formatUnitProgressionCopy,
    buildAccountDeletionSettingsViewModel
  });

  QCoach.secondaryScreens = secondaryScreensModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = secondaryScreensModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
