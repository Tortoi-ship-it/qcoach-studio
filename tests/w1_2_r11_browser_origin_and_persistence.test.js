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

test('W1.2 R11 Real Browser Origin & Persistence Trust Boundary: R11-A audio-result origin binding, R11-B non-self-authenticating reload, and positive Ukulele/Guitar PCM flows', async (t) => {
  const server = createR10TestServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.2', resolve));
  const baseUrl = `http://127.0.0.2:${server.address().port}`;
  const chrome = await launchChromiumPage();

  try {
    await t.test('R11-BR-01 (R11-A): Public createAttemptTracker + fabricated/unbound/reused/replayed/mutated/cancelled audio results rejected in real browser', async () => {
      await chrome.navigateAndWaitReady(`${baseUrl}/index.html?r11=a`);
      const res = await chrome.evalJson(`(() => {
        localStorage.clear();
        const c = window.QCoach.assessmentContracts;
        const audio = window.QCoach.assessmentAudio;
        const eng = window.QCoach.assessmentEngine;
        const store = window.QCoach.assessmentStore;
        const rt = window.QCoach.assessmentRuntime;

        const rebindAudio = audio.__bindAudioResultVerifierOnce();
        const rebindRuntime = eng.__bindRuntimeExecutionAuthorityOnce();
        const rebindEngine = c.__bindEngineFinalizationOnce();

        // 1. Public createAttemptTracker + fabricated audioResult -> REJECTED
        const tPub = eng.createAttemptTracker({
          attemptId: 'br11-a-pubfab', sessionId: 'br11-as1', instrumentId: 'ukulele', taskId: 'drill-ch-c', requestedMode: 'independent'
        });
        const fabObj = { score: 95, passed: true, confidence: 'high', evidenceClass: 'audio_independent' };
        const finFab = eng.finalizeAttemptEvidence(tPub, fabObj, { nowIso: '2026-12-29T10:00:00.000Z' });
        const stFab = store.recordAttempt(finFab, { instrumentId: 'ukulele' });

        // 2. Direct assessInstrumentAttempt() result unbound to runtime execution -> REJECTED
        const sr = 44100, n = Math.floor(sr * 0.55), cPcm = new Float32Array(n), freqs = [261.63, 329.63, 392.00, 523.25];
        for (let i = 0; i < n; i++) {
          const tt = i / sr, env = i < 400 ? i / 400 : (i > n - 400 ? (n - i) / 400 : 1);
          let v = 0; for (let f = 0; f < freqs.length; f++) v += Math.sin(2 * Math.PI * freqs[f] * tt) + 0.35 * Math.sin(4 * Math.PI * freqs[f] * tt);
          cPcm[i] = (v / freqs.length) * 0.22 * env;
        }
        const unboundRes = audio.assessInstrumentAttempt('ukulele', { taskId: 'drill-ch-c', expectedChord: 'C' }, { pcm: cPcm, sampleRate: sr }, { isIndependent: true });
        const tUnb = eng.createAttemptTracker({ attemptId: 'br11-a-unb', sessionId: 'br11-as2', instrumentId: 'ukulele', taskId: 'drill-ch-c', requestedMode: 'independent' });
        const finUnb = eng.finalizeAttemptEvidence(tUnb, unboundRes, { nowIso: '2026-12-29T10:01:00.000Z' });

        // 3. Cross-task & cross-instrument reuse -> REJECTED
        const tXTask = eng.createAttemptTracker({ attemptId: 'br11-a-xt', sessionId: 'br11-as3', instrumentId: 'ukulele', taskId: 'drill-tr-c-g', requestedMode: 'independent' });
        const finXTask = eng.finalizeAttemptEvidence(tXTask, unboundRes, {});
        const tXInst = eng.createAttemptTracker({ attemptId: 'br11-a-xi', sessionId: 'br11-as4', instrumentId: 'guitar', taskId: 'drill-ch-em', requestedMode: 'independent' });
        const finXInst = eng.finalizeAttemptEvidence(tXInst, unboundRes, {});

        // 4. Genuine runtime execution followed by replay on closed tracker, score mutation, and session clone -> REJECTED
        rt.beginPracticeAttempt({
          attemptId: 'br11-a-real', sessionId: 'br11-as5', instrumentId: 'ukulele',
          drillMeta: { id: 'drill-ch-c', chord: 'C', chords: ['C'] },
          taskSpec: { taskId: 'drill-ch-c', expectedChord: 'C', candidateVocabulary: null, candidateCoverageComplete: true, pitchMetadataAvailable: true },
          requestedMode: 'independent', nowIso: '2026-12-29T10:02:00.000Z'
        });
        const realTrackerRef = rt.getActiveAttempt().tracker;
        const realFin = rt.finishPracticeAttempt({ signalBundle: { pcm: cPcm, sampleRate: sr }, nowIso: '2026-12-29T10:02:00.000Z' });
        const replayFin = eng.finalizeAttemptEvidence(realTrackerRef, fabObj, {});
        const mutatedQ = c.deriveTrustedAttemptQualification(Object.assign({}, realFin.attempt, { score: 99 }), { expectedInstrumentId: 'ukulele' });
        const sessionCloneQ = c.deriveTrustedAttemptQualification(Object.assign({}, realFin.attempt, { sessionId: 'br11-forged-sess' }), { expectedInstrumentId: 'ukulele' });

        // 5. Cancelled/interrupted execution -> REJECTED
        rt.beginPracticeAttempt({
          attemptId: 'br11-a-cancel', sessionId: 'br11-as6', instrumentId: 'ukulele',
          drillMeta: { id: 'drill-ch-c', chord: 'C', chords: ['C'] },
          taskSpec: { taskId: 'drill-ch-c', expectedChord: 'C', candidateVocabulary: null, candidateCoverageComplete: true, pitchMetadataAvailable: true },
          requestedMode: 'independent', nowIso: '2026-12-29T10:03:00.000Z'
        });
        const cancelTracker = rt.getActiveAttempt().tracker;
        rt.interruptActiveAttempt('user_cancelled');
        const finCancelled = eng.finalizeAttemptEvidence(cancelTracker, unboundRes, {});

        return {
          rebindAudio, rebindRuntime, rebindEngine,
          finFabQual: finFab.qualifiesAsIndependentDemo, finFabReason: finFab.nonQualifyingReason,
          stFabDemos: (stFab.masteryByBundle.uke_chord_progression_v1?.qualifyingIndependentDemos || []).length,
          finUnbQual: finUnb.qualifiesAsIndependentDemo, finUnbReason: finUnb.nonQualifyingReason,
          finXTaskQual: finXTask.qualifiesAsIndependentDemo,
          finXInstQual: finXInst.qualifiesAsIndependentDemo,
          realQual: realFin.attempt.qualifiesAsIndependentDemo,
          replayQual: replayFin.qualifiesAsIndependentDemo,
          mutatedQual: mutatedQ.qualifies,
          sessionCloneQual: sessionCloneQ.qualifies,
          cancelQual: finCancelled.qualifiesAsIndependentDemo
        };
      })()`);
      assert.strictEqual(res.rebindAudio, null);
      assert.strictEqual(res.rebindRuntime, null);
      assert.strictEqual(res.rebindEngine, null);
      assert.strictEqual(res.finFabQual, false);
      assert.strictEqual(res.finFabReason, 'unverified_audio_result_origin');
      assert.strictEqual(res.stFabDemos, 0);
      assert.strictEqual(res.finUnbQual, false);
      assert.strictEqual(res.finUnbReason, 'unverified_audio_result_origin');
      assert.strictEqual(res.finXTaskQual, false);
      assert.strictEqual(res.finXInstQual, false);
      assert.strictEqual(res.realQual, true);
      assert.strictEqual(res.replayQual, false);
      assert.strictEqual(res.mutatedQual, false);
      assert.strictEqual(res.sessionCloneQual, false);
      assert.strictEqual(res.cancelQual, false);
    });

    await t.test('R11-BR-02 (R11-B): Removed public digest/hydration exports; persisted localStorage records do NOT self-authenticate across real browser reload', async () => {
      await chrome.navigateAndWaitReady(`${baseUrl}/index.html?r11=b1`);
      const before = await chrome.evalJson(`(() => {
        localStorage.clear();
        const c = window.QCoach.assessmentContracts;
        const store = window.QCoach.assessmentStore;
        const rt = window.QCoach.assessmentRuntime;

        const sr = 44100, n = Math.floor(sr * 0.55), cPcm = new Float32Array(n), freqs = [261.63, 329.63, 392.00, 523.25];
        for (let i = 0; i < n; i++) {
          const tt = i / sr, env = i < 400 ? i / 400 : (i > n - 400 ? (n - i) / 400 : 1);
          let v = 0; for (let f = 0; f < freqs.length; f++) v += Math.sin(2 * Math.PI * freqs[f] * tt) + 0.35 * Math.sin(4 * Math.PI * freqs[f] * tt);
          cPcm[i] = (v / freqs.length) * 0.22 * env;
        }
        rt.beginPracticeAttempt({
          attemptId: 'br11-b-live', sessionId: 'br11-bs1', instrumentId: 'ukulele',
          drillMeta: { id: 'drill-ch-c', chord: 'C', chords: ['C'] },
          taskSpec: { taskId: 'drill-ch-c', expectedChord: 'C', candidateVocabulary: null, candidateCoverageComplete: true, pitchMetadataAvailable: true },
          requestedMode: 'independent', nowIso: '2026-12-29T11:00:00.000Z'
        });
        const liveRes = rt.finishPracticeAttempt({ signalBundle: { pcm: cPcm, sampleRate: sr }, nowIso: '2026-12-29T11:00:00.000Z' });

        // Inject forged localStorage attempt with copied finalizationProvenance alongside the genuine saved record
        const key = store.getAssessmentStorageKey({ instrumentId: 'ukulele' });
        const saved = JSON.parse(localStorage.getItem(key));
        saved.attempts.push({
          schemaVersion: 1, attemptId: 'br11-b-forged', sessionId: 'br11-bs2', instrumentId: 'ukulele', taskId: 'drill-ch-c',
          rubricId: 'uke_chord_progression_v1', rubricVersion: 'v1', rubricPassScore: 72,
          competencyBundleId: 'uke_chord_progression_v1', dimensions: ['chord_accuracy', 'strum_rhythm'],
          requestedMode: 'independent', effectiveMode: 'independent', evidenceClass: 'audio_independent',
          score: 99, passed: true, confidence: 'high', assistanceUsed: { metronome: true, hints: false },
          interrupted: false, downgradeReasons: [], qualifiesAsIndependentDemo: true,
          verification_status: 'client_reported', recordedAt: '2026-12-29T11:05:00.000Z',
          finalizationProvenance: Object.assign({}, liveRes.attempt.finalizationProvenance)
        });
        localStorage.setItem(key, JSON.stringify(saved));

        return {
          digestType: typeof c.computeCanonicalAttemptDigest,
          hydrateBindType: typeof c.__bindStoreHydrationOnce,
          liveQual: liveRes.attempt.qualifiesAsIndependentDemo,
          liveStatus: liveRes.attempt.verification_status,
          liveDemos: liveRes.state.masteryByBundle.uke_chord_progression_v1.qualifyingIndependentDemos.length
        };
      })()`);
      assert.strictEqual(before.digestType, 'undefined');
      assert.strictEqual(before.hydrateBindType, 'undefined');
      assert.strictEqual(before.liveQual, true);
      assert.strictEqual(before.liveStatus, 'client_reported');
      assert.strictEqual(before.liveDemos, 1);

      // Fresh real browser reload
      await chrome.navigateAndWaitReady(`${baseUrl}/index.html?r11=b2`);
      const after = await chrome.evalJson(`(() => {
        const st = window.QCoach.assessmentStore.loadInstrumentAssessmentState({ instrumentId: 'ukulele' });
        return {
          attemptCount: st.attempts.length,
          trustClasses: st.attempts.map((a) => a.originTrustClass),
          anyQualifies: st.attempts.some((a) => a.qualifiesAsIndependentDemo === true),
          demos: (st.masteryByBundle.uke_chord_progression_v1?.qualifyingIndependentDemos || []).length
        };
      })()`);
      assert.strictEqual(after.attemptCount, 2);
      assert.deepStrictEqual(after.trustClasses, ['unverified_persisted_client_record', 'unverified_persisted_client_record']);
      assert.strictEqual(after.anyQualifies, false);
      assert.strictEqual(after.demos, 0);
    });

    await t.test('R11-BR-03 (Positive Flows): Real Ukulele single-bundle & multi-window PCM and Guitar Em PCM flows qualify while guided/silence stay non-qualifying', async () => {
      await chrome.navigateAndWaitReady(`${baseUrl}/index.html?r11=c`);
      const res = await chrome.evalJson(`(() => {
        localStorage.clear();
        const rt = window.QCoach.assessmentRuntime;
        const synth = (freqs) => {
          const sr = 44100, n = Math.floor(sr * 0.55), pcm = new Float32Array(n);
          for (let i = 0; i < n; i++) {
            const tt = i / sr, env = i < 400 ? i / 400 : (i > n - 400 ? (n - i) / 400 : 1);
            let v = 0; for (let f = 0; f < freqs.length; f++) v += Math.sin(2 * Math.PI * freqs[f] * tt) + 0.35 * Math.sin(4 * Math.PI * freqs[f] * tt);
            pcm[i] = (v / freqs.length) * 0.22 * env;
          }
          return pcm;
        };
        const cPcm = synth([261.63, 329.63, 392.00, 523.25]);
        const emPcm = synth([164.81, 196.00, 246.94, 329.63]);

        // Ukulele Demo 1 (single-bundle PCM)
        rt.beginPracticeAttempt({
          attemptId: 'br11-pos-u1', sessionId: 'br11-ps1', instrumentId: 'ukulele',
          drillMeta: { id: 'drill-ch-c', chord: 'C', chords: ['C'] },
          taskSpec: { taskId: 'drill-ch-c', expectedChord: 'C', candidateVocabulary: null, candidateCoverageComplete: true, pitchMetadataAvailable: true },
          requestedMode: 'independent', nowIso: '2026-12-29T12:00:00.000Z'
        });
        const u1 = rt.finishPracticeAttempt({ signalBundle: { pcm: cPcm, sampleRate: 44100 }, nowIso: '2026-12-29T12:00:00.000Z' });

        // Ukulele Demo 2 (multi-window feedLivePcmFrame)
        rt.beginPracticeAttempt({
          attemptId: 'br11-pos-u2', sessionId: 'br11-ps2', instrumentId: 'ukulele',
          drillMeta: { id: 'drill-tr-c-g', chord: 'C', chords: ['C'] },
          taskSpec: { taskId: 'drill-tr-c-g', expectedChord: 'C', candidateVocabulary: null, candidateCoverageComplete: true, pitchMetadataAvailable: true },
          requestedMode: 'independent', nowIso: '2026-12-29T12:05:00.000Z'
        });
        rt.feedLivePcmFrame(cPcm, 44100, 250, { frameTimeMs: 250 });
        rt.feedLivePcmFrame(cPcm, 44100, 950, { frameTimeMs: 950 });
        const u2 = rt.finishPracticeAttempt({ nowIso: '2026-12-29T12:05:00.000Z' });

        // Guitar Demo 1 (Em PCM)
        rt.beginPracticeAttempt({
          attemptId: 'br11-pos-g1', sessionId: 'br11-ps3', instrumentId: 'guitar',
          drillMeta: { id: 'drill-ch-em', chord: 'Em', chords: ['Em'] },
          taskSpec: { taskId: 'drill-ch-em', expectedChord: 'Em', candidateVocabulary: null, candidateCoverageComplete: true, pitchMetadataAvailable: true },
          requestedMode: 'independent', nowIso: '2026-12-29T12:10:00.000Z'
        });
        const g1 = rt.finishPracticeAttempt({ signalBundle: { pcm: emPcm, sampleRate: 44100 }, nowIso: '2026-12-29T12:10:00.000Z' });

        // Guided & silence remain non-qualifying
        rt.beginPracticeAttempt({
          attemptId: 'br11-pos-guided', sessionId: 'br11-ps4', instrumentId: 'ukulele',
          drillMeta: { id: 'drill-ch-c', chord: 'C', chords: ['C'] },
          taskSpec: { taskId: 'drill-ch-c', expectedChord: 'C', candidateVocabulary: null, candidateCoverageComplete: true, pitchMetadataAvailable: true },
          requestedMode: 'guided', nowIso: '2026-12-29T12:15:00.000Z'
        });
        const guided = rt.finishPracticeAttempt({ signalBundle: { pcm: cPcm, sampleRate: 44100 }, nowIso: '2026-12-29T12:15:00.000Z' });

        rt.beginPracticeAttempt({
          attemptId: 'br11-pos-silence', sessionId: 'br11-ps5', instrumentId: 'ukulele',
          drillMeta: { id: 'drill-ch-c', chord: 'C', chords: ['C'] },
          taskSpec: { taskId: 'drill-ch-c', expectedChord: 'C', candidateVocabulary: null, candidateCoverageComplete: true, pitchMetadataAvailable: true },
          requestedMode: 'independent', nowIso: '2026-12-29T12:20:00.000Z'
        });
        const silence = rt.finishPracticeAttempt({ signalBundle: { pcm: new Float32Array(22050), sampleRate: 44100 }, nowIso: '2026-12-29T12:20:00.000Z' });

        return {
          u1Qual: u1.attempt.qualifiesAsIndependentDemo,
          u1Status: u1.attempt.verification_status,
          u2Qual: u2.attempt.qualifiesAsIndependentDemo,
          uDemos: u2.state.masteryByBundle.uke_chord_progression_v1.qualifyingIndependentDemos.length,
          g1Qual: g1.attempt.qualifiesAsIndependentDemo,
          gDemos: g1.state.masteryByBundle.gtr_chord_voicing_v1.qualifyingIndependentDemos.length,
          guidedQual: guided.attempt.qualifiesAsIndependentDemo,
          silenceQual: silence.attempt.qualifiesAsIndependentDemo
        };
      })()`);
      assert.strictEqual(res.u1Qual, true);
      assert.strictEqual(res.u1Status, 'client_reported');
      assert.strictEqual(res.u2Qual, true);
      assert.strictEqual(res.uDemos, 2);
      assert.strictEqual(res.g1Qual, true);
      assert.strictEqual(res.gDemos, 1);
      assert.strictEqual(res.guidedQual, false);
      assert.strictEqual(res.silenceQual, false);
    });
  } finally {
    await chrome.close();
    await new Promise((resolve) => server.close(resolve));
  }
});
