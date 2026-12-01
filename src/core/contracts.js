/**
 * QCoach Studio — Content & Data Contracts Validator (M1.4)
 * Validates runtime data structures before rendering while preserving backward
 * compatibility with all existing content packs, syllabi, and learner progress.
 *
 * Contracts covered:
 * 1. Instrument metadata
 * 2. Syllabus & learning paths
 * 3. Grade, unit & lesson
 * 4. Exercise / drill definitions
 * 5. Song & content-pack references
 * 6. Practice-session results (client_reported vs server_verified)
 * 7. Learner progress (account + instrument scoped)
 * 8. Asset & audio references
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  const VALID_INSTRUMENT_FAMILIES = Object.freeze(['fretted', 'keyboard', 'wind']);
  const VALID_VERIFICATION_STATUSES = Object.freeze(['client_reported', 'server_verified']);

  function result(valid, errors, warnings) {
    return {
      valid: errors.length === 0,
      errors,
      warnings: warnings || []
    };
  }

  /**
   * 1. Instrument metadata contract
   */
  function validateInstrumentMetadata(meta) {
    const errors = [];
    const warnings = [];
    if (!meta || typeof meta !== 'object') {
      return result(false, ['Instrument metadata must be an object'], warnings);
    }
    if (typeof meta.id !== 'string' || !meta.id.trim()) errors.push('Instrument metadata missing non-empty string id');
    if (typeof meta.label !== 'string' || !meta.label.trim()) errors.push('Instrument metadata missing label');
    if (meta.status !== 'active' && meta.status !== 'planned') errors.push(`Invalid instrument status: ${meta.status}`);
    if (!Array.isArray(meta.tuning) || meta.tuning.length < 2) errors.push('Instrument metadata requires tuning array (min 2 notes)');
    if (typeof meta.minHz !== 'number' || typeof meta.maxHz !== 'number' || meta.minHz <= 0 || meta.maxHz <= meta.minHz) {
      errors.push('Instrument metadata requires valid numeric minHz < maxHz');
    }
    if (typeof meta.syllabusUrl !== 'string' || !meta.syllabusUrl.startsWith('./packs/')) {
      errors.push('Instrument metadata requires relative ./packs/ syllabusUrl');
    }
    if (meta.family && !VALID_INSTRUMENT_FAMILIES.includes(meta.family)) {
      warnings.push(`Unexpected instrument family: ${meta.family}`);
    }
    return result(errors.length === 0, errors, warnings);
  }

  /**
   * 3. Grade, unit & lesson contract
   */
  function validateGuidedUnit(unit) {
    const errors = [];
    const warnings = [];
    if (!unit || typeof unit !== 'object') {
      return result(false, ['Guided unit must be an object'], warnings);
    }
    if (typeof unit.unit !== 'number' || unit.unit < 0) errors.push('Unit must have numeric unit >= 0');
    if (typeof unit.title !== 'string' || !unit.title.trim()) errors.push(`Unit ${unit.unit} missing title`);
    if (!Array.isArray(unit.lessonIds) || unit.lessonIds.length === 0) {
      errors.push(`Unit ${unit.unit} must include a non-empty lessonIds array`);
    }
    return result(errors.length === 0, errors, warnings);
  }

  /**
   * 4. Exercise / drill definition contract
   */
  function validateDrillDefinition(drill) {
    const errors = [];
    const warnings = [];
    if (!drill || typeof drill !== 'object') {
      return result(false, ['Drill definition must be an object'], warnings);
    }
    if (typeof drill.id !== 'string' || !drill.id.trim()) errors.push('Drill missing string id');
    if (typeof drill.title !== 'string' || !drill.title.trim()) errors.push(`Drill ${drill.id || '?'} missing title`);
    if (drill.bpm !== undefined && (typeof drill.bpm !== 'number' || drill.bpm < 20 || drill.bpm > 260)) {
      warnings.push(`Drill ${drill.id} has unusual bpm: ${drill.bpm}`);
    }
    return result(errors.length === 0, errors, warnings);
  }

  /**
   * 2. Syllabus & learning paths contract
   */
  function validateSyllabus(syllabus, expectedInstrument) {
    const errors = [];
    const warnings = [];
    if (!syllabus || typeof syllabus !== 'object') {
      return result(false, ['Syllabus must be an object'], warnings);
    }
    if (!syllabus.drillLibrary || typeof syllabus.drillLibrary !== 'object') {
      errors.push('Syllabus missing drillLibrary object');
    }
    if (!Array.isArray(syllabus.guidedUnits) || syllabus.guidedUnits.length === 0) {
      errors.push('Syllabus missing non-empty guidedUnits array');
    }

    const drillIdSet = new Set();
    if (syllabus.drillLibrary && typeof syllabus.drillLibrary === 'object') {
      for (const paneKey of Object.keys(syllabus.drillLibrary)) {
        const list = syllabus.drillLibrary[paneKey];
        if (!Array.isArray(list)) {
          errors.push(`drillLibrary.${paneKey} must be an array`);
          continue;
        }
        for (const drill of list) {
          const dRes = validateDrillDefinition(drill);
          errors.push(...dRes.errors);
          warnings.push(...dRes.warnings);
          if (drill && drill.id) drillIdSet.add(drill.id);
        }
      }
    }

    if (Array.isArray(syllabus.guidedUnits)) {
      for (const unit of syllabus.guidedUnits) {
        const uRes = validateGuidedUnit(unit);
        errors.push(...uRes.errors);
        warnings.push(...uRes.warnings);
        if (unit && Array.isArray(unit.lessonIds)) {
          for (const lid of unit.lessonIds) {
            if (drillIdSet.size > 0 && !drillIdSet.has(lid)) {
              errors.push(`Unit ${unit.unit} references missing lessonId "${lid}"`);
            }
          }
        }
        if (unit && unit.testOutId && drillIdSet.size > 0 && !drillIdSet.has(unit.testOutId)) {
          errors.push(`Unit ${unit.unit} references missing testOutId "${unit.testOutId}"`);
        }
      }
    }

    if (expectedInstrument && syllabus.instrument && syllabus.instrument !== expectedInstrument) {
      warnings.push(`Syllabus instrument "${syllabus.instrument}" differs from expected "${expectedInstrument}"`);
    }

    return result(errors.length === 0, errors, warnings);
  }

  /**
   * 5. Song & content-pack references contract
   */
  function validateSongRecord(song) {
    const errors = [];
    const warnings = [];
    if (!song || typeof song !== 'object') {
      return result(false, ['Song record must be an object'], warnings);
    }
    if (typeof song.id !== 'string' || !song.id.trim()) errors.push('Song missing string id');
    if (typeof song.title !== 'string' || !song.title.trim()) errors.push(`Song ${song.id || '?'} missing title`);
    if (song.sections !== undefined && !Array.isArray(song.sections)) {
      errors.push(`Song ${song.id || '?'} sections must be an array when present`);
    }
    if (song.chords !== undefined && !Array.isArray(song.chords)) {
      warnings.push(`Song ${song.id || '?'} chords field is not an array`);
    }
    return result(errors.length === 0, errors, warnings);
  }

  function validatePackManifest(manifest) {
    const errors = [];
    const warnings = [];
    if (!manifest || typeof manifest !== 'object') {
      return result(false, ['Pack manifest must be an object'], warnings);
    }
    if (!Array.isArray(manifest.packs) || manifest.packs.length === 0) {
      errors.push('Pack manifest must contain a non-empty packs array');
    } else {
      for (const pack of manifest.packs) {
        if (!pack || typeof pack.id !== 'string' || !pack.id) errors.push('Pack entry missing id');
        if (!pack || typeof pack.url !== 'string' || !pack.url.startsWith('./packs/')) {
          errors.push(`Pack ${pack && pack.id ? pack.id : '?'} must have relative ./packs/ url`);
        }
      }
    }
    return result(errors.length === 0, errors, warnings);
  }

  /**
   * 6. Practice-session result / scorecard contract (preserves M0 client_reported vs server_verified)
   */
  function validateScorecard(card) {
    const errors = [];
    const warnings = [];
    if (!card || typeof card !== 'object') {
      return result(false, ['Scorecard must be an object'], warnings);
    }
    if (typeof card.drill_id !== 'string' || !card.drill_id.trim()) errors.push('Scorecard missing drill_id');
    const score = Number(card.best_score);
    if (!Number.isFinite(score) || score < 0 || score > 100) errors.push('Scorecard best_score must be 0..100');
    const status = card.verification_status || 'client_reported';
    if (!VALID_VERIFICATION_STATUSES.includes(status)) {
      errors.push(`Invalid scorecard verification_status: ${status}`);
    }
    return result(errors.length === 0, errors, warnings);
  }

  /**
   * 7. Learner progress contract
   */
  function validateLearnerProgressScope(scope) {
    const errors = [];
    const warnings = [];
    if (!scope || typeof scope !== 'object') {
      return result(false, ['Learner progress scope must be an object'], warnings);
    }
    if (typeof scope.accountId !== 'string' || !scope.accountId.trim()) errors.push('Progress scope missing accountId');
    if (typeof scope.instrumentId !== 'string' || !scope.instrumentId.trim()) errors.push('Progress scope missing instrumentId');
    return result(errors.length === 0, errors, warnings);
  }

  /**
   * 8. Asset & audio reference contract
   */
  function validateAssetReference(assetPath) {
    const errors = [];
    const warnings = [];
    if (typeof assetPath !== 'string' || !assetPath.trim()) {
      return result(false, ['Asset reference must be a non-empty string'], warnings);
    }
    if (/^\//.test(assetPath)) {
      errors.push(`Asset reference "${assetPath}" must be relative (./...) for GitHub Pages compatibility`);
    }
    if (/^javascript:/i.test(assetPath)) {
      errors.push('Asset reference cannot use javascript: scheme');
    }
    return result(errors.length === 0, errors, warnings);
  }


  /**
   * 9. M2 Onboarding state contract
   */
  function validateOnboardingState(obj) {
    const errors = [];
    const warnings = [];
    if (!obj || typeof obj !== 'object') {
      return result(false, ['Onboarding state must be an object'], warnings);
    }
    if (typeof obj.schemaVersion !== 'number' || obj.schemaVersion < 1) {
      errors.push('Onboarding state requires numeric schemaVersion >= 1');
    }
    if (typeof obj.completed !== 'boolean') errors.push('Onboarding state requires boolean completed');
    if (typeof obj.dismissed !== 'boolean') errors.push('Onboarding state requires boolean dismissed');
    if (obj.competencyClaim && obj.competencyClaim !== 'self_reported_preference_only') {
      errors.push('Onboarding state must not claim verified competency');
    }
    return result(errors.length === 0, errors, warnings);
  }

  /**
   * 10. M2 Next-action recommendation contract
   */
  function validateNextActionRecommendation(obj) {
    const errors = [];
    const warnings = [];
    if (!obj || typeof obj !== 'object') {
      return result(false, ['Next action must be an object'], warnings);
    }
    if (typeof obj.reasonCode !== 'string' || !obj.reasonCode.trim()) errors.push('Next action requires reasonCode');
    if (typeof obj.ctaLabel !== 'string' || !obj.ctaLabel.trim()) errors.push('Next action requires ctaLabel');
    if (typeof obj.title !== 'string' || !obj.title.trim()) errors.push('Next action requires title');
    if (!['drill', 'song', 'tab'].includes(obj.actionType)) errors.push(`Invalid next actionType: ${obj.actionType}`);
    if (!['home', 'stage', 'songbook', 'learn', 'tuner'].includes(obj.targetTab)) errors.push(`Invalid targetTab: ${obj.targetTab}`);
    return result(errors.length === 0, errors, warnings);
  }

  /**
   * 11. M2 Guest snapshot contract
   */
  function validateGuestSnapshot(obj) {
    const errors = [];
    const warnings = [];
    if (!obj || typeof obj !== 'object') {
      return result(false, ['Guest snapshot must be an object'], warnings);
    }
    if (typeof obj.schemaVersion !== 'number' || obj.schemaVersion < 1) errors.push('Guest snapshot requires schemaVersion >= 1');
    if (typeof obj.snapshotId !== 'string' || !obj.snapshotId.startsWith('mig_v1_')) errors.push('Guest snapshot requires deterministic snapshotId');
    if (obj.sourceScope !== 'guest') errors.push('Guest snapshot sourceScope must be "guest"');
    if (!obj.instruments || typeof obj.instruments !== 'object') {
      errors.push('Guest snapshot requires instruments map');
    } else {
      for (const inst of ['ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium']) {
        if (!obj.instruments[inst]) errors.push(`Guest snapshot missing instrument scope: ${inst}`);
      }
    }
    return result(errors.length === 0, errors, warnings);
  }

  /**
   * 12. M2 Plan catalogue contract (integer minor units, no unapproved live paid pricing)
   */
  function validatePlanCatalogue(cat) {
    const errors = [];
    const warnings = [];
    if (!cat || typeof cat !== 'object') {
      return result(false, ['Plan catalogue must be an object'], warnings);
    }
    if (typeof cat.catalogueVersion !== 'string' || !cat.catalogueVersion.trim()) {
      errors.push('Plan catalogue requires catalogueVersion');
    }
    if (!Array.isArray(cat.plans) || cat.plans.length === 0) {
      errors.push('Plan catalogue requires non-empty plans array');
    } else {
      for (const p of cat.plans) {
        if (!p || typeof p.id !== 'string' || !p.id.trim()) errors.push('Plan missing id');
        if (typeof p.active !== 'boolean' || typeof p.visible !== 'boolean') errors.push(`Plan ${p && p.id} missing boolean active/visible`);
        if (p.priceMinorUnits !== null && p.priceMinorUnits !== undefined) {
          if (!Number.isInteger(p.priceMinorUnits) || p.priceMinorUnits < 0) {
            errors.push(`Plan ${p.id} priceMinorUnits must be a non-negative integer or null`);
          }
        }
        if (!Array.isArray(p.entitlements)) errors.push(`Plan ${p && p.id} requires entitlements array`);
      }
    }
    return result(errors.length === 0, errors, warnings);
  }

  /**
   * 13. M2 Entitlement snapshot contract
   */
  function validateEntitlementSnapshot(snap) {
    const errors = [];
    const warnings = [];
    if (!snap || typeof snap !== 'object') {
      return result(false, ['Entitlement snapshot must be an object'], warnings);
    }
    if (!['server', 'fail_closed_default'].includes(snap.source)) {
      errors.push(`Invalid entitlement source: ${snap.source}`);
    }
    if (typeof snap.planId !== 'string' || !snap.planId.trim()) errors.push('Entitlement snapshot requires planId');
    if (!Array.isArray(snap.capabilities)) errors.push('Entitlement snapshot requires capabilities array');
    return result(errors.length === 0, errors, warnings);
  }

  const contractsModule = Object.freeze({
    VALID_INSTRUMENT_FAMILIES,
    VALID_VERIFICATION_STATUSES,
    validateInstrumentMetadata,
    validateGuidedUnit,
    validateDrillDefinition,
    validateSyllabus,
    validateSongRecord,
    validatePackManifest,
    validateScorecard,
    validateLearnerProgressScope,
    validateAssetReference,
    validateOnboardingState,
    validateNextActionRecommendation,
    validateGuestSnapshot,
    validatePlanCatalogue,
    validateEntitlementSnapshot
  });

  QCoach.contracts = contractsModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = contractsModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
