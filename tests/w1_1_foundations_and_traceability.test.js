'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.resolve(__dirname, '..');
const validator = require('../src/core/w1_1_metadata_validator.js');
const { parseCsv, readJson } = require('../scripts/validate_w1_1_foundations.js');

const OVERLAY_ROWS = parseCsv('docs/m3.5/FW_07_DEC05_COMPETENCY_DECISION_OVERLAY.csv');
const BASELINE_SHA = '9cec88f2606255e4a088f9879da31cf736708710';

test('WP1: recovered Batch 1 archival register matches exact 728-byte historical blob SHA-256', () => {
  const recoveredPath = path.join(
    ROOT,
    'docs/m3.5/archive/FW_07_DEC05_BATCH_DECISION_REGISTER_B01_HISTORICAL_RECOVERED.csv'
  );
  assert.ok(fs.existsSync(recoveredPath), 'Recovered archival CSV must exist');
  const buf = fs.readFileSync(recoveredPath);
  assert.equal(buf.length, 728, 'Recovered blob must be exactly 728 bytes');
  const sha = crypto.createHash('sha256').update(buf).digest('hex');
  assert.equal(
    sha,
    '73684b138788c90492ce8e5a58e4edebf4cc51fa873e114c44505298d0fac810',
    'Recovered blob SHA-256 must match original malformed-entry blob verbatim'
  );
});

test('WP3: packs/manifest.json satisfies six-instrument metadata contract without breaking legacy fields', () => {
  const manifest = readJson('packs/manifest.json');
  const res = validator.validateManifestMetadata(manifest);
  assert.equal(res.valid, true, `Manifest validation errors: ${res.errors.join('; ')}`);
  assert.equal(manifest.schemaVersion, '3.0');
  assert.equal(manifest.syllabus_ukulele, 'syllabus.json');
  assert.equal(manifest.syllabus_guitar, 'syllabus_guitar.json');
  assert.equal(manifest.syllabus_piano, 'syllabus_piano.json');
  assert.equal(manifest.syllabus_bass, 'syllabus_bass.json');
  assert.equal(manifest.syllabus_harmonica, 'syllabus_harmonica.json');
  assert.equal(manifest.syllabus_harmonium, 'syllabus_harmonium.json');
  assert.equal(res.stats.syllabusKeysPresent, 6);
});

test('WP3: all six instrument syllabi pass shared metadata validator (Wave 1 normalised + Wave 2/3 legacy compatible)', () => {
  const files = [
    ['ukulele', 'packs/syllabus.json', 60, 0],
    ['guitar', 'packs/syllabus_guitar.json', 62, 0],
    ['piano', 'packs/syllabus_piano.json', null, 1],
    ['bass', 'packs/syllabus_bass.json', null, 1],
    ['harmonica', 'packs/syllabus_harmonica.json', null, 1],
    ['harmonium', 'packs/syllabus_harmonium.json', null, 1]
  ];
  for (const [inst, rel, expectedDrills, expectedWarnings] of files) {
    const syl = readJson(rel);
    const res = validator.validateSyllabusMetadata(syl, inst);
    assert.equal(res.valid, true, `${rel} errors: ${res.errors.join('; ')}`);
    assert.equal(res.warnings.length, expectedWarnings, `${rel} unexpected warnings: ${res.warnings.join('; ')}`);
    assert.equal(syl.instrument, inst);
    if (expectedDrills !== null) {
      assert.equal(res.stats.uniqueDrillCount, expectedDrills);
    }
  }
});

test('WP3 negative: validator rejects missing instrument, mismatched metadata, duplicate drill IDs, and unknown instruments', () => {
  const uk = JSON.parse(JSON.stringify(readJson('packs/syllabus.json')));
  delete uk.instrument;
  const missingInst = validator.validateSyllabusMetadata(uk, 'ukulele');
  assert.equal(missingInst.valid, false);
  assert.ok(missingInst.errors.some((e) => e.includes('top-level instrument')));

  const badManifest = JSON.parse(JSON.stringify(readJson('packs/manifest.json')));
  delete badManifest.syllabus_ukulele;
  badManifest.metadata.supportedInstruments.push('violin');
  const mfRes = validator.validateManifestMetadata(badManifest);
  assert.equal(mfRes.valid, false);
  assert.ok(mfRes.errors.some((e) => e.includes('syllabus_ukulele')));
  assert.ok(mfRes.errors.some((e) => e.includes('unknown instrument: violin')));

  const dupDrill = JSON.parse(JSON.stringify(readJson('packs/syllabus.json')));
  dupDrill.drillLibrary.chords.push({ ...dupDrill.drillLibrary.chords[0] });
  const dupRes = validator.validateSyllabusMetadata(dupDrill, 'ukulele');
  assert.equal(dupRes.valid, false);
  assert.ok(dupRes.errors.some((e) => e.includes('Duplicate drill id')));
});

