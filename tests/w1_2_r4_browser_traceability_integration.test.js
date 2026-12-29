/**
 * QCoach Studio — W1.2 R4 Real Browser Competency Traceability Integration Suite
 *
 * Executes the REAL index.html application in headless Chromium via Chrome DevTools
 * Protocol (CDP) over a local HTTP server (zero external npm dependencies, zero mocked
 * manifest loading or registration).
 *
 * Verifies both root hosting (/) and subpath hosting (/qcoach-studio/), all Section 5.1
 * positive paths, all Section 5.2 negative paths, and all Section 5.3 assertions.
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
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.webmanifest': 'application/manifest+json; charset=utf-8'
};

const ukeTraceRaw = fs.readFileSync(path.join(ROOT, 'packs/traceability/ukulele_competency_traceability.json'), 'utf8');
const gtrTraceRaw = fs.readFileSync(path.join(ROOT, 'packs/traceability/guitar_competency_traceability.json'), 'utf8');

function createStaticAndFaultServer() {
  const requestLog = [];
  let delayedCallbacks = [];

  const server = http.createServer((req, res) => {
    const rawUrl = (req.url || '/').split('?')[0];
    requestLog.push(rawUrl);

    const mounts = [
      '/qcoach-studio',
      '/fault-404',
      '/fault-malformed-json',
      '/fault-bad-schema',
      '/fault-wrong-instrument',
      '/fault-duplicate-item',
      '/fault-duplicate-link',
      '/fault-unknown-comp',
      '/fault-delayed'
    ];
    let mount = '';
    let rel = rawUrl;
    for (const m of mounts) {
      if (rawUrl === m || rawUrl.startsWith(m + '/')) {
        mount = m;
        rel = rawUrl.slice(m.length) || '/';
        break;
      }
    }

    // Fault-injection ONLY on traceability JSON responses (real index.html & real scripts untouched!)
    if (mount.startsWith('/fault-') && rel.startsWith('/packs/traceability/') && rel.endsWith('.json')) {
      const isUke = rel.includes('ukulele');
      const baseDoc = JSON.parse(isUke ? ukeTraceRaw : gtrTraceRaw);

      if (mount === '/fault-404') {
        res.writeHead(404, { 'Content-Type': 'application/json', 'Connection': 'close' });
        res.end(JSON.stringify({ error: 'not_found' }));
        return;
      }
      if (mount === '/fault-malformed-json') {
        res.writeHead(200, { 'Content-Type': 'application/json', 'Connection': 'close' });
        res.end('{ "schemaVersion": "1.0.0", BROKEN_JSON ');
        return;
      }
      if (mount === '/fault-bad-schema') {
        baseDoc.schemaVersion = '9.9.9';
        res.writeHead(200, { 'Content-Type': 'application/json', 'Connection': 'close' });
        res.end(JSON.stringify(baseDoc));
        return;
      }
      if (mount === '/fault-wrong-instrument') {
        baseDoc.instrument = isUke ? 'guitar' : 'ukulele';
        res.writeHead(200, { 'Content-Type': 'application/json', 'Connection': 'close' });
        res.end(JSON.stringify(baseDoc));
        return;
      }
      if (mount === '/fault-duplicate-item') {
        baseDoc.items.push(JSON.parse(JSON.stringify(baseDoc.items[0])));
        res.writeHead(200, { 'Content-Type': 'application/json', 'Connection': 'close' });
        res.end(JSON.stringify(baseDoc));
        return;
      }
      if (mount === '/fault-duplicate-link') {
        const mapped = baseDoc.items.find((it) => it.mappingStatus === 'MAPPED' && it.competencyLinks.length > 0);
        mapped.competencyLinks.push(JSON.parse(JSON.stringify(mapped.competencyLinks[0])));
        res.writeHead(200, { 'Content-Type': 'application/json', 'Connection': 'close' });
        res.end(JSON.stringify(baseDoc));
        return;
      }
      if (mount === '/fault-unknown-comp') {
        const mapped = baseDoc.items.find((it) => it.mappingStatus === 'MAPPED' && it.competencyLinks.length > 0);
        mapped.competencyLinks[0].competencyId = 'FAKE-999';
        res.writeHead(200, { 'Content-Type': 'application/json', 'Connection': 'close' });
        res.end(JSON.stringify(baseDoc));
        return;
      }
      if (mount === '/fault-delayed') {
        delayedCallbacks.push(() => {
          if (!res.writableEnded) {
            res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Connection': 'close' });
            res.end(isUke ? ukeTraceRaw : gtrTraceRaw);
          }
        });
        return;
      }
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

  return {
    server,
    requestLog,
    releaseDelayed() {
      const fns = delayedCallbacks.slice();
      delayedCallbacks = [];
      for (const fn of fns) fn();
    }
  };
}

/**
 * Minimal pure-Node RFC 6455 WebSocket client for Chrome DevTools Protocol (CDP),
 * supporting fragmented frames cleanly.
 */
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
        const req = [
          `GET ${u.pathname}${u.search} HTTP/1.1`,
          `Host: ${u.host}`,
          'Upgrade: websocket',
          'Connection: Upgrade',
          `Sec-WebSocket-Key: ${key}`,
          'Sec-WebSocket-Version: 13',
          '\r\n'
        ].join('\r\n');
        socket.write(req);
      });

      socket.on('data', (chunk) => {
        if (!upgraded) {
          headerBuf = Buffer.concat([headerBuf, chunk]);
          const idx = headerBuf.indexOf('\r\n\r\n');
          if (idx === -1) return;
          const head = headerBuf.slice(0, idx).toString('utf8');
          if (!head.startsWith('HTTP/1.1 101')) {
            reject(new Error('WebSocket upgrade failed: ' + head));
            return;
          }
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
      const data = Buffer.from(JSON.stringify({ id, method, params: params || {} }), 'utf8');
      this._sendFrame(0x01, data);
    });
  }

  close() {
    try { this.socket.destroy(); } catch (_) {}
  }
}

