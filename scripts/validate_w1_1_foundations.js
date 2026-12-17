#!/usr/bin/env node
'use strict';

/**
 * QCoach Studio — W1.1 Foundations, Metadata & Traceability CLI Validator
 * Read-only, non-mutating validation across:
 *   - packs/manifest.json (six-instrument symmetry)
 *   - all six packs/syllabus*.json files
 *   - packs/traceability/ukulele_competency_traceability.json
 *   - packs/traceability/guitar_competency_traceability.json
 *   - docs/m3.5/FW_07_DEC05_COMPETENCY_DECISION_OVERLAY.csv (105 approved IDs)
 */
const fs = require('fs');
const path = require('path');
const validator = require('../src/core/w1_1_metadata_validator.js');

const ROOT = path.resolve(__dirname, '..');

function readJson(relPath) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, relPath), 'utf8'));
}

function parseCsv(relPath) {
  const raw = fs.readFileSync(path.join(ROOT, relPath), 'utf8').replace(/^\uFEFF/, '');
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const splitLine = (line) => {
    const out = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        out.push(cur);
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur);
    return out;
  };
  const headers = splitLine(lines[0]);
  return lines.slice(1).map((line) => {
    const vals = splitLine(line);
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = vals[idx] !== undefined ? vals[idx] : '';
    });
    return obj;
  });
}

function main() {
  let hasError = false;
  const report = [];

  const manifest = readJson('packs/manifest.json');
  const mfRes = validator.validateManifestMetadata(manifest);
  report.push({ target: 'packs/manifest.json', ...mfRes });
  if (!mfRes.valid) hasError = true;

  const syllabusFiles = [
    ['ukulele', 'packs/syllabus.json'],
    ['guitar', 'packs/syllabus_guitar.json'],
    ['piano', 'packs/syllabus_piano.json'],
    ['bass', 'packs/syllabus_bass.json'],
    ['harmonica', 'packs/syllabus_harmonica.json'],
    ['harmonium', 'packs/syllabus_harmonium.json']
  ];

  const syllabi = {};
  for (const [inst, rel] of syllabusFiles) {
    const syl = readJson(rel);
    syllabi[inst] = syl;
    const res = validator.validateSyllabusMetadata(syl, inst);
    report.push({ target: rel, ...res });
    if (!res.valid) hasError = true;
  }

  const overlayRows = parseCsv('docs/m3.5/FW_07_DEC05_COMPETENCY_DECISION_OVERLAY.csv');
  for (const [inst, rel] of [
    ['ukulele', 'packs/traceability/ukulele_competency_traceability.json'],
    ['guitar', 'packs/traceability/guitar_competency_traceability.json']
  ]) {
    const doc = readJson(rel);
    const res = validator.validateCompetencyTraceability(doc, syllabi[inst], overlayRows);
    report.push({ target: rel, ...res });
    if (!res.valid) hasError = true;
  }

  for (const r of report) {
    const status = r.valid ? 'PASS' : 'FAIL';
    console.log(`[${status}] ${r.target} stats=${JSON.stringify(r.stats)} warnings=${r.warnings.length} errors=${r.errors.length}`);
    for (const w of r.warnings) console.log(`  WARN: ${w}`);
    for (const e of r.errors) console.error(`  ERR:  ${e}`);
  }

  if (hasError) {
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

module.exports = { parseCsv, readJson };