test('WP4: FW-07 DEC-05 overlay remains intact with 105 unique competencies, 0 Ready, mandatory_gate=no, capstone_contribution=UNASSIGNED, implementation_authorised=NO', () => {
  assert.equal(OVERLAY_ROWS.length, 105);
  const seen = new Set();
  for (const row of OVERLAY_ROWS) {
    assert.ok(!seen.has(row.competency_id), `Duplicate competency_id: ${row.competency_id}`);
    seen.add(row.competency_id);
    assert.equal(row.source_mandatory_gate, 'no', `${row.competency_id} must keep mandatory_gate=no`);
    assert.equal(row.implementation_authorised, 'NO', `${row.competency_id} must keep implementation_authorised=NO`);
    assert.equal(row.capstone_contribution, 'UNASSIGNED', `${row.competency_id} must keep capstone_contribution=UNASSIGNED`);
    assert.notEqual(row.source_active_curriculum_eligibility, 'ready', `${row.competency_id} must not be Ready`);
  }
});

test('WP4 positive: Ukulele and Guitar competency traceability manifests pass all R2 validator rules', () => {
  const ukSyl = readJson('packs/syllabus.json');
  const ukTrace = readJson('packs/traceability/ukulele_competency_traceability.json');
  const ukRes = validator.validateCompetencyTraceability(ukTrace, ukSyl, OVERLAY_ROWS);
  assert.equal(ukRes.valid, true, `Ukulele traceability errors: ${ukRes.errors.join('; ')}`);
  assert.equal(ukRes.stats.totalSyllabusItems, 60);
  assert.equal(ukRes.stats.accountedItems, 60);
  assert.equal(ukRes.stats.mappedItems, 51);
  assert.equal(ukRes.stats.unmappedItems, 9);
  assert.equal(ukRes.stats.commonLinks + ukRes.stats.instrumentSpecificLinks, 145);

  const gtSyl = readJson('packs/syllabus_guitar.json');
  const gtTrace = readJson('packs/traceability/guitar_competency_traceability.json');
  const gtRes = validator.validateCompetencyTraceability(gtTrace, gtSyl, OVERLAY_ROWS);
  assert.equal(gtRes.valid, true, `Guitar traceability errors: ${gtRes.errors.join('; ')}`);
  assert.equal(gtRes.stats.totalSyllabusItems, 62);
  assert.equal(gtRes.stats.accountedItems, 62);
  assert.equal(gtRes.stats.mappedItems, 53);
  assert.equal(gtRes.stats.unmappedItems, 9);
  assert.equal(gtRes.stats.commonLinks + gtRes.stats.instrumentSpecificLinks, 147);
});

test('WP4 negative: traceability validator rejects unknown IDs, cross-instrument leakage, Ready promotion, and undocumented UNMAPPED items', () => {
  const ukSyl = readJson('packs/syllabus.json');
  const badTrace = JSON.parse(JSON.stringify(readJson('packs/traceability/ukulele_competency_traceability.json')));

  badTrace.governanceConstraints.readyCompetenciesCount = 1;
  const firstMapped = badTrace.items.find((i) => i.mappingStatus === 'MAPPED');
  firstMapped.competencyLinks.push({
    ...firstMapped.competencyLinks[0],
    competencyId: 'GTR-03',
    scope: 'instrument_specific',
    approvedRole: 'essential_candidate'
  });
  firstMapped.competencyLinks.push({
    ...firstMapped.competencyLinks[0],
    competencyId: 'UKU-99'
  });
  const firstUnmapped = badTrace.items.find((i) => i.mappingStatus === 'UNMAPPED');
  firstUnmapped.unmappedReason = '';

  const res = validator.validateCompetencyTraceability(badTrace, ukSyl, OVERLAY_ROWS);
  assert.equal(res.valid, false);
  assert.ok(res.errors.some((e) => e.includes('readyCompetenciesCount must be 0')));
  assert.ok(res.errors.some((e) => e.includes('out-of-scope competency "GTR-03"')));
  assert.ok(res.errors.some((e) => e.includes('unknown or unapproved competencyId "UKU-99"')));
  assert.ok(res.errors.some((e) => e.includes('must provide non-empty unmappedReason')));
});