function httpGetJson(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let raw = '';
      res.on('data', (c) => (raw += c));
      res.on('end', () => {
        try { resolve(JSON.parse(raw)); } catch (e) { reject(e); }
      });
    }).on('error', reject);
  });
}

async function launchChromium() {
  assert.ok(CHROMIUM_BIN, 'Real headless Chromium binary must be installed to execute browser integration tests');
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qcoach_r4_chrome_'));
  const port = 9400 + Math.floor(Math.random() * 400);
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
    try {
      versionInfo = await httpGetJson(`http://127.0.0.1:${port}/json/version`);
      break;
    } catch (_) {}
  }
  assert.ok(versionInfo, 'Headless Chromium CDP endpoint must start');

  const targets = await httpGetJson(`http://127.0.0.1:${port}/json/list`);
  const pageTarget = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
  assert.ok(pageTarget, 'Chromium must expose a page target');

  const cdp = new MinimalCdpClient(pageTarget.webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Fetch.enable', {
    patterns: [
      { urlPattern: 'https://*' },
      { urlPattern: 'http://cdn.*' }
    ]
  });
  cdp.on('Fetch.requestPaused', (ev) => {
    cdp.send('Fetch.failRequest', { requestId: ev.requestId, errorReason: 'Aborted' }).catch(() => {});
  });

  async function evalJson(expression) {
    const res = await cdp.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true
    });
    if (res.exceptionDetails) {
      throw new Error('Browser eval exception: ' + JSON.stringify(res.exceptionDetails));
    }
    return res.result ? res.result.value : undefined;
  }

  async function navigateAndWaitReady(url, waitForTraceability = true) {
    const navRes = await cdp.send('Page.navigate', { url });
    if (navRes && navRes.errorText) throw new Error('Page.navigate errorText: ' + navRes.errorText);
    let lastCheck = null; let lastErr = null;
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 80));
      try {
        const check = await evalJson(`(() => {
          const href = String(location.href || '');
          const ready = document.readyState === 'complete' || document.readyState === 'interactive';
          const hasRt = Boolean(window.QCoach && window.QCoach.assessmentRuntime && window.QCoach.bootstrap);
          const st = hasRt ? window.QCoach.assessmentRuntime.getCompetencyTraceabilityStatus() : null;
          const traceSettled = Boolean(st && st.ukulele.status !== 'unloaded' && st.ukulele.status !== 'loading' && st.guitar.status !== 'unloaded' && st.guitar.status !== 'loading');
          return { href, ready, hasRt, traceSettled, st };
        })()`);
        lastCheck = check;
        if (check && check.href === url && check.ready && check.hasRt && (!waitForTraceability || check.traceSettled)) {
          return check;
        }
      } catch (e) {
        lastErr = e && e.message;
      }
    }
    throw new Error(`Timed out waiting for page ready at ${url}; lastCheck=${JSON.stringify(lastCheck)}; lastErr=${lastErr}`);
  }

  async function close() {
    cdp.close();
    proc.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 150));
    try { proc.kill('SIGKILL'); } catch (_) {}
    try { fs.rmSync(userDir, { recursive: true, force: true }); } catch (_) {}
  }

  return { cdp, versionInfo, navigateAndWaitReady, evalJson, close };
}

