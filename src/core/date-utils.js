/**
 * QCoach Studio — Local Calendar Date Utilities (M1.2)
 * Preserves M0 local-timezone calendar-day semantics (no UTC toISOString() drift
 * or fixed 86400000ms DST boundary bugs).
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  function getLocalDateKey(dateObj) {
    const d = (dateObj instanceof Date)
      ? dateObj
      : (dateObj !== undefined ? new Date(dateObj) : new Date());
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function getPreviousLocalDateKey(dateKeyOrDate) {
    let d;
    if (typeof dateKeyOrDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateKeyOrDate)) {
      const parts = dateKeyOrDate.split('-').map(Number);
      d = new Date(parts[0], parts[1] - 1, parts[2]);
    } else {
      const src = (dateKeyOrDate instanceof Date)
        ? dateKeyOrDate
        : (dateKeyOrDate !== undefined ? new Date(dateKeyOrDate) : new Date());
      d = new Date(src.getFullYear(), src.getMonth(), src.getDate());
    }
    d.setDate(d.getDate() - 1);
    return getLocalDateKey(d);
  }

  const dateUtils = Object.freeze({
    getLocalDateKey,
    getPreviousLocalDateKey
  });

  QCoach.dateUtils = dateUtils;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = dateUtils;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