test('WP4 negative: traceability validator rejects Wave 2/3 instrument activation under W1.1', () => {
  const pianoSyl = readJson('packs/syllabus_piano.json');
  const badPianoTrace = {
    schemaVersion: '1.0.0',
    instrument: 'piano',
    metadata: {
      metadataSchemaVersion: '1.0.0',
      contentType: 'competency_traceability',
      instrument: 'piano',
      instrumentScope: 'single_instrument',
      provenance: { sourcePath: 'packs/traceability/piano.json', baselineCommit: BASELINE_SHA }
    },
    governanceConstraints: {
      readyCompetenciesCount: 0,
      mandatoryGateActive: false,
      assessmentsActivated: false,
      capstoneAssigned: false,
      approvedCompetencyTotalUnchanged: 105
    },
    items: []
  };
  const res = validator.validateCompetencyTraceability(badPianoTrace, pianoSyl, OVERLAY_ROWS);
  assert.equal(res.valid, false);
  assert.ok(res.errors.some((e) => e.includes('only authorises Wave 1 instruments')));
});

// === R2 WP-A Dedicated Negative Tests (Rules 1 through 8) ===

test('WP-A Rule 1 negative: rejects missing or invalid traceDoc.schemaVersion', () => {
  const ukSyl = readJson('packs/syllabus.json');
  const missingVer = JSON.parse(JSON.stringify(readJson('packs/traceability/ukulele_competency_traceability.json')));
  delete missingVer.schemaVersion;
  const r1 = validator.validateCompetencyTraceability(missingVer, ukSyl, OVERLAY_ROWS);
  assert.equal(r1.valid, false);
  assert.ok(r1.errors.some((e) => e.includes('schemaVersion')));

  const badVer = JSON.parse(JSON.stringify(readJson('packs/traceability/ukulele_competency_traceability.json')));
  badVer.schemaVersion = 'v1-invalid';
  const r2 = validator.validateCompetencyTraceability(badVer, ukSyl, OVERLAY_ROWS);
  assert.equal(r2.valid, false);
  assert.ok(r2.errors.some((e) => e.includes('schemaVersion')));
});

test('WP-A Rule 2 negative: rejects traceDoc.instrument mismatch against syllabus.instrument or metadata.instrument', () => {
  const gtSyl = readJson('packs/syllabus_guitar.json');
  const ukTrace = JSON.parse(JSON.stringify(readJson('packs/traceability/ukulele_competency_traceability.json')));
  // Mismatch against syllabus.instrument (ukulele trace validated with guitar syllabus)
  const r1 = validator.validateCompetencyTraceability(ukTrace, gtSyl, OVERLAY_ROWS);
  assert.equal(r1.valid, false);
  assert.ok(r1.errors.some((e) => e.includes('does not match syllabus.instrument')));

  // Mismatch against metadata.instrument
  const ukSyl = readJson('packs/syllabus.json');
  const badMetaInst = JSON.parse(JSON.stringify(ukTrace));
  badMetaInst.metadata.instrument = 'guitar';
  const r2 = validator.validateCompetencyTraceability(badMetaInst, ukSyl, OVERLAY_ROWS);
  assert.equal(r2.valid, false);
  assert.ok(r2.errors.some((e) => e.includes('does not match metadata.instrument')));
});