test('R4-BROWSER-E2E: Real Chromium browser loads index.html and authoritative W1.1 traceability JSONs across positive, negative, override, readiness, and subpath scenarios', { timeout: 45000 }, async () => {
  const { server, requestLog, releaseDelayed } = createStaticAndFaultServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.2', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.2:${port}`;
  let browser = null;
  try {
    browser = await launchChromium();
    // =========================================================================
    // 5.1 POSITIVE PATH 1: Root hosting (/index.html), zero Node globals,
    // real HTTP fetch & automatic registration during boot before assessment
    // =========================================================================
    const rootBoot = await browser.navigateAndWaitReady(`${baseUrl}/index.html`, true);
    assert.strictEqual(rootBoot.st.ukulele.status, 'ready');
    assert.strictEqual(rootBoot.st.ukulele.itemCount, 60);
    assert.strictEqual(rootBoot.st.ukulele.schemaVersion, '1.0.0');
    assert.strictEqual(rootBoot.st.guitar.status, 'ready');
    assert.strictEqual(rootBoot.st.guitar.itemCount, 62);
    assert.strictEqual(rootBoot.st.guitar.schemaVersion, '1.0.0');
    assert.ok(requestLog.includes('/packs/traceability/ukulele_competency_traceability.json'), 'Real browser must HTTP-fetch authoritative Ukulele JSON');
    assert.ok(requestLog.includes('/packs/traceability/guitar_competency_traceability.json'), 'Real browser must HTTP-fetch authoritative Guitar JSON');

    const envCheck = await browser.evalJson(`({
      hasRequire: typeof require !== 'undefined',
      hasDirname: typeof __dirname !== 'undefined',
      hasProcess: typeof process !== 'undefined',
      hasBootPromise: Boolean(window.QCoach.bootstrap.getTraceabilityReadyPromise())
    })`);
    assert.strictEqual(envCheck.hasRequire, false, 'No Node require global in Chromium');
    assert.strictEqual(envCheck.hasDirname, false, 'No Node __dirname global in Chromium');
    assert.strictEqual(envCheck.hasProcess, false, 'No Node process global in Chromium');
    assert.strictEqual(envCheck.hasBootPromise, true, 'Bootstrap must expose traceability readiness promise');

    // =========================================================================
    // 5.1 POSITIVE PATH 2 & 3: Ukulele & Guitar real audio finalisation with
    // multi-link independent modality evaluation (NO caller-supplied links!)
    // =========================================================================
    const audioE2E = await browser.evalJson(`(() => {
      const rt = window.QCoach.assessmentRuntime;
      rt.beginPracticeAttempt({
        instrumentId: 'ukulele',
        drillMeta: { id: 'drill-ch-c', title: 'C Major Chord', targetChords: ['C'], bpm: 75 },
        controls: {}
      });
      const ukeFin = rt.finishPracticeAttempt({ legacyScorePct: 92, selfCheckPassed: true });

      rt.beginPracticeAttempt({
        instrumentId: 'guitar',
        drillMeta: { id: 'drill-wu-spider', title: 'Spider Chromatic Warm-Up', bpm: 72 },
        controls: {}
      });
      const gtrFin = rt.finishPracticeAttempt({ legacyScorePct: 90, selfCheckPassed: true });

      return {
        ukeEval: ukeFin.attempt.competencyEvidenceEvaluation,
        gtrEval: gtrFin.attempt.competencyEvidenceEvaluation
      };
    })()`);

    const ukeEv = audioE2E.ukeEval;
    assert.strictEqual(ukeEv.competencyAssessmentOk, true);
    assert.strictEqual(ukeEv.anyCompetencyDemonstrated, false);
    assert.strictEqual(ukeEv.anyCompetencyPromoted, false);
    const uku03 = ukeEv.competencyEvidence.find((e) => e.competencyId === 'UKU-03');
    const ukeHar01 = ukeEv.competencyEvidence.find((e) => e.competencyId === 'HAR-01');
    assert.ok(uku03 && uku03.evidenceSufficient === true && uku03.permittedCompetencyOutcome === 'candidate_practice_evidence_only_not_gate');
    assert.ok(ukeHar01 && ukeHar01.evidenceSufficient === false && ukeHar01.permittedCompetencyOutcome === 'insufficient_modality_not_demonstrated');

    const gtrEv = audioE2E.gtrEval;
    assert.strictEqual(gtrEv.competencyAssessmentOk, true);
    assert.strictEqual(gtrEv.anyCompetencyDemonstrated, false);
    assert.strictEqual(gtrEv.anyCompetencyPromoted, false);
    assert.ok(gtrEv.competencyEvidence.length >= 2, 'Guitar drill-ch-c must resolve multiple approved competency links');
    assert.ok(gtrEv.competencyEvidence.some((e) => e.evidenceSufficient === true && e.permittedCompetencyOutcome === 'candidate_practice_evidence_only_not_gate'));
    assert.ok(gtrEv.competencyEvidence.some((e) => e.evidenceSufficient === false && e.permittedCompetencyOutcome === 'insufficient_modality_not_demonstrated'));

    // =========================================================================
    // 5.1 POSITIVE PATH 4: Sight-reading real learner completion route
    // =========================================================================
    const srE2E = await browser.evalJson(`(() => {
      const rt = window.QCoach.assessmentRuntime;
      const ukeTreble = rt.completeSightReadingActivity({
        instrumentId: 'ukulele',
        drill: { id: 'drill-sr-treble', sightReadingMode: 'staff' },
        total: 10, answered: 10, correct: 9, passThreshold: 80,
        attemptId: 'browser_sr_uke_treble'
      });
      const gtrRhythm = rt.completeSightReadingActivity({
        instrumentId: 'guitar',
        drill: { id: 'drill-sr-rhythm-keys', sightReadingMode: 'symbols' },
        total: 10, answered: 10, correct: 9, passThreshold: 80,
        attemptId: 'browser_sr_gtr_rhythm'
      });
      return {
        ukePersisted: ukeTreble.persisted,
        ukeOk: ukeTreble.competencyAssessmentOk,
        ukeEval: ukeTreble.evidence.competencyEvidenceEvaluation,
        gtrPersisted: gtrRhythm.persisted,
        gtrOk: gtrRhythm.competencyAssessmentOk,
        gtrEval: gtrRhythm.evidence.competencyEvidenceEvaluation
      };
    })()`);

    assert.strictEqual(srE2E.ukePersisted, true);
    assert.strictEqual(srE2E.ukeOk, true);
    const ukeNot01 = srE2E.ukeEval.competencyEvidence.find((e) => e.competencyId === 'NOT-01');
    const ukeMus02 = srE2E.ukeEval.competencyEvidence.find((e) => e.competencyId === 'MUS-02');
    assert.ok(ukeNot01 && ukeNot01.evidenceSufficient === true && ukeNot01.permittedCompetencyOutcome === 'non_audio_candidate_evidence_recorded_non_gate');
    assert.ok(ukeMus02 && ukeMus02.evidenceSufficient === false && ukeMus02.permittedCompetencyOutcome === 'insufficient_modality_not_demonstrated');
    assert.strictEqual(srE2E.ukeEval.anyCompetencyDemonstrated, false);

    assert.strictEqual(srE2E.gtrPersisted, true);
    assert.strictEqual(srE2E.gtrOk, true);
    const gtrNot03 = srE2E.gtrEval.competencyEvidence.find((e) => e.competencyId === 'NOT-03');
    assert.ok(gtrNot03 && gtrNot03.evidenceSufficient === false && gtrNot03.permittedCompetencyOutcome === 'insufficient_modality_not_demonstrated');

    // =========================================================================
    // 5.2 NEGATIVE PATH 5: Caller override injection blocked in production calls
    // =========================================================================
    const overrideRes = await browser.evalJson(`(() => {
      const rt = window.QCoach.assessmentRuntime;
      const direct = rt.resolveApprovedCompetencyLinks('ukulele', 'drill-ch-c', {
        manifestOverride: { schemaVersion: '1.0.0', instrument: 'ukulele', items: [] },
        competencyLinks: [{ competencyId: 'GTR-01', candidateModality: 'audio_bounded_candidate_subject_to_T0' }]
      });
      rt.beginPracticeAttempt({
        instrumentId: 'ukulele',
        drillMeta: { id: 'drill-ch-c', title: 'C Major Chord', targetChords: ['C'], bpm: 75 },
        controls: {}
      });
      const fin = rt.finishPracticeAttempt({
        legacyScorePct: 95,
        selfCheckPassed: true,
        competencyLinks: [{ competencyId: 'GTR-01', candidateModality: 'audio_bounded_candidate_subject_to_T0' }],
        traceabilityManifestOverride: { schemaVersion: '1.0.0', instrument: 'ukulele', items: [] }
      });
      const sr = rt.completeSightReadingActivity({
        instrumentId: 'ukulele',
        drill: { id: 'drill-sr-treble', sightReadingMode: 'staff' },
        total: 10, answered: 10, correct: 10, passThreshold: 80,
        attemptId: 'browser_sr_override_attempt',
        competencyLinks: [{ competencyId: 'GTR-01', candidateModality: 'non_audio' }],
        traceabilityManifestOverride: { schemaVersion: '1.0.0', instrument: 'ukulele', items: [] }
      });
      return {
        directIgnored: direct.overrideAttemptIgnored,
        directStatus: direct.status,
        finIgnored: fin.attempt.overrideAttemptIgnored,
        finIds: fin.attempt.competencyEvidenceEvaluation.competencyEvidence.map((e) => e.competencyId),
        srIgnored: sr.overrideAttemptIgnored,
        srIds: sr.evidence.competencyEvidenceEvaluation.competencyEvidence.map((e) => e.competencyId)
      };
    })()`);

    assert.strictEqual(overrideRes.directIgnored, true);
    assert.strictEqual(overrideRes.directStatus, 'mapped');
    assert.strictEqual(overrideRes.finIgnored, true);
    assert.ok(overrideRes.finIds.includes('UKU-03') && !overrideRes.finIds.includes('GTR-01'), 'Production finishPracticeAttempt must ignore injected competencyLinks/manifestOverride');
    assert.strictEqual(overrideRes.srIgnored, true);
    assert.ok(overrideRes.srIds.includes('NOT-01') && !overrideRes.srIds.includes('GTR-01'), 'Production completeSightReadingActivity must ignore injected competencyLinks/manifestOverride');

    // =========================================================================
    // 5.1 POSITIVE PATH 5: Subpath deployment (/qcoach-studio/index.html)
    // =========================================================================
    const subpathBoot = await browser.navigateAndWaitReady(`${baseUrl}/qcoach-studio/index.html`, true);
    assert.strictEqual(subpathBoot.st.ukulele.status, 'ready');
    assert.strictEqual(subpathBoot.st.guitar.status, 'ready');
    assert.ok(requestLog.includes('/qcoach-studio/packs/traceability/ukulele_competency_traceability.json'), 'Subpath deployment must resolve relative Ukulele JSON under /qcoach-studio/');
    assert.ok(requestLog.includes('/qcoach-studio/packs/traceability/guitar_competency_traceability.json'), 'Subpath deployment must resolve relative Guitar JSON under /qcoach-studio/');

    // =========================================================================
    // 5.2 NEGATIVE PATHS 1-4: Missing (404), Malformed JSON, Bad Schema,
    // Instrument Mismatch, Duplicate Item, Duplicate Link, Unknown Competency
    // =========================================================================
    const faultCases = [
      { mount: '/fault-404', expectedReason: 'http_404_loading_traceability_manifest' },
      { mount: '/fault-malformed-json', expectedReason: 'malformed_traceability_json' },
      { mount: '/fault-bad-schema', expectedReason: 'invalid_traceability_schema_version' },
      { mount: '/fault-wrong-instrument', expectedReason: 'traceability_instrument_mismatch' },
      { mount: '/fault-duplicate-item', expectedReason: 'duplicate_traceability_item_id' },
      { mount: '/fault-duplicate-link', expectedReason: 'duplicate_competency_link_for_task' },
      { mount: '/fault-unknown-comp', expectedReason: 'unapproved_competency_id' }
    ];

    for (const fc of faultCases) {
      const faultBoot = await browser.navigateAndWaitReady(`${baseUrl}${fc.mount}/index.html`, true);
      assert.strictEqual(faultBoot.st.ukulele.status, 'failed', `${fc.mount}: Ukulele must fail closed`);
      assert.strictEqual(faultBoot.st.ukulele.reason, fc.expectedReason, `${fc.mount}: expected reason ${fc.expectedReason}`);
      assert.strictEqual(faultBoot.st.guitar.status, 'failed', `${fc.mount}: Guitar must fail closed`);

      const failEval = await browser.evalJson(`(() => {
        const rt = window.QCoach.assessmentRuntime;
        rt.beginPracticeAttempt({
          instrumentId: 'ukulele',
          drillMeta: { id: 'drill-ch-c', title: 'C Major', targetChords: ['C'], bpm: 75 },
          controls: {}
        });
        const fin = rt.finishPracticeAttempt({ legacyScorePct: 95, selfCheckPassed: true });
        const sr = rt.completeSightReadingActivity({
          instrumentId: 'ukulele',
          drill: { id: 'drill-sr-treble', sightReadingMode: 'staff' },
          total: 10, answered: 10, correct: 10, passThreshold: 80,
          attemptId: 'fault_sr_${fc.mount.replace(/[^a-z0-9]/gi, '_')}'
        });
        return {
          finOk: fin.attempt.competencyEvidenceEvaluation.competencyAssessmentOk,
          finDemo: fin.attempt.competencyEvidenceEvaluation.anyCompetencyDemonstrated,
          finProm: fin.attempt.competencyEvidenceEvaluation.anyCompetencyPromoted,
          srOk: sr.competencyAssessmentOk,
          srMsg: sr.userMessage
        };
      })()`);

      assert.strictEqual(failEval.finOk, false, `${fc.mount}: audio competency assessment must be non-success`);
      assert.strictEqual(failEval.finDemo, false);
      assert.strictEqual(failEval.finProm, false);
      assert.strictEqual(failEval.srOk, false, `${fc.mount}: sight-reading must report non-success competency assessment`);
      assert.ok(failEval.srMsg.toLowerCase().includes('competency mapping was unavailable'), `${fc.mount}: UI message must not misrepresent missing mapping as competency success`);
    }

    // =========================================================================
    // 5.2 NEGATIVE PATH 6: Assessment finalisation attempted BEFORE manifest readiness
    // =========================================================================
    await browser.navigateAndWaitReady(`${baseUrl}/fault-delayed/index.html`, false);
    const beforeReady = await browser.evalJson(`(() => {
      const rt = window.QCoach.assessmentRuntime;
      const stBefore = rt.getCompetencyTraceabilityStatus('ukulele');
      rt.beginPracticeAttempt({
        instrumentId: 'ukulele',
        drillMeta: { id: 'drill-ch-c', title: 'C Major', targetChords: ['C'], bpm: 75 },
        controls: {}
      });
      const finEarly = rt.finishPracticeAttempt({ legacyScorePct: 95, selfCheckPassed: true });
      const srEarly = rt.completeSightReadingActivity({
        instrumentId: 'ukulele',
        drill: { id: 'drill-sr-treble', sightReadingMode: 'staff' },
        total: 10, answered: 10, correct: 10, passThreshold: 80,
        attemptId: 'browser_sr_before_ready'
      });
      return {
        stBefore: stBefore.status,
        finTraceStatus: finEarly.attempt.traceabilityStatus,
        finOk: finEarly.attempt.competencyEvidenceEvaluation.competencyAssessmentOk,
        finMapStatus: finEarly.attempt.competencyEvidenceEvaluation.competencyEvidence[0].mappingStatus,
        finDemo: finEarly.attempt.competencyEvidenceEvaluation.anyCompetencyDemonstrated,
        srTraceStatus: srEarly.traceabilityStatus,
        srOk: srEarly.competencyAssessmentOk,
        srMsg: srEarly.userMessage
      };
    })()`);

    assert.ok(beforeReady.stBefore === 'loading' || beforeReady.stBefore === 'unloaded', 'Manifest must still be loading/unloaded before release');
    assert.strictEqual(beforeReady.finTraceStatus, 'manifest_not_ready');
    assert.strictEqual(beforeReady.finOk, false);
    assert.strictEqual(beforeReady.finMapStatus, 'MANIFEST_NOT_READY');
    assert.strictEqual(beforeReady.finDemo, false);
    assert.strictEqual(beforeReady.srTraceStatus, 'manifest_not_ready');
    assert.strictEqual(beforeReady.srOk, false);
    assert.ok(beforeReady.srMsg.toLowerCase().includes('competency mapping was unavailable'));

    releaseDelayed();
    const afterRelease = await browser.evalJson(`(async () => {
      await window.QCoach.assessmentRuntime.whenTraceabilityReady('ukulele');
      return window.QCoach.assessmentRuntime.getCompetencyTraceabilityStatus('ukulele');
    })()`);
    assert.strictEqual(afterRelease.status, 'ready');
    assert.strictEqual(afterRelease.itemCount, 60);
  } finally {
    releaseDelayed();
    if (browser) await browser.close();
    if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});
