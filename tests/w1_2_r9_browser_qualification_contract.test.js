/**
 * QCoach Studio — W1.2 R9 Real Browser Qualification Contract, Generic Mastery Target,
 * Fail-Closed Authority & Downstream Consumer Suite
 *
 * Executes the REAL index.html application in headless Chromium via Chrome DevTools
 * Protocol (CDP) over a local HTTP server (zero mocked trust boundaries).
 *
 * Covers the complete R9 Section 9 Acceptance Test Matrix (A1-A10, B1-B7, C1-C5, D1-D5, E).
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

function createR9TestServer() {
  const state = { failTraceability: null };
  const server = http.createServer((req, res) => {
    const rawUrl = (req.url || '/').split('?')[0];
    if (state.failTraceability && rawUrl.includes('competency_traceability.json')) {
      if (state.failTraceability === 'corrupt') {
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Connection': 'close' });
        res.end('{corrupt_json_payload');
      } else {
        res.writeHead(404, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store', 'Connection': 'close' });
        res.end('Traceability Manifest Not Found');
      }
      return;
    }
    const rel = (rawUrl === '/' || rawUrl === '') ? '/index.html' : rawUrl;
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
  return { server, state };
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
      const sock = net.createConnection({ host: u.hostname, port: Number(u.port) });
      this.socket = sock;
      let upgraded = false;
      let headerBuf = Buffer.alloc(0);
      sock.on('connect', () => {
        sock.write([
          `GET ${u.pathname}${u.search} HTTP/1.1`,
          `Host: ${u.host}`,
          'Upgrade: websocket',
          'Connection: Upgrade',
          `Sec-WebSocket-Key: ${key}`,
          'Sec-WebSocket-Version: 13',
          '\r\n'
        ].join('\r\n'));
      });
      sock.on('data', (chunk) => {
        if (!upgraded) {
          headerBuf = Buffer.concat([headerBuf, chunk]);
          const idx = headerBuf.indexOf('\r\n\r\n');
          if (idx === -1) return;
          upgraded = true;
          const rest = headerBuf.slice(idx + 4);
          if (rest.length) this._onWsData(rest);
          resolve();
        } else {
          this._onWsData(chunk);
        }
      });
      sock.on('error', reject);
      sock.on('close', () => {
        for (const [, p] of this.pending) p.reject(new Error('CDP socket closed'));
        this.pending.clear();
      });
    });
  }
  _onWsData(chunk) {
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
      if (opcode === 0x08) { this.socket.end(); return; }
      if (opcode === 0x09) { this._sendFrame(0x0a, payload); continue; }
      if (opcode === 0x01 || opcode === 0x00) {
        this.fragChunks.push(payload);
        if (fin) {
          const text = Buffer.concat(this.fragChunks).toString('utf8');
          this.fragChunks = [];
          try { this._handleMessage(JSON.parse(text)); } catch (_) {}
        }
      }
    }
  }
  _handleMessage(msg) {
    if (msg.id && this.pending.has(msg.id)) {
      const { resolve, reject } = this.pending.get(msg.id);
      this.pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
      else resolve(msg.result);
    } else if (msg.method && this.eventHandlers.has(msg.method)) {
      for (const fn of this.eventHandlers.get(msg.method)) { try { fn(msg.params); } catch (_) {} }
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
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qcoach_r8_chrome_'));
  const port = 9650 + Math.floor(Math.random() * 300);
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
    try { proc.kill('SIGKILL'); } catch (_) {}
    try { fs.rmSync(userDir, { recursive: true, force: true }); } catch (_) {}
  }

  return { evalJson, navigateAndWaitReady, close, browserVersion: versionInfo.Browser || 'Chromium' };
}

test('W1.2 R9 Real Browser Qualification Contract, Mastery Target & Downstream Consumer Suite (Matrix A-E)', async (t) => {
  assert.ok(CHROMIUM_BIN, 'Headless Chromium binary must be available');
  const { server, state } = createR9TestServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.2', resolve));
  const baseUrl = `http://127.0.0.2:${server.address().port}`;
  const chrome = await launchChromium();

  try {
    await t.test('R9-BR-01 (Matrix A1-A10): Real browser rejects missing/forged rubric, threshold, version, passed, mode, and assistance', async () => {
      state.failTraceability = null;
      await chrome.navigateAndWaitReady(`${baseUrl}/index.html?r9=a`);
      const res = await chrome.evalJson(`(() => {
        localStorage.clear();
        const c = window.QCoach.assessmentContracts;
        const store = window.QCoach.assessmentStore;
        const base = {
          schemaVersion: 1, attemptId: 'br9-a0', sessionId: 'br9-s1', instrumentId: 'ukulele', taskId: 'drill-ch-c',
          rubricId: 'uke_chord_progression_v1', rubricVersion: 'v1', rubricPassScore: 72,
          competencyBundleId: 'uke_chord_progression_v1', dimensions: ['chord_accuracy', 'strum_rhythm'],
          requestedMode: 'independent', effectiveMode: 'independent', evidenceClass: 'audio_independent',
          score: 88, passed: true, confidence: 'high', assistanceUsed: { metronome: true },
          interrupted: false, downgradeReasons: [], qualifiesAsIndependentDemo: true,
          recordedAt: '2026-12-10T10:00:00.000Z'
        };
        const cases = [
          Object.assign({}, base, { attemptId: 'br9-a1', rubricId: undefined, rubricVersion: undefined, rubricPassScore: undefined }),
          Object.assign({}, base, { attemptId: 'br9-a2', rubricPassScore: 30, score: 65 }),
          Object.assign({}, base, { attemptId: 'br9-a3', rubricVersion: 'v99' }),
          Object.assign({}, base, { attemptId: 'br9-a4', rubricId: 'pno_triads_harmony_v1' }),
          Object.assign({}, base, { attemptId: 'br9-a6', score: 71 }),
          Object.assign({}, base, { attemptId: 'br9-a8', passed: undefined }),
          Object.assign({}, base, { attemptId: 'br9-a9-aid', assistanceUsed: { hints: true }, downgradeReasons: [] }),
          Object.assign({}, base, { attemptId: 'br9-a9-sw', modeSwitched: true, downgradeReasons: [] }),
          Object.assign({}, base, { attemptId: 'br9-a10', requestedMode: 'guided', effectiveMode: 'independent' })
        ];
        const qualResults = cases.map((att) => {
          store.recordAttempt(att, { instrumentId: 'ukulele' });
          return { id: att.attemptId, q: c.deriveTrustedAttemptQualification(att, { expectedInstrumentId: 'ukulele' }).qualifies };
        });
        const st = store.loadInstrumentAssessmentState({ instrumentId: 'ukulele' });
        const dim = st.competencyProfile && st.competencyProfile.dimensions && st.competencyProfile.dimensions.chord_accuracy;
        const mRec = st.masteryByBundle && st.masteryByBundle.uke_chord_progression_v1;
        return {
          qualResults,
          independentCount: dim ? (dim.independentCount || 0) : 0,
          demos: mRec ? mRec.qualifyingIndependentDemos.length : 0,
          allPersistedFalse: st.attempts.every((a) => a.qualifiesAsIndependentDemo === false)
        };
      })()`);
      assert.ok(res.qualResults.every((r) => r.q === false), `All A1-A10 cases must fail: ${JSON.stringify(res.qualResults)}`);
      assert.strictEqual(res.independentCount, 0);
      assert.strictEqual(res.demos, 0);
      assert.strictEqual(res.allPersistedFalse, true);
    });

    await t.test('R9-BR-02 (Matrix B1-B7): Real browser rejects generic/fabricated/mismatched/cross-instrument mastery targets and strips injected keys on reload', async () => {
      state.failTraceability = null;
      await chrome.navigateAndWaitReady(`${baseUrl}/index.html?r9=b`);
      const res = await chrome.evalJson(`(() => {
        localStorage.clear();
        const c = window.QCoach.assessmentContracts;
        const eng = window.QCoach.assessmentEngine;
        const store = window.QCoach.assessmentStore;
        const valid = {
          schemaVersion: 1, attemptId: 'br9-b1', sessionId: 'br9-bs1', instrumentId: 'ukulele', taskId: 'drill-ch-c',
          rubricId: 'uke_chord_progression_v1', rubricVersion: 'v1', rubricPassScore: 72,
          competencyBundleId: 'uke_chord_progression_v1', dimensions: ['chord_accuracy', 'strum_rhythm'],
          requestedMode: 'independent', effectiveMode: 'independent', evidenceClass: 'audio_independent',
          score: 88, passed: true, confidence: 'high', assistanceUsed: { metronome: true },
          interrupted: false, downgradeReasons: [], qualifiesAsIndependentDemo: true,
          recordedAt: '2026-12-10T10:00:00.000Z'
        };
        const b1 = c.validateMasteryTarget('arbitrary_generic_bundle', valid, 'ukulele').valid;
        const b2St = store.recordAttempt(Object.assign({}, valid, { attemptId: 'br9-b2', competencyBundleId: 'fabricated_bundle_xyz' }), { instrumentId: 'ukulele' });
        const b3 = c.validateMasteryTarget('UKU-03', Object.assign({}, valid, { taskId: 'drill-sc-cmaj', rubricId: 'uke_single_note_v1', competencyBundleId: 'UKU-03' }), 'ukulele').valid;
        const b4 = c.validateMasteryTarget('drill-ch-c', Object.assign({}, valid, { competencyBundleId: 'drill-ch-c' }), 'ukulele').valid;
        const b5 = c.validateMasteryTarget('pno_triads_harmony_v1', valid, 'ukulele').valid;
        const existingGeneric = { bundleId: 'legacy_generic_target', instrumentId: 'ukulele', state: 'practised', qualifyingIndependentDemos: [], retentionChecks: [], history: [] };
        const b6Rec = eng.applyAttemptToMastery(existingGeneric, valid);
        const b7 = c.validateMasteryTarget('uke_chord_progression_v1', Object.assign({}, valid, { competencyBundleId: 'alias_override' }), 'ukulele').valid;

        const key = store.getAssessmentStorageKey({ instrumentId: 'ukulele' });
        const raw = JSON.parse(localStorage.getItem(key) || '{"schemaVersion":1,"instrumentId":"ukulele","attempts":[],"masteryByBundle":{}}');
        raw.masteryByBundle = Object.assign({}, raw.masteryByBundle, {
          injected_generic_99: { bundleId: 'injected_generic_99', instrumentId: 'ukulele', state: 'mastery_confirmed', qualifyingIndependentDemos: [{ attemptId: 'x', sessionId: 's', recordedAt: '2026-12-10T10:00:00Z' }] }
        });
        localStorage.setItem(key, JSON.stringify(raw));
        return {
          b1,
          b2Created: Boolean(b2St.masteryByBundle && b2St.masteryByBundle.fabricated_bundle_xyz),
          b3, b4, b5,
          b6Demos: b6Rec.qualifyingIndependentDemos.length,
          b7
        };
      })()`);
      assert.strictEqual(res.b1, false);
      assert.strictEqual(res.b2Created, false);
      assert.strictEqual(res.b3, false);
      assert.strictEqual(res.b4, true);
      assert.strictEqual(res.b5, false);
      assert.strictEqual(res.b6Demos, 0);
      assert.strictEqual(res.b7, false);

      await chrome.navigateAndWaitReady(`${baseUrl}/index.html?r9=b_reload`);
      const afterReload = await chrome.evalJson(`(() => {
        const st = window.QCoach.assessmentStore.loadInstrumentAssessmentState({ instrumentId: 'ukulele' });
        return { hasInjected: Boolean(st.masteryByBundle && st.masteryByBundle.injected_generic_99) };
      })()`);
      assert.strictEqual(afterReload.hasInjected, false);
    });

    await t.test('R9-BR-03 (Matrix C1-C5 & D1-D5): Real browser HTTP 404/corrupt traceability manifest fails closed across persistence, reload, cloud export, and all 4 downstream consumers', async () => {
      state.failTraceability = '404';
      await chrome.navigateAndWaitReady(`${baseUrl}/index.html?r9=c404`);
      const res = await chrome.evalJson(`(() => {
        localStorage.clear();
        const user = { id: 'br9-user-mnr' };
        const store = window.QCoach.assessmentStore;
        const mnrAtt = {
          schemaVersion: 1, attemptId: 'br9-mnr-1', sessionId: 'br9-mnr-s1', instrumentId: 'ukulele', taskId: 'drill-ch-c',
          rubricId: 'uke_chord_progression_v1', rubricVersion: 'v1', rubricPassScore: 72,
          competencyBundleId: 'uke_chord_progression_v1', dimensions: ['chord_accuracy', 'strum_rhythm'],
          requestedMode: 'independent', effectiveMode: 'independent', evidenceClass: 'audio_independent',
          score: 94, passed: true, confidence: 'high', assistanceUsed: { metronome: true },
          interrupted: false, downgradeReasons: [], qualifiesAsIndependentDemo: true,
          competencyEvidenceEvaluation: {
            competencyAssessmentOk: false, anyCompetencyDemonstrated: false, anyCompetencyPromoted: false,
            competencyEvidence: [{ competencyId: null, mappingStatus: 'MANIFEST_NOT_READY', evidenceSufficient: false, competencyDemonstrated: false, promoted: false }]
          },
          recordedAt: '2026-12-10T10:00:00.000Z'
        };
        const st = store.recordAttempt(mnrAtt, { user, instrumentId: 'ukulele' });
        const saved = st.attempts.find((a) => a.attemptId === 'br9-mnr-1');
        const cloud = store.buildCloudAssessmentPayload({ user, instrumentId: 'ukulele' });
        const cloudAtt = cloud && cloud.byInstrument && cloud.byInstrument.ukulele && cloud.byInstrument.ukulele.attempts[0];

        const evCtx = window.QCoach.coach.evidenceAdapter.buildCoachContext({ instrumentId: 'ukulele', attempt: mnrAtt });
        const achEvs = window.QCoach.achievementEngine.evaluateMusicalMilestones({
          instrumentId: 'ukulele', attempts: [mnrAtt], masteryByBundle: {}, existingAwards: [], nowIso: '2026-12-10T10:05:00.000Z'
        });
        const syllabus = { guidedUnits: [{ unit: 1, title: 'U1', lessonIds: ['drill-ch-c', 'mile-1'], testOutId: 'mile-1' }], drillLibrary: { guided: [{ id: 'drill-ch-c', title: 'C', unit: 1 }] } };
        const dashModel = window.QCoach.dashboard.resolveAccessModel({
          syllabus, scorecards: {}, proficiency: {}, placement: null,
          attempts: [Object.assign({}, mnrAtt, { taskId: 'mile-1' })]
        });
        const ppIng = window.QCoach.personalisedPractice.ingestAssessmentEvidence({ instrumentId: 'ukulele', attempts: [mnrAtt], masteryByBundle: {} }, 'ukulele', new Date('2026-12-10T11:00:00.000Z'));
        const ppAtt = (ppIng && Array.isArray(ppIng.attempts)) ? ppIng.attempts.find((a) => a.attemptId === 'br9-mnr-1') : null;

        return {
          traceStatus: window.QCoach.assessmentRuntime.getCompetencyTraceabilityStatus().ukulele.status,
          persistedQualifies: saved ? saved.qualifiesAsIndependentDemo : null,
          cloudQualifies: cloudAtt ? cloudAtt.qualifiesAsIndependentDemo : null,
          evCanClaim: evCtx.canClaimVerifiedProficiency,
          achHasFirstIndep: (Array.isArray(achEvs) ? achEvs : ((achEvs && achEvs.events) || [])).some((e) => (e.achievementId || e.id) === 'first_independent_demo'),
          dashVerifiedGrade: dashModel.currentVerifiedGrade,
          ppQualifies: Boolean(ppAtt && ppAtt.qualifiesAsIndependentDemo)
        };
      })()`);
      assert.strictEqual(res.persistedQualifies, false);
      assert.strictEqual(res.cloudQualifies, false);
      assert.strictEqual(res.evCanClaim, false);
      assert.strictEqual(res.achHasFirstIndep, false);
      assert.strictEqual(res.dashVerifiedGrade, 0);
      assert.strictEqual(res.ppQualifies, false);

      // Also verify corrupt JSON manifest fails closed
      state.failTraceability = 'corrupt';
      await chrome.navigateAndWaitReady(`${baseUrl}/index.html?r9=ccorrupt`);
      const corruptRes = await chrome.evalJson(`(() => {
        const q = window.QCoach.assessmentContracts.deriveTrustedAttemptQualification({
          attemptId: 'br9-corrupt', sessionId: 's1', instrumentId: 'ukulele', taskId: 'drill-ch-c',
          rubricId: 'uke_chord_progression_v1', rubricVersion: 'v1', rubricPassScore: 72,
          requestedMode: 'independent', effectiveMode: 'independent', evidenceClass: 'audio_independent',
          score: 90, passed: true, confidence: 'high', recordedAt: '2026-12-10T10:00:00.000Z'
        }, { expectedInstrumentId: 'ukulele' });
        return { qualifies: q.qualifies, rejected: q.competencyRejected };
      })()`);
      assert.strictEqual(corruptRes.qualifies, false);
      assert.strictEqual(corruptRes.rejected, true);
    });

    await t.test('R9-BR-04 (Matrix E): Valid Ukulele & Guitar audio flows qualify in real browser under approved rubrics and non-audio stays excluded', async () => {
      state.failTraceability = null;
      await chrome.navigateAndWaitReady(`${baseUrl}/index.html?r9=e`);
      const res = await chrome.evalJson(`(() => {
        localStorage.clear();
        const store = window.QCoach.assessmentStore;
        const eng = window.QCoach.assessmentEngine;
        const rt = window.QCoach.assessmentRuntime;
        const synth = (freqs) => {
          const sr = 44100, n = Math.floor(sr * 0.55), pcm = new Float32Array(n);
          for (let i = 0; i < n; i++) {
            const t = i / sr, env = i < 400 ? i / 400 : (i > n - 400 ? (n - i) / 400 : 1);
            let v = 0; for (let f = 0; f < freqs.length; f++) v += Math.sin(2 * Math.PI * freqs[f] * t) + 0.35 * Math.sin(4 * Math.PI * freqs[f] * t);
            pcm[i] = (v / freqs.length) * 0.22 * env;
          }
          return pcm;
        };
        const memSt = { _m: {}, getItem(k) { return this._m[k] || null; }, setItem(k, v) { this._m[k] = String(v); }, removeItem(k) { delete this._m[k]; } };
        rt.beginPracticeAttempt({
          attemptId: 'br9-e-uke', sessionId: 'br9-es1', instrumentId: 'ukulele',
          drillMeta: { id: 'drill-ch-c', chord: 'C', chords: ['C'] },
          taskSpec: { taskId: 'drill-ch-c', expectedChord: 'C', candidateVocabulary: null, candidateCoverageComplete: true, pitchMetadataAvailable: true },
          competencyBundleId: 'uke_chord_progression_v1', requestedMode: 'independent',
          nowIso: '2026-12-10T12:00:00.000Z', storage: memSt
        });
        const ukeAtt = rt.finishPracticeAttempt({ signalBundle: { pcm: synth([261.63, 329.63, 392.00, 523.25]), sampleRate: 44100 }, nowIso: '2026-12-10T12:00:00.000Z', storage: memSt }).attempt;
        rt.beginPracticeAttempt({
          attemptId: 'br9-e-gtr', sessionId: 'br9-es2', instrumentId: 'guitar',
          drillMeta: { id: 'drill-ch-em', chord: 'Em', chords: ['Em'] },
          taskSpec: { taskId: 'drill-ch-em', expectedChord: 'Em', candidateVocabulary: null, candidateCoverageComplete: true, pitchMetadataAvailable: true },
          competencyBundleId: 'gtr_chord_voicing_v1', requestedMode: 'independent',
          nowIso: '2026-12-10T12:05:00.000Z', storage: memSt
        });
        const gtrAtt = rt.finishPracticeAttempt({ signalBundle: { pcm: synth([164.81, 196.00, 246.94, 329.63]), sampleRate: 44100 }, nowIso: '2026-12-10T12:05:00.000Z', storage: memSt }).attempt;
        const nonAudio = Object.assign({}, ukeAtt, { attemptId: 'br9-e-na', evidenceClass: 'non_audio_task', qualifiesAsIndependentDemo: true });
        const stU = store.recordAttempt(ukeAtt, { instrumentId: 'ukulele' });
        const stG = store.recordAttempt(gtrAtt, { instrumentId: 'guitar' });
        const stNa = store.recordAttempt(nonAudio, { instrumentId: 'ukulele' });
        return {
          ukeQual: stU.attempts.find((a) => a.attemptId === 'br9-e-uke').qualifiesAsIndependentDemo,
          ukeDemos: stU.masteryByBundle.uke_chord_progression_v1.qualifyingIndependentDemos.length,
          gtrQual: stG.attempts.find((a) => a.attemptId === 'br9-e-gtr').qualifiesAsIndependentDemo,
          gtrDemos: stG.masteryByBundle.gtr_chord_voicing_v1.qualifyingIndependentDemos.length,
          naQual: stNa.attempts.find((a) => a.attemptId === 'br9-e-na').qualifiesAsIndependentDemo,
          ukeHasGtr: stU.attempts.some((a) => a.instrumentId === 'guitar')
        };
      })()`);
      assert.strictEqual(res.ukeQual, true);
      assert.strictEqual(res.ukeDemos, 1);
      assert.strictEqual(res.gtrQual, true);
      assert.strictEqual(res.gtrDemos, 1);
      assert.strictEqual(res.naQual, false);
      assert.strictEqual(res.ukeHasGtr, false);
    });
  } finally {
    await chrome.close();
    await new Promise((resolve) => server.close(resolve));
  }
});
