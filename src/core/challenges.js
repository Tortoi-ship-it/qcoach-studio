/**
 * QCoach Studio — M5.9 R1.4.1 Challenges Engine & Measurement Integrity Controller
 *
 * Four distinct proficiency challenges with truthful measurement provenance:
 *   1. chord-play-60s          — 60-Second Chord Identification (selected answers only; no acoustic claim)
 *   2. rhythm-challenge        — Rhythm Challenge (canonical QCoach.rhythmGrid timing, 1 scored tap per active slot,
 *                                stable nearest-slot assignment, explicit rest/off-beat/missed-slot denominator)
 *   3. skill-challenge         — Skill Challenge (real active-instrument syllabus drill, explicitly self-reported checkpoints)
 *   4. sight-reading-challenge — Sight Reading Challenge (actual 5-line SVG staff notation with Treble/Bass clefs &
 *                                ledger lines, zero pre-answer hints; Piano Treble Staff & Bass Clef only)
 *
 * Non-negotiable guardrails:
 * - Explicit lifecycle states: ready -> in_progress (or paused) -> completed | cancelled (plus unavailable).
 * - Monotonic attemptId rejects duplicate starts, stale callbacks, and post-cancel/post-complete events.
 * - Zero fabricated accuracy on empty attempts, zero new persistence keys, zero DB/backend writes.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  const CHALLENGE_IDS = Object.freeze([
    'chord-play-60s',
    'rhythm-challenge',
    'skill-challenge',
    'sight-reading-challenge'
  ]);

  const RHYTHM_SUPPORTED_INSTRUMENTS = Object.freeze(['ukulele', 'guitar', 'bass']);
  const SIGHT_READING_SUPPORTED_INSTRUMENTS = Object.freeze(['piano', 'bass']);
  const RHYTHM_TOLERANCE_MS = 150;

  const CHORD_PROMPT_POOLS = Object.freeze({
    ukulele: Object.freeze(['C', 'Am', 'F', 'G', 'Dm', 'Em', 'G7', 'C7']),
    guitar: Object.freeze(['G', 'C', 'D', 'Em', 'Am', 'E', 'A', 'Dm']),
    piano: Object.freeze(['C', 'Am', 'F', 'G', 'Dm', 'Em', 'Bb', 'D']),
    bass: Object.freeze(['C', 'G', 'A', 'F', 'D', 'E', 'Bb', 'G7']),
    harmonica: Object.freeze(['C', 'G', 'Dm', 'F', 'Am', 'G7']),
    harmonium: Object.freeze(['C', 'F', 'G', 'Am', 'Dm', 'Em', 'Bb'])
  });

  // Staff position index: 0 = bottom line (E4 on Treble, G2 on Bass); each +1 is one diatonic step up.
  // Negative steps (e.g. -2 = C4 on Treble) and steps >= 10 (e.g. 10 = A5 on Treble) require ledger lines.
  const STAFF_NOTE_POOLS = Object.freeze({
    piano: Object.freeze([
      Object.freeze({ note: 'C4', clef: 'treble', staffStep: -2, ledgerSteps: Object.freeze([-2]) }),
      Object.freeze({ note: 'D4', clef: 'treble', staffStep: -1, ledgerSteps: Object.freeze([]) }),
      Object.freeze({ note: 'E4', clef: 'treble', staffStep: 0,  ledgerSteps: Object.freeze([]) }),
      Object.freeze({ note: 'F4', clef: 'treble', staffStep: 1,  ledgerSteps: Object.freeze([]) }),
      Object.freeze({ note: 'G4', clef: 'treble', staffStep: 2,  ledgerSteps: Object.freeze([]) }),
      Object.freeze({ note: 'A4', clef: 'treble', staffStep: 3,  ledgerSteps: Object.freeze([]) }),
      Object.freeze({ note: 'B4', clef: 'treble', staffStep: 4,  ledgerSteps: Object.freeze([]) }),
      Object.freeze({ note: 'C5', clef: 'treble', staffStep: 5,  ledgerSteps: Object.freeze([]) }),
      Object.freeze({ note: 'A5', clef: 'treble', staffStep: 10, ledgerSteps: Object.freeze([10]) })
    ]),
    bass: Object.freeze([
      Object.freeze({ note: 'E2', clef: 'bass', staffStep: -2, ledgerSteps: Object.freeze([-2]) }),
      Object.freeze({ note: 'G2', clef: 'bass', staffStep: 0,  ledgerSteps: Object.freeze([]) }),
      Object.freeze({ note: 'A2', clef: 'bass', staffStep: 1,  ledgerSteps: Object.freeze([]) }),
      Object.freeze({ note: 'B2', clef: 'bass', staffStep: 2,  ledgerSteps: Object.freeze([]) }),
      Object.freeze({ note: 'C3', clef: 'bass', staffStep: 3,  ledgerSteps: Object.freeze([]) }),
      Object.freeze({ note: 'D3', clef: 'bass', staffStep: 4,  ledgerSteps: Object.freeze([]) }),
      Object.freeze({ note: 'E3', clef: 'bass', staffStep: 5,  ledgerSteps: Object.freeze([]) }),
      Object.freeze({ note: 'F3', clef: 'bass', staffStep: 6,  ledgerSteps: Object.freeze([]) }),
      Object.freeze({ note: 'C4', clef: 'bass', staffStep: 10, ledgerSteps: Object.freeze([10]) })
    ])
  });

  function normInst(instrumentId) {
    return typeof instrumentId === 'string' && instrumentId.trim()
      ? instrumentId.trim().toLowerCase()
      : 'ukulele';
  }

  function findSupportedSkillDrill(syllabus) {
    const dl = syllabus && syllabus.drillLibrary;
    if (!dl || typeof dl !== 'object') return null;
    for (const key of ['chords', 'transitions', 'strumming', 'scales', 'warmup']) {
      if (Array.isArray(dl[key]) && dl[key].length > 0 && dl[key][0] && dl[key][0].id) {
        return { ...dl[key][0], categoryKey: key };
      }
    }
    return null;
  }

  /**
   * Render authentic five-line SVG staff notation with Treble or Bass clef and ledger lines.
   * Zero pre-answer text hints (no note name, octave, or line/space description in SVG or title).
   */
  function renderStaffNotationSvg(noteObj) {
    const n = noteObj || { clef: 'treble', staffStep: 0, ledgerSteps: [] };
    const isBass = String(n.clef).toLowerCase() === 'bass';
    const stepSpacing = 7; // 14px between adjacent staff lines
    const bottomLineY = 82; // staffStep 0 (bottom line)
    const noteY = bottomLineY - (Number(n.staffStep) || 0) * stepSpacing;
    const noteX = 160;

    // Five staff lines at staffStep 0, 2, 4, 6, 8
    const staffLines = [0, 2, 4, 6, 8].map((s) => {
      const y = bottomLineY - s * stepSpacing;
      return `<line x1="20" y1="${y}" x2="240" y2="${y}" stroke="currentColor" stroke-width="1.3" opacity="0.82"/>`;
    }).join('');

    // Ledger lines where staffStep <= -2 or >= 10
    const ledgers = (Array.isArray(n.ledgerSteps) ? n.ledgerSteps : []).map((ls) => {
      const ly = bottomLineY - ls * stepSpacing;
      return `<line x1="${noteX - 18}" y1="${ly}" x2="${noteX + 18}" y2="${ly}" stroke="currentColor" stroke-width="1.5"/>`;
    }).join('');

    const clefMarkup = isBass
      ? `<text x="34" y="64" font-size="40" font-family="serif" fill="currentColor" aria-hidden="true">&#119074;</text>`
      : `<text x="34" y="78" font-size="52" font-family="serif" fill="currentColor" aria-hidden="true">&#119070;</text>`;

    // Stem direction: down if on or above middle line (staffStep >= 4), else up
    const stemDown = (Number(n.staffStep) || 0) >= 4;
    const stemX = stemDown ? noteX - 7.5 : noteX + 7.5;
    const stemY2 = stemDown ? noteY + 34 : noteY - 34;

    return `<svg viewBox="0 0 260 116" width="260" height="116" role="img" aria-label="${isBass ? 'Bass clef' : 'Treble clef'} five-line musical staff prompt" data-staff-clef="${isBass ? 'bass' : 'treble'}" data-staff-step="${Number(n.staffStep) || 0}" data-ledger-count="${(n.ledgerSteps || []).length}" style="display:block;margin:0 auto;color:var(--qc-color-text);">
      ${staffLines}
      ${clefMarkup}
      ${ledgers}
      <ellipse cx="${noteX}" cy="${noteY}" rx="8.5" ry="6.2" transform="rotate(-16 ${noteX} ${noteY})" fill="currentColor"/>
      <line x1="${stemX}" y1="${noteY}" x2="${stemX}" y2="${stemY2}" stroke="currentColor" stroke-width="1.8"/>
    </svg>`;
  }

  function getChallengeCatalogue(opts) {
    const o = opts || {};
    const inst = normInst(o.instrumentId);
    const skillDrill = findSupportedSkillDrill(o.syllabus);
    const rhythmOk = RHYTHM_SUPPORTED_INSTRUMENTS.includes(inst);
    const sightOk = SIGHT_READING_SUPPORTED_INSTRUMENTS.includes(inst);
    const chordPool = CHORD_PROMPT_POOLS[inst] || CHORD_PROMPT_POOLS.ukulele;

    return [
      {
        id: 'chord-play-60s',
        title: '60-Second Chord Identification',
        subtitle: 'Time-boxed chord identification response challenge (selected answers)',
        durationMs: 60000,
        supported: chordPool.length >= 4,
        unavailableReason: null,
        measurementType: 'identification_response',
        measurementLabel: 'Identification Response (Selected Answers)',
        measurementMethod: 'Observed multiple-choice chord identification responses over a monotonic 60-second timer.',
        limitation: 'Results reflect selected answers only, not acoustic sound produced by your instrument. Unanswered prompts do not count as correct.',
        instructions: 'Select the matching chord for each prompt before the 60-second timer ends. This measures chord identification responses, not acoustic playing.',
        promptPool: chordPool
      },
      {
        id: 'rhythm-challenge',
        title: 'Rhythm Challenge',
        subtitle: 'Tap along to the canonical 4/4 eighth-note Stage beat grid',
        durationMs: 12000, // 4 bars at 80 BPM (3000ms/bar)
        bpm: 80,
        beatsPerBar: 4,
        subdivisionsPerBeat: 2,
        barCount: 4,
        pattern: ['D', '-', 'D', 'U', '-', 'U', 'D', 'U'],
        toleranceMs: RHYTHM_TOLERANCE_MS,
        supported: rhythmOk,
        unavailableReason: rhythmOk ? null : `Rhythm strumming/plucking challenge is not yet supported for ${inst}. Supported instruments: Ukulele, Guitar, Bass.`,
        measurementType: 'timing_tap_observation',
        measurementLabel: 'Timing Tap Observation (Canonical Stage Rhythm Grid)',
        measurementMethod: `Observed taps assigned to nearest canonical QCoach.rhythmGrid slot (±${RHYTHM_TOLERANCE_MS}ms window). Each active stroke slot accepts at most 1 scored tap; rest slots are not required strikes; off-beat or rest taps are counted as errors.`,
        limitation: 'Measures screen/button tap timing against the canonical Stage transport clock, not microphone acoustic strumming.',
        instructions: 'Tap on every active stroke slot in the 1 & 2 & 3 & 4 & grid (skip rests). Each active slot can be scored once; extra duplicate taps are ignored and off-beat/rest taps count as errors.'
      },
      {
        id: 'skill-challenge',
        title: 'Skill Challenge (Self-Reported)',
        subtitle: skillDrill ? `Self-reported checkpoints: ${skillDrill.title}` : 'Self-reported instrument skill checkpoints',
        durationMs: null,
        supported: Boolean(skillDrill),
        unavailableReason: skillDrill ? null : `No supported drill is loaded for ${inst} in the active syllabus.`,
        sourceDrillId: skillDrill ? skillDrill.id : null,
        sourceDrillTitle: skillDrill ? skillDrill.title : null,
        sourceDrill: skillDrill,
        targetReps: 4,
        measurementType: 'self_reported_checkpoint',
        measurementLabel: 'Self-Reported Checkpoint (User-Confirmed)',
        measurementMethod: 'User-confirmed self-reported checkpoints for the active instrument syllabus drill.',
        limitation: 'Self-reported only — does not objectively measure audio performance and does not grant verified mastery, readiness, or achievement evidence.',
        instructions: skillDrill
          ? `Confirm 4 self-reported practice checkpoints for "${skillDrill.title}" (${skillDrill.bpm || 72} BPM · ${skillDrill.meter || '4/4'}). Self-reported checkpoints do not create verified mastery.`
          : 'Requires an active instrument drill from the syllabus.'
      },
      {
        id: 'sight-reading-challenge',
        title: 'Sight Reading Challenge',
        subtitle: inst === 'piano'
          ? 'Identify five-line Treble Staff notes without pre-answer hints'
          : (inst === 'bass'
            ? 'Identify five-line Bass Clef notes without pre-answer hints'
            : 'Five-line staff note identification'),
        durationMs: null,
        supported: sightOk,
        unavailableReason: sightOk ? null : `Sight Reading Challenge is not yet supported for ${inst}. Currently supported on Piano (Treble Staff) and Bass (Bass Clef).`,
        clefScopeLabel: inst === 'piano' ? 'Piano · Treble Staff' : (inst === 'bass' ? 'Bass · Bass Clef' : null),
        promptPool: sightOk ? STAFF_NOTE_POOLS[inst] : [],
        targetPrompts: 6,
        measurementType: 'staff_note_identification',
        measurementLabel: 'Staff-Note Identification (Five-Line Notation)',
        measurementMethod: 'Observed pitch-name selections validated against rendered five-line staff notation and clef (answer revealed only after response).',
        limitation: 'Measures visual staff-note identification responses only, not acoustic playing.',
        instructions: sightOk
          ? `Read each five-line ${inst === 'piano' ? 'Treble Staff' : 'Bass Clef'} note and select its pitch name. No pre-answer hints are shown; the answer is revealed after you respond.`
          : 'Not available for this instrument.'
      }
    ];
  }

  /**
   * Create a deterministic, in-memory challenge session controller (zero persistence).
   */
  function createChallengeController(opts) {
    const o = opts || {};
    const nowFn = typeof o.now === 'function' ? o.now : () => Date.now();
    let attemptSeq = 0;
    let activeAttempt = null;
    const completedResults = new Map();

    function computeElapsedMs(att) {
      if (!att) return 0;
      const baseNow = att.state === 'paused' && typeof att.pausedAtMs === 'number' ? att.pausedAtMs : nowFn();
      return Math.max(0, (baseNow - att.startedAtMs) - (att.totalPausedMs || 0));
    }

    function getAttemptSnapshot() {
      if (!activeAttempt) return null;
      return Object.freeze({
        attemptId: activeAttempt.attemptId,
        challengeId: activeAttempt.challengeId,
        challengeTitle: activeAttempt.challengeTitle,
        instrumentId: activeAttempt.instrumentId,
        state: activeAttempt.state,
        startedAtMs: activeAttempt.startedAtMs,
        durationMs: activeAttempt.durationMs,
        measurementType: activeAttempt.measurementType,
        measurementLabel: activeAttempt.measurementLabel,
        measurementMethod: activeAttempt.measurementMethod,
        limitation: activeAttempt.limitation,
        promptsAttempted: activeAttempt.promptsAttempted,
        correctResponses: activeAttempt.correctResponses,
        errors: activeAttempt.errors,
        duplicateTapsIgnored: activeAttempt.duplicateTapsIgnored,
        restOrOffBeatTaps: activeAttempt.restOrOffBeatTaps,
        scoredActiveSlotsCount: activeAttempt.scoredActiveSlots.size,
        sourceDrillId: activeAttempt.sourceDrillId,
        targetCount: activeAttempt.targetCount,
        lastFeedback: activeAttempt.lastFeedback
      });
    }

    function getSessionResult(instrumentId, challengeId) {
      return completedResults.get(`${normInst(instrumentId)}:${challengeId}`) || null;
    }

    function startAttempt(challengeDef, instrumentId) {
      const inst = normInst(instrumentId);
      if (!challengeDef || !challengeDef.supported) {
        return {
          ok: false,
          state: 'unavailable',
          reason: (challengeDef && challengeDef.unavailableReason) || 'Challenge is unavailable for this instrument.'
        };
      }
      if (activeAttempt && (activeAttempt.state === 'in_progress' || activeAttempt.state === 'paused')) {
        return {
          ok: false,
          state: activeAttempt.state,
          reason: 'An attempt is already active. Complete or cancel it before starting another.'
        };
      }
      attemptSeq += 1;
      const startedAtMs = nowFn();
      activeAttempt = {
        attemptId: attemptSeq,
        challengeId: challengeDef.id,
        challengeTitle: challengeDef.title,
        instrumentId: inst,
        state: 'in_progress',
        startedAtMs,
        pausedAtMs: null,
        totalPausedMs: 0,
        durationMs: challengeDef.durationMs || null,
        bpm: challengeDef.bpm || 80,
        beatsPerBar: challengeDef.beatsPerBar || 4,
        subdivisionsPerBeat: challengeDef.subdivisionsPerBeat || 2,
        barCount: Number(challengeDef.barCount) || 4,
        pattern: Array.isArray(challengeDef.pattern) ? [...challengeDef.pattern] : null,
        configuredExpectedActiveSlots: Array.isArray(challengeDef.pattern)
          ? (Number(challengeDef.barCount) || 4) * challengeDef.pattern.filter((tok) => {
              const t = String(tok || '').trim();
              return Boolean(t && t !== '-' && t !== '—');
            }).length
          : null,
        toleranceMs: Number(challengeDef.toleranceMs) || RHYTHM_TOLERANCE_MS,
        measurementType: challengeDef.measurementType || 'observed_response',
        measurementLabel: challengeDef.measurementLabel || 'Observed Response',
        measurementMethod: challengeDef.measurementMethod || '',
        limitation: challengeDef.limitation || '',
        promptsAttempted: 0,
        correctResponses: 0,
        errors: 0,
        duplicateTapsIgnored: 0,
        restOrOffBeatTaps: 0,
        scoredActiveSlots: new Set(),
        timingOffsetsMs: [],
        sourceDrillId: challengeDef.sourceDrillId || null,
        targetCount: challengeDef.targetPrompts || challengeDef.targetReps || null,
        lastFeedback: null
      };
      return { ok: true, attempt: getAttemptSnapshot() };
    }

    function pauseAttempt(attemptId) {
      if (!activeAttempt || activeAttempt.state !== 'in_progress') {
        return { ok: false, reason: 'not_in_progress' };
      }
      if (attemptId != null && activeAttempt.attemptId !== attemptId) {
        return { ok: false, reason: 'stale_or_inactive_attempt' };
      }
      activeAttempt.state = 'paused';
      activeAttempt.pausedAtMs = nowFn();
      return { ok: true, state: 'paused', attempt: getAttemptSnapshot() };
    }

    function resumeAttempt(attemptId) {
      if (!activeAttempt || activeAttempt.state !== 'paused') {
        return { ok: false, reason: 'not_paused' };
      }
      if (attemptId != null && activeAttempt.attemptId !== attemptId) {
        return { ok: false, reason: 'stale_or_inactive_attempt' };
      }
      activeAttempt.totalPausedMs += Math.max(0, nowFn() - activeAttempt.pausedAtMs);
      activeAttempt.pausedAtMs = null;
      activeAttempt.state = 'in_progress';
      return { ok: true, state: 'in_progress', attempt: getAttemptSnapshot() };
    }

    function recordResponse(attemptId, response) {
      if (!activeAttempt || activeAttempt.state !== 'in_progress' || activeAttempt.attemptId !== attemptId) {
        return { ok: false, reason: 'stale_or_inactive_attempt' };
      }
      const elapsedMs = computeElapsedMs(activeAttempt);
      if (activeAttempt.durationMs && elapsedMs >= activeAttempt.durationMs) {
        return completeAttempt(attemptId, { expired: true });
      }
      const r = response || {};
      activeAttempt.promptsAttempted += 1;
      if (r.correct === true) {
        activeAttempt.correctResponses += 1;
      } else {
        activeAttempt.errors += 1;
      }
      if (r.expectedLabel != null) {
        activeAttempt.lastFeedback = {
          selected: r.selectedLabel || null,
          expected: r.expectedLabel,
          correct: r.correct === true
        };
      }
      return { ok: true, attempt: getAttemptSnapshot(), elapsedMs };
    }

    /**
     * Canonical Rhythm Challenge tap evaluator using QCoach.rhythmGrid timing.
     * - Assigns tap to strictly one stable nearest global slot.
     * - Each active (non-rest) slot can be scored at most once (duplicate taps ignored, never inflating score/denominator).
     * - Rest taps or taps outside ±toleranceMs are recorded as off-beat/rest errors.
     */
    function recordRhythmTap(attemptId, explicitElapsedMs) {
      if (!activeAttempt || activeAttempt.state !== 'in_progress' || activeAttempt.attemptId !== attemptId) {
        return { ok: false, reason: 'stale_or_inactive_attempt' };
      }
      if (!activeAttempt.pattern || activeAttempt.pattern.length === 0) {
        return { ok: false, reason: 'no_rhythm_pattern' };
      }
      const elapsedMs = typeof explicitElapsedMs === 'number' ? Math.max(0, explicitElapsedMs) : computeElapsedMs(activeAttempt);
      if (activeAttempt.durationMs && elapsedMs >= activeAttempt.durationMs) {
        return completeAttempt(attemptId, { expired: true });
      }

      const rg = QCoach.rhythmGrid;
      const pos = rg
        ? rg.resolveTransportPosition({
            elapsedMs,
            bpm: activeAttempt.bpm,
            beatsPerBar: activeAttempt.beatsPerBar,
            subdivisionsPerBeat: activeAttempt.subdivisionsPerBeat,
            barCount: 100,
            loopEnabled: true
          })
        : { slotDurationMs: (60000 / activeAttempt.bpm) / activeAttempt.subdivisionsPerBeat };

      const slotMs = pos.slotDurationMs;
      const nearestGlobalSlot = Math.max(0, Math.round(elapsedMs / slotMs));
      const offsetMs = Math.round(Math.abs(elapsedMs - nearestGlobalSlot * slotMs));
      const patIdx = nearestGlobalSlot % activeAttempt.pattern.length;
      const token = String(activeAttempt.pattern[patIdx] || '').trim();
      const isRest = !token || token === '-' || token === '—';

      if (isRest || offsetMs > activeAttempt.toleranceMs) {
        activeAttempt.restOrOffBeatTaps += 1;
        activeAttempt.errors += 1;
        activeAttempt.promptsAttempted += 1;
        activeAttempt.timingOffsetsMs.push(offsetMs);
        return {
          ok: true,
          scored: false,
          duplicateIgnored: false,
          outcome: isRest ? 'rest_tap_error' : 'off_beat_error',
          nearestGlobalSlot,
          offsetMs,
          attempt: getAttemptSnapshot()
        };
      }

      // Active stroke slot within tolerance: allow at most ONE scored tap per slot
      if (activeAttempt.scoredActiveSlots.has(nearestGlobalSlot)) {
        activeAttempt.duplicateTapsIgnored += 1;
        return {
          ok: true,
          scored: false,
          duplicateIgnored: true,
          outcome: 'duplicate_slot_ignored',
          nearestGlobalSlot,
          offsetMs,
          attempt: getAttemptSnapshot()
        };
      }

      activeAttempt.scoredActiveSlots.add(nearestGlobalSlot);
      activeAttempt.correctResponses += 1;
      activeAttempt.promptsAttempted += 1;
      activeAttempt.timingOffsetsMs.push(offsetMs);
      return {
        ok: true,
        scored: true,
        duplicateIgnored: false,
        outcome: 'on_time_hit',
        nearestGlobalSlot,
        offsetMs,
        attempt: getAttemptSnapshot()
      };
    }

    function checkExpiry(attemptId) {
      if (!activeAttempt || activeAttempt.state !== 'in_progress' || activeAttempt.attemptId !== attemptId) {
        return { ok: false, expired: false, reason: 'stale_or_inactive_attempt' };
      }
      const elapsedMs = computeElapsedMs(activeAttempt);
      if (activeAttempt.durationMs && elapsedMs >= activeAttempt.durationMs) {
        const fin = completeAttempt(attemptId, { expired: true });
        return { ok: true, expired: true, result: fin.result };
      }
      return { ok: true, expired: false, remainingMs: activeAttempt.durationMs ? Math.max(0, activeAttempt.durationMs - elapsedMs) : null };
    }

    function cancelAttempt(attemptId) {
      if (!activeAttempt || (activeAttempt.state !== 'in_progress' && activeAttempt.state !== 'paused')) {
        return { ok: false, reason: 'no_active_attempt' };
      }
      if (attemptId != null && activeAttempt.attemptId !== attemptId) {
        return { ok: false, reason: 'stale_or_inactive_attempt' };
      }
      activeAttempt.state = 'cancelled';
      const snap = getAttemptSnapshot();
      activeAttempt = null;
      return { ok: true, state: 'cancelled', attempt: snap };
    }

    function completeAttempt(attemptId, optsDone) {
      if (!activeAttempt || (activeAttempt.state !== 'in_progress' && activeAttempt.state !== 'paused') || activeAttempt.attemptId !== attemptId) {
        return { ok: false, reason: 'stale_or_inactive_attempt' };
      }
      const elapsedMs = computeElapsedMs(activeAttempt);
      const clampedElapsedMs = activeAttempt.durationMs ? Math.min(elapsedMs, activeAttempt.durationMs) : elapsedMs;
      const isExpired = Boolean(optsDone && optsDone.expired);

      let expectedActiveSlots = null;
      let elapsedActiveSlots = null;
      let missedElapsedSlots = null;
      let missedSlots = null;
      let elapsedBars = null;
      let configuredBarCount = null;
      let denominatorLabel = null;
      let accuracyPct = null;
      let partialAccuracyPct = null;
      let isIncomplete = false;
      let statusLabel = 'Completed';
      let incompleteNotice = null;

      if (activeAttempt.challengeId === 'rhythm-challenge' && activeAttempt.pattern) {
        const rg = QCoach.rhythmGrid;
        const slotMs = rg
          ? rg.resolveTransportPosition({ elapsedMs: 0, bpm: activeAttempt.bpm, beatsPerBar: activeAttempt.beatsPerBar, subdivisionsPerBeat: activeAttempt.subdivisionsPerBeat, barCount: 1 }).slotDurationMs
          : (60000 / activeAttempt.bpm) / activeAttempt.subdivisionsPerBeat;
        const barMs = activeAttempt.beatsPerBar * (60000 / activeAttempt.bpm);
        configuredBarCount = activeAttempt.barCount || 4;
        const fixedFullDenominator = Number(activeAttempt.configuredExpectedActiveSlots) || (configuredBarCount * activeAttempt.pattern.filter((tok) => {
          const t = String(tok || '').trim();
          return Boolean(t && t !== '-' && t !== '—');
        }).length);

        const slotsElapsed = Math.max(0, Math.floor((clampedElapsedMs + 1e-6) / slotMs));
        let activeElapsed = 0;
        for (let s = 0; s < slotsElapsed; s++) {
          const tok = String(activeAttempt.pattern[s % activeAttempt.pattern.length] || '').trim();
          if (tok && tok !== '-' && tok !== '—') activeElapsed += 1;
        }
        elapsedActiveSlots = Math.min(fixedFullDenominator, Math.max(activeElapsed, activeAttempt.scoredActiveSlots.size));
        elapsedBars = Number(Math.min(configuredBarCount, clampedElapsedMs / Math.max(1, barMs)).toFixed(2));
        expectedActiveSlots = fixedFullDenominator;

        const isNaturalEnd = isExpired || (activeAttempt.durationMs ? clampedElapsedMs >= activeAttempt.durationMs : true);
        if (!isNaturalEnd) {
          isIncomplete = true;
          statusLabel = 'Incomplete Attempt';
          missedElapsedSlots = Math.max(0, elapsedActiveSlots - activeAttempt.scoredActiveSlots.size);
          missedSlots = Math.max(0, fixedFullDenominator - activeAttempt.scoredActiveSlots.size);
          accuracyPct = null; // Never present an early-finished run as a completed challenge score
          partialAccuracyPct = elapsedActiveSlots > 0 ? Math.round((activeAttempt.scoredActiveSlots.size / elapsedActiveSlots) * 100) : null;
          denominatorLabel = `Incomplete Attempt: ${activeAttempt.scoredActiveSlots.size} on-time / ${elapsedActiveSlots} elapsed active slots (${missedElapsedSlots} missed so far; full challenge denominator is ${fixedFullDenominator} active slots across ${configuredBarCount} bars; ${activeAttempt.restOrOffBeatTaps} off-beat/rest errors, ${activeAttempt.duplicateTapsIgnored} duplicate taps ignored)`;
          incompleteNotice = `Finished early at ${elapsedBars} / ${configuredBarCount} bars (${(clampedElapsedMs / 1000).toFixed(1)}s of ${(activeAttempt.durationMs / 1000).toFixed(1)}s). Incomplete attempts are not comparable to a completed four-bar run and do not count as a completed score, pass, or personal best.`;
        } else {
          missedElapsedSlots = Math.max(0, fixedFullDenominator - activeAttempt.scoredActiveSlots.size);
          missedSlots = missedElapsedSlots;
          accuracyPct = fixedFullDenominator > 0 ? Math.round((activeAttempt.scoredActiveSlots.size / fixedFullDenominator) * 100) : null;
          partialAccuracyPct = accuracyPct;
          denominatorLabel = `${activeAttempt.scoredActiveSlots.size} on-time / ${fixedFullDenominator} expected active slots (${missedSlots} missed, ${activeAttempt.restOrOffBeatTaps} off-beat/rest errors, ${activeAttempt.duplicateTapsIgnored} duplicate taps ignored)`;
        }
      } else {
        accuracyPct = activeAttempt.promptsAttempted > 0
          ? Math.round((activeAttempt.correctResponses / activeAttempt.promptsAttempted) * 100)
          : null;
        denominatorLabel = activeAttempt.promptsAttempted > 0
          ? `${activeAttempt.correctResponses} / ${activeAttempt.promptsAttempted} responses`
          : 'No responses recorded';
      }

      const avgOffsetMs = activeAttempt.timingOffsetsMs.length > 0
        ? Math.round(activeAttempt.timingOffsetsMs.reduce((a, b) => a + b, 0) / activeAttempt.timingOffsetsMs.length)
        : null;

      const finalState = isIncomplete ? 'incomplete' : 'completed';
      const result = Object.freeze({
        attemptId: activeAttempt.attemptId,
        challengeId: activeAttempt.challengeId,
        challengeTitle: activeAttempt.challengeTitle,
        instrumentId: activeAttempt.instrumentId,
        state: finalState,
        completed: !isIncomplete,
        incomplete: isIncomplete,
        statusLabel,
        incompleteNotice,
        expired: isExpired,
        promptsAttempted: activeAttempt.promptsAttempted,
        correctResponses: activeAttempt.correctResponses,
        errors: activeAttempt.errors,
        expectedActiveSlots,
        elapsedActiveSlots,
        missedElapsedSlots,
        missedSlots,
        elapsedBars,
        configuredBarCount,
        duplicateTapsIgnored: activeAttempt.duplicateTapsIgnored,
        restOrOffBeatTaps: activeAttempt.restOrOffBeatTaps,
        denominatorLabel,
        accuracyPct,
        partialAccuracyPct,
        avgOffsetMs,
        elapsedMs: clampedElapsedMs,
        sourceDrillId: activeAttempt.sourceDrillId,
        measurementType: activeAttempt.measurementType,
        measurementLabel: activeAttempt.measurementLabel,
        measurementMethod: activeAttempt.measurementMethod,
        limitation: activeAttempt.limitation,
        selfReported: activeAttempt.measurementType === 'self_reported_checkpoint',
        hasObservedMetrics: activeAttempt.promptsAttempted > 0 || (expectedActiveSlots !== null && expectedActiveSlots > 0)
      });

      // Only persist completed runs as session results; incomplete attempts cannot overwrite or masquerade as completed scores
      if (!isIncomplete) {
        completedResults.set(`${activeAttempt.instrumentId}:${activeAttempt.challengeId}`, result);
        try {
          if (QCoach && QCoach.analytics && typeof QCoach.analytics.recordEvent === 'function') {
            QCoach.analytics.recordEvent({
              clientEventId: `m64_chal_${String(activeAttempt.attemptId).slice(0, 96)}`,
              eventName: 'practice.challenge_completed',
              appSurface: 'learn',
              instrumentId: activeAttempt.instrumentId || null,
              entityId: activeAttempt.challengeId || null,
              activePlayMs: Math.max(0, Math.round(clampedElapsedMs || 0)),
              metadata: {
                measurement_type: String(activeAttempt.measurementType || 'observed'),
                completed: true
              }
            });
          }
        } catch (_) {}
      }
      activeAttempt = null;
      return { ok: true, state: finalState, result };
    }

    return Object.freeze({
      getAttemptSnapshot,
      getSessionResult,
      startAttempt,
      pauseAttempt,
      resumeAttempt,
      recordResponse,
      recordRhythmTap,
      checkExpiry,
      cancelAttempt,
      completeAttempt
    });
  }

  const defaultController = createChallengeController();

  const challengesModule = Object.freeze({
    CHALLENGE_IDS,
    RHYTHM_SUPPORTED_INSTRUMENTS,
    SIGHT_READING_SUPPORTED_INSTRUMENTS,
    RHYTHM_TOLERANCE_MS,
    STAFF_NOTE_POOLS,
    renderStaffNotationSvg,
    getChallengeCatalogue,
    createChallengeController,
    defaultController
  });

  QCoach.challenges = challengesModule;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = challengesModule;
  }
})(typeof window !== 'undefined' ? window : globalThis);
