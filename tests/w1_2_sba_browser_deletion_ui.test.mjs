#!/usr/bin/env node
/**
 * QCoach Studio — W1.2-SBA Real Browser / DOM Settings Account Deletion Test (R4-09)
 *
 * Launches real headless Chromium against a local HTTP server serving the actual
 * QCoach `index.html` and `src/` modules, verifies normal `QCoach.bootstrap.initShell()`
 * startup, verifies `window.__qcoachAccountDeletionUi` is mounted through the real
 * product path with a live `serverDeleteExecutor` (NOT null/dormant), drives the
 * actual Settings deletion DOM flow (Step 1 -> Step 2 -> server reauth proof ->
 * "DELETE" confirmation -> submit), verifies truthful `"Deletion processing"` state,
 * verifies global sign-out, and verifies signed-out receipt status recovery.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';

const CHROMIUM_BIN = ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome']
  .find((p) => fs.existsSync(p));
assert.ok(CHROMIUM_BIN, 'Chromium binary must be available for R4-09 browser test');

const R4_ROOT = path.resolve('.');
const REPO_ROOT = process.env.QCOACH_REPO_ROOT || '/tmp/qcoach_repo_inspect';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

function startStaticOverlayServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const cleanUrl = (req.url || '/').split('?')[0];
      const rel = cleanUrl === '/' ? 'index.html' : cleanUrl.replace(/^\/+/, '');
      const r4Candidate = path.join(R4_ROOT, rel);
      const repoCandidate = path.join(REPO_ROOT, rel);
      const target = fs.existsSync(r4Candidate) && fs.statSync(r4Candidate).isFile()
        ? r4Candidate
        : (fs.existsSync(repoCandidate) && fs.statSync(repoCandidate).isFile() ? repoCandidate : null);

      if (!target) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(target);
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(target).pipe(res);
    });
    server.listen(0, '127.0.0.2', () => {
      resolve({ server, port: server.address().port });
    });
  });
}

async function runCdpSession(url) {
  const debugPort = 9222 + Math.floor(Math.random() * 500);
  const proc = spawn(CHROMIUM_BIN, [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    '--no-proxy-server',
    '--disable-background-networking',
    `--remote-debugging-port=${debugPort}`,
    '--user-data-dir=/tmp/qcoach_r4_browser_profile_' + Date.now(),
    'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });

  try {
    let wsUrl = null;
    for (let i = 0; i < 60; i++) {
      try {
        const resp = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
        const targets = await resp.json();
        const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
        if (page) {
          wsUrl = page.webSocketDebuggerUrl;
          break;
        }
      } catch {}
      await new Promise((r) => setTimeout(r, 150));
    }
    assert.ok(wsUrl, 'Failed to connect to Chromium CDP target');

    // Minimal WebSocket client using Node 18 built-in or raw HTTP upgrade
    const cdp = await connectCdp(wsUrl);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Fetch.enable', { patterns: [{ urlPattern: 'https://*' }, { urlPattern: 'http://cdn.*' }] });
    cdp.onEvent((msg) => {
      if (msg.method === 'Fetch.requestPaused' && msg.params && msg.params.requestId) {
        cdp.send('Fetch.failRequest', { requestId: msg.params.requestId, errorReason: 'Aborted' }).catch(() => {});
      }
    });
    const navRes = await cdp.send('Page.navigate', { url });

    async function evalJs(expression) {
      const res = await cdp.send('Runtime.evaluate', {
        expression,
        awaitPromise: true,
        returnByValue: true,
      });
      if (res.exceptionDetails) {
        throw new Error(`Browser exception: ${JSON.stringify(res.exceptionDetails)}`);
      }
      return res.result ? res.result.value : undefined;
    }

    // Wait for QCoach bootstrap + account deletion UI mount
    let ready = false;
    for (let i = 0; i < 60; i++) {
      ready = await evalJs(`Boolean(window.QCoach && window.QCoach.bootstrap && window.__qcoachAccountDeletionUi)`);
      if (ready) break;
      await new Promise((r) => setTimeout(r, 150));
    }
    if (!ready) { console.log('DEBUG STATE:', await evalJs(`({href: location.href, readyState: document.readyState, hasQCoach: Boolean(window.QCoach), hasBoot: Boolean(window.QCoach && window.QCoach.bootstrap), hasDelUi: Boolean(window.__qcoachAccountDeletionUi), scripts: document.scripts.length})`)); }
    assert.equal(ready, true, 'index.html must mount window.__qcoachAccountDeletionUi via normal startup');

    const result = await evalJs(`(async () => {
      const rpcCalls = [];
      let signOutCalled = false;
      const receiptHex = 'b'.repeat(64);
      const proofHex = 'a'.repeat(64);
      const userId = '11111111-2222-4333-8444-555555555555';

      try { Object.defineProperty(navigator, 'onLine', { get: () => true, configurable: true }); } catch (_) {}
      // Wire a controlled test Supabase client onto QCoach.auth so real UI + real adapter run end-to-end
      const fakeClient = {
        auth: {
          async getSession() { return { data: { session: { access_token: 'test-browser-jwt-token', session_id: 'sess-browser-r4', user: { id: userId, last_sign_in_at: new Date().toISOString() } } }, error: null }; },
          async getUser() { return { data: { user: { id: userId, last_sign_in_at: new Date().toISOString(), app_metadata: { provider: 'email' } } }, error: null }; },
          async signOut(opts) { if (opts && opts.scope === 'global') signOutCalled = true; return { error: null }; }
        },
        async rpc(fn, args) {
          rpcCalls.push({ fn, args });
          if (fn === 'sba_issue_reauth_proof') {
            return { data: { proofId: 'p-1', proofToken: proofHex, sessionId: 'sess-browser-r4', authTime: new Date().toISOString(), expiresAt: new Date(Date.now() + 300000).toISOString() }, error: null };
          }
          if (fn === 'sba_create_deletion_request') {
            return { data: { requestId: '99999999-1111-4111-8111-111111111111', idempotencyKey: args.p_idempotency_key, status: 'awaiting_approvals', completed: false, receiptToken: receiptHex, accessBlockedAt: new Date().toISOString(), submittedAt: new Date().toISOString() }, error: null };
          }
          if (fn === 'sba_check_deletion_receipt_status') {
            return { data: { found: true, status: 'awaiting_approvals', submittedAt: new Date().toISOString(), completedAt: null, notificationStatus: 'not_applicable' }, error: null };
          }
          return { data: null, error: { message: 'unexpected rpc ' + fn } };
        }
      };

      // Expose client via QCoach.auth and simulate signed-in user in live page state
      window.QCoach.auth = Object.assign({}, window.QCoach.auth, {
        getClient: () => fakeClient,
        signOut: async (opts) => { if (opts && opts.scope === 'global') signOutCalled = true; }
      });
      if (typeof qcoachSupabaseClient !== 'undefined') qcoachSupabaseClient = fakeClient;
      if (typeof qcoachCloudUser !== 'undefined') qcoachCloudUser = { id: userId, email: 'browser-test@example.test' };
      if (typeof qcoachCloudSession !== 'undefined') qcoachCloudSession = { access_token: 'test-browser-jwt-token', session_id: 'sess-browser-r4', user: { id: userId } };

      // Re-mount or sync visibility on the real Settings panel
      const liveExec = window.QCoach.bootstrap.getAccountDeletionExecutor();
      const hasLiveExecutor = typeof liveExec === 'function';
      window.__qcoachAccountDeletionUi.syncVisibility();

      const panel = document.getElementById('settingsAccountDeletionPanel');
      const panelVisible = panel && !panel.classList.contains('hidden');

      // Step 1: Click "Delete account"
      document.getElementById('btnSettingsDeleteAccount').click();
      const step1Visible = !document.getElementById('settingsDeleteStep1').classList.contains('hidden');
      const consequencesCount = document.querySelectorAll('#settingsDeleteConsequencesList li').length;

      // Step 2: Click Continue
      document.getElementById('btnSettingsDeleteContinue').click();
      const step2Visible = !document.getElementById('settingsDeleteStep2').classList.contains('hidden');

      // Trigger provider reauth button
      document.getElementById('btnSettingsDeleteReauth').click();
      await new Promise((r) => setTimeout(r, 150));
      // Click final permanent deletion confirmation button
      document.getElementById('btnSettingsDeleteConfirmFinal').click();
      await new Promise((r) => setTimeout(r, 250));

      const statusText = (document.getElementById('settingsDeleteStatusBanner').textContent || '').trim();
      const receiptCheck = await window.QCoach.accountDeletion.checkSignedOutDeletionStatus({ authModule: window.QCoach.auth });
      window.QCoach.accountDeletion.renderSignedOutDeletionReceiptStatus(document, receiptCheck);
      const renderedAwaiting = (document.getElementById('settingsDeleteStatusBanner').textContent || '').trim();

      const uiPurgeInProgress = window.QCoach.accountDeletion.formatDeletionStatusForUi('purge_in_progress', 'not_applicable');
      const uiCompletedPendingOutbox = window.QCoach.accountDeletion.formatDeletionStatusForUi('completed', 'pending');
      const uiCompletedSent = window.QCoach.accountDeletion.formatDeletionStatusForUi('completed', 'sent');
      const uiRetryEscalation = window.QCoach.accountDeletion.formatDeletionStatusForUi('failed_retryable', 'not_applicable');
      window.QCoach.accountDeletion.renderSignedOutDeletionReceiptStatus(document, { found: true, ui: uiCompletedPendingOutbox });
      const renderedCompletedPending = (document.getElementById('settingsDeleteStatusBanner').textContent || '').trim();

      return {
        reauthStatus: document.getElementById('settingsDeleteReauthStatus').textContent,
        confirmDisabled: document.getElementById('btnSettingsDeleteConfirmFinal').disabled,
        hasLiveExecutor,
        panelVisible,
        step1Visible,
        consequencesCount,
        step2Visible,
        rpcCalls,
        signOutCalled,
        statusText,
        receiptCheck,
        renderedAwaiting,
        renderedCompletedPending,
        uiPurgeInProgress,
        uiCompletedPendingOutbox,
        uiCompletedSent,
        uiRetryEscalation,
      };
    })()`);

    cdp.close();
    return result;
  } finally {
    proc.kill('SIGKILL');
  }
}

// Lightweight RFC 6455 WebSocket client for Node 18 CDP
import net from 'node:net';
import crypto from 'node:crypto';

function connectCdp(wsUrl) {
  return new Promise((resolve, reject) => {
    const u = new URL(wsUrl);
    const key = crypto.randomBytes(16).toString('base64');
    const sock = net.connect(Number(u.port), u.hostname, () => {
      sock.write(
        `GET ${u.pathname}${u.search} HTTP/1.1\r\n` +
        `Host: ${u.host}\r\n` +
        `Upgrade: websocket\r\n` +
        `Connection: Upgrade\r\n` +
        `Sec-WebSocket-Key: ${key}\r\n` +
        `Sec-WebSocket-Version: 13\r\n\r\n`
      );
    });

    let upgraded = false;
    let buf = Buffer.alloc(0);
    let nextId = 1;
    const pending = new Map();
    const listeners = [];

    sock.on('error', reject);
    sock.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      if (!upgraded) {
        const sep = buf.indexOf('\r\n\r\n');
        if (sep === -1) return;
        upgraded = true;
        buf = buf.slice(sep + 4);
        resolve({
          send(method, params = {}) {
            return new Promise((res, rej) => {
              const id = nextId++;
              pending.set(id, { res, rej });
              const payload = Buffer.from(JSON.stringify({ id, method, params }), 'utf8');
              const mask = crypto.randomBytes(4);
              let header;
              if (payload.length < 126) {
                header = Buffer.alloc(6);
                header[0] = 0x81;
                header[1] = 0x80 | payload.length;
                mask.copy(header, 2);
              } else if (payload.length < 65536) {
                header = Buffer.alloc(8);
                header[0] = 0x81;
                header[1] = 0x80 | 126;
                header.writeUInt16BE(payload.length, 2);
                mask.copy(header, 4);
              } else {
                header = Buffer.alloc(14);
                header[0] = 0x81;
                header[1] = 0x80 | 127;
                header.writeBigUInt64BE(BigInt(payload.length), 2);
                mask.copy(header, 10);
              }
              const masked = Buffer.alloc(payload.length);
              for (let i = 0; i < payload.length; i++) masked[i] = payload[i] ^ mask[i % 4];
              sock.write(Buffer.concat([header, masked]));
            });
          },
          onEvent(fn) { listeners.push(fn); },
          close() { sock.destroy(); },
        });
      }
      while (buf.length >= 2) {
        const opcode = buf[0] & 0x0f;
        let len = buf[1] & 0x7f;
        let offset = 2;
        if (len === 126) {
          if (buf.length < 4) break;
          len = buf.readUInt16BE(2);
          offset = 4;
        } else if (len === 127) {
          if (buf.length < 10) break;
          len = Number(buf.readBigUInt64BE(2));
          offset = 10;
        }
        if (buf.length < offset + len) break;
        const data = buf.slice(offset, offset + len);
        buf = buf.slice(offset + len);
        if (opcode === 0x01) {
          const msg = JSON.parse(data.toString('utf8'));
          if (msg.id && pending.has(msg.id)) {
            const { res, rej } = pending.get(msg.id);
            pending.delete(msg.id);
            if (msg.error) rej(new Error(JSON.stringify(msg.error)));
            else res(msg.result);
          } else if (msg.method) {
            for (const fn of listeners) fn(msg);
          }
        }
      }
    });
  });
}

console.log('=== [R4-09] Launching Real Headless Chromium against index.html ===');
const { server, port } = await startStaticOverlayServer();
try {
  const res = await runCdpSession(`http://127.0.0.2:${port}/index.html`);
  assert.equal(res.hasLiveExecutor, true, 'QCoach.bootstrap.getAccountDeletionExecutor() must return live executor');
  assert.equal(res.panelVisible, true, 'Settings account deletion panel must be visible for signed-in user');
  assert.equal(res.step1Visible, true, 'Step 1 consequences dialog must open');
  assert.ok(res.consequencesCount >= 3, 'Step 1 must display consequence items');
  assert.equal(res.step2Visible, true, 'Step 2 confirmation dialog must open');

  const rpcNames = res.rpcCalls.map((c) => c.fn);
  assert.ok(rpcNames.includes('sba_issue_reauth_proof'), `Expected sba_issue_reauth_proof RPC, got ${JSON.stringify(rpcNames)}`);
  assert.ok(rpcNames.includes('sba_create_deletion_request'), `Expected sba_create_deletion_request RPC, got ${JSON.stringify(rpcNames)}`);

  const createCall = res.rpcCalls.find((c) => c.fn === 'sba_create_deletion_request');
  assert.equal(createCall.args.p_reauth_proof_token, 'a'.repeat(64), 'Deletion RPC must carry server-issued reauth proof token');
  assert.equal(res.signOutCalled, true, 'Global sign-out must be triggered after pending submission');
  assert.match(res.statusText, /processing/i, `Status banner must show pending/processing state, got: ${res.statusText}`);
  assert.doesNotMatch(res.statusText, /deletion is complete/i, 'Status banner must NEVER claim complete while awaiting approvals');
  assert.equal(res.receiptCheck.found, true);
  assert.equal(res.receiptCheck.ui.label, 'Deletion processing');
  assert.match(res.renderedAwaiting, /Deletion processing/i);
  assert.equal(res.uiPurgeInProgress.completed, false);
  assert.equal(res.uiCompletedPendingOutbox.completed, true);
  assert.equal(res.uiCompletedPendingOutbox.notificationDelivered, false, 'R5-09: pending outbox must NEVER report notificationDelivered=true');
  assert.match(res.renderedCompletedPending, /pending/i, 'R5-09: pending outbox UI must truthfully say notice delivery is pending');
  assert.equal(res.uiCompletedSent.notificationDelivered, true);
  assert.equal(res.uiRetryEscalation.needsEscalation, true);

  console.log('PASS [R5-09/R5-12 local UI]: Real Chromium UI + controlled fake Supabase client verified bootstrap, Settings deletion flow, pending state, sign-out, and all 4 signed-out receipt states (NOT real GoTrue/PostgREST).');
} finally {
  server.close();
}
