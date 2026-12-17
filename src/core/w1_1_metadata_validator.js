/**
 * QCoach Studio — W1.1 Shared Metadata & Competency Traceability Validator (R2)
 * Pure, non-mutating validation contracts for:
 *   1. Shared metadata normalisation across all six canonical instruments
 *   2. Syllabus & manifest metadata symmetry and backward compatibility
 *   3. Wave 1 (Ukulele & Guitar) competency traceability against FW-07 DEC-05 overlay
 *
 * Governance invariants enforced (R2 hardened):
 *   - All six canonical instruments remain intact: ukulele, guitar, piano, bass, harmonica, harmonium
 *   - metadata.provenance.baselineCommit is required and must be a 40-char lowercase hex Git SHA
 *   - traceDoc.schemaVersion must be present and valid semver
 *   - traceDoc.instrument must match both syllabus.instrument and metadata.instrument
 *   - Duplicate competency IDs in the FW-07 overlay are explicitly rejected (never silently overwritten)
 *   - Approved competency total in governanceConstraints and overlay must equal exactly 105
 *   - Every overlay row must retain capstone_contribution=UNASSIGNED
 *   - Each traceability link must match overlay competencyName, activeCurriculumEligibility,
 *     scope, approvedRole, introduced/practised/demonstrated levels, candidateModality,
 *     mandatoryGate=no, and implementationAuthorised=NO
 *   - No Ready promotion, no mandatory gates, no capstone assignment, no assessment activation
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  const CANONICAL_INSTRUMENTS = Object.freeze([
    'ukulele',
    'guitar',
    'piano',
    'bass',
    'harmonica',
    'harmonium'
  ]);

  const WAVE_1_INSTRUMENTS = Object.freeze(['ukulele', 'guitar']);

  const VALID_CONTENT_TYPES = Object.freeze([
    'syllabus',
    'content_manifest',
    'competency_traceability',
    'song_pack'
  ]);

  const VALID_INSTRUMENT_SCOPES = Object.freeze([
    'single_instrument',
    'all_six_instruments',
    'wave_1_instruments',
    'shared_multi_instrument'
  ]);

  const VALID_MAPPING_STATUSES = Object.freeze(['MAPPED', 'UNMAPPED']);

  const VALID_TRACEABILITY_LINK_ROLES = Object.freeze([
    'primary_practice_alignment',
    'supporting_practice_alignment',
    'unmapped_exception'
  ]);

  const APPROVED_COMPETENCY_TOTAL = 105;
  const STABLE_ID_RE = /^[a-z0-9][a-z0-9._-]{1,63}$/;
  const SEMVER_RE = /^\d+\.\d+(\.\d+)?$/;
  const SHA_RE = /^[0-9a-f]{40}$/;

  function makeResult(errors, warnings, stats) {
    return {
      valid: errors.length === 0,
      errors: errors.slice(),
      warnings: (warnings || []).slice(),
      stats: stats || {}
    };
  }

  /**
   * Collect all drill objects from a syllabus drillLibrary.
   * Returns { drills: Array<{category, drill}>, byId: Map<string, object>, duplicateIds: string[] }.
   */
  function extractSyllabusDrills(syllabus) {
    const drills = [];
    const byId = new Map();
    const duplicateIds = [];
    if (!syllabus || typeof syllabus.drillLibrary !== 'object' || syllabus.drillLibrary === null) {
      return { drills, byId, duplicateIds };
    }
    for (const [category, list] of Object.entries(syllabus.drillLibrary)) {
      if (!Array.isArray(list)) continue;
      for (const drill of list) {
        drills.push({ category, drill });
        const id = drill && typeof drill.id === 'string' ? drill.id : '';
        if (id) {
          if (byId.has(id)) {
            duplicateIds.push(id);
          } else {
            byId.set(id, { category, drill });
          }
        }
      }
    }
    return { drills, byId, duplicateIds };
  }

  /**
   * Validate the shared W1.1 metadata envelope.
   */
  function validateSharedMetadata(metadata, options) {
    const opts = options || {};
    const errors = [];
    const warnings = [];

    if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
      errors.push('Shared metadata block must be a non-null object');
      return makeResult(errors, warnings);
    }

    if (typeof metadata.metadataSchemaVersion !== 'string' || !SEMVER_RE.test(metadata.metadataSchemaVersion)) {
      errors.push(`Invalid or missing metadataSchemaVersion: ${metadata.metadataSchemaVersion}`);
    }

    if (!VALID_CONTENT_TYPES.includes(metadata.contentType)) {
      errors.push(`Unsupported contentType: ${metadata.contentType}`);
    } else if (opts.expectedContentType && metadata.contentType !== opts.expectedContentType) {
      errors.push(`Expected contentType "${opts.expectedContentType}", got "${metadata.contentType}"`);
    }

    if (!VALID_INSTRUMENT_SCOPES.includes(metadata.instrumentScope)) {
      errors.push(`Unsupported instrumentScope: ${metadata.instrumentScope}`);
    }

    if (metadata.instrumentScope === 'single_instrument') {
      if (!CANONICAL_INSTRUMENTS.includes(metadata.instrument)) {
        errors.push(`single_instrument scope requires canonical instrument id, got: ${metadata.instrument}`);
      } else if (opts.expectedInstrument && metadata.instrument !== opts.expectedInstrument) {
        errors.push(`Expected metadata.instrument "${opts.expectedInstrument}", got "${metadata.instrument}"`);
      }
    }

    if (metadata.instrumentScope === 'all_six_instruments') {
      if (!Array.isArray(metadata.supportedInstruments)) {
        errors.push('all_six_instruments scope requires supportedInstruments array');
      } else {
        for (const inst of CANONICAL_INSTRUMENTS) {
          if (!metadata.supportedInstruments.includes(inst)) {
            errors.push(`supportedInstruments missing canonical instrument: ${inst}`);
          }
        }
        for (const inst of metadata.supportedInstruments) {
          if (!CANONICAL_INSTRUMENTS.includes(inst)) {
            errors.push(`supportedInstruments contains unknown instrument: ${inst}`);
          }
        }
      }
    }

    if (!metadata.provenance || typeof metadata.provenance !== 'object') {
      errors.push('metadata.provenance must be a non-null object');
    } else {
      if (typeof metadata.provenance.sourcePath !== 'string' || !metadata.provenance.sourcePath.trim()) {
        errors.push('metadata.provenance.sourcePath must be a non-empty string');
      }
      if (typeof metadata.provenance.baselineCommit !== 'string' || !SHA_RE.test(metadata.provenance.baselineCommit)) {
        errors.push(`metadata.provenance.baselineCommit must be a valid 40-char lowercase hex Git SHA, got: ${metadata.provenance.baselineCommit}`);
      }
    }

    return makeResult(errors, warnings);
  }

  /**
   * Validate a syllabus file against the W1.1 shared metadata contract.
   * Backward compatibility: for non-Wave-1 legacy syllabi when requireMetadataBlock is false,
   * absence of the optional W1.1 `metadata` block produces a warning rather than an error.
   */
  function validateSyllabusMetadata(syllabus, expectedInstrument, options) {
    const opts = options || {};
    const errors = [];
    const warnings = [];

    if (!syllabus || typeof syllabus !== 'object' || Array.isArray(syllabus)) {
      return makeResult(['Syllabus must be a non-null object'], warnings);
    }

    if (typeof syllabus.schemaVersion !== 'string' || !SEMVER_RE.test(syllabus.schemaVersion)) {
      errors.push(`Syllabus schemaVersion must be semver-like string, got: ${syllabus.schemaVersion}`);
    }

    if (typeof syllabus.instrument !== 'string' || !CANONICAL_INSTRUMENTS.includes(syllabus.instrument)) {
      errors.push(`Syllabus top-level instrument must be one of [${CANONICAL_INSTRUMENTS.join(', ')}], got: ${syllabus.instrument}`);
    } else if (expectedInstrument && syllabus.instrument !== expectedInstrument) {
      errors.push(`Syllabus instrument mismatch: expected "${expectedInstrument}", got "${syllabus.instrument}"`);
    }

    const requireMetadata =
      opts.requireMetadataBlock !== undefined
        ? Boolean(opts.requireMetadataBlock)
        : WAVE_1_INSTRUMENTS.includes(expectedInstrument || syllabus.instrument);

    if (syllabus.metadata) {
      const mRes = validateSharedMetadata(syllabus.metadata, {
        expectedContentType: 'syllabus',
        expectedInstrument: expectedInstrument || syllabus.instrument
      });
      errors.push(...mRes.errors);
      warnings.push(...mRes.warnings);
      if (syllabus.metadata.instrument && syllabus.instrument && syllabus.metadata.instrument !== syllabus.instrument) {
        errors.push(`metadata.instrument "${syllabus.metadata.instrument}" does not match top-level instrument "${syllabus.instrument}"`);
      }
    } else if (requireMetadata) {
      errors.push(`Syllabus for "${expectedInstrument || syllabus.instrument}" is missing required W1.1 metadata block`);
    } else {
      warnings.push(`Non-Wave-1 syllabus "${syllabus.instrument || 'unknown'}" omits optional W1.1 metadata block (legacy backward-compatible mode)`);
    }

    if (!Array.isArray(syllabus.guidedUnits) || syllabus.guidedUnits.length === 0) {
      errors.push('Syllabus must define a non-empty guidedUnits array');
    }

    const { drills, byId, duplicateIds } = extractSyllabusDrills(syllabus);
    if (drills.length === 0) {
      errors.push('Syllabus drillLibrary must contain at least one drill');
    }
    for (const dup of duplicateIds) {
      errors.push(`Duplicate drill id in drillLibrary: ${dup}`);
    }
    for (const { category, drill } of drills) {
      if (!drill || typeof drill !== 'object') {
        errors.push(`Invalid non-object drill entry in category "${category}"`);
        continue;
      }
      if (typeof drill.id !== 'string' || !STABLE_ID_RE.test(drill.id)) {
        errors.push(`Invalid or unstable drill id "${drill.id}" in category "${category}"`);
      }
      if (typeof drill.title !== 'string' || !drill.title.trim()) {
        errors.push(`Drill "${drill.id}" missing non-empty title`);
      }
    }

    if (Array.isArray(syllabus.guidedUnits)) {
      for (const u of syllabus.guidedUnits) {
        if (!Array.isArray(u.lessonIds)) {
          errors.push(`Unit ${u.unit} missing lessonIds array`);
          continue;
        }
        for (const lid of u.lessonIds) {
          if (!byId.has(lid)) {
            errors.push(`Unit ${u.unit} references unknown lessonId "${lid}"`);
          }
        }
        if (u.testOutId && !byId.has(u.testOutId)) {
          errors.push(`Unit ${u.unit} references unknown testOutId "${u.testOutId}"`);
        }
      }
    }

    return makeResult(errors, warnings, {
      instrument: syllabus.instrument || null,
      schemaVersion: syllabus.schemaVersion || null,
      unitCount: Array.isArray(syllabus.guidedUnits) ? syllabus.guidedUnits.length : 0,
      drillCount: drills.length,
      uniqueDrillCount: byId.size
    });
  }

  /**
   * Validate packs/manifest.json for six-instrument syllabus symmetry and pack ID uniqueness.
   */
  function validateManifestMetadata(manifest) {
    const errors = [];
    const warnings = [];

    if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
      return makeResult(['Manifest must be a non-null object'], warnings);
    }

    if (typeof manifest.schemaVersion !== 'string' || !SEMVER_RE.test(manifest.schemaVersion)) {
      errors.push(`Manifest schemaVersion must be semver-like string, got: ${manifest.schemaVersion}`);
    }

    if (!Array.isArray(manifest.packs) || manifest.packs.length === 0) {
      errors.push('Manifest must contain a non-empty packs array');
    } else {
      const seenPackIds = new Set();
      for (const pack of manifest.packs) {
        if (!pack || typeof pack.id !== 'string' || !STABLE_ID_RE.test(pack.id)) {
          errors.push(`Invalid pack id: ${pack && pack.id}`);
        } else if (seenPackIds.has(pack.id)) {
          errors.push(`Duplicate pack id in manifest: ${pack.id}`);
        } else {
          seenPackIds.add(pack.id);
        }
        if (typeof pack.url !== 'string' || !pack.url.startsWith('./packs/')) {
          errors.push(`Pack "${pack && pack.id}" must specify relative ./packs/ url`);
        }
      }
    }

    for (const inst of CANONICAL_INSTRUMENTS) {
      const key = `syllabus_${inst}`;
      if (typeof manifest[key] !== 'string' || !manifest[key].endsWith('.json')) {
        errors.push(`Manifest missing canonical syllabus reference "${key}"`);
      }
    }

    const mRes = validateSharedMetadata(manifest.metadata, {
      expectedContentType: 'content_manifest'
    });
    errors.push(...mRes.errors);
    warnings.push(...mRes.warnings);

    return makeResult(errors, warnings, {
      packCount: Array.isArray(manifest.packs) ? manifest.packs.length : 0,
      syllabusKeysPresent: CANONICAL_INSTRUMENTS.filter((i) => typeof manifest[`syllabus_${i}`] === 'string').length
    });
  }

  /**
   * Validate a Wave 1 competency traceability manifest against:
   *   - The target instrument's syllabus (1-to-1 coverage of every drill id, instrument match, no orphans/duplicates)
   *   - The controlling FW-07 DEC-05 overlay (exactly 105 unique approved IDs, capstone_contribution=UNASSIGNED,
   *     exact name/eligibility/role/levels/modality/scope, strict instrument applicability,
   *     0 Ready, mandatory_gate=no, implementation_authorised=NO)
   */
  function validateCompetencyTraceability(traceDoc, syllabus, overlayRows) {
    const errors = [];
    const warnings = [];

    if (!traceDoc || typeof traceDoc !== 'object' || Array.isArray(traceDoc)) {
      return makeResult(['Traceability document must be a non-null object'], warnings);
    }

    // Rule 1: traceDoc.schemaVersion must be present and valid semver
    if (typeof traceDoc.schemaVersion !== 'string' || !SEMVER_RE.test(traceDoc.schemaVersion)) {
      errors.push(`Traceability document schemaVersion must be a valid semver string, got: ${traceDoc.schemaVersion}`);
    }

    const instrument = traceDoc.instrument;
    if (!WAVE_1_INSTRUMENTS.includes(instrument)) {
      errors.push(`W1.1 traceability only authorises Wave 1 instruments [${WAVE_1_INSTRUMENTS.join(', ')}], got: ${instrument}`);
    }

    // Rule 2: traceDoc.instrument must match both syllabus.instrument and metadata.instrument
    if (!syllabus || typeof syllabus !== 'object') {
      errors.push('Syllabus must be a non-null object for traceability validation');
    } else if (syllabus.instrument !== instrument) {
      errors.push(`Traceability instrument "${instrument}" does not match syllabus.instrument "${syllabus.instrument}"`);
    }

    const mRes = validateSharedMetadata(traceDoc.metadata, {
      expectedContentType: 'competency_traceability',
      expectedInstrument: instrument
    });
    errors.push(...mRes.errors);
    warnings.push(...mRes.warnings);

    if (traceDoc.metadata && traceDoc.metadata.instrument !== instrument) {
      errors.push(`Traceability instrument "${instrument}" does not match metadata.instrument "${traceDoc.metadata.instrument}"`);
    }

    // Enforce non-negotiable governance guardrails on the traceability document
    const gov = traceDoc.governanceConstraints;
    if (!gov || typeof gov !== 'object') {
      errors.push('Traceability document missing governanceConstraints block');
    } else {
      if (gov.readyCompetenciesCount !== 0) {
        errors.push(`Governance violation: readyCompetenciesCount must be 0, got ${gov.readyCompetenciesCount}`);
      }
      if (gov.mandatoryGateActive !== false) {
        errors.push('Governance violation: mandatoryGateActive must be false');
      }
      if (gov.assessmentsActivated !== false) {
        errors.push('Governance violation: assessmentsActivated must be false');
      }
      if (gov.capstoneAssigned !== false) {
        errors.push('Governance violation: capstoneAssigned must be false');
      }
      // Rule 7: Governance-approved competency total must equal exactly 105
      if (gov.approvedCompetencyTotalUnchanged !== APPROVED_COMPETENCY_TOTAL) {
        errors.push(
          `Governance violation: approvedCompetencyTotalUnchanged must equal ${APPROVED_COMPETENCY_TOTAL}, got ${gov.approvedCompetencyTotalUnchanged}`
        );
      }
    }

    // Build overlay lookup while rejecting duplicates and enforcing overlay invariants
    const overlayById = new Map();
    if (!Array.isArray(overlayRows) || overlayRows.length !== APPROVED_COMPETENCY_TOTAL) {
      errors.push(
        `FW-07 overlay must contain exactly ${APPROVED_COMPETENCY_TOTAL} approved competencies, got ${Array.isArray(overlayRows) ? overlayRows.length : 0}`
      );
    }
    if (Array.isArray(overlayRows)) {
      for (let i = 0; i < overlayRows.length; i++) {
        const row = overlayRows[i];
        const cid = row && typeof row.competency_id === 'string' ? row.competency_id.trim() : '';
        if (!cid) {
          errors.push(`FW-07 overlay row ${i} is missing a valid competency_id`);
          continue;
        }
        // Rule 4: Explicitly reject duplicate competency IDs in overlay (never silently overwrite)
        if (overlayById.has(cid)) {
          errors.push(`Duplicate competency_id in FW-07 overlay: "${cid}"`);
          continue;
        }
        // Rule 8: Every overlay entry must retain capstone_contribution=UNASSIGNED
        if (row.capstone_contribution !== 'UNASSIGNED') {
          errors.push(
            `FW-07 overlay entry "${cid}" violates capstone_contribution=UNASSIGNED invariant (got "${row.capstone_contribution}")`
          );
        }
        overlayById.set(cid, row);
      }
      if (overlayById.size !== APPROVED_COMPETENCY_TOTAL && overlayRows.length === APPROVED_COMPETENCY_TOTAL) {
        errors.push(
          `FW-07 overlay must contain exactly ${APPROVED_COMPETENCY_TOTAL} unique competency IDs, got ${overlayById.size}`
        );
      }
    }

    const { byId: syllabusById } = extractSyllabusDrills(syllabus);
    if (!Array.isArray(traceDoc.items)) {
      errors.push('Traceability document missing items array');
      return makeResult(errors, warnings);
    }

    const expectedProfile = instrument === 'ukulele' ? 'PROF-UKULELE' : instrument === 'guitar' ? 'PROF-GUITAR' : '';
    const seenItemIds = new Set();
    let mappedCount = 0;
    let unmappedCount = 0;
    let commonLinks = 0;
    let instrumentSpecificLinks = 0;

    for (const item of traceDoc.items) {
      if (!item || typeof item !== 'object') {
        errors.push('Traceability item must be an object');
        continue;
      }
      const id = item.itemId;
      if (typeof id !== 'string' || !id.trim()) {
        errors.push('Traceability item missing itemId');
        continue;
      }
      if (seenItemIds.has(id)) {
        errors.push(`Duplicate traceability entry for itemId "${id}"`);
      }
      seenItemIds.add(id);

      if (!syllabusById.has(id)) {
        errors.push(`Traceability itemId "${id}" does not exist in ${instrument} syllabus`);
      }

      if (!VALID_MAPPING_STATUSES.includes(item.mappingStatus)) {
        errors.push(`Item "${id}" has invalid mappingStatus: ${item.mappingStatus}`);
        continue;
      }

      if (item.mappingStatus === 'UNMAPPED') {
        unmappedCount++;
        if (Array.isArray(item.competencyLinks) && item.competencyLinks.length > 0) {
          errors.push(`UNMAPPED item "${id}" must have an empty competencyLinks array`);
        }
        if (typeof item.unmappedReason !== 'string' || !item.unmappedReason.trim()) {
          errors.push(`UNMAPPED item "${id}" must provide non-empty unmappedReason`);
        }
        if (typeof item.proposedResolution !== 'string' || !item.proposedResolution.trim()) {
          errors.push(`UNMAPPED item "${id}" must provide non-empty proposedResolution`);
        }
      } else {
        mappedCount++;
        if (!Array.isArray(item.competencyLinks) || item.competencyLinks.length === 0) {
          errors.push(`MAPPED item "${id}" must include at least one competencyLink`);
          continue;
        }
        const seenCompForItem = new Set();
        for (const link of item.competencyLinks) {
          const cid = link && link.competencyId;
          if (!cid || !overlayById.has(cid)) {
            errors.push(`Item "${id}" references unknown or unapproved competencyId "${cid}"`);
            continue;
          }
          if (seenCompForItem.has(cid)) {
            errors.push(`Item "${id}" duplicates competencyId "${cid}"`);
          }
          seenCompForItem.add(cid);

          const ov = overlayById.get(cid);
          const profiles = String(ov.applicable_profiles || '');
          if (expectedProfile && !profiles.includes(expectedProfile)) {
            errors.push(`Item "${id}" (${instrument}) maps to out-of-scope competency "${cid}" (applicable_profiles="${profiles}")`);
          }
          // Rule 5: competencyName must match approved overlay entry
          if (link.competencyName !== ov.competency_name) {
            errors.push(`Item "${id}" competency "${cid}" competencyName mismatch: got "${link.competencyName}", overlay has "${ov.competency_name}"`);
          }
          // Rule 6: activeCurriculumEligibility must match source_active_curriculum_eligibility
          if (link.activeCurriculumEligibility !== ov.source_active_curriculum_eligibility) {
            errors.push(
              `Item "${id}" competency "${cid}" activeCurriculumEligibility mismatch: got "${link.activeCurriculumEligibility}", overlay has "${ov.source_active_curriculum_eligibility}"`
            );
          }
          if (link.scope !== ov.scope) {
            errors.push(`Item "${id}" competency "${cid}" scope mismatch: got "${link.scope}", overlay has "${ov.scope}"`);
          }
          if (link.approvedRole !== ov.approved_role) {
            errors.push(`Item "${id}" competency "${cid}" approvedRole mismatch: got "${link.approvedRole}", overlay has "${ov.approved_role}"`);
          }
          if (String(link.introducedLevel) !== String(ov.approved_introduced_level)) {
            errors.push(`Item "${id}" competency "${cid}" introducedLevel mismatch`);
          }
          if (String(link.practisedFromLevel) !== String(ov.approved_practised_from_level)) {
            errors.push(`Item "${id}" competency "${cid}" practisedFromLevel mismatch`);
          }
          if (String(link.demonstratedByLevel) !== String(ov.approved_demonstrated_by_level)) {
            errors.push(`Item "${id}" competency "${cid}" demonstratedByLevel mismatch`);
          }
          if (link.candidateModality !== ov.approved_candidate_assessment_modality) {
            errors.push(`Item "${id}" competency "${cid}" candidateModality mismatch`);
          }
          if (link.mandatoryGate !== 'no') {
            errors.push(`Item "${id}" competency "${cid}" violates mandatoryGate=no invariant`);
          }
          if (link.implementationAuthorised !== 'NO') {
            errors.push(`Item "${id}" competency "${cid}" violates implementationAuthorised=NO invariant`);
          }
          if (!VALID_TRACEABILITY_LINK_ROLES.includes(link.linkRole)) {
            errors.push(`Item "${id}" competency "${cid}" has invalid linkRole: ${link.linkRole}`);
          }
          if (typeof link.evidenceBasis !== 'string' || !link.evidenceBasis.trim()) {
            errors.push(`Item "${id}" competency "${cid}" missing evidenceBasis`);
          }

          if (ov.scope === 'common') commonLinks++;
          else if (ov.scope === 'instrument_specific') instrumentSpecificLinks++;
        }
      }
    }

    for (const drillId of syllabusById.keys()) {
      if (!seenItemIds.has(drillId)) {
        errors.push(`Syllabus drill "${drillId}" is missing from ${instrument} traceability manifest`);
      }
    }

    return makeResult(errors, warnings, {
      instrument,
      totalSyllabusItems: syllabusById.size,
      accountedItems: seenItemIds.size,
      mappedItems: mappedCount,
      unmappedItems: unmappedCount,
      commonLinks,
      instrumentSpecificLinks
    });
  }

  const api = Object.freeze({
    CANONICAL_INSTRUMENTS,
    WAVE_1_INSTRUMENTS,
    VALID_CONTENT_TYPES,
    VALID_INSTRUMENT_SCOPES,
    VALID_MAPPING_STATUSES,
    VALID_TRACEABILITY_LINK_ROLES,
    APPROVED_COMPETENCY_TOTAL,
    extractSyllabusDrills,
    validateSharedMetadata,
    validateSyllabusMetadata,
    validateManifestMetadata,
    validateCompetencyTraceability
  });

  QCoach.w1_1MetadataValidator = api;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
