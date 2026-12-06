/**
 * QCoach Studio — M6.3 Onboarding & Subscription Funnel Insights (Read-Only Engine)
 *
 * Governance & Scope:
 * - Uses ONLY approved existing M6.1 analytics events (no new events, tracking calls,
 *   schema changes, or migrations).
 * - Pure, deterministic, read-only computation: zero network calls, zero localStorage
 *   writes, zero telemetry emission, zero changes to M6.1 consent/retention or M6.2 insights.
 * - Guest events are strictly excluded (guests remain 100% local_only).
 * - Prohibited metadata keys are rejected using M6.1's recursive guard.
 * - Subscription-intent and paid-subscription stages are explicitly reported as an
 *   unsupported M6.1 taxonomy gap — never inferred or misrepresented as paid completion.
 * - Internal analytics summary renderer is NOT exposed in learner-facing navigation.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  const ENGINE_VERSION = 'm6.3.0';

  const APPROVED_M6_1_EVENTS = Object.freeze([
    'practice.session_started',
    'practice.active_segment_completed',
    'practice.drill_completed',
    'practice.song_completed',
    'practice.challenge_completed',
    'progress.grade_promoted',
    'progress.instrument_switched',
    'onboarding.started',
    'onboarding.instrument_confirmed',
    'onboarding.completed',
    'onboarding.first_practice_activated',
    'practice.attempt_exited_early',
    'audio.mic_friction_observed'
  ]);

  const APPROVED_INSTRUMENTS = Object.freeze([
    'ukulele', 'guitar', 'piano', 'bass', 'harmonica', 'harmonium'
  ]);

  const FORBIDDEN_METADATA_KEYS = Object.freeze([
    'email', 'display_name', 'phone', 'ip', 'ip_address',
    'lyric', 'lyrics', 'lyric_hint', 'raw_audio', 'audio_buffer',
    'title', 'entity_title', 'free_text', 'notes'
  ]);

  const ONBOARDING_FUNNEL_STAGES = Object.freeze([
    Object.freeze({
      index: 0,
      id: 'onboarding_started',
      label: 'Onboarding Started',
      eventName: 'onboarding.started',
      supported: true
    }),
    Object.freeze({
      index: 1,
      id: 'instrument_confirmed',
      label: 'Instrument Confirmed',
      eventName: 'onboarding.instrument_confirmed',
      supported: true
    }),
    Object.freeze({
      index: 2,
      id: 'onboarding_completed',
      label: 'Onboarding Completed',
      eventName: 'onboarding.completed',
      supported: true
    }),
    Object.freeze({
      index: 3,
      id: 'first_practice_activated',
      label: 'First Practice Activated',
      eventName: 'onboarding.first_practice_activated',
      supported: true
    })
  ]);

  const ONBOARDING_STAGE_INDEX_BY_EVENT = Object.freeze({
    'onboarding.started': 0,
    'onboarding.instrument_confirmed': 1,
    'onboarding.completed': 2,
    'onboarding.first_practice_activated': 3
  });

  const SUBSCRIPTION_FUNNEL_SPEC = Object.freeze({
    funnelId: 'subscription_intent',
    title: 'Subscription-Intent & Paid Conversion Funnel',
    supported: false,
    status: 'unsupported_taxonomy_gap',
    paidCompletionClaimable: false,
    reason: 'No subscription-intent, upgrade-prompt, checkout, or paid-conversion events exist in the approved M6.1 event taxonomy.',
    nonMisrepresentationRule: 'Subscription intent, plan catalogue display, billing boundary views, or incomplete event sequences must never be inferred or reported as paid subscription completion.',
    requiredApproval: 'Requires a separately approved taxonomy/migration change before any subscription funnel metrics can be collected or reported.',
    stages: Object.freeze([
      Object.freeze({
        index: 0,
        id: 'upgrade_intent_viewed',
        label: 'Upgrade / Plan Intent Viewed',
        eventName: null,
        supported: false,
        status: 'unsupported_missing_event'
      }),
      Object.freeze({
        index: 1,
        id: 'checkout_initiated',
        label: 'Checkout / Subscription Intent Initiated',
        eventName: null,
        supported: false,
        status: 'unsupported_missing_event'
      }),
      Object.freeze({
        index: 2,
        id: 'paid_subscription_activated',
        label: 'Paid Subscription Completed (Authoritative Billing)',
        eventName: null,
        supported: false,
        status: 'unsupported_missing_event'
      })
    ])
  });

  function getAnalyticsModule() {
    if (QCoach && QCoach.analytics) return QCoach.analytics;
    if (typeof require === 'function') {
      try { return require('./analytics-client.js'); } catch (_) {}
    }
    return null;
  }

  function getApprovedEventSet() {
    const mod = getAnalyticsModule();
    if (mod && Array.isArray(mod.ALLOWED_EVENT_NAMES) && mod.ALLOWED_EVENT_NAMES.length > 0) {
      return new Set(mod.ALLOWED_EVENT_NAMES);
    }
    return new Set(APPROVED_M6_1_EVENTS);
  }

  function containsForbiddenMetadata(val, depth) {
    const mod = getAnalyticsModule();
    if (mod && typeof mod.containsForbiddenMetadataKey === 'function') {
      return mod.containsForbiddenMetadataKey(val, 0);
    }
    const d = typeof depth === 'number' ? depth : 0;
    if (d > 32) return true;
    if (!val || typeof val !== 'object') return false;
    if (Array.isArray(val)) {
      for (let i = 0; i < val.length; i += 1) {
        if (containsForbiddenMetadata(val[i], d + 1)) return true;
      }
      return false;
    }
    for (const key of Object.keys(val)) {
      if (FORBIDDEN_METADATA_KEYS.includes(String(key).trim().toLowerCase())) {
        return true;
      }
      if (containsForbiddenMetadata(val[key], d + 1)) return true;
    }
    return false;
  }

  function parseTimestampMs(raw) {
    if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
    if (typeof raw !== 'string' || !raw.trim()) return null;
    const ms = Date.parse(raw);
    return Number.isFinite(ms) ? ms : null;
  }

  function isGuestOrUnscopedRecord(ev) {
    if (!ev || typeof ev !== 'object') return true;
    if (ev.is_guest === true || ev.isGuest === true) return true;
    const scope = String(ev.scope || '').trim().toLowerCase();
    if (scope === 'local_only' || scope === 'guest') return true;
    const uid = String(ev.user_id || ev.userId || '').trim();
    if (!uid) return true;
    if (uid.toLowerCase() === 'guest' || uid.toLowerCase().startsWith('guest_')) return true;
    return false;
  }

  function compareNormalizedEvents(a, b) {
    if (a.occurredMs !== b.occurredMs) return a.occurredMs - b.occurredMs;
    const srvA = a.receivedMs !== null ? a.receivedMs : a.occurredMs;
    const srvB = b.receivedMs !== null ? b.receivedMs : b.occurredMs;
    if (a.sessionId === b.sessionId && a.clientSeqNum !== b.clientSeqNum) {
      return a.clientSeqNum - b.clientSeqNum;
    }
    if (srvA !== srvB) return srvA - srvB;
    if (a.sessionId !== b.sessionId) return a.sessionId < b.sessionId ? -1 : 1;
    if (a.clientSeqNum !== b.clientSeqNum) return a.clientSeqNum - b.clientSeqNum;
    if (a.clientEventId !== b.clientEventId) return a.clientEventId < b.clientEventId ? -1 : 1;
    return 0;
  }

  function isChronologicallyNonDecreasing(prevEv, nextEv) {
    if (!prevEv || !nextEv) return false;
    if (nextEv.occurredMs > prevEv.occurredMs) return true;
    if (nextEv.occurredMs < prevEv.occurredMs) return false;
    // Equal millisecond timestamp: require monotonic sequence when within same session
    if (prevEv.sessionId && nextEv.sessionId && prevEv.sessionId === nextEv.sessionId) {
      return nextEv.clientSeqNum >= prevEv.clientSeqNum;
    }
    return true;
  }

  function percentile(sortedNumbers, p) {
    if (!Array.isArray(sortedNumbers) || sortedNumbers.length === 0) return null;
    if (sortedNumbers.length === 1) return sortedNumbers[0];
    const idx = (sortedNumbers.length - 1) * p;
    const lo = Math.floor(idx);
    const hi = Math.ceil(idx);
    if (lo === hi) return sortedNumbers[lo];
    return Math.round(sortedNumbers[lo] + (sortedNumbers[hi] - sortedNumbers[lo]) * (idx - lo));
  }

  function summarizeDurations(deltas) {
    if (!Array.isArray(deltas) || deltas.length === 0) {
      return {
        status: 'insufficient_data',
        sampleCount: 0,
        medianMs: null,
        p75Ms: null,
        minMs: null,
        maxMs: null
      };
    }
    const sorted = deltas.slice().sort((a, b) => a - b);
    return {
      status: 'available',
      sampleCount: sorted.length,
      medianMs: percentile(sorted, 0.5),
      p75Ms: percentile(sorted, 0.75),
      minMs: sorted[0],
      maxMs: sorted[sorted.length - 1]
    };
  }

  function roundRate(num, den) {
    if (!den || den <= 0) return null;
    return Math.round((num / den) * 10000) / 10000;
  }

  function toUtcDateKey(ms) {
    return new Date(ms).toISOString().slice(0, 10);
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDurationShort(ms) {
    if (ms === null || ms === undefined || !Number.isFinite(ms)) return '—';
    if (ms < 1000) return `${Math.round(ms)} ms`;
    const sec = Math.round(ms / 1000);
    if (sec < 60) return `${sec}s`;
    const min = Math.floor(sec / 60);
    const remSec = sec % 60;
    if (min < 60) return remSec > 0 ? `${min}m ${remSec}s` : `${min}m`;
    const hrs = Math.floor(min / 60);
    const remMin = min % 60;
    return remMin > 0 ? `${hrs}h ${remMin}m` : `${hrs}h`;
  }

  function formatPct(rate) {
    if (rate === null || rate === undefined || !Number.isFinite(rate)) return '—';
    return `${(rate * 100).toFixed(1)}%`;
  }

  /**
   * Compute M6.3 Onboarding & Subscription Funnel Insights from an array of
   * account-scoped M6.1 analytics events.
   *
   * @param {Array<Object>} rawEvents - Approved M6.1 event records (e.g. from public.analytics_events)
   * @param {Object} [options]
   * @param {string|null} [options.authorizedUserId] - When set, restricts analysis strictly to this authenticated user_id
   * @param {string|null} [options.fromIso] - Optional inclusive UTC lower bound on client_occurred_at
   * @param {string|null} [options.toIso] - Optional inclusive UTC upper bound on client_occurred_at
   * @param {number} [options.minCohortSize=1] - Optional cohort suppression threshold (default 1)
   * @returns {Object} Deterministic funnel insights report
   */
  function computeFunnelInsights(rawEvents, options) {
    const opts = options || {};
    const list = Array.isArray(rawEvents) ? rawEvents : [];
    const approvedEvents = getApprovedEventSet();
    const authorizedUserId = opts.authorizedUserId ? String(opts.authorizedUserId).trim() : null;
    const fromMs = opts.fromIso ? parseTimestampMs(opts.fromIso) : null;
    const toMs = opts.toIso ? parseTimestampMs(opts.toIso) : null;
    const minCohortSize = (typeof opts.minCohortSize === 'number' && opts.minCohortSize >= 1)
      ? Math.floor(opts.minCohortSize)
      : 1;

    const excludedCounts = {
      malformed: 0,
      guestOrUnscoped: 0,
      unauthorizedAccountScope: 0,
      unapprovedEventName: 0,
      nonOnboardingApprovedEvent: 0,
      forbiddenMetadata: 0,
      invalidTimestamp: 0,
      outsideTimeWindow: 0,
      duplicateClientEventId: 0
    };

    const unapprovedEventNamesSeen = new Set();
    const candidates = [];

    for (let i = 0; i < list.length; i += 1) {
      const ev = list[i];
      if (!ev || typeof ev !== 'object' || Array.isArray(ev)) {
        excludedCounts.malformed += 1;
        continue;
      }

      if (isGuestOrUnscopedRecord(ev)) {
        excludedCounts.guestOrUnscoped += 1;
        continue;
      }

      const userId = String(ev.user_id || ev.userId).trim();
      if (authorizedUserId && userId !== authorizedUserId) {
        excludedCounts.unauthorizedAccountScope += 1;
        continue;
      }

      if (ev.metadata && containsForbiddenMetadata(ev.metadata, 0)) {
        excludedCounts.forbiddenMetadata += 1;
        continue;
      }

      const eventName = String(ev.event_name || ev.eventName || '').trim();
      if (!approvedEvents.has(eventName)) {
        excludedCounts.unapprovedEventName += 1;
        if (eventName) unapprovedEventNamesSeen.add(eventName);
        continue;
      }

      const occurredMs = parseTimestampMs(ev.client_occurred_at || ev.clientOccurredAt);
      if (occurredMs === null) {
        excludedCounts.invalidTimestamp += 1;
        continue;
      }

      if ((fromMs !== null && occurredMs < fromMs) || (toMs !== null && occurredMs > toMs)) {
        excludedCounts.outsideTimeWindow += 1;
        continue;
      }

      if (!Object.prototype.hasOwnProperty.call(ONBOARDING_STAGE_INDEX_BY_EVENT, eventName)) {
        excludedCounts.nonOnboardingApprovedEvent += 1;
        continue;
      }

      const clientEventId = String(ev.client_event_id || ev.clientEventId || '').trim();
      if (clientEventId.length < 4 || clientEventId.length > 128) {
        excludedCounts.malformed += 1;
        continue;
      }

      const sessionId = String(ev.session_id || ev.sessionId || '').trim();
      const rawSeq = ev.client_seq_num !== undefined ? ev.client_seq_num : ev.clientSeqNum;
      const clientSeqNum = Number.isFinite(Number(rawSeq)) && Number(rawSeq) >= 0 ? Math.floor(Number(rawSeq)) : 0;
      const receivedMs = parseTimestampMs(ev.server_received_at || ev.serverReceivedAt);
      const rawInst = ev.instrument_id !== undefined ? ev.instrument_id : ev.instrumentId;
      const normInst = rawInst ? String(rawInst).trim().toLowerCase() : null;
      const instrumentId = (normInst && APPROVED_INSTRUMENTS.includes(normInst)) ? normInst : null;
      const appVersion = String(ev.app_version || ev.appVersion || 'unknown').trim() || 'unknown';

      candidates.push({
        userId,
        clientEventId,
        eventName,
        stageIndex: ONBOARDING_STAGE_INDEX_BY_EVENT[eventName],
        occurredMs,
        receivedMs,
        sessionId,
        clientSeqNum,
        instrumentId,
        appVersion
      });
    }

    // Deterministic global sort before deduplication on (user_id, client_event_id)
    candidates.sort((a, b) => {
      if (a.userId !== b.userId) return a.userId < b.userId ? -1 : 1;
      return compareNormalizedEvents(a, b);
    });

    const seenEventKeys = new Set();
    const eventsByUser = new Map();

    for (let i = 0; i < candidates.length; i += 1) {
      const c = candidates[i];
      const dedupeKey = `${c.userId}::${c.clientEventId}`;
      if (seenEventKeys.has(dedupeKey)) {
        excludedCounts.duplicateClientEventId += 1;
        continue;
      }
      seenEventKeys.add(dedupeKey);
      if (!eventsByUser.has(c.userId)) eventsByUser.set(c.userId, []);
      eventsByUser.get(c.userId).push(c);
    }

    // Per-stage counters and transition durations
    const observedCounts = [0, 0, 0, 0];
    const strictCounts = [0, 0, 0, 0];
    const transitionDeltas = [[], [], []]; // 0->1, 1->2, 2->3
    const endToEndDeltas = []; // 0->3

    const incompleteJourneys = {
      missingPriorStageUsers: 0,
      outOfOrderUsers: 0,
      repeatedStageEvents: 0
    };

    const instrumentCohortsMap = new Map();
    const entryDateCohortsMap = new Map();
    const appVersionCohortsMap = new Map();

    function ensureCohort(map, key) {
      if (!map.has(key)) {
        map.set(key, {
          key,
          startedUsers: 0,
          completedUsers: 0,
          activatedUsers: 0
        });
      }
      return map.get(key);
    }

    const sortedUserIds = Array.from(eventsByUser.keys()).sort();

    for (let u = 0; u < sortedUserIds.length; u += 1) {
      const uid = sortedUserIds[u];
      const uEvents = eventsByUser.get(uid);
      uEvents.sort(compareNormalizedEvents);

      // Earliest observed occurrence per stage (never backfills missing stages)
      const earliestByStage = [null, null, null, null];
      for (let i = 0; i < uEvents.length; i += 1) {
        const ev = uEvents[i];
        if (earliestByStage[ev.stageIndex] === null) {
          earliestByStage[ev.stageIndex] = ev;
        } else {
          incompleteJourneys.repeatedStageEvents += 1;
        }
      }

      // Observed counts (independent of prior stages)
      for (let s = 0; s < 4; s += 1) {
        if (earliestByStage[s] !== null) {
          observedCounts[s] += 1;
        }
      }

      // Check for missing prior stages (emitted stage k without emitting all 0..k-1)
      let userHasMissingPrior = false;
      for (let s = 1; s < 4; s += 1) {
        if (earliestByStage[s] !== null) {
          for (let prev = 0; prev < s; prev += 1) {
            if (earliestByStage[prev] === null) {
              userHasMissingPrior = true;
              break;
            }
          }
        }
        if (userHasMissingPrior) break;
      }
      if (userHasMissingPrior) {
        incompleteJourneys.missingPriorStageUsers += 1;
      }

      // Check for out-of-order timestamps between any consecutive observed stages
      let userHasOutOfOrder = false;
      for (let s = 1; s < 4; s += 1) {
        if (earliestByStage[s] !== null && earliestByStage[s - 1] !== null) {
          if (!isChronologicallyNonDecreasing(earliestByStage[s - 1], earliestByStage[s])) {
            userHasOutOfOrder = true;
            break;
          }
        }
      }
      if (userHasOutOfOrder) {
        incompleteJourneys.outOfOrderUsers += 1;
      }

      // Strict sequential funnel progression starting at Stage 0 (onboarding.started)
      const strictStageEvents = [null, null, null, null];
      if (earliestByStage[0] !== null) {
        strictStageEvents[0] = earliestByStage[0];
        strictCounts[0] += 1;

        for (let s = 1; s < 4; s += 1) {
          const prevEv = strictStageEvents[s - 1];
          const currEv = earliestByStage[s];
          if (prevEv && currEv && isChronologicallyNonDecreasing(prevEv, currEv)) {
            strictStageEvents[s] = currEv;
            strictCounts[s] += 1;
            const delta = Math.max(0, currEv.occurredMs - prevEv.occurredMs);
            transitionDeltas[s - 1].push(delta);
          } else {
            break;
          }
        }

        if (strictStageEvents[3] !== null) {
          endToEndDeltas.push(Math.max(0, strictStageEvents[3].occurredMs - strictStageEvents[0].occurredMs));
        }

        // Cohort attribution (only for users who actually entered Stage 0)
        const instAttr = (earliestByStage[1] && earliestByStage[1].instrumentId)
          || earliestByStage[0].instrumentId
          || 'unassigned';
        const instCohort = ensureCohort(instrumentCohortsMap, instAttr);
        instCohort.startedUsers += 1;
        if (strictStageEvents[2]) instCohort.completedUsers += 1;
        if (strictStageEvents[3]) instCohort.activatedUsers += 1;

        const dateKey = toUtcDateKey(strictStageEvents[0].occurredMs);
        const dateCohort = ensureCohort(entryDateCohortsMap, dateKey);
        dateCohort.startedUsers += 1;
        if (strictStageEvents[2]) dateCohort.completedUsers += 1;
        if (strictStageEvents[3]) dateCohort.activatedUsers += 1;

        const verCohort = ensureCohort(appVersionCohortsMap, strictStageEvents[0].appVersion);
        verCohort.startedUsers += 1;
        if (strictStageEvents[2]) verCohort.completedUsers += 1;
        if (strictStageEvents[3]) verCohort.activatedUsers += 1;
      }
    }

    const stages = ONBOARDING_FUNNEL_STAGES.map((spec, idx) => {
      const prevStrict = idx === 0 ? null : strictCounts[idx - 1];
      const currStrict = strictCounts[idx];
      const dropOffCount = idx === 0 ? 0 : Math.max(0, prevStrict - currStrict);
      const stepConversionRate = idx === 0 ? (currStrict > 0 ? 1 : null) : roundRate(currStrict, prevStrict);
      const stepDropOffRate = idx === 0 ? (currStrict > 0 ? 0 : null) : roundRate(dropOffCount, prevStrict);
      const cumulativeConversionRate = idx === 0
        ? (currStrict > 0 ? 1 : null)
        : roundRate(currStrict, strictCounts[0]);

      return {
        index: spec.index,
        id: spec.id,
        label: spec.label,
        eventName: spec.eventName,
        supported: true,
        observedUsers: observedCounts[idx],
        strictConvertedUsers: currStrict,
        stepConversionRate,
        stepDropOffCount: dropOffCount,
        stepDropOffRate,
        cumulativeConversionRate,
        timeFromPreviousStage: idx === 0 ? null : summarizeDurations(transitionDeltas[idx - 1])
      };
    });

    function finalizeCohorts(map) {
      return Array.from(map.values())
        .sort((a, b) => (a.key < b.key ? -1 : (a.key > b.key ? 1 : 0)))
        .map((c) => {
          if (c.startedUsers < minCohortSize) {
            return {
              key: c.key,
              suppressed: true,
              suppressionReason: `below_min_cohort_size_${minCohortSize}`,
              startedUsers: null,
              completedUsers: null,
              activatedUsers: null,
              completionRate: null,
              activationRate: null
            };
          }
          return {
            key: c.key,
            suppressed: false,
            startedUsers: c.startedUsers,
            completedUsers: c.completedUsers,
            activatedUsers: c.activatedUsers,
            completionRate: roundRate(c.completedUsers, c.startedUsers),
            activationRate: roundRate(c.activatedUsers, c.startedUsers)
          };
        });
    }

    const totalEntered = strictCounts[0];
    const onboardingStatus = sortedUserIds.length === 0
      ? 'empty_no_events'
      : (totalEntered === 0 ? 'incomplete_missing_entry_stage' : 'available');

    return {
      engineVersion: ENGINE_VERSION,
      scope: {
        mode: authorizedUserId ? 'single_authorized_account' : 'authorized_aggregate',
        authorizedUserId: authorizedUserId || null,
        guestTelemetryIncluded: false,
        networkCallsMade: 0,
        storageWritesMade: 0
      },
      timeWindow: {
        fromIso: fromMs !== null ? new Date(fromMs).toISOString() : null,
        toIso: toMs !== null ? new Date(toMs).toISOString() : null,
        basis: 'client_occurred_at'
      },
      inputSummary: {
        rawEventsReceived: list.length,
        admittedOnboardingEvents: seenEventKeys.size,
        uniqueAccountsWithOnboardingEvents: sortedUserIds.length,
        excludedCounts,
        unapprovedEventNamesSeen: Array.from(unapprovedEventNamesSeen).sort()
      },
      onboardingFunnel: {
        funnelId: 'onboarding_activation',
        title: 'Onboarding & First-Practice Activation Funnel',
        supported: true,
        status: onboardingStatus,
        stages,
        summary: {
          enteredUsers: totalEntered,
          completedUsers: strictCounts[2],
          activatedUsers: strictCounts[3],
          onboardingCompletionRate: roundRate(strictCounts[2], totalEntered),
          overallActivationRate: roundRate(strictCounts[3], totalEntered),
          endToEndTimeToActivation: summarizeDurations(endToEndDeltas)
        },
        incompleteJourneys,
        cohorts: {
          minCohortSize,
          byInstrument: finalizeCohorts(instrumentCohortsMap),
          byEntryDateUtc: finalizeCohorts(entryDateCohortsMap),
          byAppVersion: finalizeCohorts(appVersionCohortsMap)
        }
      },
      subscriptionFunnel: SUBSCRIPTION_FUNNEL_SPEC
    };
  }

  /**
   * Restrained internal analytics summary HTML renderer.
   * Uses QCoach theme tokens and is NOT mounted in learner-facing navigation.
   *
   * @param {Object} report - Output of computeFunnelInsights()
   * @returns {string} HTML markup for internal inspection
   */
  function renderInternalFunnelSummaryHtml(report) {
    const r = report || computeFunnelInsights([]);
    const ob = r.onboardingFunnel;
    const sub = r.subscriptionFunnel;
    const statusLabel = ob.status === 'available'
      ? `${ob.summary.enteredUsers} account${ob.summary.enteredUsers === 1 ? '' : 's'} entered`
      : (ob.status === 'empty_no_events'
        ? 'No approved onboarding events in window'
        : 'Incomplete journeys only (missing onboarding.started)');

    const stageRows = ob.stages.map((s) => {
      const medianStr = s.timeFromPreviousStage
        ? (s.timeFromPreviousStage.status === 'available' ? formatDurationShort(s.timeFromPreviousStage.medianMs) : 'Insufficient data')
        : 'Entry stage';
      return `
        <tr data-funnel-stage="${escapeHtml(s.id)}">
          <td style="padding:0.55rem 0.65rem;border-top:1px solid var(--qc-color-border);font-weight:700;">${escapeHtml(s.label)}<div style="font-size:0.72rem;font-weight:500;color:var(--qc-color-muted);font-family:monospace;">${escapeHtml(s.eventName)}</div></td>
          <td style="padding:0.55rem 0.65rem;border-top:1px solid var(--qc-color-border);text-align:right;">${s.observedUsers}</td>
          <td style="padding:0.55rem 0.65rem;border-top:1px solid var(--qc-color-border);text-align:right;font-weight:700;">${s.strictConvertedUsers}</td>
          <td style="padding:0.55rem 0.65rem;border-top:1px solid var(--qc-color-border);text-align:right;">${escapeHtml(formatPct(s.stepConversionRate))}</td>
          <td style="padding:0.55rem 0.65rem;border-top:1px solid var(--qc-color-border);text-align:right;">${s.index === 0 ? '—' : `${s.stepDropOffCount} (${escapeHtml(formatPct(s.stepDropOffRate))})`}</td>
          <td style="padding:0.55rem 0.65rem;border-top:1px solid var(--qc-color-border);text-align:right;">${escapeHtml(medianStr)}</td>
        </tr>`;
    }).join('');

    return `
      <section data-m6-3-internal-funnel="true" style="background:var(--qc-color-surface);color:var(--qc-color-text);border:1px solid var(--qc-color-border-strong);border-radius:1rem;padding:1.25rem;max-width:960px;margin:0 auto;font-family:system-ui,-apple-system,sans-serif;">
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:0.5rem;margin-bottom:0.9rem;">
          <div>
            <div style="font-size:0.72rem;letter-spacing:0.06em;text-transform:uppercase;color:var(--qc-color-muted);font-weight:700;">Internal Analytics Summary · Read-Only · Not Learner-Facing</div>
            <h2 style="margin:0.15rem 0 0;font-size:1.15rem;font-weight:800;">Onboarding &amp; Subscription Funnel Insights (M6.3)</h2>
          </div>
          <span style="font-size:0.74rem;padding:0.25rem 0.6rem;border-radius:999px;border:1px solid var(--qc-color-border-strong);color:var(--qc-color-muted);">Guest Local-Only Excluded · M6.1 Approved Events Only</span>
        </div>

        <div style="margin-bottom:1.15rem;padding:0.85rem;border-radius:0.75rem;border:1px solid var(--qc-color-border);background:var(--qc-color-bg);">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:0.5rem;margin-bottom:0.6rem;">
            <strong style="font-size:0.95rem;">1. ${escapeHtml(ob.title)}</strong>
            <span data-onboarding-status="${escapeHtml(ob.status)}" style="font-size:0.8rem;color:var(--qc-color-muted);">${escapeHtml(statusLabel)}</span>
          </div>
          <div style="overflow-x:auto;">
            <table style="width:100%;border-collapse:collapse;font-size:0.84rem;">
              <thead>
                <tr style="color:var(--qc-color-muted);font-size:0.74rem;text-transform:uppercase;">
                  <th style="text-align:left;padding:0.4rem 0.65rem;">Stage</th>
                  <th style="text-align:right;padding:0.4rem 0.65rem;">Observed</th>
                  <th style="text-align:right;padding:0.4rem 0.65rem;">Strict Seq.</th>
                  <th style="text-align:right;padding:0.4rem 0.65rem;">Step Conv.</th>
                  <th style="text-align:right;padding:0.4rem 0.65rem;">Drop-Off</th>
                  <th style="text-align:right;padding:0.4rem 0.65rem;">Median Time</th>
                </tr>
              </thead>
              <tbody>${stageRows}</tbody>
            </table>
          </div>
          <div style="margin-top:0.65rem;font-size:0.78rem;color:var(--qc-color-muted);display:flex;flex-wrap:wrap;gap:1rem;">
            <span>Overall Activation: <strong>${escapeHtml(formatPct(ob.summary.overallActivationRate))}</strong></span>
            <span>Missing Prior Stage: <strong>${ob.incompleteJourneys.missingPriorStageUsers}</strong></span>
            <span>Out-of-Order Journeys: <strong>${ob.incompleteJourneys.outOfOrderUsers}</strong></span>
            <span>Duplicates Excluded: <strong>${r.inputSummary.excludedCounts.duplicateClientEventId}</strong></span>
            <span>Guest/Unscoped Excluded: <strong>${r.inputSummary.excludedCounts.guestOrUnscoped}</strong></span>
          </div>
        </div>

        <div data-subscription-funnel-status="${escapeHtml(sub.status)}" style="padding:0.85rem;border-radius:0.75rem;border:1px dashed var(--qc-color-border-strong);background:var(--qc-color-bg);">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:0.5rem;margin-bottom:0.35rem;">
            <strong style="font-size:0.95rem;">2. ${escapeHtml(sub.title)}</strong>
            <span style="font-size:0.76rem;font-weight:700;color:var(--qc-color-muted);">Unsupported Taxonomy Gap</span>
          </div>
          <p style="margin:0.25rem 0 0;font-size:0.83rem;line-height:1.45;color:var(--qc-color-muted);">${escapeHtml(sub.reason)} ${escapeHtml(sub.nonMisrepresentationRule)}</p>
        </div>
      </section>`;
  }

  const funnelInsightsModule = Object.freeze({
    ENGINE_VERSION,
    APPROVED_M6_1_EVENTS,
    APPROVED_INSTRUMENTS,
    ONBOARDING_FUNNEL_STAGES,
    SUBSCRIPTION_FUNNEL_SPEC,
    computeFunnelInsights,
    renderInternalFunnelSummaryHtml
  });

  QCoach.funnelInsights = funnelInsightsModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = funnelInsightsModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
