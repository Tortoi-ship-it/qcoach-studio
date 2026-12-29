'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const net = require('node:net');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');

function findChromium() {
  const candidates = ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

const CHROMIUM_BIN = findChromium();

function getFreePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => resolve(p));
    });
    s.on('error', reject);
  });
}

function httpGetJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => {
        try { resolve(JSON.parse(data)); } catch (e) { reject(e); }
      });
    }).on('error', reject);
  });
}

class MinimalCdpClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.socket = null;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.buffer = Buffer.alloc(0);
  }
  connect() {
    return new Promise((resolve, reject) => {
      const u = new URL(this.wsUrl);
      const key = crypto.randomBytes(16).toString('base64');
      const socket = net.connect(Number(u.port), u.hostname, () => {
        socket.write(
          `GET ${u.pathname}${u.search} HTTP/1.1\r\n` +
          `Host: ${u.host}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n` +
          `Sec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n\r\n`
        );
      });
      this.socket = socket;
      let upgraded = false;
      socket.on('data', (chunk) => {
        this.buffer = Buffer.concat([this.buffer, chunk]);
        if (!upgraded) {
          const idx = this.buffer.indexOf('\r\n\r\n');
          if (idx === -1) return;
          const header = this.buffer.slice(0, idx).toString('utf8');
          if (!header.includes('101')) return reject(new Error('WS upgrade failed: ' + header));
          this.buffer = this.buffer.slice(idx + 4);
          upgraded = true;
          resolve();
        }
        this._drainFrames();
      });
      socket.on('error', reject);
    });
  }
  _drainFrames() {
    while (this.buffer.length >= 2) {
      const b0 = this.buffer[0];
      const b1 = this.buffer[1];
      const opcode = b0 & 0x0f;
      const masked = Boolean(b1 & 0x80);
      let len = b1 & 0x7f;
      let offset = 2;
      if (len === 126) {
        if (this.buffer.length < 4) return;
        len = this.buffer.readUInt16BE(2);
        offset = 4;
      } else if (len === 127) {
        if (this.buffer.length < 10) return;
        len = Number(this.buffer.readBigUInt64BE(2));
        offset = 10;
      }
      const maskLen = masked ? 4 : 0;
      if (this.buffer.length < offset + maskLen + len) return;
      let payload = this.buffer.slice(offset + maskLen, offset + maskLen + len);
      if (masked) {
        const mask = this.buffer.slice(offset, offset + 4);
        for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4];
      }
      this.buffer = this.buffer.slice(offset + maskLen + len);
      if (opcode === 0x8) { this.close(); return; }
      if (opcode === 0x9) { this._sendFrame(payload, 0xA); continue; }
      if (opcode === 0x1) {
        const msg = JSON.parse(payload.toString('utf8'));
        if (msg.id && this.pending.has(msg.id)) {
          const { resolve, reject } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) reject(new Error(JSON.stringify(msg.error)));
          else resolve(msg.result);
        } else if (msg.method && this.listeners.has(msg.method)) {
          for (const fn of this.listeners.get(msg.method)) fn(msg.params);
        }
      }
    }
  }
  _sendFrame(dataBuf, opcode = 0x1) {
    const mask = crypto.randomBytes(4);
    const len = dataBuf.length;
    let header;
    if (len < 126) {
      header = Buffer.alloc(2);
      header[0] = 0x80 | opcode;
      header[1] = 0x80 | len;
    } else if (len < 65536) {
      header = Buffer.alloc(4);
      header[0] = 0x80 | opcode;
      header[1] = 0x80 | 126;
      header.writeUInt16BE(len, 2);
    } else {
      header = Buffer.alloc(10);
      header[0] = 0x80 | opcode;
      header[1] = 0x80 | 127;
      header.writeBigUInt64BE(BigInt(len), 2);
    }
    const masked = Buffer.alloc(len);
    for (let i = 0; i < len; i++) masked[i] = dataBuf[i] ^ mask[i % 4];
    this.socket.write(Buffer.concat([header, mask, masked]));
  }
  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }
  send(method, params = {}) {
    const id = this.nextId++;
    const payload = Buffer.from(JSON.stringify({ id, method, params }), 'utf8');
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this._sendFrame(payload, 0x1);
    });
  }
  close() {
    try { this.socket.destroy(); } catch (_) {}
  }
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function createR10TestServer() {
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    let rel = decodeURIComponent(u.pathname);
    if (rel === '/' || rel === '') rel = '/index.html';
    const full = path.join(ROOT, rel.replace(/^\/+/, ''));
    if (!full.startsWith(ROOT) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
      res.writeHead(404);
      return res.end('Not found');
    }
    const ext = path.extname(full).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(full).pipe(res);
  });
  return server;
}