test('WP-A Rule 3 negative: rejects missing, truncated 39-char, or uppercase metadata.provenance.baselineCommit', () => {
  const ukSyl = readJson('packs/syllabus.json');
  const baseTrace = readJson('packs/traceability/ukulele_competency_traceability.json');

  for (const badVal of [undefined, 'b79b26a629f36e0a21f5fff0f0ec9411ac49048', BASELINE_SHA.toUpperCase(), 'not-a-sha']) {
    const doc = JSON.parse(JSON.stringify(baseTrace));
    if (badVal === undefined) delete doc.metadata.provenance.baselineCommit;
    else doc.metadata.provenance.baselineCommit = badVal;
    const res = validator.validateCompetencyTraceability(doc, ukSyl, OVERLAY_ROWS);
    assert.equal(res.valid, false, `Expected failure for baselineCommit=${badVal}`);
    assert.ok(res.errors.some((e) => e.includes('baselineCommit must be a valid 40-char lowercase hex Git SHA')));
  }
});

test('WP-A Rule 4 negative: explicitly rejects duplicate competency IDs in overlay (no silent Map overwrite)', () => {
  const ukSyl = readJson('packs/syllabus.json');
  const ukTrace = readJson('packs/traceability/ukulele_competency_traceability.json');
  // Replace last row with duplicate of first row (still length 105, but only 104 unique IDs)
  const dupOverlay = OVERLAY_ROWS.map((r) => ({ ...r }));
  dupOverlay[dupOverlay.length - 1] = { ...dupOverlay[0] };
  const res = validator.validateCompetencyTraceability(ukTrace, ukSyl, dupOverlay);
  assert.equal(res.valid, false);
  assert.ok(res.errors.some((e) => e.includes(`Duplicate competency_id in FW-07 overlay: "${dupOverlay[0].competency_id}"`)));
});

test('WP-A Rule 5 negative: rejects traceability link competencyName mismatch against overlay', () => {
  const ukSyl = readJson('packs/syllabus.json');
  const doc = JSON.parse(JSON.stringify(readJson('packs/traceability/ukulele_competency_traceability.json')));
  const firstMapped = doc.items.find((i) => i.mappingStatus === 'MAPPED');
  firstMapped.competencyLinks[0].competencyName = 'Altered Name Not In Overlay';
  const res = validator.validateCompetencyTraceability(doc, ukSyl, OVERLAY_ROWS);
  assert.equal(res.valid, false);
  assert.ok(res.errors.some((e) => e.includes('competencyName mismatch')));
});

test('WP-A Rule 6 negative: rejects traceability link activeCurriculumEligibility mismatch against overlay', () => {
  const gtSyl = readJson('packs/syllabus_guitar.json');
  const doc = JSON.parse(JSON.stringify(readJson('packs/traceability/guitar_competency_traceability.json')));
  const firstMapped = doc.items.find((i) => i.mappingStatus === 'MAPPED');
  firstMapped.competencyLinks[0].activeCurriculumEligibility = 'ready';
  const res = validator.validateCompetencyTraceability(doc, gtSyl, OVERLAY_ROWS);
  assert.equal(res.valid, false);
  assert.ok(res.errors.some((e) => e.includes('activeCurriculumEligibility mismatch')));
});

test('WP-A Rule 7 negative: rejects governanceConstraints.approvedCompetencyTotalUnchanged !== 105', () => {
  const ukSyl = readJson('packs/syllabus.json');
  const doc = JSON.parse(JSON.stringify(readJson('packs/traceability/ukulele_competency_traceability.json')));
  doc.governanceConstraints.approvedCompetencyTotalUnchanged = 104;
  const res = validator.validateCompetencyTraceability(doc, ukSyl, OVERLAY_ROWS);
  assert.equal(res.valid, false);
  assert.ok(res.errors.some((e) => e.includes('approvedCompetencyTotalUnchanged must equal 105')));
});

test('WP-A Rule 8 negative: rejects any overlay entry where capstone_contribution !== UNASSIGNED', () => {
  const ukSyl = readJson('packs/syllabus.json');
  const ukTrace = readJson('packs/traceability/ukulele_competency_traceability.json');
  const badOverlay = OVERLAY_ROWS.map((r) => ({ ...r }));
  badOverlay[0].capstone_contribution = 'ASSIGNED_CAPSTONE_1';
  const res = validator.validateCompetencyTraceability(ukTrace, ukSyl, badOverlay);
  assert.equal(res.valid, false);
  assert.ok(res.errors.some((e) => e.includes('violates capstone_contribution=UNASSIGNED invariant')));
});
