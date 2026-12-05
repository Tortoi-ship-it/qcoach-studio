/**
 * QCoach Studio — M5.9 R1.3 Canonical Stage Rhythm Grid & Bar-Progression Model
 *
 * Pure, deterministic musical-timing and subdivision-grid module:
 * - Preserves every pattern slot (D, U, X, PICK, REST) without compressing rests away.
 * - Derives meter-accurate count grids:
 *     4/4 (8 slots): 1 & 2 & 3 & 4 &
 *     3/4 (6 slots): 1 & 2 & 3 &
 *     6/8 (6 slots): 1 2 3 4 5 6  (compound duple accents on 1 & 4)
 * - Respects instrument semantics:
 *     Ukulele / Guitar: Down/Up strumming & percussive chuck/pluck
 *     Bass: Pluck/root-pattern semantics (never mislabelled as guitar strums)
 *     Piano / Harmonium / Harmonica: non-strummed (no strum arrows)
 * - Single canonical transport-position -> bar/subdivision/loop mapping with exact boundary math.
 * - Zero timers, zero independent animations, zero DOM/storage writes.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  const STRUMMED_INSTRUMENTS = Object.freeze(['ukulele', 'guitar', 'bass']);
  const NON_STRUMMED_INSTRUMENTS = Object.freeze(['piano', 'harmonium', 'harmonica']);

  function normalizeInstrumentId(instrumentId) {
    return typeof instrumentId === 'string' ? instrumentId.trim().toLowerCase() : 'ukulele';
  }

  function isStrummedInstrument(instrumentId) {
    return STRUMMED_INSTRUMENTS.includes(normalizeInstrumentId(instrumentId));
  }

  /**
   * Build meter-specific count labels and primary-beat flags for a bar.
   */
  function getMeterCountGrid(opts) {
    const o = opts || {};
    const slotCount = Math.max(1, Number(o.slotCount) || 8);
    const bpb = Math.max(1, Number(o.beatsPerBar) || (slotCount === 6 ? 3 : 4));
    const spb = Math.max(1, Number(o.subdivisionsPerBeat) || (bpb === 6 ? 1 : 2));

    // 6/8 compound meter (6 eighth-note pulses, primary compound beats on 1 and 4)
    if (bpb === 6 && slotCount === 6) {
      return {
        meterLabel: '6/8',
        beatsPerBar: 6,
        subdivisionsPerBeat: 1,
        slots: [0, 1, 2, 3, 4, 5].map((idx) => ({
          positionIndex: idx,
          beatIndex: idx,
          subdivisionIndex: 0,
          countLabel: String(idx + 1),
          isBeat: idx === 0 || idx === 3
        }))
      };
    }

    // 3/4 eighth-note grid (6 slots: 1 & 2 & 3 &)
    if (bpb === 3 && slotCount === 6) {
      const labels = ['1', '&', '2', '&', '3', '&'];
      return {
        meterLabel: '3/4',
        beatsPerBar: 3,
        subdivisionsPerBeat: 2,
        slots: labels.map((lbl, idx) => ({
          positionIndex: idx,
          beatIndex: Math.floor(idx / 2),
          subdivisionIndex: idx % 2,
          countLabel: lbl,
          isBeat: idx % 2 === 0
        }))
      };
    }

    // 4/4 eighth-note grid (8 slots: 1 & 2 & 3 & 4 &)
    if (bpb === 4 && slotCount === 8) {
      const labels = ['1', '&', '2', '&', '3', '&', '4', '&'];
      return {
        meterLabel: '4/4',
        beatsPerBar: 4,
        subdivisionsPerBeat: 2,
        slots: labels.map((lbl, idx) => ({
          positionIndex: idx,
          beatIndex: Math.floor(idx / 2),
          subdivisionIndex: idx % 2,
          countLabel: lbl,
          isBeat: idx % 2 === 0
        }))
      };
    }

    // Generic meter/subdivision preserving exact slot count
    const slots = [];
    for (let idx = 0; idx < slotCount; idx++) {
      const beatIndex = Math.floor(idx / spb);
      const subIdx = idx % spb;
      let countLabel = String(beatIndex + 1);
      if (spb === 2) {
        countLabel = subIdx === 0 ? String(beatIndex + 1) : '&';
      } else if (spb === 4) {
        countLabel = subIdx === 0 ? String(beatIndex + 1) : (subIdx === 1 ? 'e' : (subIdx === 2 ? '&' : 'a'));
      } else if (subIdx > 0) {
        countLabel = '&';
      }
      slots.push({
        positionIndex: idx,
        beatIndex,
        subdivisionIndex: subIdx,
        countLabel,
        isBeat: subIdx === 0
      });
    }
    return {
      meterLabel: `${bpb}/${bpb === 6 ? 8 : 4}`,
      beatsPerBar: bpb,
      subdivisionsPerBeat: spb,
      slots
    };
  }

  function classifySlotToken(rawToken, instrumentId) {
    const inst = normalizeInstrumentId(instrumentId);
    const tok = String(rawToken == null ? '' : rawToken).trim();
    const upper = tok.toUpperCase();

    if (!tok || tok === '-' || tok === '—' || tok === '_' || tok === '·' || upper === 'REST') {
      return {
        stroke: 'REST',
        displaySymbol: '—',
        arrow: '',
        meaning: 'Rest (no stroke)',
        isRest: true
      };
    }

    if (inst === 'bass') {
      if (upper === 'D') {
        return { stroke: 'PICK', displaySymbol: 'P', arrow: '●', meaning: 'Pluck (downbeat)', isRest: false };
      }
      if (upper === 'U') {
        return { stroke: 'PICK', displaySymbol: 'p', arrow: '○', meaning: 'Pluck (offbeat)', isRest: false };
      }
      if (upper === 'X') {
        return { stroke: 'X', displaySymbol: 'X', arrow: '×', meaning: 'Ghost / muted pluck', isRest: false };
      }
      return { stroke: 'PICK', displaySymbol: tok, arrow: '●', meaning: `Pluck ${tok}`, isRest: false };
    }

    // Ukulele & Guitar strumming / fingerpicking semantics
    if (upper === 'D') {
      return { stroke: 'D', displaySymbol: 'D', arrow: '↓', meaning: 'Downstroke', isRest: false };
    }
    if (upper === 'U') {
      return { stroke: 'U', displaySymbol: 'U', arrow: '↑', meaning: 'Upstroke', isRest: false };
    }
    if (upper === 'X') {
      return { stroke: 'X', displaySymbol: 'X', arrow: '×', meaning: 'Chuck (muted stroke)', isRest: false };
    }
    return { stroke: 'PICK', displaySymbol: tok, arrow: '•', meaning: `Pluck ${tok}`, isRest: false };
  }

  /**
   * Build immutable timed rhythm events for one bar from an authoritative pattern slot array.
   * Never strips or compresses rest slots.
   */
  function buildRhythmEvents(patternSlots, opts) {
    const o = opts || {};
    const inst = normalizeInstrumentId(o.instrumentId);
    if (!isStrummedInstrument(inst)) {
      return {
        supported: false,
        instrumentId: inst,
        eyebrow: '',
        legend: '',
        meterLabel: '',
        slotDurationMs: 0,
        barDurationMs: 0,
        events: []
      };
    }

    const rawSlots = Array.isArray(patternSlots) ? patternSlots : [];
    if (rawSlots.length === 0) {
      return {
        supported: false,
        instrumentId: inst,
        eyebrow: inst === 'bass' ? 'Bass Plucking Pattern' : 'Strumming Pattern',
        legend: '',
        meterLabel: '',
        slotDurationMs: 0,
        barDurationMs: 0,
        events: []
      };
    }

    const effectiveBpm = Math.max(20, Number(o.bpm) || 80);
    const barIndex = Math.max(0, Number(o.barIndex) || 0);
    const grid = getMeterCountGrid({
      beatsPerBar: o.beatsPerBar,
      subdivisionsPerBeat: o.subdivisionsPerBeat,
      slotCount: rawSlots.length
    });

    const beatDurationMs = 60000 / effectiveBpm;
    const slotDurationMs = grid.beatsPerBar === 6 && grid.subdivisionsPerBeat === 1
      ? beatDurationMs / 2
      : beatDurationMs / grid.subdivisionsPerBeat;
    const barDurationMs = slotDurationMs * grid.slots.length;

    const events = grid.slots.map((slotMeta, idx) => {
      const classified = classifySlotToken(rawSlots[idx], inst);
      return Object.freeze({
        barIndex,
        beatIndex: slotMeta.beatIndex,
        subdivisionIndex: slotMeta.subdivisionIndex,
        positionIndex: slotMeta.positionIndex,
        countLabel: slotMeta.countLabel,
        isBeat: slotMeta.isBeat,
        stroke: classified.stroke,
        displaySymbol: classified.displaySymbol,
        arrow: classified.arrow,
        meaning: classified.meaning,
        isRest: classified.isRest,
        durationMs: slotDurationMs,
        startOffsetMs: idx * slotDurationMs
      });
    });

    const hasChuck = events.some((e) => e.stroke === 'X');
    const hasPick = events.some((e) => e.stroke === 'PICK');
    let legend = 'D ↓ Down · U ↑ Up · — Rest';
    if (inst === 'bass') {
      legend = hasChuck
        ? 'P ● Downbeat Pluck · p ○ Offbeat Pluck · X × Mute · — Rest'
        : 'P ● Downbeat Pluck · p ○ Offbeat Pluck · — Rest';
    } else if (hasPick && !events.some((e) => e.stroke === 'D' || e.stroke === 'U')) {
      legend = 'Letter = Pluck string · — Rest';
    } else if (hasChuck) {
      legend = 'D ↓ Down · U ↑ Up · X × Chuck · — Rest';
    }

    return Object.freeze({
      supported: true,
      instrumentId: inst,
      eyebrow: inst === 'bass' ? 'Bass Plucking Pattern' : 'Strumming Pattern',
      legend,
      meterLabel: grid.meterLabel,
      beatsPerBar: grid.beatsPerBar,
      subdivisionsPerBeat: grid.subdivisionsPerBeat,
      slotDurationMs,
      barDurationMs,
      events: Object.freeze(events)
    });
  }

  /**
   * Canonical deterministic mapping from elapsed transport time -> bar, subdivision, and loop cursor.
   * Exact at boundaries: (barDurationMs - 1ms) stays on final slot of bar 0;
   * (barDurationMs) atomically transitions to slot 0 of bar 1.
   */
  function resolveTransportPosition(opts) {
    const o = opts || {};
    const elapsedMs = Math.max(0, Number(o.elapsedMs) || 0);
    const effectiveBpm = Math.max(20, Number(o.bpm) || 80);
    const bpb = Math.max(1, Number(o.beatsPerBar) || 4);
    const spb = Math.max(1, Number(o.subdivisionsPerBeat) || (bpb === 6 ? 1 : 2));
    const totalSubs = Math.max(1, bpb * spb);
    const barCount = Math.max(1, Number(o.barCount) || 1);
    const loopEnabled = o.loopEnabled !== false;

    const beatDurationMs = 60000 / effectiveBpm;
    const slotDurationMs = (bpb === 6 && spb === 1) ? (beatDurationMs / 2) : (beatDurationMs / spb);
    const barDurationMs = slotDurationMs * totalSubs;

    // Tiny epsilon guards IEEE-754 rounding at exact multiples without shifting -1ms boundaries
    const totalSlotSteps = Math.floor((elapsedMs + 1e-6) / slotDurationMs);
    const totalBarsElapsed = Math.floor(totalSlotSteps / totalSubs);
    const positionIndex = totalSlotSteps % totalSubs;

    if (!loopEnabled && totalBarsElapsed >= barCount) {
      return Object.freeze({
        barIndex: 0,
        positionIndex: 0,
        beatIndex: 0,
        subdivisionIndex: 0,
        loopIndex: 1,
        slotDurationMs,
        barDurationMs,
        finished: true
      });
    }

    const loopIndex = Math.floor(totalBarsElapsed / barCount);
    const barIndex = totalBarsElapsed % barCount;
    const beatIndex = Math.floor(positionIndex / spb);
    const subdivisionIndex = positionIndex % spb;

    return Object.freeze({
      barIndex,
      positionIndex,
      beatIndex,
      subdivisionIndex,
      loopIndex,
      slotDurationMs,
      barDurationMs,
      finished: false
    });
  }

  /**
   * Pure atomic step function for bar/subdivision rollover & loop transitions.
   */
  function stepTransportState(cur, opts) {
    const o = opts || {};
    const totalSubs = Math.max(1, Number(o.totalSubs) || 8);
    const barCount = Math.max(1, Number(o.barCount) || 1);
    const loopEnabled = o.loopEnabled !== false;

    let barIndex = Math.max(0, Number(cur && cur.barIndex) || 0);
    let positionIndex = Math.max(0, Number(cur && cur.positionIndex) || 0);
    let loopIndex = Math.max(0, Number(cur && cur.loopIndex) || 0);

    positionIndex += 1;
    let rolledBar = false;
    let rolledLoop = false;
    let finished = false;

    if (positionIndex >= totalSubs) {
      positionIndex = 0;
      barIndex += 1;
      rolledBar = true;
      if (barIndex >= barCount) {
        loopIndex += 1;
        rolledLoop = true;
        barIndex = 0;
        if (!loopEnabled) {
          finished = true;
        }
      }
    }

    return Object.freeze({
      barIndex,
      positionIndex,
      loopIndex,
      rolledBar,
      rolledLoop,
      finished
    });
  }

  /**
   * Resolve highlighted slot index from live Stage transport state:
   * - Playing: exact currentSubdivisionIndex (0..totalSlots-1)
   * - Paused: frozen at currentSubdivisionIndex
   * - Stopped: -1 (clean reset)
   */
  function resolveActiveSlotIndex(opts) {
    const o = opts || {};
    const totalSlots = Math.max(0, Number(o.totalSlots) || 0);
    if (totalSlots === 0) return -1;
    const isPlaying = Boolean(o.isPlaying) && !Boolean(o.isCountingDown);
    const isPaused = Boolean(o.isPaused) && !isPlaying;
    if (!isPlaying && !isPaused) return -1;
    const rawSub = Number(o.currentSubdivisionIndex);
    if (!Number.isFinite(rawSub) || rawSub < 0) return 0;
    return Math.min(totalSlots - 1, Math.floor(rawSub));
  }

  const rhythmGridModule = Object.freeze({
    STRUMMED_INSTRUMENTS,
    NON_STRUMMED_INSTRUMENTS,
    isStrummedInstrument,
    getMeterCountGrid,
    classifySlotToken,
    buildRhythmEvents,
    resolveTransportPosition,
    stepTransportState,
    resolveActiveSlotIndex
  });

  QCoach.rhythmGrid = rhythmGridModule;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = rhythmGridModule;
  }
})(typeof window !== 'undefined' ? window : globalThis);