async function launchChromiumPage() {
  const port = await getFreePort();
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qcoach-r10-br-'));
  const proc = spawn(CHROMIUM_BIN, [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    '--disable-background-networking',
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
          const settled = Boolean(st && st.ukulele.status === 'ready' && st.guitar.status === 'ready');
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

test('W1.2 R10 Real Browser Trust-Chain Suite (R10-A, R10-B, R10-C, Persistence & Positive Flows)', async (t) => {
  assert.ok(CHROMIUM_BIN, 'Headless Chromium binary must be available');
  const server = createR10TestServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.2', resolve));
  const addr = server.address();
  const baseUrl = `http://${addr.address}:${addr.port}`;
  const chrome = await launchChromiumPage();

  try {
    await t.test('R10-BR-01 (R10-A): Mandatory canonical task-to-rubric binding enforced in real browser without optional task selectors', async () => {
      await chrome.navigateAndWaitReady(`${baseUrl}/index.html?r10=a`);
      const res = await chrome.evalJson(`(() => {
        const c = window.QCoach.assessmentContracts;
        const eng = window.QCoach.assessmentEngine;
        const ukeBind = c.resolveCanonicalTaskRubricBinding('ukulele', 'drill-ch-c');
        const gtrBind = c.resolveCanonicalTaskRubricBinding('guitar', 'drill-ch-em');
        const crossTask = c.resolveCanonicalTaskRubricBinding('ukulele', 'drill-ch-em');
        const srTask = c.resolveCanonicalTaskRubricBinding('ukulele', 'drill-sr-treble');

        // Wrong same-instrument rubric (uke_single_note_v1 on chord drill-ch-c)
        const melodyRubric = c.resolveTaskRubric('ukulele', { taskType: 'melody' });
        const tWrong = eng.createAttemptTracker({
          attemptId: 'br10-a-wrong', sessionId: 'br10-s1', instrumentId: 'ukulele',
          taskId: 'drill-ch-c', taskRubric: melodyRubric, requestedMode: 'independent'
        });
        const attWrong = eng.finalizeAttemptEvidence(tWrong, { score: 94, passed: true, confidence: 'high', evidenceClass: 'audio_independent' }, {});
        const qWrong = c.deriveTrustedAttemptQualification(attWrong, { expectedInstrumentId: 'ukulele' });

        return {
          ukeResolved: ukeBind.resolved, ukeRubric: ukeBind.rubricId,
          gtrResolved: gtrBind.resolved, gtrRubric: gtrBind.rubricId,
          crossResolved: crossTask.resolved,
          srResolved: srTask.resolved,
          wrongQual: qWrong.qualifies, wrongReason: qWrong.reason
        };
      })()`);
      assert.strictEqual(res.ukeResolved, true);
      assert.strictEqual(res.ukeRubric, 'uke_chord_progression_v1');
      assert.strictEqual(res.gtrResolved, true);
      assert.strictEqual(res.gtrRubric, 'gtr_chord_voicing_v1');
      assert.strictEqual(res.crossResolved, false);
      assert.strictEqual(res.srResolved, false);
      assert.strictEqual(res.wrongQual, false);
      assert.strictEqual(res.wrongReason, 'task_rubric_binding_mismatch');
    });

    await t.test('R10-BR-02 (R10-B): Missing/malformed mode, assistance, interruption & downgrade provenance rejected in real browser', async () => {
      await chrome.navigateAndWaitReady(`${baseUrl}/index.html?r10=b`);
      const res = await chrome.evalJson(`(() => {
        const c = window.QCoach.assessmentContracts;
        const eng = window.QCoach.assessmentEngine;
        const rt = window.QCoach.assessmentRuntime;
        const synthC = (() => {
          const sr = 44100, n = Math.floor(sr * 0.55), pcm = new Float32Array(n), freqs = [261.63, 329.63, 392.00, 523.25];
          for (let i = 0; i < n; i++) {
            const t = i / sr, env = i < 400 ? i / 400 : (i > n - 400 ? (n - i) / 400 : 1);
            let v = 0; for (let f = 0; f < freqs.length; f++) v += Math.sin(2 * Math.PI * freqs[f] * t) + 0.35 * Math.sin(4 * Math.PI * freqs[f] * t);
            pcm[i] = (v / freqs.length) * 0.22 * env;
          }
          return pcm;
        })();
        const memSt = { _m: {}, getItem(k) { return this._m[k] || null; }, setItem(k, v) { this._m[k] = String(v); }, removeItem(k) { delete this._m[k]; } };
        const makeClone = (id, fn) => {
          rt.beginPracticeAttempt({
            attemptId: id, sessionId: 'br10-bs', instrumentId: 'ukulele',
            drillMeta: { id: 'drill-ch-c', chord: 'C', chords: ['C'] },
            taskSpec: { taskId: 'drill-ch-c', expectedChord: 'C', candidateVocabulary: null, candidateCoverageComplete: true, pitchMetadataAvailable: true },
            requestedMode: 'independent', storage: memSt
          });
          const fin = rt.finishPracticeAttempt({ signalBundle: { pcm: synthC, sampleRate: 44100 }, storage: memSt }).attempt;
          const cl = Object.assign({}, fin, { assistanceUsed: Object.assign({}, fin.assistanceUsed), downgradeReasons: fin.downgradeReasons.slice() });
          fn(cl);
          return c.deriveTrustedAttemptQualification(cl, { expectedInstrumentId: 'ukulele' });
        };
        return {
          noReq: makeClone('b1', (a) => { delete a.requestedMode; }),
          noEff: makeClone('b2', (a) => { delete a.effectiveMode; }),
          noAid: makeClone('b3', (a) => { delete a.assistanceUsed; }),
          emptyAid: makeClone('b4', (a) => { a.assistanceUsed = {}; }),
          badAid: makeClone('b5', (a) => { a.assistanceUsed = { metronome: 'yes' }; }),
          prohibAid: makeClone('b6', (a) => { a.assistanceUsed.hints = true; }),
          noInt: makeClone('b7', (a) => { delete a.interrupted; }),
          noDg: makeClone('b8', (a) => { delete a.downgradeReasons; })
        };
      })()`);
      assert.strictEqual(res.noReq.qualifies, false);
      assert.strictEqual(res.noReq.reason, 'missing_requested_mode');
      assert.strictEqual(res.noEff.qualifies, false);
      assert.strictEqual(res.noEff.reason, 'missing_effective_mode');
      assert.strictEqual(res.noAid.qualifies, false);
      assert.strictEqual(res.noAid.reason, 'missing_assistance_provenance');
      assert.strictEqual(res.emptyAid.qualifies, false);
      assert.strictEqual(res.emptyAid.reason, 'missing_assistance_provenance');
      assert.strictEqual(res.badAid.qualifies, false);
      assert.strictEqual(res.badAid.reason, 'malformed_assistance_provenance');
      assert.strictEqual(res.prohibAid.qualifies, false);
      assert.strictEqual(res.prohibAid.reason, 'prohibited_assistance_or_mode_switch');
      assert.strictEqual(res.noInt.qualifies, false);
      assert.strictEqual(res.noInt.reason, 'missing_interruption_provenance');
      assert.strictEqual(res.noDg.qualifies, false);
      assert.strictEqual(res.noDg.reason, 'missing_downgrade_provenance');
    });

    await t.test('R10-BR-03 (R10-C): Direct browser console/API forgery, forged trackers, mutations & tampered localStorage rejected on reload', async () => {
      await chrome.navigateAndWaitReady(`${baseUrl}/index.html?r10=c1`);
      const res = await chrome.evalJson(`(() => {
        localStorage.clear();
        const c = window.QCoach.assessmentContracts;
        const eng = window.QCoach.assessmentEngine;
        const store = window.QCoach.assessmentStore;

        const rebindEngine = c.__bindEngineFinalizationOnce();
        const rebindStoreType = typeof c.__bindStoreHydrationOnce;
        const digestExportType = typeof c.computeCanonicalAttemptDigest;

        const fabricatedPlain = {
          schemaVersion: 1, attemptId: 'br10-c-fab', sessionId: 'br10-cs1', instrumentId: 'ukulele', taskId: 'drill-ch-c',
          rubricId: 'uke_chord_progression_v1', rubricVersion: 'v1', rubricPassScore: 72,
          competencyBundleId: 'uke_chord_progression_v1', dimensions: ['chord_accuracy', 'strum_rhythm'],
          requestedMode: 'independent', effectiveMode: 'independent', evidenceClass: 'audio_independent',
          score: 96, passed: true, confidence: 'high', assistanceUsed: { metronome: true, hints: false },
          interrupted: false, downgradeReasons: [], qualifiesAsIndependentDemo: true,
          verification_status: 'client_reported', recordedAt: '2026-12-29T10:00:00.000Z'
        };
        const qPlain = c.deriveTrustedAttemptQualification(fabricatedPlain, { expectedInstrumentId: 'ukulele' });

        const withFakeProv = Object.assign({}, fabricatedPlain, {
          attemptId: 'br10-c-fakeprov',
          finalizationProvenance: {
            pathway: 'assessment_engine_finalize',
            engineVersion: 'm3.2.1-1.2.1',
            canonicalDigest: 'forged_r11_digest_00000000',
            finalizedAt: '2026-12-29T10:00:00.000Z',
            verificationBoundary: 'client_local_only'
          }
        });
        const qFakeProv = c.deriveTrustedAttemptQualification(withFakeProv, { expectedInstrumentId: 'ukulele' });

        const forgedTracker = {
          attemptId: 'br10-c-ftrk', sessionId: 'br10-cs2', instrumentId: 'ukulele', taskId: 'drill-ch-c',
          competencyBundleId: 'uke_chord_progression_v1', dimensions: ['chord_accuracy', 'strum_rhythm'],
          taskRubric: c.resolveCanonicalTaskRubricBinding('ukulele', 'drill-ch-c').rubric,
          requestedMode: 'independent', startedAt: '2026-12-29T10:00:00.000Z',
          assistanceUsed: { metronome: true, hints: false }, interrupted: false, interruptionReasons: [], modeSwitchedMidAttempt: false
        };
        const fromForgedTracker = eng.finalizeAttemptEvidence(forgedTracker, { score: 95, passed: true, confidence: 'high', evidenceClass: 'audio_independent' }, {});

        const stFab = store.recordAttempt(fabricatedPlain, { instrumentId: 'ukulele' });

        // Inject tampered persisted record directly into localStorage for reload check
        const key = store.getAssessmentStorageKey({ instrumentId: 'ukulele' });
        const tampered = Object.assign({}, withFakeProv, { attemptId: 'br10-c-ls-tampered', score: 99, finalizationProvenance: { pathway: 'assessment_engine_finalize', canonicalDigest: 'qc10_deadbeef_00000000', verificationBoundary: 'client_local_only' } });
        localStorage.setItem(key, JSON.stringify({
          schemaVersion: 1, instrumentId: 'ukulele',
          attempts: [tampered, fabricatedPlain],
          masteryByBundle: { general: { competencyBundleId: 'general', instrumentId: 'ukulele', state: 'mastery_confirmed', qualifyingIndependentDemos: [{ attemptId: 'br10-c-ls-tampered', sessionId: 'br10-cs1' }] } }
        }));

        return {
          rebindEngine, rebindStoreType, digestExportType,
          qPlainQual: qPlain.qualifies, qPlainReason: qPlain.reason,
          qFakeProvQual: qFakeProv.qualifies,
          forgedTrackerQual: fromForgedTracker.qualifiesAsIndependentDemo, forgedTrackerReason: fromForgedTracker.nonQualifyingReason,
          stFabDemos: (stFab.masteryByBundle.uke_chord_progression_v1?.qualifyingIndependentDemos || []).length
        };
      })()`);
      assert.strictEqual(res.rebindEngine, null);
      assert.strictEqual(res.rebindStoreType, 'undefined');
      assert.strictEqual(res.digestExportType, 'undefined');
      assert.strictEqual(res.qPlainQual, false);
      assert.strictEqual(res.qPlainReason, 'missing_or_unverified_finalization_provenance');
      assert.strictEqual(res.qFakeProvQual, false);
      assert.strictEqual(res.forgedTrackerQual, false);
      assert.strictEqual(res.forgedTrackerReason, 'unverified_attempt_tracker');
      assert.strictEqual(res.stFabDemos, 0);

      // Reload page in real browser and verify tampered & legacy records stay non-qualifying
      await chrome.navigateAndWaitReady(`${baseUrl}/index.html?r10=c2`);
      const reloadRes = await chrome.evalJson(`(() => {
        const st = window.QCoach.assessmentStore.loadInstrumentAssessmentState({ instrumentId: 'ukulele' });
        return {
          attemptCount: st.attempts.length,
          anyQualifies: st.attempts.some((a) => a.qualifiesAsIndependentDemo === true),
          generalDemos: (st.masteryByBundle.general?.qualifyingIndependentDemos || []).length
        };
      })()`);
      assert.strictEqual(reloadRes.attemptCount, 2);
      assert.strictEqual(reloadRes.anyQualifies, false);
      assert.strictEqual(reloadRes.generalDemos, 0);
    });

    await t.test('R10-BR-04 (Positive Flow & Reload Persistence): Valid Ukulele & Guitar canonical flows qualify and survive real browser reload', async () => {
      await chrome.navigateAndWaitReady(`${baseUrl}/index.html?r10=d1`);
      const saveRes = await chrome.evalJson(`(() => {
        localStorage.clear();
        const eng = window.QCoach.assessmentEngine;
        const store = window.QCoach.assessmentStore;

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
        rt.beginPracticeAttempt({
          attemptId: 'br10-ok-uke', sessionId: 'br10-os1', instrumentId: 'ukulele',
          drillMeta: { id: 'drill-ch-c', chord: 'C', chords: ['C'] },
          taskSpec: { taskId: 'drill-ch-c', expectedChord: 'C', candidateVocabulary: null, candidateCoverageComplete: true, pitchMetadataAvailable: true },
          competencyBundleId: 'uke_chord_progression_v1', requestedMode: 'independent',
          nowIso: '2026-12-29T12:00:00.000Z'
        });
        const stU = rt.finishPracticeAttempt({ signalBundle: { pcm: synth([261.63, 329.63, 392.00, 523.25]), sampleRate: 44100 }, nowIso: '2026-12-29T12:00:00.000Z' }).state;

        rt.beginPracticeAttempt({
          attemptId: 'br10-ok-gtr', sessionId: 'br10-os2', instrumentId: 'guitar',
          drillMeta: { id: 'drill-ch-em', chord: 'Em', chords: ['Em'] },
          taskSpec: { taskId: 'drill-ch-em', expectedChord: 'Em', candidateVocabulary: null, candidateCoverageComplete: true, pitchMetadataAvailable: true },
          competencyBundleId: 'gtr_chord_voicing_v1', requestedMode: 'independent',
          nowIso: '2026-12-29T12:05:00.000Z'
        });
        const stG = rt.finishPracticeAttempt({ signalBundle: { pcm: synth([164.81, 196.00, 246.94, 329.63]), sampleRate: 44100 }, nowIso: '2026-12-29T12:05:00.000Z' }).state;
        return {
          ukeQual: stU.attempts.find((a) => a.attemptId === 'br10-ok-uke').qualifiesAsIndependentDemo,
          ukeStatus: stU.attempts.find((a) => a.attemptId === 'br10-ok-uke').verification_status,
          ukeBoundary: stU.attempts.find((a) => a.attemptId === 'br10-ok-uke').finalizationProvenance.verificationBoundary,
          ukeDemos: stU.masteryByBundle.uke_chord_progression_v1.qualifyingIndependentDemos.length,
          gtrQual: stG.attempts.find((a) => a.attemptId === 'br10-ok-gtr').qualifiesAsIndependentDemo,
          gtrStatus: stG.attempts.find((a) => a.attemptId === 'br10-ok-gtr').verification_status,
          gtrDemos: stG.masteryByBundle.gtr_chord_voicing_v1.qualifyingIndependentDemos.length
        };
      })()`);
      assert.strictEqual(saveRes.ukeQual, true);
      assert.strictEqual(saveRes.ukeStatus, 'client_reported');
      assert.strictEqual(saveRes.ukeBoundary, 'client_local_only');
      assert.strictEqual(saveRes.ukeDemos, 1);
      assert.strictEqual(saveRes.gtrQual, true);
      assert.strictEqual(saveRes.gtrStatus, 'client_reported');
      assert.strictEqual(saveRes.gtrDemos, 1);

      // W1.2 R11-B: Real browser reload — persisted localStorage records are preserved for display
      // (originTrustClass = 'unverified_persisted_client_record') and MUST NOT self-authenticate as qualifying mastery
      await chrome.navigateAndWaitReady(`${baseUrl}/index.html?r10=d2`);
      const afterReload = await chrome.evalJson(`(() => {
        const store = window.QCoach.assessmentStore;
        const stU = store.loadInstrumentAssessmentState({ instrumentId: 'ukulele' });
        const stG = store.loadInstrumentAssessmentState({ instrumentId: 'guitar' });
        const uRec = stU.attempts.find((a) => a.attemptId === 'br10-ok-uke');
        const gRec = stG.attempts.find((a) => a.attemptId === 'br10-ok-gtr');
        return {
          ukePreserved: Boolean(uRec),
          ukeTrustClass: uRec?.originTrustClass || null,
          ukeQual: uRec?.qualifiesAsIndependentDemo,
          ukeDemos: stU.masteryByBundle.uke_chord_progression_v1?.qualifyingIndependentDemos?.length || 0,
          gtrPreserved: Boolean(gRec),
          gtrTrustClass: gRec?.originTrustClass || null,
          gtrQual: gRec?.qualifiesAsIndependentDemo,
          gtrDemos: stG.masteryByBundle.gtr_chord_voicing_v1?.qualifyingIndependentDemos?.length || 0,
          ukeHasGtr: stU.attempts.some((a) => a.instrumentId === 'guitar')
        };
      })()`);
      assert.strictEqual(afterReload.ukePreserved, true);
      assert.strictEqual(afterReload.ukeTrustClass, 'unverified_persisted_client_record');
      assert.strictEqual(afterReload.ukeQual, false);
      assert.strictEqual(afterReload.ukeDemos, 0);
      assert.strictEqual(afterReload.gtrPreserved, true);
      assert.strictEqual(afterReload.gtrTrustClass, 'unverified_persisted_client_record');
      assert.strictEqual(afterReload.gtrQual, false);
      assert.strictEqual(afterReload.gtrDemos, 0);
      assert.strictEqual(afterReload.ukeHasGtr, false);
    });
  } finally {
    await chrome.close();
    await new Promise((resolve) => server.close(resolve));
  }
});
