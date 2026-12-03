/**
 * QCoach Studio — M5 Motivation & Achievements UI Renderer & Accessible Modal Controller
 *
 * Remediation (`7.5.1-m5`) P1-B & P2-B:
 * - Truthful sync label: distinguishes local-pending signed-in awards ("Pending sync (self-reported)")
 *   from server-persisted awards ("Synced (self-reported)" / "Server-validated activity").
 * - Complete accessible modal focus controller (`createAchievementModalController`):
 *     * Captures invoking element before open
 *     * Moves focus into the modal heading or first interactive control
 *     * Traps Tab / Shift+Tab inside the modal while open
 *     * Marks background container `inert` & `aria-hidden="true"` while open
 *     * Restores focus to the invoking element on Escape or Close
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  const announcedAwardKeys = new Set();

  function getCatalogue() {
    if (QCoach.achievementCatalogue) return QCoach.achievementCatalogue;
    if (typeof require === 'function') return require('./achievement-catalogue.js');
    return null;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderTrustBadgeHtml(trustClass, origin, syncState) {
    const cat = getCatalogue();
    const info = cat ? cat.getTrustDisplay(trustClass) : { icon: '📱', label: 'On this device', code: 'guest_local' };
    let label = info.label;
    let icon = info.icon;
    // Truthful distinction (P1-B / R-02): a local-only signed-in award is NOT yet synced
    if (trustClass === 'client_reported' && syncState === 'local_pending') {
      label = 'Pending sync (self-reported)';
      icon = '⏳';
    }
    const originSuffix = (origin === 'guest_local' && trustClass !== 'guest_local') ? ' · Imported from guest' : '';
    return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-zinc-900 border border-[#2C2C2E] text-[10px] font-mono font-semibold text-qtext" data-trust-class="${escapeHtml(info.code)}" data-sync-state="${escapeHtml(syncState || info.code)}" title="${escapeHtml(info.description)}"><span aria-hidden="true">${escapeHtml(icon)}</span><span>${escapeHtml(label + originSuffix)}</span></span>`;
  }

  function formatSyncStatusBanner(snapshot, uiState) {
    if (uiState === 'account_switching' || uiState === 'loading') {
      return {
        state: 'account_switching',
        icon: '⏳',
        text: 'Updating achievements for this account…',
        showRetry: false
      };
    }
    if (snapshot.isGuest) {
      return {
        state: 'guest_local',
        icon: '📱',
        text: 'On this device — guest achievements stay local unless you sign in and choose to import them.',
        showRetry: false
      };
    }
    const diag = snapshot.syncDiagnostics || {};
    if (diag.state === 'offline_pending' || snapshot.pendingOutboxCount > 0) {
      const n = Number(snapshot.pendingOutboxCount) || 0;
      if (diag.state === 'sync_failed') {
        return {
          state: 'sync_failed',
          icon: '⚠️',
          text: `Sync paused (${n} pending). Retry safely — duplicate awards are prevented.`,
          showRetry: true
        };
      }
      return {
        state: 'offline_pending',
        icon: '📶',
        text: n > 0
          ? `Offline / pending sync (${n} activity event${n === 1 ? '' : 's'} queued for this account).`
          : 'Offline — progress is saved locally and will sync when back online.',
        showRetry: false
      };
    }
    if (diag.state === 'sync_failed') {
      return {
        state: 'sync_failed',
        icon: '⚠️',
        text: `Sync could not complete${diag.lastError ? ': ' + diag.lastError : ''}. Retry safely without duplicating awards.`,
        showRetry: true
      };
    }
    return {
      state: 'synced',
      icon: '☁️',
      text: 'Account achievements synced. Activity validation confirms record corroboration, not independent performance verification.',
      showRetry: false
    };
  }

  function renderConsistencyStripHtml(consistency, legacyStreak) {
    const c = consistency || {};
    const curStreak = Number(c.currentStreakDays) || 0;
    const bestStreak = c.bestStreakDays !== null && c.bestStreakDays !== undefined ? Number(c.bestStreakDays) : null;
    const d7 = Number(c.qualifyingDaysLast7) || 0;
    const d30 = Number(c.qualifyingDaysLast30) || 0;
    const total = Number(c.totalQualifyingDays) || 0;

    const legacyNote = legacyStreak
      ? `<p class="text-[11px] text-qmuted mt-1">Legacy streak on record: ${escapeHtml(legacyStreak.count)} day(s) (${escapeHtml(legacyStreak.provenance)}). New qualifying practice days begin your M5 consistency history.</p>`
      : '';

    return `
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2" aria-label="Practice consistency metrics">
        <div class="rounded-xl p-2.5 bg-[#121212] border border-[#2C2C2E]">
          <div class="text-[10px] font-mono uppercase text-qmuted">Current Streak</div>
          <div class="text-sm font-black text-qtext" data-m5-metric="current-streak">${curStreak} ${curStreak === 1 ? 'day' : 'days'}</div>
        </div>
        <div class="rounded-xl p-2.5 bg-[#121212] border border-[#2C2C2E]">
          <div class="text-[10px] font-mono uppercase text-qmuted">Best Streak</div>
          <div class="text-sm font-black text-qtext" data-m5-metric="best-streak">${bestStreak !== null ? `${bestStreak} ${bestStreak === 1 ? 'day' : 'days'}` : 'Building history'}</div>
        </div>
        <div class="rounded-xl p-2.5 bg-[#121212] border border-[#2C2C2E]">
          <div class="text-[10px] font-mono uppercase text-qmuted">Last 7 / 30 Days</div>
          <div class="text-sm font-black text-qtext" data-m5-metric="days-7-30">${d7} / ${d30} days</div>
        </div>
        <div class="rounded-xl p-2.5 bg-[#121212] border border-[#2C2C2E]">
          <div class="text-[10px] font-mono uppercase text-qmuted">Total Qualifying</div>
          <div class="text-sm font-black text-qtext" data-m5-metric="total-days">${total} ${total === 1 ? 'day' : 'days'}</div>
        </div>
      </div>
      ${legacyNote}
    `;
  }

  function renderAwardCardHtml(award) {
    const instBadge = award.instrumentId
      ? `<span class="px-1.5 py-0.5 rounded bg-zinc-900 border border-[#2C2C2E] text-[10px] font-mono uppercase text-cyan-300">${escapeHtml(award.instrumentId)}</span>`
      : `<span class="px-1.5 py-0.5 rounded bg-zinc-900 border border-[#2C2C2E] text-[10px] font-mono uppercase text-amber-300">Account</span>`;
    const dateStr = award.localDate || (award.awardedAt ? String(award.awardedAt).slice(0, 10) : '');

    return `
      <article class="rounded-xl p-3 bg-[#121212] border border-[#2C2C2E] space-y-1.5" data-award-key="${escapeHtml(award.awardKey)}" data-achievement-id="${escapeHtml(award.achievementId)}">
        <div class="flex flex-wrap items-center justify-between gap-1.5">
          <div class="flex flex-wrap items-center gap-1.5">
            <h3 class="text-xs font-black text-qtext">${escapeHtml(award.title)}</h3>
            ${instBadge}
          </div>
          ${renderTrustBadgeHtml(award.trustClass, award.origin, award.syncState)}
        </div>
        <p class="text-[11px] text-qtext/90 leading-snug">${escapeHtml(award.rationale)}</p>
        <div class="flex flex-wrap items-center justify-between gap-1 text-[10px] text-qmuted">
          <span>Evidence: ${escapeHtml(award.evidenceBasis || 'Qualifying practice activity')}</span>
          ${dateStr ? `<time datetime="${escapeHtml(dateStr)}">${escapeHtml(dateStr)}</time>` : ''}
        </div>
      </article>
    `;
  }

  function renderProgressItemHtml(item) {
    return `
      <li class="rounded-lg px-2.5 py-2 bg-[#121212] border border-[#2C2C2E] text-[11px] text-qmuted flex items-center justify-between gap-2">
        <span>${escapeHtml(item.remainingText || 'Keep practising to unlock your next milestone.')}</span>
        ${typeof item.currentCount === 'number' && typeof item.requiredCount === 'number'
          ? `<span class="font-mono font-bold text-cyan-300 shrink-0">${item.currentCount}/${item.requiredCount}</span>`
          : ''}
      </li>
    `;
  }

  function renderDashboardSectionHtml(snapshot, opts) {
    const o = opts || {};
    const uiState = o.uiState || null;
    const syncInfo = formatSyncStatusBanner(snapshot, uiState);
    const awards = Array.isArray(snapshot.awards) ? snapshot.awards : [];
    const progress = Array.isArray(snapshot.progress) ? snapshot.progress : [];
    const guestImport = o.guestImportSummary || null;

    let bodyHtml = '';
    if (uiState === 'account_switching' || uiState === 'loading') {
      bodyHtml = `<p class="text-xs text-qmuted py-2" role="status">Loading achievements for your active account and instrument…</p>`;
    } else if (uiState === 'empty_unsupported_evidence') {
      bodyHtml = `<p class="text-xs text-qmuted py-2">Comparable evidence is not yet available for this task or instrument mode. Complete supported guided drills or independent checks to build measurable progress.</p>`;
    } else if (awards.length === 0) {
      bodyHtml = `
        <div class="rounded-xl p-3 bg-[#121212] border border-[#2C2C2E] space-y-1">
          <p class="text-xs font-bold text-qtext">Your progress starts with your first completed practice.</p>
          <p class="text-[11px] text-qmuted">Complete drills, independent checks, or personalised practice blocks at your own pace to earn transparent musical milestones and personal bests.</p>
        </div>
      `;
    } else {
      const topAwards = awards.slice(0, 4);
      bodyHtml = `<div class="grid grid-cols-1 sm:grid-cols-2 gap-2">${topAwards.map(renderAwardCardHtml).join('')}</div>`;
    }

    const importBannerHtml = (guestImport && guestImport.available)
      ? `
        <div class="rounded-xl p-2.5 bg-emerald-500/10 border border-emerald-500/35 flex flex-wrap items-center justify-between gap-2" data-m5-guest-import="available">
          <p class="text-[11px] text-qtext">Found ${guestImport.awardCount} guest achievement(s) on this device. You can optionally import them into your account (kept marked as guest-origin, self-reported).</p>
          <button id="btnM5ImportGuestAwards" type="button" class="min-h-[32px] px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-black focus:outline-none focus:ring-2 focus:ring-emerald-300">Import Guest Awards</button>
        </div>
      `
      : '';

    const progressHtml = progress.length > 0
      ? `
        <div class="space-y-1.5">
          <h3 class="text-[11px] font-mono uppercase font-bold text-qmuted">Next Milestones</h3>
          <ul class="space-y-1.5">${progress.slice(0, 3).map(renderProgressItemHtml).join('')}</ul>
        </div>
      `
      : '';

    const retryBtnHtml = syncInfo.showRetry
      ? `<button id="btnM5RetrySync" type="button" class="min-h-[30px] px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 text-[11px] font-bold focus:outline-none focus:ring-2 focus:ring-amber-300">Retry Sync</button>`
      : '';

    return `
      <div class="space-y-3" data-m5-ui-state="${escapeHtml(uiState || (awards.length ? 'unlocked' : 'empty'))}">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2">
            <h2 class="text-xs font-mono font-black uppercase text-amber-300">🏅 Motivation &amp; Achievements</h2>
            <span class="px-2 py-0.5 rounded-md bg-zinc-900 border border-[#2C2C2E] text-[10px] font-mono font-bold text-qtext">${awards.length} Earned</span>
          </div>
          <div class="flex items-center gap-2">
            ${retryBtnHtml}
            <button id="btnM5OpenDetail" type="button" class="min-h-[32px] px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-[#2C2C2E] text-qtext text-[11px] font-bold focus:outline-none focus:ring-2 focus:ring-amber-300">View Details</button>
          </div>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] text-qmuted bg-[#121212] border border-[#2C2C2E] rounded-lg px-2.5 py-1.5" data-m5-sync-state="${escapeHtml(syncInfo.state)}">
          <span><span aria-hidden="true">${escapeHtml(syncInfo.icon)}</span> ${escapeHtml(syncInfo.text)}</span>
        </div>
        ${importBannerHtml}
        ${renderConsistencyStripHtml(snapshot.consistency, snapshot.legacyStreak)}
        ${bodyHtml}
        ${progressHtml}
      </div>
    `;
  }

  function announceNewUnlocksOnce(awards, liveRegionEl) {
    const newlyAnnounced = [];
    const list = Array.isArray(awards) ? awards : [];
    for (const a of list) {
      if (!a || !a.awardKey) continue;
      if (announcedAwardKeys.has(a.awardKey)) continue;
      announcedAwardKeys.add(a.awardKey);
      newlyAnnounced.push(a);
    }
    if (liveRegionEl && newlyAnnounced.length > 0) {
      const first = newlyAnnounced[0];
      liveRegionEl.textContent = newlyAnnounced.length === 1
        ? `Achievement unlocked: ${first.title}. ${first.rationale}`
        : `${newlyAnnounced.length} achievements unlocked, including ${first.title}.`;
    }
    return newlyAnnounced;
  }

  function resetAnnouncedUnlocksForTests() {
    announcedAwardKeys.clear();
  }

  // =========================================================================
  // P2-B / R-10: ACCESSIBLE ACHIEVEMENT DETAIL MODAL FOCUS CONTROLLER
  // =========================================================================

  const FOCUSABLE_SELECTOR = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  function getFocusableElements(container) {
    if (!container || typeof container.querySelectorAll !== 'function') return [];
    const nodes = Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR));
    return nodes.filter((el) => {
      if (!el) return false;
      if (el.disabled) return false;
      if (el.classList && el.classList.contains('hidden')) return false;
      return true;
    });
  }

  function createAchievementModalController(opts) {
    const o = opts || {};
    const modalEl = o.modalEl;
    const dialogEl = o.dialogEl || modalEl;
    const headingEl = o.headingEl || null;
    const closeBtnEl = o.closeBtnEl || null;
    const backgroundEl = o.backgroundEl || null;
    const doc = o.documentObj || (typeof document !== 'undefined' ? document : null);

    let isOpen = false;
    let invokingElement = null;

    function setBackgroundInert(flag) {
      if (!backgroundEl) return;
      if (flag) {
        backgroundEl.setAttribute('aria-hidden', 'true');
        backgroundEl.inert = true;
      } else {
        backgroundEl.removeAttribute('aria-hidden');
        backgroundEl.inert = false;
      }
    }

    function open(triggerEl) {
      invokingElement = triggerEl || (doc && doc.activeElement) || null;
      isOpen = true;
      if (modalEl && modalEl.classList) modalEl.classList.remove('hidden');
      setBackgroundInert(true);

      const focusables = getFocusableElements(dialogEl);
      const initialTarget = (headingEl && typeof headingEl.focus === 'function')
        ? headingEl
        : (focusables[0] || closeBtnEl);
      if (initialTarget && typeof initialTarget.focus === 'function') {
        initialTarget.focus();
      }
      return { isOpen, focusedElement: initialTarget || null };
    }

    function close() {
      if (!isOpen) return { isOpen: false, restoredTo: null };
      isOpen = false;
      if (modalEl && modalEl.classList) modalEl.classList.add('hidden');
      setBackgroundInert(false);

      const target = invokingElement;
      invokingElement = null;
      if (target && typeof target.focus === 'function') {
        target.focus();
      }
      return { isOpen: false, restoredTo: target || null };
    }

    function handleKeydown(ev) {
      if (!isOpen || !ev) return false;
      if (ev.key === 'Escape') {
        if (typeof ev.preventDefault === 'function') ev.preventDefault();
        close();
        return true;
      }
      if (ev.key === 'Tab') {
        const focusables = getFocusableElements(dialogEl);
        if (focusables.length === 0) {
          if (typeof ev.preventDefault === 'function') ev.preventDefault();
          return true;
        }
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = doc && doc.activeElement;

        if (ev.shiftKey) {
          if (active === first || !focusables.includes(active)) {
            if (typeof ev.preventDefault === 'function') ev.preventDefault();
            if (typeof last.focus === 'function') last.focus();
            return true;
          }
        } else {
          if (active === last || !focusables.includes(active)) {
            if (typeof ev.preventDefault === 'function') ev.preventDefault();
            if (typeof first.focus === 'function') first.focus();
            return true;
          }
        }
      }
      return false;
    }

    return Object.freeze({
      open,
      close,
      handleKeydown,
      isOpen: () => isOpen,
      getInvokingElement: () => invokingElement
    });
  }

  const uiModule = Object.freeze({
    renderTrustBadgeHtml,
    formatSyncStatusBanner,
    renderConsistencyStripHtml,
    renderAwardCardHtml,
    renderDashboardSectionHtml,
    announceNewUnlocksOnce,
    resetAnnouncedUnlocksForTests,
    createAchievementModalController
  });

  QCoach.achievementUi = uiModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = uiModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
