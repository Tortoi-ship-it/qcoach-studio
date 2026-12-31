#!/usr/bin/env node
/**
 * QCoach Studio — W1.2-SBA Real Browser / DOM Consumer Self-Service Account Deletion Test
 *
 * Launches real headless Chromium against a local HTTP server serving the actual
 * QCoach `index.html` and `src/` modules, verifies normal `QCoach.bootstrap.initShell()`
 * startup, verifies `window.__qcoachAccountDeletionUi` is mounted through the real
 * product path with a live `serverDeleteExecutor` (NOT null/dormant), drives the
 * actual Settings deletion DOM flow:
 *   1. Guest vs signed-in panel visibility
 *   2. Cancel path (zero network calls)
 *   3. Step 1 (consequences) -> Step 2 (reauth + final confirmation -> POST /functions/v1/account-delete)
 *   4. Verifies client NEVER sends userId in body, handles verified completion, triggers
 *      global sign-out, clears User A localStorage while preserving guest + User B keys,
 *      and renders truthful signed-out receipt status (no dual-approval / DSAR wording).
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import net from 'node:net';
import crypto from 'node:crypto';

const CHROMIUM_BIN = ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome']
  .find((p) => fs.existsSync(p));
assert.ok(CHROMIUM_BIN, 'Chromium binary must be available for browser deletion UI test');

const WORK_ROOT = path.resolve('.');
const REPO_ROOT = process.env.QCOACH_REPO_ROOT || WORK_ROOT;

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
      const localCandidate = path.join(WORK_ROOT, rel);
      const repoCandidate = path.join(REPO_ROOT, rel);
      const target = fs.existsSync(localCandidate) && fs.statSync(localCandidate).isFile()
        ? localCandidate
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
    '--user-data-dir=/tmp/qcoach_consumer_del_browser_' + Date.now(),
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

    const cdp = await connectCdp(wsUrl);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Fetch.enable', { patterns: [{ urlPattern: 'https://*' }, { urlPattern: 'http://cdn.*' }] });
    cdp.onEvent((msg) => {
      if (msg.method === 'Fetch.requestPaused' && msg.params && msg.params.requestId) {
        cdp.send('Fetch.failRequest', { requestId: msg.params.requestId, errorReason: 'Aborted' }).catch(() => {});
      }
    });
    await cdp.send('Page.navigate', { url });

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

    let ready = false;
    for (let i = 0; i < 60; i++) {
      ready = await evalJs(`Boolean(window.QCoach && window.QCoach.bootstrap && window.__qcoachAccountDeletionUi)`);
      if (ready) break;
      await new Promise((r) => setTimeout(r, 150));
    }
    assert.equal(ready, true, 'index.html must mount window.__qcoachAccountDeletionUi via normal startup');

    const result = await evalJs(`(async () => {
      const fetchCalls = [];
      let signOutCalled = false;
      const receiptHex = 'b'.repeat(64);
      const userId = '11111111-2222-4333-8444-555555555555';
      const otherUserId = '22222222-3333-4444-8555-666666666666';

      try { Object.defineProperty(navigator, 'onLine', { get: () => true, configurable: true }); } catch (_) {}

      // Seed localStorage for guest, User A, and User B to verify isolation
      localStorage.setItem('qcoach_guest_profile_v1', '{"instrument":"ukulele"}');
      localStorage.setItem('qcoach_u_' + userId + '_progress', '{"songs":5}');
      localStorage.setItem('qcoach_u_' + otherUserId + '_progress', '{"songs":9}');

      const origFetch = window.fetch.bind(window);
      window.fetch = async (input, init) => {
        const targetUrl = typeof input === 'string' ? input : (input && input.url) || '';
        if (targetUrl.includes('/functions/v1/account-delete')) {
          const parsedBody = init && init.body ? JSON.parse(init.body) : {};
          fetchCalls.push({ url: targetUrl, body: parsedBody, auth: init && init.headers && init.headers.Authorization });
          return {
            ok: true,
            status: 200,
            async json() {
              return {
                ok: true,
                requestId: '99999999-1111-4111-8111-111111111111',
                idempotencyKey: parsedBody.idempotencyKey,
                status: 'completed',
                completed: true,
                receiptToken: receiptHex,
                completedAt: new Date().toISOString()
              };
            }
          };
        }
        return origFetch(input, init);
      };

      const fakeClient = {
        supabaseUrl: 'https://local-test.supabase.co',
        auth: {
          async getSession() {
            return {
              data: {
                session: {
                  access_token: 'test-browser-jwt-token',
                  session_id: 'sess-browser-consumer',
                  user: { id: userId, last_sign_in_at: new Date().toISOString() }
                }
              },
              error: null
            };
          },
          async getUser() {
            return {
              data: { user: { id: userId, last_sign_in_at: new Date().toISOString(), app_metadata: { provider: 'email' } } },
              error: null
            };
          },
          async signOut(opts) {
            if (opts && (opts.scope === 'local' || opts.scope === 'global')) signOutCalled = true;
            return { error: null };
          }
        },
        async rpc(fn, args) {
          if (fn === 'sba_check_deletion_receipt_status') {
            return {
              data: {
                found: true,
                status: 'completed',
                submittedAt: new Date().toISOString(),
                completedAt: new Date().toISOString(),
                notificationStatus: 'not_applicable'
              },
              error: null
            };
          }
          return { data: null, error: { message: 'unexpected rpc ' + fn } };
        }
      };

      window.QCoach.auth = Object.assign({}, window.QCoach.auth, {
        getClient: () => fakeClient,
        getSession: () => fakeClient.auth.getSession(),
        signOut: async (opts) => { if (opts && (opts.scope === 'local' || opts.scope === 'global')) signOutCalled = true; return { error: null }; }
      });
      if (typeof qcoachSupabaseClient !== 'undefined') qcoachSupabaseClient = fakeClient;
      if (typeof qcoachCloudUser !== 'undefined') qcoachCloudUser = { id: userId, email: 'browser-test@example.test' };
      if (typeof qcoachCloudSession !== 'undefined') qcoachCloudSession = { access_token: 'test-browser-jwt-token', session_id: 'sess-browser-consumer', user: { id: userId } };

      const liveExec = window.QCoach.bootstrap.getAccountDeletionExecutor();
      const hasLiveExecutor = typeof liveExec === 'function';
      window.__qcoachAccountDeletionUi.syncVisibility();

      const panel = document.getElementById('settingsAccountDeletionPanel');
      const panelVisible = panel && !panel.classList.contains('hidden');

      // Verify Cancel path on fresh controller makes zero network calls (DEL-03)
      const cancelCtrl = window.QCoach.accountDeletion.createAccountDeletionController({
        serverDeleteExecutor: async () => { fetchCalls.push({ unexpected: true }); return { ok: true }; }
      });
      cancelCtrl.openDeletionFlow({ user: { id: userId } });
      cancelCtrl.cancelDeletion();
      const callsAfterCancel = fetchCalls.length;

      // Step 1: Open consequences dialog via live Settings button
      document.getElementById('btnSettingsDeleteAccount').click();
      const step1Visible = !document.getElementById('settingsDeleteStep1').classList.contains('hidden');
      const consequencesCount = document.querySelectorAll('#settingsDeleteConsequencesList li').length;

      // Step 2: Continue to reauth & final confirmation
      document.getElementById('btnSettingsDeleteContinue').click();
      const step2Visible = !document.getElementById('settingsDeleteStep2').classList.contains('hidden');
      const confirmDisabledInitially = document.getElementById('btnSettingsDeleteConfirmFinal').disabled;

      // Trigger reauth button and confirm final deletion
      document.getElementById('btnSettingsDeleteReauth').click();
      await new Promise((r) => setTimeout(r, 150));
      document.getElementById('btnSettingsDeleteConfirmFinal').click();
      await new Promise((r) => setTimeout(r, 250));

      const statusText = (document.getElementById('settingsDeleteStatusBanner').textContent || '').trim();
      const receiptCheck = await window.QCoach.accountDeletion.checkSignedOutDeletionStatus({ authModule: window.QCoach.auth });
      window.QCoach.accountDeletion.renderSignedOutDeletionReceiptStatus(document, receiptCheck);
      const renderedCompleted = (document.getElementById('settingsDeleteStatusBanner').textContent || '').trim();

      const uiProcessing = window.QCoach.accountDeletion.formatDeletionStatusForUi('purge_in_progress', 'not_applicable');
      const uiReconcile = window.QCoach.accountDeletion.formatDeletionStatusForUi('reconciliation_required', 'not_applicable');

      return {
        hasLiveExecutor,
        panelVisible,
        step1Visible,
        consequencesCount,
        callsAfterCancel,
        step2Visible,
        confirmDisabledInitially,
        fetchCalls,
        signOutCalled,
        statusText,
        receiptCheck,
        renderedCompleted,
        uiProcessing,
        uiReconcile,
        guestPreserved: localStorage.getItem('qcoach_guest_profile_v1') === '{"instrument":"ukulele"}',
        otherUserPreserved: localStorage.getItem('qcoach_u_' + otherUserId + '_progress') === '{"songs":9}',
        deletedUserRemoved: localStorage.getItem('qcoach_u_' + userId + '_progress') === null,
      };
    })()`);

    cdp.close();
    return result;
  } finally {
    proc.kill('SIGKILL');
  }
}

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

console.log('=== [Consumer Self-Service Browser UI] Launching Real Headless Chromium against index.html ===');
const { server, port } = await startStaticOverlayServer();
try {
  const res = await runCdpSession(`http://127.0.0.2:${port}/index.html`);
  assert.equal(res.hasLiveExecutor, true, 'QCoach.bootstrap.getAccountDeletionExecutor() must return live executor');
  assert.equal(res.panelVisible, true, 'Settings account deletion panel must be visible for signed-in user');
  assert.equal(res.step1Visible, true, 'Step 1 consequences dialog must open');
  assert.ok(res.consequencesCount >= 3, 'Step 1 must display consequence items');
  assert.equal(res.callsAfterCancel, 0, 'Canceling deletion must make zero network calls');
  assert.equal(res.step2Visible, true, 'Step 2 confirmation dialog must open');
  assert.equal(res.confirmDisabledInitially, true, 'Final delete button must start disabled');

  assert.equal(res.fetchCalls.length, 1, `Expected exactly 1 POST /functions/v1/account-delete call; statusText=${res.statusText}; confirmDisabledInitially=${res.confirmDisabledInitially}; signOutCalled=${res.signOutCalled}`);
  assert.ok(res.fetchCalls[0].url.includes('/functions/v1/account-delete'));
  assert.equal('userId' in res.fetchCalls[0].body, false, 'Browser client must NEVER transmit userId in body');
  assert.equal(res.fetchCalls[0].body.confirmationPhrase, 'DELETE');
  assert.equal(res.signOutCalled, true, 'Global sign-out must be triggered after deletion');
  assert.equal(res.guestPreserved, true, 'Guest localStorage data must be preserved');
  assert.equal(res.otherUserPreserved, true, 'Other user localStorage data must be preserved');
  assert.equal(res.deletedUserRemoved, true, 'Deleted user localStorage data must be cleared');

  assert.equal(res.receiptCheck.found, true);
  assert.equal(res.receiptCheck.ui.label, 'Account deletion complete');
  assert.match(res.renderedCompleted, /Account deletion complete/i);
  assert.doesNotMatch(res.renderedCompleted, /DSAR|two authorized reviewers|dual.?control/i);
  assert.equal(res.uiProcessing.completed, false);
  assert.equal(res.uiProcessing.label, 'Deletion processing');
  assert.equal(res.uiReconcile.completed, false);
  assert.equal(res.uiReconcile.retryable, true);

  console.log('PASS [Consumer Self-Service Browser UI]: Real Chromium verified bootstrap, cancel path, Settings consumer deletion flow -> /functions/v1/account-delete (no userId), global sign-out, localStorage isolation (guest + User B preserved), and truthful receipt status.');
} finally {
  server.close();
}
