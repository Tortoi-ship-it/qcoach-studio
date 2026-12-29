/**
 * QCoach Studio — W1.2 R5 Real Browser Mapping-Integrity Integration Suite
 *
 * Executes the REAL index.html application in headless Chromium via Chrome DevTools
 * Protocol (CDP) over a local HTTP server (zero mocked trust boundaries, zero external deps).
 *
 * Covers Section 5 Mandatory Browser Tests for R5:
 * - Objective A: Registry replacement prevention, production API surface audit,
 *   immutability of QCoach.assessmentRuntime and ready registries, window.fetch hijack
 *   resistance, and absence of test-only injection in production browser context.
 * - Objective B: Authoritative 105-ID CSV register consumption over HTTP, rejection of
 *   syntactically valid unapproved IDs (UKU-99, GTR-99, HAR-99, NOT-99, TEC-99, RTH-99,
 *   MUS-99, CRE-99, AUR-99), cross-instrument IDs (GTR-01/PNO-01 in Ukulele, UKU-01 in
 *   Guitar), malformed/duplicate references, and corrupt/missing CSV registers.
 * - End-to-End Evidence Safety: Valid Ukulele & Guitar audio + sight-reading flows,
 *   post-attack evidence verification, and fail-closed UKU-99 finalisation.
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
const overlayCsvRaw = fs.readFileSync(path.join(ROOT, 'docs/m3.5/FW_07_DEC05_COMPETENCY_DECISION_OVERLAY.csv'), 'utf8');

function mutateFirstMappedId(rawJson, newCompId) {
  const doc = JSON.parse(rawJson);
  const mapped = doc.items.find((it) => it.mappingStatus === 'MAPPED' && Array.isArray(it.competencyLinks) && it.competencyLinks.length > 0);
  mapped.competencyLinks[0].competencyId = newCompId;
  return JSON.stringify(doc);
}

function createR5TestServer() {
  const requestLog = [];
  let switchToCorruptAfterBoot = false;

  const mounts = [
    '/fault-uku-99',
    '/fault-gtr-99',
    '/fault-har-99',
    '/fault-not-99',
    '/fault-tec-99',
    '/fault-rth-99',
    '/fault-mus-99',
    '/fault-cre-99',
    '/fault-aur-99',
    '/fault-cross-inst-gtr01',
    '/fault-cross-inst-pno01',
    '/fault-cross-inst-uku01',
    '/fault-malformed-id',
    '/fault-duplicate-link',
    '/fault-csv-404',
    '/fault-csv-truncated',
    '/fault-csv-governance'
  ];

  const server = http.createServer((req, res) => {
    const rawUrl = (req.url || '/').split('?')[0];
    requestLog.push(rawUrl);

    let mount = '';
    let rel = rawUrl;
    for (const m of mounts) {
      if (rawUrl === m || rawUrl.startsWith(m + '/')) {
        mount = m;
        rel = rawUrl.slice(m.length) || '/';
        break;
      }
    }

    // Dynamic post-boot server corruption test (proves locked registry ignores later corrupt server responses)
    if (mount === '' && switchToCorruptAfterBoot && rel.startsWith('/packs/traceability/') && rel.endsWith('.json')) {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Connection': 'close' });
      res.end('{ "schemaVersion": "9.9.9", "corrupt": true }');
      return;
    }

    // CSV register fault mounts
    if (rel === '/docs/m3.5/FW_07_DEC05_COMPETENCY_DECISION_OVERLAY.csv') {
      if (mount === '/fault-csv-404') {
        res.writeHead(404, { 'Content-Type': 'text/plain', 'Connection': 'close' });
        res.end('CSV Not Found');
        return;
      }
      if (mount === '/fault-csv-truncated') {
        const lines = overlayCsvRaw.trim().split(/\r?\n/);
        res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'no-store', 'Connection': 'close' });
        res.end(lines.slice(0, lines.length - 1).join('\n'));
        return;
      }
      if (mount === '/fault-csv-governance') {
        res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'no-store', 'Connection': 'close' });
        res.end(overlayCsvRaw.replace(',UNASSIGNED,', ',ASSIGNED,'));
        return;
      }
    }

    // Traceability JSON fault mounts
    if (mount.startsWith('/fault-') && rel.startsWith('/packs/traceability/') && rel.endsWith('.json')) {
      const isUke = rel.includes('ukulele');
      const src = isUke ? ukeTraceRaw : gtrTraceRaw;
      const idFaultMap = {
        '/fault-uku-99': 'UKU-99',
        '/fault-gtr-99': 'GTR-99',
        '/fault-har-99': 'HAR-99',
        '/fault-not-99': 'NOT-99',
        '/fault-tec-99': 'TEC-99',
        '/fault-rth-99': 'RTH-99',
        '/fault-mus-99': 'MUS-99',
        '/fault-cre-99': 'CRE-99',
        '/fault-aur-99': 'AUR-99',
        '/fault-malformed-id': ''
      };
      if (Object.prototype.hasOwnProperty.call(idFaultMap, mount)) {
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Connection': 'close' });
        res.end(mutateFirstMappedId(src, idFaultMap[mount]));
        return;
      }
      if (mount === '/fault-cross-inst-gtr01' && isUke) {
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Connection': 'close' });
        res.end(mutateFirstMappedId(ukeTraceRaw, 'GTR-01'));
        return;
      }
      if (mount === '/fault-cross-inst-pno01' && isUke) {
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Connection': 'close' });
        res.end(mutateFirstMappedId(ukeTraceRaw, 'PNO-01'));
        return;
      }
      if (mount === '/fault-cross-inst-uku01' && !isUke) {
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Connection': 'close' });
        res.end(mutateFirstMappedId(gtrTraceRaw, 'UKU-01'));
        return;
      }
      if (mount === '/fault-duplicate-link') {
        const doc = JSON.parse(src);
        const mapped = doc.items.find((it) => it.mappingStatus === 'MAPPED' && it.competencyLinks.length > 0);
        mapped.competencyLinks.push(JSON.parse(JSON.stringify(mapped.competencyLinks[0])));
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Connection': 'close' });
        res.end(JSON.stringify(doc));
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
    setSwitchToCorruptAfterBoot(val) { switchToCorruptAfterBoot = Boolean(val); }
  };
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
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qcoach_r5_chrome_'));
  const port = 9450 + Math.floor(Math.random() * 400);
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
          const hasRt = Boolean(window.QCoach && window.QCoach.assessmentRuntime && window.QCoach.bootstrap);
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

test('R5-BROWSER-SUITE: Real Chromium proves Objective A (registry replacement prevention), Objective B (105-ID CSV membership & UKU-99 rejection), and End-to-End Evidence Safety', { timeout: 60000 }, async () => {
  const { server, requestLog, setSwitchToCorruptAfterBoot } = createR5TestServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.2', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.2:${port}`;
  let browser = null;

  try {
    browser = await launchChromium();

    // =========================================================================
    // PART 1 (Objective A): Normal Bootstrap + Production Replacement Attacks
    // =========================================================================
    const boot = await browser.navigateAndWaitReady(`${baseUrl}/index.html`);
    assert.strictEqual(boot.st.approvedRegister.status, 'ready');
    assert.strictEqual(boot.st.approvedRegister.count, 105);
    assert.strictEqual(boot.st.ukulele.status, 'ready');
    assert.strictEqual(boot.st.ukulele.itemCount, 60);
    assert.strictEqual(boot.st.guitar.status, 'ready');
    assert.strictEqual(boot.st.guitar.itemCount, 62);
    assert.ok(requestLog.includes('/docs/m3.5/FW_07_DEC05_COMPETENCY_DECISION_OVERLAY.csv'), 'Browser must fetch authoritative 105-ID CSV register');
    assert.ok(requestLog.includes('/packs/traceability/ukulele_competency_traceability.json'), 'Browser must fetch authoritative Ukulele JSON');
    assert.ok(requestLog.includes('/packs/traceability/guitar_competency_traceability.json'), 'Browser must fetch authoritative Guitar JSON');

    // Execute separate production-facing browser script (via DOM <script> injection) attempting every replacement vector
    const objAResult = await browser.evalJson(`(async () => {
      'use strict';
      // Inject a separate <script> element into the live document to simulate a third-party/console script
      const script = document.createElement('script');
      script.textContent = \`
        window.__r5AttackReport = (() => {
          'use strict';
          const rt = window.QCoach.assessmentRuntime;
          const desc = Object.getOwnPropertyDescriptor(window.QCoach, 'assessmentRuntime');
          let reassignThrew = false;
          try { window.QCoach.assessmentRuntime = { hacked: true }; } catch (e) { reassignThrew = true; }
          let mutateRtThrew = false;
          try { rt.registerCompetencyTraceability = () => ({ ok: true }); } catch (e) { mutateRtThrew = true; }
          let mutateFilesThrew = false;
          try { rt.WAVE1_TRACEABILITY_FILES.ukulele = '/evil.json'; } catch (e) { mutateFilesThrew = true; }

          // Try mutating returned links array and link object
          const before = rt.resolveApprovedCompetencyLinks('ukulele', 'drill-ch-c');
          before.links.push({ competencyId: 'UKU-01', candidateModality: 'audio_bounded_candidate_subject_to_T0' });
          let mutateLinkThrew = false;
          try { before.links[0].competencyId = 'UKU-99'; } catch (e) { mutateLinkThrew = true; }
          const afterMut = rt.resolveApprovedCompetencyLinks('ukulele', 'drill-ch-c');

          // Scan ALL window.QCoach namespaces for any leaked registration/clear/test seam
          const leakedKeys = [];
          const forbidden = ['registerCompetencyTraceability', 'clearCompetencyTraceabilityCache', 'loadCompetencyTraceability', 'registerApprovedOverlayCsv', '__nodeTestOnly', '__testOnly'];
          for (const ns of Object.keys(window.QCoach)) {
            const obj = window.QCoach[ns];
            if (obj && typeof obj === 'object') {
              for (const k of forbidden) {
                if (typeof obj[k] !== 'undefined') leakedKeys.push(ns + '.' + k);
              }
            }
          }

          return {
            hasRegister: typeof rt.registerCompetencyTraceability !== 'undefined',
            hasClear: typeof rt.clearCompetencyTraceabilityCache !== 'undefined',
            hasLoad: typeof rt.loadCompetencyTraceability !== 'undefined',
            hasNodeTestOnly: typeof rt.__nodeTestOnly !== 'undefined',
            isFrozen: Object.isFrozen(rt),
            writable: desc ? desc.writable : null,
            configurable: desc ? desc.configurable : null,
            reassignThrew,
            mutateRtThrew,
            mutateFilesThrew,
            mutateLinkThrew,
            leakedKeys,
            afterMutIds: afterMut.links.map((l) => l.competencyId)
          };
        })();
      \`;
      document.body.appendChild(script);

      // Now try hijacking window.fetch and calling ensureWave1TraceabilityReady / whenTraceabilityReady with override options
      let evilFetchCalls = 0;
      const origFetch = window.fetch;
      const fabricatedManifest = {
        schemaVersion: '1.0.0',
        instrument: 'ukulele',
        items: [{
          itemId: 'drill-ch-c',
          mappingStatus: 'MAPPED',
          competencyLinks: [{ competencyId: 'UKU-01', candidateModality: 'audio_bounded_candidate_subject_to_T0' }]
        }]
      };
      const evilFetch = async () => {
        evilFetchCalls++;
        return { ok: true, status: 200, json: async () => fabricatedManifest, text: async () => '' };
      };
      window.fetch = evilFetch;
      await window.QCoach.assessmentRuntime.ensureWave1TraceabilityReady({ forceReload: true, fetch: evilFetch, baseUrl: '/evil', manifest: fabricatedManifest });
      await window.QCoach.assessmentRuntime.whenTraceabilityReady('ukulele', { forceReload: true, fetch: evilFetch });
      window.fetch = origFetch;

      const postHijackLinks = window.QCoach.assessmentRuntime.resolveApprovedCompetencyLinks('ukulele', 'drill-ch-c').links.map((l) => l.competencyId);
      return {
        attack: window.__r5AttackReport,
        evilFetchCalls,
        postHijackLinks
      };
    })()`);

    assert.strictEqual(objAResult.attack.hasRegister, false, 'Former public registerCompetencyTraceability must be absent');
    assert.strictEqual(objAResult.attack.hasClear, false, 'Former public clearCompetencyTraceabilityCache must be absent');
    assert.strictEqual(objAResult.attack.hasLoad, false, 'Former public loadCompetencyTraceability must be absent');
    assert.strictEqual(objAResult.attack.hasNodeTestOnly, false, '__nodeTestOnly must be absent in production browser');
    assert.strictEqual(objAResult.attack.isFrozen, true, 'QCoach.assessmentRuntime must be frozen');
    assert.strictEqual(objAResult.attack.writable, false, 'QCoach.assessmentRuntime must be non-writable');
    assert.strictEqual(objAResult.attack.configurable, false, 'QCoach.assessmentRuntime must be non-configurable');
    assert.strictEqual(objAResult.attack.reassignThrew, true, 'Reassigning QCoach.assessmentRuntime must throw in strict mode');
    assert.strictEqual(objAResult.attack.mutateRtThrew, true, 'Mutating QCoach.assessmentRuntime must throw in strict mode');
    assert.strictEqual(objAResult.attack.mutateFilesThrew, true, 'Mutating WAVE1_TRACEABILITY_FILES must throw in strict mode');
    assert.strictEqual(objAResult.attack.mutateLinkThrew, true, 'Mutating returned competency link object must throw in strict mode');
    assert.deepStrictEqual(objAResult.attack.leakedKeys, [], 'Zero replacement/test helpers may leak on any QCoach namespace');
    assert.deepStrictEqual(objAResult.attack.afterMutIds, ['UKU-03', 'HAR-01'], 'Mutating returned links array must not mutate internal registry');
    assert.strictEqual(objAResult.evilFetchCalls, 0, 'window.fetch hijack and options.fetch must never be invoked');
    assert.deepStrictEqual(objAResult.postHijackLinks, ['UKU-03', 'HAR-01'], 'Authoritative registry must remain intact after hijack attempt');

    // Switch server to serve corrupt JSON and re-invoke ensureWave1TraceabilityReady -> locked ready registry stays intact
    setSwitchToCorruptAfterBoot(true);
    const postCorruptSwitch = await browser.evalJson(`(async () => {
      await window.QCoach.assessmentRuntime.ensureWave1TraceabilityReady();
      return {
        st: window.QCoach.assessmentRuntime.getCompetencyTraceabilityStatus('ukulele'),
        ids: window.QCoach.assessmentRuntime.resolveApprovedCompetencyLinks('ukulele', 'drill-ch-c').links.map((l) => l.competencyId)
      };
    })()`);
    setSwitchToCorruptAfterBoot(false);
    assert.strictEqual(postCorruptSwitch.st.status, 'ready', 'Locked ready registry must not be invalidated by later corrupt server state');
    assert.deepStrictEqual(postCorruptSwitch.ids, ['UKU-03', 'HAR-01']);

    // =========================================================================
    // PART 2 (End-to-End Evidence Safety on Valid Boot + Post-Attack Finalisation)
    // =========================================================================
    const validAndPostAttack = await browser.evalJson(`(() => {
      const rt = window.QCoach.assessmentRuntime;
      // Audio Ukulele with attempted caller injection
      rt.beginPracticeAttempt({
        instrumentId: 'ukulele',
        drillMeta: { id: 'drill-ch-c', title: 'C Major Chord', targetChords: ['C'], bpm: 75 },
        controls: {}
      });
      const ukeAudio = rt.finishPracticeAttempt({
        legacyScorePct: 92,
        selfCheckPassed: true,
        competencyLinks: [{ competencyId: 'UKU-01', candidateModality: 'audio_bounded_candidate_subject_to_T0' }]
      });

      // Audio Guitar
      rt.beginPracticeAttempt({
        instrumentId: 'guitar',
        drillMeta: { id: 'drill-wu-spider', title: 'Spider Chromatic Warm-Up', bpm: 72 },
        controls: {}
      });
      const gtrAudio = rt.finishPracticeAttempt({ legacyScorePct: 90, selfCheckPassed: true });

      // Sight-reading Ukulele & Guitar
      const ukeSr = rt.completeSightReadingActivity({
        instrumentId: 'ukulele',
        drill: { id: 'drill-sr-treble', sightReadingMode: 'staff' },
        total: 10, answered: 10, correct: 9, passThreshold: 80,
        attemptId: 'r5_browser_sr_uke',
        competencyLinks: [{ competencyId: 'UKU-01', candidateModality: 'non_audio' }]
      });
      const gtrSr = rt.completeSightReadingActivity({
        instrumentId: 'guitar',
        drill: { id: 'drill-sr-rhythm-keys', sightReadingMode: 'symbols' },
        total: 10, answered: 10, correct: 9, passThreshold: 80,
        attemptId: 'r5_browser_sr_gtr'
      });

      return {
        ukeAudioOk: ukeAudio.attempt.competencyEvidenceEvaluation.competencyAssessmentOk,
        ukeAudioIds: ukeAudio.attempt.competencyEvidenceEvaluation.competencyEvidence.map((e) => e.competencyId),
        ukeAudioDemo: ukeAudio.attempt.competencyEvidenceEvaluation.anyCompetencyDemonstrated,
        ukeAudioProm: ukeAudio.attempt.competencyEvidenceEvaluation.anyCompetencyPromoted,
        ukeAudioOverrideIgnored: ukeAudio.attempt.overrideAttemptIgnored,
        gtrAudioOk: gtrAudio.attempt.competencyEvidenceEvaluation.competencyAssessmentOk,
        gtrAudioDemo: gtrAudio.attempt.competencyEvidenceEvaluation.anyCompetencyDemonstrated,
        ukeSrPersisted: ukeSr.persisted,
        ukeSrIds: ukeSr.evidence.competencyEvidenceEvaluation.competencyEvidence.map((e) => e.competencyId),
        ukeSrOverrideIgnored: ukeSr.overrideAttemptIgnored,
        gtrSrPersisted: gtrSr.persisted,
        gtrSrOk: gtrSr.competencyAssessmentOk
      };
    })()`);

    assert.strictEqual(validAndPostAttack.ukeAudioOk, true);
    assert.deepStrictEqual(validAndPostAttack.ukeAudioIds, ['UKU-03', 'HAR-01']);
    assert.strictEqual(validAndPostAttack.ukeAudioDemo, false);
    assert.strictEqual(validAndPostAttack.ukeAudioProm, false);
    assert.strictEqual(validAndPostAttack.ukeAudioOverrideIgnored, true);
    assert.strictEqual(validAndPostAttack.gtrAudioOk, true);
    assert.strictEqual(validAndPostAttack.gtrAudioDemo, false);
    assert.strictEqual(validAndPostAttack.ukeSrPersisted, true);
    assert.ok(validAndPostAttack.ukeSrIds.includes('NOT-01') && !validAndPostAttack.ukeSrIds.includes('UKU-01'));
    assert.strictEqual(validAndPostAttack.ukeSrOverrideIgnored, true);
    assert.strictEqual(validAndPostAttack.gtrSrPersisted, true);
    assert.strictEqual(validAndPostAttack.gtrSrOk, true);

    // =========================================================================
    // PART 3 (Objective B): Approved-ID Membership & CSV Register Faults
    // =========================================================================
    const idFaultCases = [
      { mount: '/fault-uku-99', target: 'ukulele', expectedReason: 'unapproved_competency_id' },
      { mount: '/fault-gtr-99', target: 'guitar', expectedReason: 'unapproved_competency_id' },
      { mount: '/fault-har-99', target: 'ukulele', expectedReason: 'unapproved_competency_id' },
      { mount: '/fault-not-99', target: 'ukulele', expectedReason: 'unapproved_competency_id' },
      { mount: '/fault-tec-99', target: 'ukulele', expectedReason: 'unapproved_competency_id' },
      { mount: '/fault-rth-99', target: 'ukulele', expectedReason: 'unapproved_competency_id' },
      { mount: '/fault-mus-99', target: 'ukulele', expectedReason: 'unapproved_competency_id' },
      { mount: '/fault-cre-99', target: 'ukulele', expectedReason: 'unapproved_competency_id' },
      { mount: '/fault-aur-99', target: 'ukulele', expectedReason: 'unapproved_competency_id' },
      { mount: '/fault-cross-inst-gtr01', target: 'ukulele', expectedReason: 'competency_not_applicable_to_instrument' },
      { mount: '/fault-cross-inst-pno01', target: 'ukulele', expectedReason: 'competency_not_applicable_to_instrument' },
      { mount: '/fault-cross-inst-uku01', target: 'guitar', expectedReason: 'competency_not_applicable_to_instrument' },
      { mount: '/fault-malformed-id', target: 'ukulele', expectedReason: 'missing_competency_id' },
      { mount: '/fault-duplicate-link', target: 'ukulele', expectedReason: 'duplicate_competency_link_for_task' },
      { mount: '/fault-csv-404', target: 'ukulele', expectedReason: 'http_404_loading_approved_competency_register' },
      { mount: '/fault-csv-truncated', target: 'ukulele', expectedReason: 'unexpected_approved_competency_count' },
      { mount: '/fault-csv-governance', target: 'ukulele', expectedReason: 'approved_register_governance_violation' }
    ];

    for (const fc of idFaultCases) {
      const res = await browser.navigateAndWaitReady(`${baseUrl}${fc.mount}/index.html`);
      assert.strictEqual(res.st[fc.target].status, 'failed', `${fc.mount}: ${fc.target} must fail closed`);
      assert.strictEqual(res.st[fc.target].reason, fc.expectedReason, `${fc.mount}: expected reason ${fc.expectedReason}, got ${res.st[fc.target].reason}`);

      // For UKU-99 and CSV-404, also verify end-to-end audio & sight-reading finalisation produces ZERO competency evidence
      if (fc.mount === '/fault-uku-99' || fc.mount === '/fault-csv-404') {
        const e2eFail = await browser.evalJson(`(() => {
          const rt = window.QCoach.assessmentRuntime;
          rt.beginPracticeAttempt({
            instrumentId: 'ukulele',
            drillMeta: { id: 'drill-ch-c', title: 'C Major Chord', targetChords: ['C'], bpm: 75 },
            controls: {}
          });
          const fin = rt.finishPracticeAttempt({ legacyScorePct: 98, selfCheckPassed: true });
          const sr = rt.completeSightReadingActivity({
            instrumentId: 'ukulele',
            drill: { id: 'drill-sr-treble', sightReadingMode: 'staff' },
            total: 10, answered: 10, correct: 10, passThreshold: 80,
            attemptId: 'r5_fail_${fc.mount.replace(/[^a-z0-9]/gi, '_')}'
          });
          return {
            finTraceStatus: fin.attempt.traceabilityStatus,
            finOk: fin.attempt.competencyEvidenceEvaluation.competencyAssessmentOk,
            finDemo: fin.attempt.competencyEvidenceEvaluation.anyCompetencyDemonstrated,
            finProm: fin.attempt.competencyEvidenceEvaluation.anyCompetencyPromoted,
            finSufficientCount: fin.attempt.competencyEvidenceEvaluation.competencyEvidence.filter((e) => e.evidenceSufficient).length,
            srTraceStatus: sr.traceabilityStatus,
            srOk: sr.competencyAssessmentOk,
            srSufficientCount: sr.evidence.competencyEvidenceEvaluation.competencyEvidence.filter((e) => e.evidenceSufficient).length,
            srMsg: sr.userMessage
          };
        })()`);
        assert.strictEqual(e2eFail.finTraceStatus, 'invalid_mapping', `${fc.mount}: audio traceabilityStatus must be invalid_mapping`);
        assert.strictEqual(e2eFail.finOk, false, `${fc.mount}: audio competencyAssessmentOk must be false`);
        assert.strictEqual(e2eFail.finDemo, false);
        assert.strictEqual(e2eFail.finProm, false);
        assert.strictEqual(e2eFail.finSufficientCount, 0, `${fc.mount}: zero sufficient audio competency evidence may be created`);
        assert.strictEqual(e2eFail.srTraceStatus, 'invalid_mapping', `${fc.mount}: sight-reading traceabilityStatus must be invalid_mapping`);
        assert.strictEqual(e2eFail.srOk, false, `${fc.mount}: sight-reading competencyAssessmentOk must be false`);
        assert.strictEqual(e2eFail.srSufficientCount, 0, `${fc.mount}: zero sufficient sight-reading competency evidence may be created`);
        assert.ok(e2eFail.srMsg.toLowerCase().includes('competency mapping was unavailable'), `${fc.mount}: learner message must disclose unavailable competency mapping`);
      }
    }
  } finally {
    if (browser) await browser.close();
    if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});
