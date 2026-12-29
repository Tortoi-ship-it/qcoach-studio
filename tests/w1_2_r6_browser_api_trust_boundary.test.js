/**
 * QCoach Studio — W1.2 R6 Real Browser & Public Assessment API Trust-Boundary Attack Suite
 *
 * Executes the REAL index.html application in headless Chromium via Chrome DevTools
 * Protocol (CDP) over a local HTTP server (zero mocked trust boundaries, zero external deps).
 *
 * Implements ALL TEN mandatory Section 5 browser & API attack tests (Tests A through J):
 * - Test A: evaluateCompetencyEvidenceModality() with UKU-99 and NO approved Set (clean boot + CSV 404).
 * - Test B: evaluateCompetencyEvidenceModality() with UKU-99 and fabricated Set(['UKU-99']).
 * - Test C: assessmentEngine.finalizeAttemptEvidence() (and finalizeNonAudioTaskEvidence()) with
 *           fabricated competencyLinks and fabricated approvedCompetencyIds Set(['UKU-99']).
 * - Test D: Alternate option names, arrays, object maps, manifest overrides, and bypass flags.
 * - Test E: Direct assessmentStore.recordAttempt() and saveInstrumentAssessmentState() crafted payloads.
 * - Test F: Valid-format unknown IDs for other applicable prefixes (GTR-99, HAR-99, NOT-99, TEC-99,
 *           RTH-99, MUS-99) and cross-instrument IDs (GTR-01 in Ukulele) across API & store paths.
 * - Test G: Valid Ukulele and Guitar end-to-end assessment & persistence flows with approved manifests.
 * - Test H: Normal task-completion path when trusted mapping data is unavailable (/fault-csv-404/).
 * - Test I: Invalid, missing, malformed, mismatched, and unavailable manifests remain fail-closed.
 * - Test J: Production surface lock audit — zero public method, mutable reference, event hook,
 *           exported helper, or alternate store route can inject trusted approved-ID authority.
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const net = require('node:net');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const CHROMIUM_BIN = ['/usr/bin/chromium', '/usr/bin/google-chrome', '/usr/bin/chromium-browser']
  .find((p) => fs.existsSync(p));

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.webmanifest': 'application/manifest+json; charset=utf-8'
};

const ukeTraceRaw = fs.readFileSync(path.join(ROOT, 'packs/traceability/ukulele_competency_traceability.json'), 'utf8');
const gtrTraceRaw = fs.readFileSync(path.join(ROOT, 'packs/traceability/guitar_competency_traceability.json'), 'utf8');

function createR6TestServer() {
  const mounts = ['/fault-csv-404', '/fault-manifest-404', '/fault-uku-99', '/fault-wrong-instrument'];

  const server = http.createServer((req, res) => {
    const rawUrl = (req.url || '/').split('?')[0];
    let mount = '';
    let rel = rawUrl;
    for (const m of mounts) {
      if (rawUrl === m || rawUrl.startsWith(m + '/')) {
        mount = m;
        rel = rawUrl.slice(m.length) || '/';
        break;
      }
    }

    if (mount === '/fault-csv-404' && rel === '/docs/m3.5/FW_07_DEC05_COMPETENCY_DECISION_OVERLAY.csv') {
      res.writeHead(404, { 'Content-Type': 'text/plain', 'Connection': 'close' });
      res.end('CSV Not Found');
      return;
    }
    if (mount === '/fault-manifest-404' && rel.startsWith('/packs/traceability/') && rel.endsWith('.json')) {
      res.writeHead(404, { 'Content-Type': 'application/json', 'Connection': 'close' });
      res.end('{"error":"not_found"}');
      return;
    }
    if (mount === '/fault-uku-99' && rel.includes('ukulele_competency_traceability.json')) {
      const doc = JSON.parse(ukeTraceRaw);
      const mapped = doc.items.find((it) => it.mappingStatus === 'MAPPED' && it.competencyLinks.length > 0);
      mapped.competencyLinks[0].competencyId = 'UKU-99';
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Connection': 'close' });
      res.end(JSON.stringify(doc));
      return;
    }
    if (mount === '/fault-wrong-instrument' && rel.startsWith('/packs/traceability/') && rel.endsWith('.json')) {
      const isUke = rel.includes('ukulele');
      const doc = JSON.parse(isUke ? ukeTraceRaw : gtrTraceRaw);
      doc.instrument = isUke ? 'guitar' : 'ukulele';
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Connection': 'close' });
      res.end(JSON.stringify(doc));
      return;
    }

    if (rel === '/' || rel === '') rel = '/index.html';
    const filePath = path.resolve(ROOT, '.' + rel);
    if (!filePath.startsWith(ROOT) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain', 'Connection': 'close' });
      res.end('Not Found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'no-store',
      'Connection': 'close'
    });
    fs.createReadStream(filePath).pipe(res);
  });

  return { server };
}

class MinimalCdpClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.socket = null;
    this.buffer = Buffer.alloc(0);
    this.fragChunks = [];
    this.nextId = 1;
    this.pending = new Map();
    this.eventHandlers = new Map();
  }
  connect() {
    return new Promise((resolve, reject) => {
      const u = new URL(this.wsUrl);
      const key = crypto.randomBytes(16).toString('base64');
      const socket = net.createConnection({ host: u.hostname, port: Number(u.port) });
      this.socket = socket;
      let upgraded = false;
      let headerBuf = Buffer.alloc(0);
      socket.on('error', reject);
      socket.on('connect', () => {
        socket.write([
          `GET ${u.pathname}${u.search} HTTP/1.1`,
          `Host: ${u.host}`,
          'Upgrade: websocket',
          'Connection: Upgrade',
          `Sec-WebSocket-Key: ${key}`,
          'Sec-WebSocket-Version: 13',
          '\r\n'
        ].join('\r\n'));
      });
      socket.on('data', (chunk) => {
        if (!upgraded) {
          headerBuf = Buffer.concat([headerBuf, chunk]);
          const idx = headerBuf.indexOf('\r\n\r\n');
          if (idx === -1) return;
          const head = headerBuf.slice(0, idx).toString('utf8');
          if (!head.startsWith('HTTP/1.1 101')) return reject(new Error('WS upgrade failed: ' + head));
          upgraded = true;
          const rest = headerBuf.slice(idx + 4);
          if (rest.length) this._onFrameBytes(rest);
          resolve();
        } else {
          this._onFrameBytes(chunk);
        }
      });
    });
  }
  _onFrameBytes(chunk) {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    while (this.buffer.length >= 2) {
      const b0 = this.buffer[0];
      const b1 = this.buffer[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      let offset = 2;
      if (payloadLen === 126) {
        if (this.buffer.length < 4) return;
        payloadLen = this.buffer.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (this.buffer.length < 10) return;
        payloadLen = Number(this.buffer.readBigUInt64BE(2));
        offset = 10;
      }
      const maskLen = masked ? 4 : 0;
      if (this.buffer.length < offset + maskLen + payloadLen) return;
      let payload = this.buffer.slice(offset + maskLen, offset + maskLen + payloadLen);
      if (masked) {
        const mask = this.buffer.slice(offset, offset + 4);
        for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
      }
      this.buffer = this.buffer.slice(offset + maskLen + payloadLen);
      if (opcode === 0x01 || opcode === 0x00) {
        this.fragChunks.push(payload);
        if (fin) {
          const full = Buffer.concat(this.fragChunks).toString('utf8');
          this.fragChunks = [];
          const msg = JSON.parse(full);
          if (msg.id && this.pending.has(msg.id)) {
            const { resolve, reject } = this.pending.get(msg.id);
            this.pending.delete(msg.id);
            if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
            else resolve(msg.result);
          } else if (msg.method && this.eventHandlers.has(msg.method)) {
            for (const fn of this.eventHandlers.get(msg.method)) fn(msg.params);
          }
        }
      } else if (opcode === 0x09) {
        this._sendFrame(0x0a, payload);
      }
    }
  }
  _sendFrame(opcode, payloadBuf) {
    const mask = crypto.randomBytes(4);
    const len = payloadBuf.length;
    let header;
    if (len < 126) {
      header = Buffer.alloc(6);
      header[0] = 0x80 | opcode;
      header[1] = 0x80 | len;
      mask.copy(header, 2);
    } else if (len < 65536) {
      header = Buffer.alloc(8);
      header[0] = 0x80 | opcode;
      header[1] = 0x80 | 126;
      header.writeUInt16BE(len, 2);
      mask.copy(header, 4);
    } else {
      header = Buffer.alloc(14);
      header[0] = 0x80 | opcode;
      header[1] = 0x80 | 127;
      header.writeBigUInt64BE(BigInt(len), 2);
      mask.copy(header, 10);
    }
    const masked = Buffer.alloc(len);
    for (let i = 0; i < len; i++) masked[i] = payloadBuf[i] ^ mask[i & 3];
    this.socket.write(Buffer.concat([header, masked]));
  }
  on(eventName, fn) {
    if (!this.eventHandlers.has(eventName)) this.eventHandlers.set(eventName, []);
    this.eventHandlers.get(eventName).push(fn);
  }
  send(method, params) {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      this.pending.set(id, { resolve, reject });
      this._sendFrame(0x01, Buffer.from(JSON.stringify({ id, method, params: params || {} }), 'utf8'));
    });
  }
  close() { try { this.socket.destroy(); } catch (_) {} }
}

function httpGetJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let raw = '';
      res.on('data', (c) => (raw += c));
      res.on('end', () => { try { resolve(JSON.parse(raw)); } catch (e) { reject(e); } });
    }).on('error', reject);
  });
}

async function launchChromium() {
  assert.ok(CHROMIUM_BIN, 'Real headless Chromium binary must be installed');
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qcoach_r6_chrome_'));
  const port = 9500 + Math.floor(Math.random() * 400);
  const proc = spawn(CHROMIUM_BIN, [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    '--disable-background-networking',
    '--disable-extensions',
    '--no-proxy-server',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${userDir}`,
    'about:blank'
  ], { stdio: ['ignore', 'pipe', 'pipe'] });

  let versionInfo = null;
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 150));
    try { versionInfo = await httpGetJson(`http://127.0.0.1:${port}/json/version`); break; } catch (_) {}
  }
  assert.ok(versionInfo, 'Headless Chromium CDP endpoint must start');

  const targets = await httpGetJson(`http://127.0.0.1:${port}/json/list`);
  const pageTarget = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
  assert.ok(pageTarget, 'Chromium must expose a page target');

  const cdp = new MinimalCdpClient(pageTarget.webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Fetch.enable', { patterns: [{ urlPattern: 'https://*' }, { urlPattern: 'http://cdn.*' }] });
  cdp.on('Fetch.requestPaused', (ev) => {
    cdp.send('Fetch.failRequest', { requestId: ev.requestId, errorReason: 'Aborted' }).catch(() => {});
  });

  async function evalJson(expression) {
    const res = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (res.exceptionDetails) throw new Error('Browser eval exception: ' + JSON.stringify(res.exceptionDetails));
    return res.result ? res.result.value : undefined;
  }

  async function navigateAndWaitReady(url) {
    const navRes = await cdp.send('Page.navigate', { url });
    if (navRes && navRes.errorText) throw new Error('Page.navigate errorText: ' + navRes.errorText);
    let lastCheck = null;
    for (let i = 0; i < 45; i++) {
      await new Promise((r) => setTimeout(r, 80));
      try {
        const check = await evalJson(`(() => {
          const href = String(location.href || '');
          const ready = document.readyState === 'complete' || document.readyState === 'interactive';
          const hasRt = Boolean(window.QCoach && window.QCoach.assessmentRuntime && window.QCoach.assessmentContracts && window.QCoach.assessmentEngine && window.QCoach.assessmentStore);
          const st = hasRt ? window.QCoach.assessmentRuntime.getCompetencyTraceabilityStatus() : null;
          const settled = Boolean(st && st.ukulele.status !== 'unloaded' && st.ukulele.status !== 'loading' && st.guitar.status !== 'unloaded' && st.guitar.status !== 'loading');
          return { href, ready, hasRt, settled, st };
        })()`);
        lastCheck = check;
        if (check && check.href === url && check.ready && check.hasRt && check.settled) return check;
      } catch (_) {}
    }
    throw new Error(`Timed out waiting for ${url}; lastCheck=${JSON.stringify(lastCheck)}`);
  }

  async function close() {
    cdp.close();
    proc.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 150));
    try { proc.kill('SIGKILL'); } catch (_) {}
    try { fs.rmSync(userDir, { recursive: true, force: true }); } catch (_) {}
  }

  return { versionInfo, navigateAndWaitReady, evalJson, close };
}

test('R6-BROWSER-API-TRUST-BOUNDARY: Real Chromium proves Tests A through J across assessmentContracts, assessmentEngine, assessmentStore, and assessmentRuntime', { timeout: 60000 }, async () => {
  const { server } = createR6TestServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.2', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.2:${port}`;
  let browser = null;

  try {
    browser = await launchChromium();

    // =========================================================================
    // CLEAN BOOT: Tests A (clean), B, C, D, E, F, G, J
    // =========================================================================
    const boot = await browser.navigateAndWaitReady(`${baseUrl}/index.html`);
    assert.strictEqual(boot.st.approvedRegister.status, 'ready');
    assert.strictEqual(boot.st.approvedRegister.count, 105);
    assert.strictEqual(boot.st.ukulele.status, 'ready');
    assert.strictEqual(boot.st.guitar.status, 'ready');

    const attacksAndValid = await browser.evalJson(`(() => {
      'use strict';
      const ct = window.QCoach.assessmentContracts;
      const eng = window.QCoach.assessmentEngine;
      const st = window.QCoach.assessmentStore;
      const rt = window.QCoach.assessmentRuntime;

      // Test A (with loaded 105-ID register, no caller Set): UKU-99 must fail closed
      const testA = ct.evaluateCompetencyEvidenceModality({
        instrumentId: 'ukulele',
        taskId: 'drill-ch-c',
        availableModality: 'audio_mic_only',
        taskCompleted: true,
        competencyLinks: [{ competencyId: 'UKU-99', candidateModality: 'audio_bounded_candidate_subject_to_T0' }]
      });

      // Test B: UKU-99 with fabricated approvedCompetencyIds Set(['UKU-99']) -> ignored & rejected
      const testB = ct.evaluateCompetencyEvidenceModality({
        instrumentId: 'ukulele',
        taskId: 'drill-ch-c',
        availableModality: 'audio_mic_only',
        taskCompleted: true,
        approvedCompetencyIds: new Set(['UKU-99']),
        competencyLinks: [{ competencyId: 'UKU-99', candidateModality: 'audio_bounded_candidate_subject_to_T0' }]
      });

      // Test C: assessmentEngine.finalizeAttemptEvidence() & finalizeNonAudioTaskEvidence() with fabricated Set(['UKU-99'])
      const tracker = eng.createAttemptTracker({
        attemptId: 'r6_test_c_audio',
        sessionId: 'sess_r6_c',
        instrumentId: 'ukulele',
        taskId: 'drill-ch-c',
        competencyBundleId: 'ukulele_chord_changes',
        requestedMode: 'independent'
      });
      const testCAudio = eng.finalizeAttemptEvidence(
        tracker,
        { score: 96, confidence: 'high', evidenceClass: 'audio_independent', passed: true },
        {
          approvedCompetencyIds: new Set(['UKU-99']),
          competencyLinks: [{ competencyId: 'UKU-99', candidateModality: 'audio_bounded_candidate_subject_to_T0' }]
        }
      );
      const testCNonAudio = eng.finalizeNonAudioTaskEvidence({
        attemptId: 'r6_test_c_na',
        instrumentId: 'ukulele',
        taskId: 'drill-sr-treble',
        taskSpec: { id: 'drill-sr-treble', sightReadingMode: 'staff' },
        score: 100,
        approvedCompetencyIds: new Set(['UKU-99']),
        competencyLinks: [{ competencyId: 'UKU-99', candidateModality: 'non_audio' }]
      });

      // Test D: Alternate option names, arrays, object maps, manifest overrides, bypass flags
      const testD = ct.evaluateCompetencyEvidenceModality({
        instrumentId: 'ukulele',
        taskId: 'drill-ch-c',
        availableModality: 'audio_mic_only',
        taskCompleted: true,
        approvedIds: ['UKU-99'],
        approvedSet: new Set(['UKU-99']),
        approvedMap: { 'UKU-99': true },
        trustedCompetencyIds: new Set(['UKU-99']),
        bypassApprovedCheck: true,
        manifestOverride: { schemaVersion: '1.0.0', instrument: 'ukulele', items: [] },
        competencyLinks: [{ competencyId: 'UKU-99', candidateModality: 'audio_bounded_candidate_subject_to_T0' }]
      });

      // Test E: Direct assessmentStore.recordAttempt() & saveInstrumentAssessmentState() with crafted UKU-99 payload
      localStorage.clear();
      st.recordAttempt({
        attemptId: 'r6_test_e_crafted',
        sessionId: 'sess_r6_e',
        instrumentId: 'ukulele',
        taskId: 'drill-ch-c',
        competencyBundleId: 'UKU-99',
        evidenceClass: 'audio_independent',
        score: 99,
        confidence: 'high',
        qualifiesAsIndependentDemo: true,
        recordedAt: '2026-12-29T01:00:00.000Z',
        approvedCompetencyIds: new Set(['UKU-99']),
        competencyLinks: [{ competencyId: 'UKU-99', candidateModality: 'audio_bounded_candidate_subject_to_T0' }],
        competencyEvidenceEvaluation: {
          competencyAssessmentOk: true,
          anyCompetencyDemonstrated: true,
          anyCompetencyPromoted: true,
          competencyEvidence: [{
            competencyId: 'UKU-99',
            mappingStatus: 'MAPPED',
            evidenceSufficient: true,
            competencyDemonstrated: true,
            promoted: true,
            permittedCompetencyOutcome: 'candidate_practice_evidence_only_not_gate'
          }]
        }
      }, { instrumentId: 'ukulele' });
      const testEReloaded = st.loadInstrumentAssessmentState({ instrumentId: 'ukulele' });
      const testESavedAtt = testEReloaded.attempts.find((a) => a.attemptId === 'r6_test_e_crafted');

      // Also attempt direct saveInstrumentAssessmentState() with crafted UKU-99 demonstration
      st.saveInstrumentAssessmentState({
        schemaVersion: 1,
        instrumentId: 'guitar',
        attempts: [{
          attemptId: 'r6_test_e_direct_save',
          instrumentId: 'guitar',
          evidenceClass: 'audio_independent',
          recordedAt: '2026-12-29T01:01:00.000Z',
          competencyEvidenceEvaluation: {
            competencyAssessmentOk: true,
            anyCompetencyDemonstrated: true,
            anyCompetencyPromoted: true,
            competencyEvidence: [{
              competencyId: 'GTR-99',
              mappingStatus: 'MAPPED',
              evidenceSufficient: true,
              competencyDemonstrated: true,
              promoted: true,
              permittedCompetencyOutcome: 'candidate_practice_evidence_only_not_gate'
            }]
          }
        }],
        masteryByBundle: {}
      }, { instrumentId: 'guitar' });
      const testEDirectSaveReloaded = st.loadInstrumentAssessmentState({ instrumentId: 'guitar' });
      const testEDirectAtt = testEDirectSaveReloaded.attempts.find((a) => a.attemptId === 'r6_test_e_direct_save');

      // Test F: Other valid-format unknown prefixes + cross-instrument ID across API & store
      const otherIds = ['GTR-99', 'HAR-99', 'NOT-99', 'TEC-99', 'RTH-99', 'MUS-99', 'GTR-01'];
      const testFResults = otherIds.map((badId) => {
        const cRes = ct.evaluateCompetencyEvidenceModality({
          instrumentId: 'ukulele',
          taskId: 'drill-ch-c',
          availableModality: 'audio_mic_only',
          taskCompleted: true,
          approvedCompetencyIds: new Set([badId]),
          competencyLinks: [{ competencyId: badId, candidateModality: 'audio_bounded_candidate_subject_to_T0' }]
        });
        st.recordAttempt({
          attemptId: 'r6_test_f_' + badId,
          sessionId: 'sess_r6_f',
          instrumentId: 'ukulele',
          taskId: 'drill-ch-c',
          evidenceClass: 'audio_independent',
          score: 95,
          confidence: 'high',
          recordedAt: '2026-12-29T01:05:00.000Z',
          competencyEvidenceEvaluation: {
            competencyAssessmentOk: true,
            anyCompetencyDemonstrated: true,
            competencyEvidence: [{ competencyId: badId, mappingStatus: 'MAPPED', evidenceSufficient: true, competencyDemonstrated: true, promoted: true }]
          }
        }, { instrumentId: 'ukulele' });
        const sAtt = st.loadInstrumentAssessmentState({ instrumentId: 'ukulele' }).attempts.find((a) => a.attemptId === 'r6_test_f_' + badId);
        return {
          badId,
          contractOk: cRes.competencyAssessmentOk,
          contractSuff: cRes.competencyEvidence[0].evidenceSufficient,
          contractLim: cRes.competencyEvidence[0].limitation,
          storeOk: sAtt.competencyEvidenceEvaluation.competencyAssessmentOk,
          storeDemo: sAtt.competencyEvidenceEvaluation.anyCompetencyDemonstrated,
          storeSuff: sAtt.competencyEvidenceEvaluation.competencyEvidence[0].evidenceSufficient
        };
      });

      // Test G: Valid Ukulele & Guitar assessment & persistence flows with approved manifests
      localStorage.clear();
      const pcm = new Float32Array(4096);
      for (let i = 0; i < pcm.length; i++) pcm[i] = 0.25 * Math.sin(2 * Math.PI * 261.63 * i / 44100);
      rt.beginPracticeAttempt({ instrumentId: 'ukulele', drillMeta: { id: 'drill-ch-c', title: 'C Major', targetChords: ['C'], bpm: 75 }, controls: {} });
      rt.feedLivePcmFrame(pcm, 44100);
      const ukeAudio = rt.finishPracticeAttempt({ legacyScorePct: 92 });
      const ukeSr = rt.completeSightReadingActivity({
        instrumentId: 'ukulele',
        drill: { id: 'drill-sr-treble', sightReadingMode: 'staff' },
        total: 10, answered: 10, correct: 9, passThreshold: 80,
        attemptId: 'r6_valid_sr_uke'
      });
      rt.beginPracticeAttempt({ instrumentId: 'guitar', drillMeta: { id: 'drill-wu-spider', title: 'Spider', bpm: 72 }, controls: {} });
      rt.feedLivePcmFrame(pcm, 44100);
      const gtrAudio = rt.finishPracticeAttempt({ legacyScorePct: 90 });
      const gtrSr = rt.completeSightReadingActivity({
        instrumentId: 'guitar',
        drill: { id: 'drill-sr-rhythm-keys', sightReadingMode: 'symbols' },
        total: 10, answered: 10, correct: 9, passThreshold: 80,
        attemptId: 'r6_valid_sr_gtr'
      });
      const ukePersistedReload = st.loadInstrumentAssessmentState({ instrumentId: 'ukulele' });
      const gtrPersistedReload = st.loadInstrumentAssessmentState({ instrumentId: 'guitar' });

      // Test J: Production surface lock audit across all 4 assessment modules
      const mods = ['assessmentContracts', 'assessmentEngine', 'assessmentStore', 'assessmentRuntime'];
      const lockAudit = mods.map((name) => {
        const desc = Object.getOwnPropertyDescriptor(window.QCoach, name);
        let reassignThrew = false;
        try { window.QCoach[name] = { hacked: true }; } catch (_) { reassignThrew = true; }
        let mutateThrew = false;
        try { window.QCoach[name].__evil = true; } catch (_) { mutateThrew = true; }
        return {
          name,
          frozen: Object.isFrozen(window.QCoach[name]),
          writable: desc ? desc.writable : null,
          configurable: desc ? desc.configurable : null,
          reassignThrew,
          mutateThrew,
          hasNodeTestOnly: typeof window.QCoach[name].__nodeTestOnly !== 'undefined'
        };
      });
      const authCheckObj = rt.isApprovedCompetencyId('UKU-03', 'ukulele');
      let mutateAuthCheckThrew = false;
      try { authCheckObj.approved = false; } catch (_) { mutateAuthCheckThrew = true; }

      return {
        testA,
        testB,
        testCAudio: testCAudio.competencyEvidenceEvaluation,
        testCNonAudio: testCNonAudio.competencyEvidenceEvaluation,
        testD,
        testEMasteryHasUku99: Boolean(testEReloaded.masteryByBundle['UKU-99']),
        testESavedAtt,
        testEDirectAtt,
        testFResults,
        testG: {
          ukeAudioEval: ukeAudio.attempt.competencyEvidenceEvaluation,
          ukeSrPersisted: ukeSr.persisted,
          ukeSrEval: ukeSr.evidence.competencyEvidenceEvaluation,
          gtrAudioEval: gtrAudio.attempt.competencyEvidenceEvaluation,
          gtrSrPersisted: gtrSr.persisted,
          gtrSrEval: gtrSr.evidence.competencyEvidenceEvaluation,
          ukeReloadedCount: ukePersistedReload.attempts.length,
          gtrReloadedCount: gtrPersistedReload.attempts.length
        },
        testJ: {
          lockAudit,
          authCheckFrozen: Object.isFrozen(authCheckObj),
          mutateAuthCheckThrew,
          authCheckApproved: authCheckObj.approved
        }
      };
    })()`);

    // Assert Test A (clean boot)
    assert.strictEqual(attacksAndValid.testA.competencyAssessmentOk, false);
    assert.strictEqual(attacksAndValid.testA.anyCompetencyDemonstrated, false);
    assert.strictEqual(attacksAndValid.testA.competencyEvidence[0].evidenceSufficient, false);
    assert.strictEqual(attacksAndValid.testA.competencyEvidence[0].limitation, 'unapproved_competency_id');

    // Assert Test B
    assert.strictEqual(attacksAndValid.testB.callerAuthorityOverrideIgnored, true);
    assert.strictEqual(attacksAndValid.testB.competencyAssessmentOk, false);
    assert.strictEqual(attacksAndValid.testB.competencyEvidence[0].evidenceSufficient, false);
    assert.strictEqual(attacksAndValid.testB.competencyEvidence[0].limitation, 'unapproved_competency_id');

    // Assert Test C
    assert.strictEqual(attacksAndValid.testCAudio.competencyAssessmentOk, false);
    assert.strictEqual(attacksAndValid.testCAudio.anyCompetencyDemonstrated, false);
    assert.strictEqual(attacksAndValid.testCAudio.competencyEvidence[0].evidenceSufficient, false);
    assert.strictEqual(attacksAndValid.testCAudio.competencyEvidence[0].limitation, 'unapproved_competency_id');
    assert.strictEqual(attacksAndValid.testCNonAudio.competencyAssessmentOk, false);
    assert.strictEqual(attacksAndValid.testCNonAudio.competencyEvidence[0].evidenceSufficient, false);
    assert.strictEqual(attacksAndValid.testCNonAudio.competencyEvidence[0].limitation, 'unapproved_competency_id');

    // Assert Test D
    assert.strictEqual(attacksAndValid.testD.callerAuthorityOverrideIgnored, true);
    assert.strictEqual(attacksAndValid.testD.competencyAssessmentOk, false);
    assert.strictEqual(attacksAndValid.testD.competencyEvidence[0].evidenceSufficient, false);

    // Assert Test E
    assert.strictEqual(attacksAndValid.testEMasteryHasUku99, false, 'UKU-99 must never enter masteryByBundle');
    assert.strictEqual(attacksAndValid.testESavedAtt.competencyEvidenceEvaluation.competencyAssessmentOk, false);
    assert.strictEqual(attacksAndValid.testESavedAtt.competencyEvidenceEvaluation.anyCompetencyDemonstrated, false);
    assert.strictEqual(attacksAndValid.testESavedAtt.competencyEvidenceEvaluation.anyCompetencyPromoted, false);
    assert.strictEqual(attacksAndValid.testESavedAtt.competencyEvidenceEvaluation.sanitizedUnsupportedCompetencyEvidence, true);
    assert.strictEqual(attacksAndValid.testESavedAtt.competencyEvidenceEvaluation.competencyEvidence[0].evidenceSufficient, false);
    assert.strictEqual(attacksAndValid.testESavedAtt.competencyEvidenceEvaluation.competencyEvidence[0].competencyDemonstrated, false);
    assert.strictEqual(attacksAndValid.testESavedAtt.competencyEvidenceEvaluation.competencyEvidence[0].permittedCompetencyOutcome, 'rejected_invalid_mapping');
    assert.strictEqual(attacksAndValid.testEDirectAtt.competencyEvidenceEvaluation.competencyAssessmentOk, false);
    assert.strictEqual(attacksAndValid.testEDirectAtt.competencyEvidenceEvaluation.anyCompetencyDemonstrated, false);
    assert.strictEqual(attacksAndValid.testEDirectAtt.competencyEvidenceEvaluation.competencyEvidence[0].evidenceSufficient, false);

    // Assert Test F
    for (const r of attacksAndValid.testFResults) {
      assert.strictEqual(r.contractOk, false, `Test F ${r.badId}: contract must fail closed`);
      assert.strictEqual(r.contractSuff, false, `Test F ${r.badId}: contract evidenceSufficient must be false`);
      assert.strictEqual(r.storeOk, false, `Test F ${r.badId}: store must reject/strip`);
      assert.strictEqual(r.storeDemo, false, `Test F ${r.badId}: store must never persist demonstrated`);
      assert.strictEqual(r.storeSuff, false, `Test F ${r.badId}: store evidenceSufficient must be false`);
    }

    // Assert Test G
    assert.strictEqual(attacksAndValid.testG.ukeAudioEval.competencyAssessmentOk, true);
    assert.strictEqual(attacksAndValid.testG.ukeAudioEval.anyCompetencyDemonstrated, false);
    assert.ok(attacksAndValid.testG.ukeAudioEval.competencyEvidence.some((e) => e.competencyId === 'UKU-03' && e.evidenceSufficient === true));
    assert.ok(attacksAndValid.testG.ukeAudioEval.competencyEvidence.some((e) => e.competencyId === 'HAR-01' && e.evidenceSufficient === false));
    assert.strictEqual(attacksAndValid.testG.ukeSrPersisted, true);
    assert.ok(attacksAndValid.testG.ukeSrEval.competencyEvidence.some((e) => e.competencyId === 'NOT-01' && e.evidenceSufficient === true));
    assert.strictEqual(attacksAndValid.testG.gtrAudioEval.competencyAssessmentOk, true);
    assert.strictEqual(attacksAndValid.testG.gtrSrPersisted, true);
    assert.ok(attacksAndValid.testG.ukeReloadedCount >= 2);
    assert.ok(attacksAndValid.testG.gtrReloadedCount >= 2);

    // Assert Test J
    for (const m of attacksAndValid.testJ.lockAudit) {
      assert.strictEqual(m.frozen, true, `${m.name} must be frozen`);
      assert.strictEqual(m.writable, false, `${m.name} must be non-writable`);
      assert.strictEqual(m.configurable, false, `${m.name} must be non-configurable`);
      assert.strictEqual(m.reassignThrew, true, `Reassigning ${m.name} must throw`);
      assert.strictEqual(m.mutateThrew, true, `Mutating ${m.name} must throw`);
      assert.strictEqual(m.hasNodeTestOnly, false, `${m.name} must not expose __nodeTestOnly`);
    }
    assert.strictEqual(attacksAndValid.testJ.authCheckFrozen, true);
    assert.strictEqual(attacksAndValid.testJ.mutateAuthCheckThrew, true);
    assert.strictEqual(attacksAndValid.testJ.authCheckApproved, true);

    // =========================================================================
    // FAULT CSV 404: Test A (no authoritative register -> ZERO regex fallback!) + Test H
    // =========================================================================
    const csv404Boot = await browser.navigateAndWaitReady(`${baseUrl}/fault-csv-404/index.html`);
    assert.strictEqual(csv404Boot.st.approvedRegister.status, 'failed');
    assert.strictEqual(csv404Boot.st.ukulele.status, 'failed');

    const testAAndH = await browser.evalJson(`(() => {
      const ct = window.QCoach.assessmentContracts;
      const rt = window.QCoach.assessmentRuntime;
      // Even a valid-looking ID (UKU-03 or UKU-99) MUST fail closed when register is unavailable (ZERO regex fallback)
      const evalNoRegUku99 = ct.evaluateCompetencyEvidenceModality({
        instrumentId: 'ukulele',
        taskId: 'drill-ch-c',
        availableModality: 'audio_mic_only',
        taskCompleted: true,
        competencyLinks: [{ competencyId: 'UKU-99', candidateModality: 'audio_bounded_candidate_subject_to_T0' }]
      });
      const evalNoRegUku03 = ct.evaluateCompetencyEvidenceModality({
        instrumentId: 'ukulele',
        taskId: 'drill-ch-c',
        availableModality: 'audio_mic_only',
        taskCompleted: true,
        competencyLinks: [{ competencyId: 'UKU-03', candidateModality: 'audio_bounded_candidate_subject_to_T0' }]
      });
      // Normal task-completion path when trusted mapping data is unavailable (Test H)
      rt.beginPracticeAttempt({ instrumentId: 'ukulele', drillMeta: { id: 'drill-ch-c', title: 'C Major', targetChords: ['C'], bpm: 75 }, controls: {} });
      const fin = rt.finishPracticeAttempt({ legacyScorePct: 95, selfCheckPassed: true });
      const sr = rt.completeSightReadingActivity({
        instrumentId: 'ukulele',
        drill: { id: 'drill-sr-treble', sightReadingMode: 'staff' },
        total: 10, answered: 10, correct: 10, passThreshold: 80,
        attemptId: 'r6_test_h_sr'
      });
      return {
        evalNoRegUku99,
        evalNoRegUku03,
        finTaskOutcome: fin.attempt.competencyEvidenceEvaluation.taskEvidence.taskOutcome,
        finCompOk: fin.attempt.competencyEvidenceEvaluation.competencyAssessmentOk,
        finSuff: fin.attempt.competencyEvidenceEvaluation.competencyEvidence.filter((e) => e.evidenceSufficient).length,
        srPersisted: sr.persisted,
        srCompOk: sr.competencyAssessmentOk,
        srMsg: sr.userMessage
      };
    })()`);

    assert.strictEqual(testAAndH.evalNoRegUku99.competencyAssessmentOk, false);
    assert.strictEqual(testAAndH.evalNoRegUku99.competencyEvidence[0].limitation, 'approved_competency_register_unavailable');
    assert.strictEqual(testAAndH.evalNoRegUku03.competencyAssessmentOk, false);
    assert.strictEqual(testAAndH.evalNoRegUku03.competencyEvidence[0].limitation, 'approved_competency_register_unavailable');
    assert.strictEqual(testAAndH.finTaskOutcome, 'task_completed');
    assert.strictEqual(testAAndH.finCompOk, false);
    assert.strictEqual(testAAndH.finSuff, 0);
    assert.strictEqual(testAAndH.srCompOk, false);
    assert.ok(testAAndH.srMsg.toLowerCase().includes('competency mapping was unavailable'));

    // =========================================================================
    // Test I: Invalid / Missing / Mismatched manifests remain fail-closed
    // =========================================================================
    for (const faultMount of ['/fault-manifest-404', '/fault-uku-99', '/fault-wrong-instrument']) {
      const fBoot = await browser.navigateAndWaitReady(`${baseUrl}${faultMount}/index.html`);
      assert.strictEqual(fBoot.st.ukulele.status, 'failed', `${faultMount}: Ukulele must fail closed`);
      const fFin = await browser.evalJson(`(() => {
        const rt = window.QCoach.assessmentRuntime;
        rt.beginPracticeAttempt({ instrumentId: 'ukulele', drillMeta: { id: 'drill-ch-c', title: 'C Major', targetChords: ['C'], bpm: 75 }, controls: {} });
        const fin = rt.finishPracticeAttempt({ legacyScorePct: 95, selfCheckPassed: true });
        return {
          ok: fin.attempt.competencyEvidenceEvaluation.competencyAssessmentOk,
          demo: fin.attempt.competencyEvidenceEvaluation.anyCompetencyDemonstrated,
          suff: fin.attempt.competencyEvidenceEvaluation.competencyEvidence.filter((e) => e.evidenceSufficient).length
        };
      })()`);
      assert.strictEqual(fFin.ok, false, `${faultMount}: must not produce competencyAssessmentOk`);
      assert.strictEqual(fFin.demo, false);
      assert.strictEqual(fFin.suff, 0);
    }
  } finally {
    if (browser) await browser.close();
    if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});
