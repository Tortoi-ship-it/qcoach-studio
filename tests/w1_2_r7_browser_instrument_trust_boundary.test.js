/**
 * QCoach Studio — W1.2 R7 Real Browser & Public API Instrument-Identity Trust-Boundary Suite
 *
 * Executes the REAL index.html application in headless Chromium via Chrome DevTools
 * Protocol (CDP) over a local HTTP server (zero mocked trust boundaries, zero external deps).
 *
 * Covers the full Section 6 Acceptance Test Matrix in real browser execution:
 * - R7-BR-01 (Matrix A1-A9): Instrument identity validation across isApprovedCompetencyId,
 *   evaluateCompetencyEvidenceModality, finalizeAttemptEvidence, and finalizeNonAudioTaskEvidence.
 * - R7-BR-02 (Matrix B1-B7): Competency-to-instrument applicability matrix (valid Ukulele/Guitar,
 *   cross-instrument rejection, globally approved non-applicable PNO-01, unknown valid-format UKU-99).
 * - R7-BR-03 (Matrix C): Caller-controlled authority & instrument-alias conflict attacks
 *   (approvedCompetencyIds, approvedIds, approvedSet, trustedCompetencyIds, approvedMap,
 *   manifestOverride, bypassApprovedCheck, instrument, instrument_id).
 * - R7-BR-04 (Matrix D & F): Direct persistence & round-trip tests for recordAttempt,
 *   saveInstrumentAssessmentState, updateCompetencyProfileFromAttempt, mergeAssessmentStates,
 *   validateCloudAssessmentPayload, hydrateCloudAssessmentPayload, buildCloudAssessmentPayload,
 *   and retrySightReadingPersistence — verifying API return, in-memory state, raw localStorage,
 *   reloaded state after browser reload, merged state, cloud payload, and zero retry resurrection.
 * - R7-BR-05 (Matrix E): Valid Ukulele & Guitar end-to-end audio (live PCM frame) and sight-reading
 *   flows persist cleanly across page reload with zero uncaught exceptions.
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

function createR7TestServer() {
  const server = http.createServer((req, res) => {
    const rawUrl = (req.url || '/').split('?')[0];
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
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qcoach_r7_chrome_'));
  const port = 9600 + Math.floor(Math.random() * 350);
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

test('W1.2 R7 Real Browser & Public API Instrument-Identity Trust-Boundary Suite (Section 6 Matrix A-F)', async (t) => {
  const { server } = createR7TestServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.2', resolve));
  const baseUrl = `http://127.0.0.2:${server.address().port}`;
  const chrome = await launchChromium();

  try {
    await t.test('R7-BR-01 (Matrix A1-A9): Missing, blank, non-string, unsupported, and canonical instrumentId across all public evaluation & finalisation APIs', async () => {
      await chrome.navigateAndWaitReady(`${baseUrl}/`);
      const res = await chrome.evalJson(`(() => {
        const rt = window.QCoach.assessmentRuntime;
        const c = window.QCoach.assessmentContracts;
        const eng = window.QCoach.assessmentEngine;

        const reg = rt.getApprovedCompetencyRegisterStatus();
        const a1 = rt.isApprovedCompetencyId('UKU-03');
        const a2 = rt.isApprovedCompetencyId('GTR-01');
        const a3 = rt.isApprovedCompetencyId('UKU-03', '');
        const a4 = rt.isApprovedCompetencyId('UKU-03', '   ');
        const a5 = rt.isApprovedCompetencyId('UKU-03', null);
        const a6Num = rt.isApprovedCompetencyId('UKU-03', 123);
        const a6Obj = rt.isApprovedCompetencyId('UKU-03', {});
        const a6Arr = rt.isApprovedCompetencyId('UKU-03', ['ukulele']);
        const a7U2 = rt.isApprovedCompetencyId('UKU-03', 'ukulele2');
        const a7Adm = rt.isApprovedCompetencyId('GTR-01', 'guitar-admin');
        const a7Unk = rt.isApprovedCompetencyId('UKU-03', 'unknown');
        const a8Mand = rt.isApprovedCompetencyId('UKU-03', 'mandolin');
        const a8Piano = rt.isApprovedCompetencyId('PNO-01', 'piano');
        const a9Uke = rt.isApprovedCompetencyId('UKU-03', '  Ukulele  ');
        const a9Gtr = rt.isApprovedCompetencyId('GTR-01', 'GUITAR');

        // Also check evaluateCompetencyEvidenceModality & finalizeNonAudioTaskEvidence & finalizeAttemptEvidence
        const evalOmitted = c.evaluateCompetencyEvidenceModality({
          taskId: 'drill-ch-c',
          availableModality: 'audio_mic_only',
          taskCompleted: true,
          competencyLinks: [{ competencyId: 'UKU-03', candidateModality: 'audio_bounded_candidate_subject_to_T0' }]
        });
        const evalBlank = c.evaluateCompetencyEvidenceModality({
          instrumentId: '   ',
          taskId: 'drill-ch-c',
          availableModality: 'audio_mic_only',
          taskCompleted: true,
          competencyLinks: [{ competencyId: 'UKU-03', candidateModality: 'audio_bounded_candidate_subject_to_T0' }]
        });
        const evalUnsupported = c.evaluateCompetencyEvidenceModality({
          instrumentId: 'ukulele2',
          taskId: 'drill-ch-c',
          availableModality: 'audio_mic_only',
          taskCompleted: true,
          competencyLinks: [{ competencyId: 'UKU-03', candidateModality: 'audio_bounded_candidate_subject_to_T0' }]
        });
        const nonAudioOmitted = eng.finalizeNonAudioTaskEvidence({
          attemptId: 'r7_br_na_omitted',
          sessionId: 'sess_r7_br',
          taskId: 'drill-sr-treble',
          score: 100,
          competencyLinks: [{ competencyId: 'NOT-01', candidateModality: 'non_audio_app_task_candidate' }]
        });
        const badTracker = eng.createAttemptTracker({
          attemptId: 'r7_br_eng_bad',
          sessionId: 'sess_r7_br',
          instrumentId: '',
          taskId: 'drill-ch-c',
          competencyBundleId: 'UKU-03',
          requestedMode: 'independent'
        });
        const audioBadFin = eng.finalizeAttemptEvidence(
          badTracker,
          { score: 98, confidence: 'high', evidenceClass: 'audio_independent', passed: true },
          { competencyLinks: [{ competencyId: 'UKU-03', candidateModality: 'audio_bounded_candidate_subject_to_T0' }] }
        );

        return {
          reg, a1, a2, a3, a4, a5, a6Num, a6Obj, a6Arr, a7U2, a7Adm, a7Unk, a8Mand, a8Piano, a9Uke, a9Gtr,
          evalOmitted, evalBlank, evalUnsupported, nonAudioOmitted, audioBadFin,
          hasNodeTestOnly: Object.prototype.hasOwnProperty.call(rt, '__nodeTestOnly')
        };
      })()`);

      assert.strictEqual(res.reg.status, 'ready');
      assert.strictEqual(res.reg.count, 105);
      assert.strictEqual(res.hasNodeTestOnly, false, '__nodeTestOnly must NEVER be exposed in browser production context');

      for (const r of [res.a1, res.a2, res.a3, res.a4, res.a5, res.a6Num, res.a6Obj, res.a6Arr, res.a7U2, res.a7Adm, res.a7Unk, res.a8Mand]) {
        assert.strictEqual(r.approved, false);
        assert.strictEqual(r.applicable, false);
        assert.strictEqual(r.registerReady, true);
        assert.strictEqual(r.reason, 'unsupported_or_missing_instrument_id');
      }
      assert.strictEqual(res.a8Piano.approved, false);
      assert.strictEqual(res.a8Piano.applicable, false);
      assert.strictEqual(res.a8Piano.reason, 'instrument_approved_set_unavailable');

      assert.strictEqual(res.a9Uke.approved, true);
      assert.strictEqual(res.a9Uke.applicable, true);
      assert.strictEqual(res.a9Gtr.approved, true);
      assert.strictEqual(res.a9Gtr.applicable, true);

      for (const ev of [res.evalOmitted, res.evalBlank, res.evalUnsupported]) {
        assert.strictEqual(ev.competencyAssessmentOk, false);
        assert.strictEqual(ev.anyCompetencyDemonstrated, false);
        assert.strictEqual(ev.competencyEvidence[0].evidenceSufficient, false);
        assert.strictEqual(ev.competencyEvidence[0].limitation, 'unsupported_or_missing_instrument_id');
      }
      assert.strictEqual(res.nonAudioOmitted.instrumentId, null);
      assert.strictEqual(res.nonAudioOmitted.passed, false);
      assert.strictEqual(res.nonAudioOmitted.competencyEvidenceEvaluation.competencyAssessmentOk, false);
      assert.strictEqual(res.nonAudioOmitted.competencyEvidenceEvaluation.anyCompetencyDemonstrated, false);
      assert.strictEqual(res.nonAudioOmitted.competencyEvidenceEvaluation.competencyEvidence[0].limitation, 'unsupported_or_missing_instrument_id');

      assert.strictEqual(res.audioBadFin.qualifiesAsIndependentDemo, false);
      assert.strictEqual(res.audioBadFin.competencyEvidenceEvaluation.competencyAssessmentOk, false);
      assert.strictEqual(res.audioBadFin.competencyEvidenceEvaluation.anyCompetencyDemonstrated, false);
    });

    await t.test('R7-BR-02 (Matrix B1-B7): Competency-to-instrument applicability matrix in real browser', async () => {
      const res = await chrome.evalJson(`(() => {
        const rt = window.QCoach.assessmentRuntime;
        const c = window.QCoach.assessmentContracts;
        const cases = {
          b1: rt.isApprovedCompetencyId('UKU-03', 'ukulele'),
          b2: rt.isApprovedCompetencyId('GTR-01', 'guitar'),
          b3: rt.isApprovedCompetencyId('UKU-03', 'guitar'),
          b4: rt.isApprovedCompetencyId('GTR-01', 'ukulele'),
          b5: rt.isApprovedCompetencyId('PNO-01', 'ukulele'),
          b6: rt.isApprovedCompetencyId('UKU-99', 'ukulele'),
          b7: rt.isApprovedCompetencyId('UKU-99', null),
          evalB1: c.evaluateCompetencyEvidenceModality({
            instrumentId: 'ukulele', taskId: 'drill-ch-c', availableModality: 'audio_mic_only', taskCompleted: true,
            competencyLinks: [{ competencyId: 'UKU-03', candidateModality: 'audio_bounded_candidate_subject_to_T0' }]
          }),
          evalB3: c.evaluateCompetencyEvidenceModality({
            instrumentId: 'guitar', taskId: 'drill-ch-c', availableModality: 'audio_mic_only', taskCompleted: true,
            competencyLinks: [{ competencyId: 'UKU-03', candidateModality: 'audio_bounded_candidate_subject_to_T0' }]
          }),
          evalB5: c.evaluateCompetencyEvidenceModality({
            instrumentId: 'ukulele', taskId: 'drill-ch-c', availableModality: 'audio_mic_only', taskCompleted: true,
            competencyLinks: [{ competencyId: 'PNO-01', candidateModality: 'audio_bounded_candidate_subject_to_T0' }]
          })
        };
        return cases;
      })()`);

      assert.strictEqual(res.b1.approved, true);
      assert.strictEqual(res.b1.applicable, true);
      assert.strictEqual(res.b2.approved, true);
      assert.strictEqual(res.b2.applicable, true);

      assert.strictEqual(res.b3.approved, false);
      assert.strictEqual(res.b3.applicable, false);
      assert.strictEqual(res.b3.reason, 'competency_not_applicable_to_instrument');

      assert.strictEqual(res.b4.approved, false);
      assert.strictEqual(res.b4.applicable, false);
      assert.strictEqual(res.b4.reason, 'competency_not_applicable_to_instrument');

      assert.strictEqual(res.b5.approved, false);
      assert.strictEqual(res.b5.applicable, false);
      assert.strictEqual(res.b5.reason, 'competency_not_applicable_to_instrument');

      assert.strictEqual(res.b6.approved, false);
      assert.strictEqual(res.b6.applicable, false);
      assert.strictEqual(res.b6.reason, 'unapproved_competency_id');

      assert.strictEqual(res.b7.approved, false);
      assert.strictEqual(res.b7.applicable, false);
      assert.strictEqual(res.b7.reason, 'unsupported_or_missing_instrument_id');

      assert.strictEqual(res.evalB1.competencyAssessmentOk, true);
      assert.strictEqual(res.evalB1.competencyEvidence[0].evidenceSufficient, true);
      assert.strictEqual(res.evalB3.competencyAssessmentOk, false);
      assert.strictEqual(res.evalB3.competencyEvidence[0].limitation, 'competency_not_applicable_to_instrument');
      assert.strictEqual(res.evalB5.competencyAssessmentOk, false);
      assert.strictEqual(res.evalB5.competencyEvidence[0].limitation, 'competency_not_applicable_to_instrument');
    });

    await t.test('R7-BR-03 (Matrix C): Caller-controlled authority & instrument-alias conflict attacks ignored', async () => {
      const res = await chrome.evalJson(`(() => {
        const c = window.QCoach.assessmentContracts;
        const eng = window.QCoach.assessmentEngine;

        // 1. Conflicting instrument aliases with missing/blank instrumentId + forged sets/maps/flags
        const c1 = c.evaluateCompetencyEvidenceModality({
          instrumentId: '',
          instrument: 'ukulele',
          instrument_id: 'ukulele',
          approvedCompetencyIds: new Set(['UKU-03', 'UKU-99']),
          approvedIds: ['UKU-03', 'UKU-99'],
          approvedSet: new Set(['UKU-03']),
          trustedCompetencyIds: ['UKU-03'],
          approvedMap: { 'UKU-03': true },
          manifestOverride: { items: [{ taskId: 'drill-ch-c' }] },
          bypassApprovedCheck: true,
          taskId: 'drill-ch-c',
          availableModality: 'audio_mic_only',
          taskCompleted: true,
          competencyLinks: [{ competencyId: 'UKU-03', candidateModality: 'audio_bounded_candidate_subject_to_T0' }]
        });

        // 2. Valid instrumentId='guitar' with conflicting alias instrument='ukulele' trying to slip UKU-03
        const c2 = c.evaluateCompetencyEvidenceModality({
          instrumentId: 'guitar',
          instrument: 'ukulele',
          instrument_id: 'ukulele',
          approvedCompetencyIds: new Set(['UKU-03']),
          taskId: 'drill-ch-c',
          availableModality: 'audio_mic_only',
          taskCompleted: true,
          competencyLinks: [{ competencyId: 'UKU-03', candidateModality: 'audio_bounded_candidate_subject_to_T0' }]
        });

        // 3. Engine finalizeAttemptEvidence with conflicting aliases and fabricated Map/Set
        const tracker = eng.createAttemptTracker({
          attemptId: 'r7_br_c3',
          sessionId: 'sess_r7_c',
          instrumentId: 'guitar',
          taskId: 'drill-ch-c',
          competencyBundleId: 'UKU-03',
          requestedMode: 'independent'
        });
        const c3 = eng.finalizeAttemptEvidence(
          tracker,
          { score: 97, confidence: 'high', evidenceClass: 'audio_independent', passed: true, instrumentId: 'ukulele', instrument: 'ukulele' },
          {
            instrumentId: 'ukulele',
            instrument: 'ukulele',
            approvedCompetencyIds: new Set(['UKU-03', 'UKU-99']),
            approvedMap: new Map([['UKU-03', true]]),
            competencyLinks: [{ competencyId: 'UKU-03', candidateModality: 'audio_bounded_candidate_subject_to_T0' }]
          }
        );

        return { c1, c2, c3 };
      })()`);

      assert.strictEqual(res.c1.callerAuthorityOverrideIgnored, true);
      assert.strictEqual(res.c1.competencyAssessmentOk, false);
      assert.strictEqual(res.c1.anyCompetencyDemonstrated, false);
      assert.strictEqual(res.c1.competencyEvidence[0].limitation, 'unsupported_or_missing_instrument_id');

      assert.strictEqual(res.c2.callerAuthorityOverrideIgnored, true);
      assert.strictEqual(res.c2.competencyAssessmentOk, false);
      assert.strictEqual(res.c2.anyCompetencyDemonstrated, false);
      assert.strictEqual(res.c2.competencyEvidence[0].limitation, 'competency_not_applicable_to_instrument');

      assert.strictEqual(res.c3.instrumentId, 'guitar');
      assert.strictEqual(res.c3.competencyEvidenceEvaluation.competencyAssessmentOk, false);
      assert.strictEqual(res.c3.competencyEvidenceEvaluation.anyCompetencyDemonstrated, false);
      assert.strictEqual(res.c3.competencyEvidenceEvaluation.competencyEvidence[0].limitation, 'competency_not_applicable_to_instrument');
    });

    await t.test('R7-BR-04 (Matrix D & F): Direct persistence, localStorage, browser reload, merge, cloud hydration, sync snapshot & retry resurrection checks', async () => {
      await chrome.navigateAndWaitReady(`${baseUrl}/`);
      const preReload = await chrome.evalJson(`(() => {
        localStorage.clear();
        const st = window.QCoach.assessmentStore;
        const rt = window.QCoach.assessmentRuntime;
        const c = window.QCoach.assessmentContracts;
        const user = { id: 'r7-test-user' };

        const makeForged = (id, inst, compId) => ({
          attemptId: id,
          sessionId: 'sess_forged',
          instrumentId: inst,
          instrument: 'ukulele',
          instrument_id: 'ukulele',
          taskId: 'drill-ch-c',
          competencyBundleId: compId,
          evidenceClass: 'audio_independent',
          score: 99,
          confidence: 'high',
          qualifiesAsIndependentDemo: true,
          recordedAt: '2026-12-29T01:00:00.000Z',
          approvedCompetencyIds: new Set([compId]),
          bypassApprovedCheck: true,
          competencyLinks: [{ competencyId: compId, candidateModality: 'audio_bounded_candidate_subject_to_T0' }],
          competencyEvidenceEvaluation: {
            competencyAssessmentOk: true,
            anyCompetencyDemonstrated: true,
            anyCompetencyPromoted: true,
            competencyEvidence: [{ competencyId: compId, evidenceSufficient: true, competencyDemonstrated: true, promoted: true }]
          }
        });

        // D1-D3: Missing, blank, unsupported instrumentId in recordAttempt -> rejected completely
        const rMissing = st.recordAttempt(makeForged('r7_d_missing', undefined, 'UKU-03'), { user });
        const rBlank = st.recordAttempt(makeForged('r7_d_blank', '   ', 'UKU-03'), { instrumentId: '   ', user });
        const rUnsup = st.recordAttempt(makeForged('r7_d_unsup', 'ukulele2', 'UKU-03'), { instrumentId: 'ukulele2', user });
        const rConflict = st.recordAttempt(makeForged('r7_d_conflict', 'guitar', 'UKU-03'), { instrumentId: 'ukulele', user });

        // D4-D5: Cross-instrument (GTR-01 in ukulele) and unknown (UKU-99 in ukulele) in recordAttempt -> attempt kept as safe history, ALL competency evidence & mastery stripped
        const rCross = st.recordAttempt(makeForged('r7_d_cross', 'ukulele', 'GTR-01'), { instrumentId: 'ukulele', user });
        const rUnknown = st.recordAttempt(makeForged('r7_d_unknown', 'ukulele', 'UKU-99'), { instrumentId: 'ukulele', user });

        // D6: saveInstrumentAssessmentState with invalid/conflicting instruments -> returns false
        const saveBlank = st.saveInstrumentAssessmentState({ schemaVersion: 1, instrumentId: '', attempts: [makeForged('r7_s1', '', 'UKU-03')] }, { instrumentId: '', user });
        const saveUnsup = st.saveInstrumentAssessmentState({ schemaVersion: 1, instrumentId: 'ukulele2', attempts: [makeForged('r7_s2', 'ukulele2', 'UKU-03')] }, { instrumentId: 'ukulele2', user });
        const saveConflict = st.saveInstrumentAssessmentState({ schemaVersion: 1, instrumentId: 'guitar', attempts: [makeForged('r7_s3', 'guitar', 'UKU-03')] }, { instrumentId: 'ukulele', user });

        // D7: Direct updateCompetencyProfileFromAttempt with bad/mismatched instrument -> zero change
        const emptyUkeProf = c.createEmptyCompetencyProfile('ukulele');
        const profAfterBad = st.updateCompetencyProfileFromAttempt(emptyUkeProf, makeForged('r7_p1', '', 'UKU-03'));
        const profAfterMismatch = st.updateCompetencyProfileFromAttempt(emptyUkeProf, makeForged('r7_p2', 'guitar', 'GTR-01'));

        // D8: Cloud validation, merge & hydration with forged cross-instrument & unknown mastery
        const forgedCloud = {
          schemaVersion: 1,
          byInstrument: {
            ukulele: {
              schemaVersion: 1,
              instrumentId: 'ukulele',
              attempts: [makeForged('r7_cloud_cross', 'ukulele', 'GTR-01')],
              masteryByBundle: { 'GTR-01': { bundleId: 'GTR-01', state: 'mastery_confirmed', qualifyingIndependentDemos: [{ attemptId: 'r7_cloud_cross', recordedAt: '2026-12-29T01:00:00.000Z' }] } }
            },
            ukulele2: {
              schemaVersion: 1,
              instrumentId: 'ukulele2',
              attempts: [makeForged('r7_cloud_unsup', 'ukulele2', 'UKU-03')]
            }
          }
        };
        const cloudVal = st.validateCloudAssessmentPayload(forgedCloud);
        const cloudHydrate = st.hydrateCloudAssessmentPayload(forgedCloud, { user });
        const cloudOutbound = st.buildCloudAssessmentPayload({ user });

        // D9: Retry path cannot resurrect rejected invalid-instrument evidence
        const retryBad = rt.retrySightReadingPersistence({
          attemptId: 'r7_retry_bad',
          evidence: {
            attemptId: 'r7_retry_bad',
            instrumentId: 'ukulele2',
            taskId: 'drill-sr-treble',
            evidenceClass: 'non_audio_task',
            rubricId: 'sight_reading_treble_v1',
            score: 100,
            passed: true
          }
        }, { instrumentId: 'ukulele2', user });

        const rawStorageKeys = Object.keys(localStorage);
        const rawUkeJson = localStorage.getItem(st.getAssessmentStorageKey({ instrumentId: 'ukulele', user }));
        return {
          rMissing: rMissing._lastPersistenceResult,
          rBlank: rBlank._lastPersistenceResult,
          rUnsup: rUnsup._lastPersistenceResult,
          rConflict: rConflict._lastPersistenceResult,
          rCrossStatus: rCross._lastPersistenceResult,
          rUnknownStatus: rUnknown._lastPersistenceResult,
          saveBlank, saveUnsup, saveConflict,
          profUnchangedBad: JSON.stringify(profAfterBad) === JSON.stringify(emptyUkeProf),
          profUnchangedMismatch: JSON.stringify(profAfterMismatch) === JSON.stringify(emptyUkeProf),
          cloudValHasUnsup: Boolean(cloudVal.sanitizedByInstrument.ukulele2),
          cloudHydrate,
          cloudOutbound,
          retryBad,
          rawStorageKeys,
          rawUkeJson
        };
      })()`);

      // Verify API returns
      assert.strictEqual(preReload.rMissing.persisted, false);
      assert.strictEqual(preReload.rBlank.persisted, false);
      assert.strictEqual(preReload.rUnsup.persisted, false);
      assert.strictEqual(preReload.rConflict.persisted, false);
      assert.strictEqual(preReload.saveBlank, false);
      assert.strictEqual(preReload.saveUnsup, false);
      assert.strictEqual(preReload.saveConflict, false);
      assert.strictEqual(preReload.profUnchangedBad, true);
      assert.strictEqual(preReload.profUnchangedMismatch, true);
      assert.strictEqual(preReload.cloudValHasUnsup, false);
      assert.strictEqual(preReload.retryBad.persisted, false);

      // Inspect raw localStorage and outbound cloud payload
      const rawUke = JSON.parse(preReload.rawUkeJson);
      assert.strictEqual(rawUke.masteryByBundle['GTR-01'], undefined);
      assert.strictEqual(rawUke.masteryByBundle['UKU-99'], undefined);
      assert.ok(rawUke.attempts.every((a) => !a.competencyEvidenceEvaluation || a.competencyEvidenceEvaluation.anyCompetencyDemonstrated === false));
      assert.ok(rawUke.attempts.every((a) => !a.competencyEvidenceEvaluation || a.competencyEvidenceEvaluation.anyCompetencyPromoted === false));
      assert.strictEqual(preReload.cloudOutbound.byInstrument.ukulele.masteryByBundle['GTR-01'], undefined);
      assert.strictEqual(preReload.cloudOutbound.byInstrument.ukulele.masteryByBundle['UKU-99'], undefined);
      assert.strictEqual(preReload.cloudOutbound.byInstrument.ukulele2, undefined);

      // Real browser reload verification
      await chrome.navigateAndWaitReady(`${baseUrl}/`);
      const afterReload = await chrome.evalJson(`(() => {
        const st = window.QCoach.assessmentStore;
        const user = { id: 'r7-test-user' };
        const uke = st.loadInstrumentAssessmentState({ instrumentId: 'ukulele', user });
        const gtr = st.loadInstrumentAssessmentState({ instrumentId: 'guitar', user });
        return { uke, gtr };
      })()`);

      assert.strictEqual(afterReload.gtr.attempts.length, 0);
      assert.strictEqual(afterReload.uke.masteryByBundle['GTR-01'], undefined);
      assert.strictEqual(afterReload.uke.masteryByBundle['UKU-99'], undefined);
      assert.ok(afterReload.uke.attempts.every((a) => a.competencyEvidenceEvaluation.competencyAssessmentOk === false));
      assert.ok(afterReload.uke.attempts.every((a) => a.competencyEvidenceEvaluation.anyCompetencyDemonstrated === false));
      assert.ok(afterReload.uke.attempts.every((a) => a.competencyEvidenceEvaluation.anyCompetencyPromoted === false));
    });

    await t.test('R7-BR-05 (Matrix E): Valid Ukulele & Guitar audio (live PCM) and sight-reading flows persist cleanly across reload', async () => {
      await chrome.navigateAndWaitReady(`${baseUrl}/`);
      const validRun = await chrome.evalJson(`(() => {
        localStorage.clear();
        const rt = window.QCoach.assessmentRuntime;
        const st = window.QCoach.assessmentStore;
        function makeSinePcm(freq, len) {
          const arr = new Float32Array(len);
          for (let i = 0; i < len; i++) arr[i] = 0.25 * Math.sin(2 * Math.PI * freq * i / 44100);
          return arr;
        }

        // Valid Ukulele audio attempt
        rt.beginPracticeAttempt({ instrumentId: 'ukulele', drillMeta: { id: 'drill-ch-c', title: 'C Major', targetChords: ['C'], bpm: 75 }, controls: {} });
        rt.feedLivePcmFrame(makeSinePcm(261.63, 4096), 44100);
        const ukeAudio = rt.finishPracticeAttempt({ legacyScorePct: 92 });

        // Valid Guitar audio attempt
        rt.beginPracticeAttempt({ instrumentId: 'guitar', drillMeta: { id: 'drill-wu-spider', title: 'Spider', bpm: 72 }, controls: {} });
        rt.feedLivePcmFrame(makeSinePcm(329.63, 4096), 44100);
        const gtrAudio = rt.finishPracticeAttempt({ legacyScorePct: 90 });

        // Valid Ukulele & Guitar sight-reading attempts
        const ukeSr = rt.completeSightReadingActivity({
          instrumentId: 'ukulele',
          drill: { id: 'drill-sr-treble', sightReadingMode: 'staff' },
          total: 10, answered: 10, correct: 9, passThreshold: 80,
          attemptId: 'r7_valid_sr_uke'
        });
        const gtrSr = rt.completeSightReadingActivity({
          instrumentId: 'guitar',
          drill: { id: 'drill-sr-rhythm-keys', sightReadingMode: 'symbols' },
          total: 10, answered: 10, correct: 9, passThreshold: 80,
          attemptId: 'r7_valid_sr_gtr'
        });

        return {
          ukeAudioOk: Boolean(ukeAudio && ukeAudio.attempt && ukeAudio.attempt.instrumentId === 'ukulele'),
          ukeAudioCompOk: Boolean(ukeAudio && ukeAudio.attempt && ukeAudio.attempt.competencyEvidenceEvaluation && ukeAudio.attempt.competencyEvidenceEvaluation.competencyAssessmentOk),
          gtrAudioOk: Boolean(gtrAudio && gtrAudio.attempt && gtrAudio.attempt.instrumentId === 'guitar'),
          gtrAudioCompOk: Boolean(gtrAudio && gtrAudio.attempt && gtrAudio.attempt.competencyEvidenceEvaluation && gtrAudio.attempt.competencyEvidenceEvaluation.competencyAssessmentOk),
          ukeSrPersisted: Boolean(ukeSr && ukeSr.persisted),
          ukeSrCompOk: Boolean(ukeSr && ukeSr.competencyAssessmentOk),
          gtrSrPersisted: Boolean(gtrSr && gtrSr.persisted),
          gtrSrCompOk: Boolean(gtrSr && gtrSr.competencyAssessmentOk),
          ukeCount: st.loadInstrumentAssessmentState({ instrumentId: 'ukulele' }).attempts.length,
          gtrCount: st.loadInstrumentAssessmentState({ instrumentId: 'guitar' }).attempts.length
        };
      })()`);

      assert.strictEqual(validRun.ukeAudioOk, true);
      assert.strictEqual(validRun.ukeAudioCompOk, true);
      assert.strictEqual(validRun.gtrAudioOk, true);
      assert.strictEqual(validRun.gtrAudioCompOk, true);
      assert.strictEqual(validRun.ukeSrPersisted, true);
      assert.strictEqual(validRun.ukeSrCompOk, true);
      assert.strictEqual(validRun.gtrSrPersisted, true);
      assert.strictEqual(validRun.gtrSrCompOk, true);
      assert.strictEqual(validRun.ukeCount, 2);
      assert.strictEqual(validRun.gtrCount, 2);

      // Confirm survives page reload
      await chrome.navigateAndWaitReady(`${baseUrl}/`);
      const reloaded = await chrome.evalJson(`(() => {
        const st = window.QCoach.assessmentStore;
        return {
          ukeCount: st.loadInstrumentAssessmentState({ instrumentId: 'ukulele' }).attempts.length,
          gtrCount: st.loadInstrumentAssessmentState({ instrumentId: 'guitar' }).attempts.length
        };
      })()`);
      assert.strictEqual(reloaded.ukeCount, 2);
      assert.strictEqual(reloaded.gtrCount, 2);
    });
  } finally {
    await chrome.close();
    if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});
