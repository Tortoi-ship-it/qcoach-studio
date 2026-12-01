/**
 * QCoach Studio — Diagnostics & Error Handling Module (M1.2)
 * Provides a bounded in-memory diagnostic ring buffer, safe execution wrappers,
 * and structured warning/error reporting without leaking sensitive credentials.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  const MAX_ENTRIES = 120;
  const entries = [];
  let globalHooksInstalled = false;

  function sanitizeDetail(detail) {
    if (detail === null || detail === undefined) return null;
    if (detail instanceof Error) {
      return { name: detail.name, message: String(detail.message || '') };
    }
    if (typeof detail === 'string') {
      return detail.replace(/sb_secret_[A-Za-z0-9_\-]+/g, '[REDACTED]');
    }
    if (typeof detail === 'object') {
      const out = {};
      for (const key of Object.keys(detail)) {
        if (/secret|password|token|authorization/i.test(key)) {
          out[key] = '[REDACTED]';
        } else {
          const val = detail[key];
          out[key] = typeof val === 'string'
            ? val.replace(/sb_secret_[A-Za-z0-9_\-]+/g, '[REDACTED]')
            : val;
        }
      }
      return out;
    }
    return detail;
  }

  function record(level, source, message, detail) {
    const entry = {
      ts: new Date().toISOString(),
      level: level || 'info',
      source: String(source || 'app'),
      message: String(message || ''),
      detail: sanitizeDetail(detail)
    };
    entries.push(entry);
    if (entries.length > MAX_ENTRIES) {
      entries.shift();
    }
    return entry;
  }

  function info(source, message, detail) {
    return record('info', source, message, detail);
  }

  function warn(source, message, detail) {
    const entry = record('warn', source, message, detail);
    if (typeof console !== 'undefined' && typeof console.warn === 'function') {
      console.warn(`[QCoach:${entry.source}] ${entry.message}`, entry.detail || '');
    }
    return entry;
  }

  function error(source, message, detail) {
    const entry = record('error', source, message, detail);
    if (typeof console !== 'undefined' && typeof console.error === 'function') {
      console.error(`[QCoach:${entry.source}] ${entry.message}`, entry.detail || '');
    }
    return entry;
  }

  function safeRun(source, fn, fallbackValue) {
    try {
      return fn();
    } catch (err) {
      error(source, err && err.message ? err.message : 'Unhandled error', err);
      return fallbackValue;
    }
  }

  function getEntries(filterLevel) {
    if (!filterLevel) return entries.slice();
    return entries.filter((e) => e.level === filterLevel);
  }

  function clear() {
    entries.length = 0;
  }

  function installGlobalErrorHandlers() {
    if (globalHooksInstalled || typeof root.addEventListener !== 'function') return;
    globalHooksInstalled = true;
    root.addEventListener('error', (ev) => {
      error('window', ev && ev.message ? ev.message : 'Uncaught runtime error', {
        filename: ev && ev.filename ? ev.filename : '',
        lineno: ev && ev.lineno ? ev.lineno : 0
      });
    });
    root.addEventListener('unhandledrejection', (ev) => {
      const reason = ev && ev.reason;
      error('promise', reason && reason.message ? reason.message : 'Unhandled promise rejection', reason);
    });
  }

  const diagnosticsModule = Object.freeze({
    record,
    info,
    warn,
    error,
    safeRun,
    getEntries,
    clear,
    installGlobalErrorHandlers
  });

  QCoach.diagnostics = diagnosticsModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = diagnosticsModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
