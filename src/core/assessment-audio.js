/**
 * QCoach Studio — M3 On-Device Instrument Audio Assessment & Confidence Engine
 *
 * Pure on-device signal analysis (zero cloud audio upload, zero raw audio retention).
 * Separates musical score from evidence confidence (High / Medium / Low / Unassessable).
 * Provides dedicated low-frequency YIN pitch detection (critical for Bass E1=41.2Hz..G2=98Hz),
 * chroma-based chord matching with capo/voicing awareness, onset/rhythm/sustain analysis,
 * and six instrument-specific assessment adapters with honest non-claims.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  // W1.2 R11-A: Private WeakMap binding real acoustic signal evaluations to their result objects
  const EVALUATED_AUDIO_RESULTS = new WeakMap();
  let _audioVerifierBound = false;

  function getContracts() {
    if (QCoach.assessmentContracts) return QCoach.assessmentContracts;
    if (typeof require === 'function') return require('./assessment-contracts.js');
    return null;
  }

  const PITCH_CLASSES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];
  const ENHARMONIC = { Db: 'C#', Eb: 'D#', Gb: 'F#', Ab: 'G#', 'A#': 'Bb' };

  const CHORD_INTERVALS = Object.freeze({
    '': [0, 4, 7],
    maj: [0, 4, 7],
    m: [0, 3, 7],
    min: [0, 3, 7],
    '7': [0, 4, 7, 10],
    maj7: [0, 4, 7, 11],
    m7: [0, 3, 7, 10],
    '6': [0, 4, 7, 9],
    m6: [0, 3, 7, 9],
    sus4: [0, 5, 7],
    sus2: [0, 2, 7],
    '5': [0, 7],
    dim: [0, 3, 6],
    add9: [0, 4, 7, 2]
  });

  function normalizePitchClass(note) {
    if (!note || typeof note !== 'string') return null;
    const m = note.trim().match(/^([A-Ga-g])([#b]?)/);
    if (!m) return null;
    const raw = m[1].toUpperCase() + (m[2] || '');
    const mapped = ENHARMONIC[raw] || raw;
    return PITCH_CLASSES.includes(mapped) ? mapped : null;
  }

  function noteNameToMidi(noteName) {
    if (typeof noteName === 'number' && Number.isFinite(noteName)) return noteName;
    if (typeof noteName !== 'string') return null;
    const m = noteName.trim().match(/^([A-Ga-g])([#b]?)(-?\d)$/);
    if (!m) return null;
    const pc = normalizePitchClass(m[1] + m[2]);
    const idx = PITCH_CLASSES.indexOf(pc);
    if (idx < 0) return null;
    const octave = parseInt(m[3], 10);
    return (octave + 1) * 12 + idx;
  }

  function midiToHz(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function hzToMidi(hz) {
    if (!hz || hz <= 0) return null;
    return 69 + 12 * Math.log2(hz / 440);
  }

  function centsDifference(detectedHz, expectedHz) {
    if (!detectedHz || !expectedHz || detectedHz <= 0 || expectedHz <= 0) return Infinity;
    return 1200 * Math.log2(detectedHz / expectedHz);
  }

  function parseChordPitchClasses(chordName, capoFret) {
    if (!chordName || typeof chordName !== 'string') return null;
    const trimmed = chordName.trim();
    if (!trimmed || trimmed.includes('/')) return null;
    const m = trimmed.match(/^([A-Ga-g])([#b]?)(.*)$/);
    if (!m) return null;
    const rootPc = normalizePitchClass(m[1] + m[2]);
    const rootIdx = PITCH_CLASSES.indexOf(rootPc);
    if (rootIdx < 0) return null;
    const qualRaw = (m[3] || '').trim();
    // M3.2.1.2 (A05/A06): Never silently simplify unknown/unsupported chord qualities!
    if (!Object.prototype.hasOwnProperty.call(CHORD_INTERVALS, qualRaw)) return null;
    const intervals = CHORD_INTERVALS[qualRaw];
    const shift = Number(capoFret) ? ((Math.round(Number(capoFret)) % 12) + 12) % 12 : 0;
    return intervals.map((iv) => (rootIdx + iv + shift) % 12);
  }

  // =========================================================================
  // 1. SIGNAL QUALITY DIAGNOSTICS (SEPARATE FROM MUSICAL PERFORMANCE)
  // =========================================================================

  function analyzeSignalQuality(pcm, sampleRate, opts) {
    const options = opts || {};
    const sr = Number(sampleRate) || 44100;
    const reasons = [];

    if (options.permissionDenied) {
      return {
        usable: false,
        confidence: 'unassessable',
        rms: 0,
        peak: 0,
        clipRatio: 0,
        estimatedSnrDb: 0,
        reasons: ['permission_denied']
      };
    }
    if (options.deviceUnsupported) {
      return {
        usable: false,
        confidence: 'unassessable',
        rms: 0,
        peak: 0,
        clipRatio: 0,
        estimatedSnrDb: 0,
        reasons: ['device_unsupported']
      };
    }
    if (!pcm || !pcm.length || pcm.length < 256) {
      return {
        usable: false,
        confidence: 'unassessable',
        rms: 0,
        peak: 0,
        clipRatio: 0,
        estimatedSnrDb: 0,
        reasons: ['insufficient_audio_buffer']
      };
    }

    const n = pcm.length;
    let sumSq = 0;
    let peak = 0;
    let clippedCount = 0;
    let zeroCrossings = 0;
    let mean = 0;
    for (let i = 0; i < n; i++) mean += pcm[i];
    mean /= n;

    let prev = pcm[0] - mean;
    for (let i = 0; i < n; i++) {
      const v = pcm[i] - mean;
      const av = Math.abs(pcm[i]);
      sumSq += v * v;
      if (av > peak) peak = av;
      if (av >= 0.98) clippedCount++;
      if (i > 0 && ((prev >= 0 && v < 0) || (prev < 0 && v >= 0))) zeroCrossings++;
      prev = v;
    }

    const rms = Math.sqrt(sumSq / n);
    const clipRatio = clippedCount / n;
    const zcr = zeroCrossings / n;
    const noiseFloorRms = Number(options.noiseFloorRms) > 0 ? Number(options.noiseFloorRms) : 0.008;
    const estimatedSnrDb = rms > 0 ? 20 * Math.log10(Math.max(rms, 1e-6) / Math.max(noiseFloorRms, 1e-6)) : 0;

    // Silence check
    if (rms < 0.008 || peak < 0.015) {
      reasons.push('silence');
      return {
        usable: false,
        confidence: 'unassessable',
        rms,
        peak,
        clipRatio,
        zcr,
        estimatedSnrDb,
        reasons
      };
    }

    // Severe clipping check
    if (clipRatio >= 0.04) {
      reasons.push('clipping');
    } else if (clipRatio >= 0.01) {
      reasons.push('mild_clipping');
    }

    // Broadband noise / very high ZCR check (white noise has ZCR ~0.5)
    if (zcr > 0.34 && (options.maxHz || 2200) < sr * 0.12) {
      reasons.push('high_noise');
    }

    if (estimatedSnrDb < 6) {
      reasons.push('low_snr');
    }

    if (Number(options.latencyMs) > 160) {
      reasons.push('high_latency');
    }

    let confidence = 'high';
    if (reasons.includes('clipping') || reasons.includes('high_noise')) {
      confidence = 'low';
    } else if (reasons.includes('low_snr') || reasons.includes('mild_clipping') || reasons.includes('high_latency')) {
      confidence = 'medium';
    }

    return {
      usable: true,
      confidence,
      rms,
      peak,
      clipRatio,
      zcr,
      estimatedSnrDb: Math.round(estimatedSnrDb * 10) / 10,
      reasons
    };
  }

  // =========================================================================
  // 2. DEDICATED YIN-STYLE PITCH ESTIMATOR (SUPPORTS BASS LOW FUNDAMENTALS)
  // =========================================================================

  function estimatePitchYIN(pcm, sampleRate, opts) {
    const options = opts || {};
    const sr = Number(sampleRate) || 44100;
    const minHz = Number(options.minHz) || 60;
    const maxHz = Number(options.maxHz) || 1800;
    const threshold = Number(options.threshold) || 0.16;

    if (!pcm || pcm.length < 512) {
      return { hz: -1, clarity: 0, confidence: 'unassessable', reason: 'short_buffer' };
    }

    const halfLen = Math.floor(pcm.length / 2);
    const minTau = Math.max(8, Math.floor(sr / maxHz));
    const requiredMaxTau = Math.ceil(sr / minHz);
    if (options.preferLowFundamental && halfLen <= requiredMaxTau) {
      return { hz: -1, clarity: 0, confidence: 'unassessable', reason: 'window_too_short_for_min_hz' };
    }
    const maxTau = Math.min(halfLen - 2, requiredMaxTau);

    if (maxTau <= minTau + 2) {
      return { hz: -1, clarity: 0, confidence: 'unassessable', reason: 'window_too_short_for_min_hz' };
    }

    // Remove DC offset
    let mean = 0;
    for (let i = 0; i < pcm.length; i++) mean += pcm[i];
    mean /= pcm.length;

    const centered = new Float32Array(pcm.length);
    for (let i = 0; i < pcm.length; i++) centered[i] = pcm[i] - mean;

    const diff = new Float32Array(maxTau + 2);
    const cmndf = new Float32Array(maxTau + 2);
    cmndf[0] = 1;

    let runningSum = 0;
    // Use fixed integration window W = halfLen so difference function is well-normalized across lags
    const W = halfLen;
    for (let tau = 1; tau <= maxTau; tau++) {
      let sum = 0;
      for (let i = 0; i < W; i++) {
        const d = centered[i] - centered[i + tau];
        sum += d * d;
      }
      diff[tau] = sum;
      runningSum += sum;
      cmndf[tau] = runningSum > 0 ? (diff[tau] * tau) / runningSum : 1;
    }

    // Find first dip below threshold within [minTau, maxTau]
    let bestTau = -1;
    for (let tau = minTau; tau < maxTau; tau++) {
      if (cmndf[tau] < threshold) {
        while (tau + 1 < maxTau && cmndf[tau + 1] < cmndf[tau]) {
          tau++;
        }
        bestTau = tau;
        break;
      }
    }

    // Fallback to global minimum in band if no dip crossed strict threshold
    let minVal = 1;
    if (bestTau < 0) {
      for (let tau = minTau; tau <= maxTau; tau++) {
        if (cmndf[tau] < minVal) {
          minVal = cmndf[tau];
          bestTau = tau;
        }
      }
    } else {
      minVal = cmndf[bestTau];
    }

    if (bestTau < minTau || minVal > 0.42) {
      return { hz: -1, clarity: Math.max(0, 1 - minVal), confidence: 'low', reason: 'unstable_pitch' };
    }

    // Parabolic interpolation around bestTau for sub-sample frequency precision
    let refinedTau = bestTau;
    if (bestTau > minTau && bestTau < maxTau) {
      const s0 = cmndf[bestTau - 1];
      const s1 = cmndf[bestTau];
      const s2 = cmndf[bestTau + 1];
      const denom = 2 * (2 * s1 - s2 - s0);
      if (Math.abs(denom) > 1e-9) {
        const delta = (s2 - s0) / denom;
        if (Math.abs(delta) < 1) refinedTau = bestTau + delta;
      }
    }

    const hz = sr / refinedTau;
    const clarity = Math.max(0, Math.min(1, 1 - minVal));

    // Octave / harmonic check: verify if 2*tau (one octave lower) has an almost equally deep dip
    // which can happen on bass/guitar when 2nd harmonic is stronger than fundamental.
    let harmonicWarning = false;
    const doubleTau = Math.round(refinedTau * 2);
    if (doubleTau <= maxTau && cmndf[doubleTau] < minVal - 0.01 && cmndf[doubleTau] < 0.20) {
      // If instrument is bass and doubleTau is in range, prefer lower fundamental!
      if (options.preferLowFundamental && (sr / doubleTau) >= minHz) {
        const subHz = sr / doubleTau;
        return {
          hz: Math.round(subHz * 100) / 100,
          clarity: Math.round(Math.max(0, 1 - cmndf[doubleTau]) * 1000) / 1000,
          confidence: clarity >= 0.82 ? 'high' : 'medium',
          harmonicResolved: true
        };
      }
      harmonicWarning = true;
    }

    const confidence = clarity >= 0.85 ? 'high' : (clarity >= 0.68 ? 'medium' : 'low');
    return {
      hz: Math.round(hz * 100) / 100,
      clarity: Math.round(clarity * 1000) / 1000,
      confidence,
      harmonicWarning
    };
  }

  // =========================================================================
  // 3. GOERTZEL CHROMA & CHORD ESTIMATOR (POLYPHONY & AMBIGUITY AWARE)
  // =========================================================================

  function goertzelEnergy(pcm, sampleRate, targetHz) {
    const n = pcm.length;
    const k = Math.round((n * targetHz) / sampleRate);
    if (k <= 0 || k >= n / 2) return 0;
    const omega = (2 * Math.PI * k) / n;
    const coeff = 2 * Math.cos(omega);
    let s0 = 0;
    let s1 = 0;
    let s2 = 0;
    for (let i = 0; i < n; i++) {
      s0 = pcm[i] + coeff * s1 - s2;
      s2 = s1;
      s1 = s0;
    }
    const power = s1 * s1 + s2 * s2 - coeff * s1 * s2;
    return Math.max(0, power) / (n * n);
  }

  function computeChromaProfile(pcm, sampleRate, opts) {
    const options = opts || {};
    const sr = Number(sampleRate) || 44100;
    const minHz = Number(options.minHz) || 82;
    const maxHz = Number(options.maxHz) || 1400;
    const chroma = new Float64Array(12);

    // Sum energy across musical MIDI pitches in instrument range
    const minMidi = Math.max(24, Math.floor(hzToMidi(minHz)));
    const maxMidi = Math.min(96, Math.ceil(hzToMidi(maxHz)));

    let total = 0;
    for (let m = minMidi; m <= maxMidi; m++) {
      const hz = midiToHz(m);
      if (hz < minHz || hz > maxHz) continue;
      const e = goertzelEnergy(pcm, sr, hz);
      const pc = ((m % 12) + 12) % 12;
      chroma[pc] += e;
      total += e;
    }

    if (total > 0) {
      for (let i = 0; i < 12; i++) chroma[i] /= total;
    }
    return { chroma: Array.from(chroma), totalEnergy: total };
  }

  function matchChordFromChroma(chroma, targetChord, opts) {
    const options = opts || {};
    const capoFret = Number(options.capoFret) || 0;
    const hasExplicitCandidates = Array.isArray(options.candidateChords);
    const defaultFallback = [
      'C', 'G', 'Am', 'F', 'D', 'Em', 'Dm', 'A', 'E',
      'G7', 'C7', 'D7', 'E7', 'A7', 'Bm', 'Bb',
      'Cmaj7', 'Fmaj7', 'G6', 'Am7', 'Dm7'
    ];
    const baseCandidates = hasExplicitCandidates ? options.candidateChords.slice() : defaultFallback;

    // Validate target chord if supplied (A05/A06: never simplify unsupported chord symbols)
    const targetPcs = targetChord ? parseChordPitchClasses(targetChord, capoFret) : null;
    if (targetChord && !targetPcs) {
      return {
        detectedChord: null,
        bestScore: 0,
        targetScore: 0,
        targetMatched: false,
        margin: 0,
        ambiguous: false,
        unsupportedChord: true,
        insufficientCandidates: false,
        reason: 'unsupported_chord_symbol',
        candidateCount: 0,
        activePitchClasses: Array.isArray(chroma) ? chroma.filter((v) => v >= 0.07).length : 0
      };
    }

    // Deduplicate valid candidates; include targetChord for scoring ONLY if it doesn't manufacture a target-only list
    const uniqueCandidates = [];
    const seenLabels = new Set();
    const pushValid = (ch) => {
      if (!ch || typeof ch !== 'string' || seenLabels.has(ch)) return;
      const pcs = parseChordPitchClasses(ch, capoFret);
      if (!pcs || !pcs.length) return;
      seenLabels.add(ch);
      uniqueCandidates.push({ chord: ch, pcs });
    };
    baseCandidates.forEach(pushValid);

    // M3.2.1.2 (A04): Reject target-only or < 2 candidate lists so classifier cannot trivially return the target!
    if (hasExplicitCandidates && uniqueCandidates.length < 2) {
      return {
        detectedChord: null,
        bestScore: 0,
        targetScore: 0,
        targetMatched: false,
        margin: 0,
        ambiguous: true,
        unsupportedChord: false,
        insufficientCandidates: true,
        reason: 'insufficient_candidate_vocabulary',
        candidateCount: uniqueCandidates.length,
        activePitchClasses: Array.isArray(chroma) ? chroma.filter((v) => v >= 0.07).length : 0
      };
    }

    if (targetChord && !seenLabels.has(targetChord)) {
      pushValid(targetChord);
    }

    const scored = uniqueCandidates.map(({ chord: ch, pcs }) => {
      const pcSet = new Set(pcs);
      let inChordEnergy = 0;
      let presentTones = 0;
      for (let i = 0; i < 12; i++) {
        if (pcSet.has(i)) {
          inChordEnergy += chroma[i];
          if (chroma[i] >= 0.08) presentTones++;
        }
      }
      const coverage = presentTones / pcSet.size;
      const score = Math.max(0, Math.min(1, inChordEnergy * 0.65 + coverage * 0.35));
      return { chord: ch, score, inChordEnergy, coverage };
    }).sort((a, b) => b.score - a.score);

    const best = scored[0] || { chord: null, score: 0 };
    const runnerUp = scored[1] || { chord: null, score: 0 };
    const targetEntry = targetChord
      ? (scored.find((s) => s.chord === targetChord) || { chord: targetChord, score: 0, coverage: 0 })
      : best;
    const margin = best.score - runnerUp.score;

    // Polyphonic ambiguity detection (A18): if energy is smeared across >= 6 pitch classes OR
    // top two candidates are too close (margin < 0.04) — even when best.chord === targetChord!
    const activeBins = chroma.filter((v) => v >= 0.07).length;
    const ambiguous = activeBins >= 6 || (best.score > 0.3 && margin < 0.04);

    return {
      detectedChord: best.chord,
      runnerUpChord: runnerUp.chord,
      bestScore: Math.round(best.score * 1000) / 1000,
      targetScore: Math.round(targetEntry.score * 1000) / 1000,
      targetMatched: !ambiguous && (best.chord === targetChord || (targetEntry.score >= 0.68 && (best.score - targetEntry.score) <= 0.05)),
      margin: Math.round(margin * 1000) / 1000,
      ambiguous,
      unsupportedChord: false,
      insufficientCandidates: false,
      reason: ambiguous ? 'ambiguous_polyphony' : null,
      candidateCount: uniqueCandidates.length,
      activePitchClasses: activeBins
    };
  }

  // =========================================================================
  // 4. RHYTHM, ONSET & DURATION ANALYZER
  // =========================================================================

  function analyzeRhythmAndDuration(observedOnsetsMs, expectedBeatsMs, bpm, opts) {
    const options = opts || {};
    const latencyOffsetMs = Number(options.latencyOffsetMs) || 0;
    const beatMs = 60000 / Math.max(30, Number(bpm) || 80);
    const toleranceMs = Number(options.toleranceMs) || Math.min(140, Math.max(65, beatMs * 0.18));

    if (!Array.isArray(expectedBeatsMs) || !expectedBeatsMs.length) {
      return { score: null, confidence: 'unassessable', meanErrorMs: null, matchedCount: 0, totalExpected: 0 };
    }
    if (!Array.isArray(observedOnsetsMs) || !observedOnsetsMs.length) {
      return { score: null, confidence: 'unassessable', meanErrorMs: null, matchedCount: 0, totalExpected: expectedBeatsMs.length, reason: 'no_onsets_detected' };
    }

    const compensated = observedOnsetsMs.map((t) => Number(t) - latencyOffsetMs);
    let matched = 0;
    let totalAbsErr = 0;
    let earlyCount = 0;
    let lateCount = 0;

    expectedBeatsMs.forEach((exp) => {
      let bestErr = Infinity;
      let signedErr = 0;
      for (let i = 0; i < compensated.length; i++) {
        const err = compensated[i] - exp;
        if (Math.abs(err) < bestErr) {
          bestErr = Math.abs(err);
          signedErr = err;
        }
      }
      if (bestErr <= toleranceMs) {
        matched++;
        totalAbsErr += bestErr;
        if (signedErr < -toleranceMs * 0.35) earlyCount++;
        else if (signedErr > toleranceMs * 0.35) lateCount++;
      } else {
        totalAbsErr += Math.min(bestErr, beatMs * 0.5);
      }
    });

    const meanErrorMs = Math.round(totalAbsErr / expectedBeatsMs.length);
    const hitRatio = matched / expectedBeatsMs.length;
    const timingPrecision = Math.max(0, 1 - meanErrorMs / (beatMs * 0.45));
    const score = Math.round(Math.max(0, Math.min(100, (hitRatio * 0.65 + timingPrecision * 0.35) * 100)));

    let durationScore = null;
    if (Array.isArray(options.observedDurationsMs) && Array.isArray(options.expectedDurationsMs) && options.expectedDurationsMs.length) {
      const len = Math.min(options.observedDurationsMs.length, options.expectedDurationsMs.length);
      let durAcc = 0;
      for (let i = 0; i < len; i++) {
        const expD = Math.max(50, Number(options.expectedDurationsMs[i]) || beatMs);
        const obsD = Math.max(0, Number(options.observedDurationsMs[i]) || 0);
        const ratioErr = Math.abs(obsD - expD) / expD;
        durAcc += Math.max(0, 1 - ratioErr);
      }
      durationScore = Math.round((durAcc / len) * 100);
    }

    const confidence = matched >= Math.ceil(expectedBeatsMs.length * 0.5) ? 'high' : (matched > 0 ? 'medium' : 'low');

    return {
      score,
      durationScore,
      confidence,
      meanErrorMs,
      matchedCount: matched,
      totalExpected: expectedBeatsMs.length,
      earlyCount,
      lateCount
    };
  }

  // =========================================================================
  // 5. CONFIDENCE COMBINATION & HONEST FEEDBACK GENERATOR
  // =========================================================================

  const CONF_RANK = { unassessable: 0, low: 1, medium: 2, high: 3 };
  const CONF_BY_RANK = ['unassessable', 'low', 'medium', 'high'];

  function minConfidence(a, b) {
    const ra = CONF_RANK[a] !== undefined ? CONF_RANK[a] : 0;
    const rb = CONF_RANK[b] !== undefined ? CONF_RANK[b] : 0;
    return CONF_BY_RANK[Math.min(ra, rb)];
  }

  function buildHonestFeedback(instrumentId, taskSpec, result) {
    const contracts = getContracts();
    const bp = contracts ? contracts.getInstrumentBlueprint(instrumentId) : null;
    const nonClaims = bp ? bp.nonClaims : [];
    const conf = result.confidence;

    if (conf === 'unassessable') {
      const r = (result.signalReasons && result.signalReasons[0]) || 'no_usable_signal';
      const causeMap = {
        permission_denied: 'Microphone permission was not granted.',
        device_unsupported: 'Audio input is not available on this device/browser.',
        silence: 'No clear instrument sound was heard (silence or below noise floor).',
        insufficient_audio_buffer: 'The audio clip was too short to analyze.'
      };
      return {
        headline: 'Could not assess audio — not counted as a musical miss',
        measuredSummary: causeMap[r] || 'Audio signal could not be measured reliably.',
        notMeasured: nonClaims.slice(),
        nextStep: r === 'permission_denied' || r === 'device_unsupported'
          ? 'Use the non-microphone self-check route to keep learning without interruption.'
          : 'Move slightly closer to the microphone, play one steady note or chord, and try again.'
      };
    }

    if (conf === 'low') {
      const r = (result.signalReasons && result.signalReasons[0]) || 'unstable_signal';
      const issueMap = {
        clipping: 'The microphone signal clipped (input was too loud).',
        high_noise: 'Background noise was too strong to isolate your instrument cleanly.',
        ambiguous_polyphony: 'Overlapping resonances made the chord ambiguous to the microphone.',
        unstable_pitch: 'The pitch was too unstable or noisy for a reliable reading.',
        out_of_range: 'The detected pitch fell outside the expected instrument range.'
      };
      return {
        headline: 'Low-confidence audio reading — not treated as musical failure',
        measuredSummary: issueMap[r] || 'Signal quality was too low for a confident assessment.',
        notMeasured: nonClaims.slice(),
        nextStep: r === 'clipping'
          ? 'Step back slightly or lower input gain so the meter stays in the green, then retry.'
          : 'Try again in a quieter spot, or continue with a non-microphone self-check.'
      };
    }

    const measuredParts = [];
    if (result.metrics.pitchScore !== null && result.metrics.pitchScore !== undefined) {
      measuredParts.push(`Pitch/note accuracy: ${result.metrics.pitchScore}%`);
    }
    if (result.metrics.chordScore !== null && result.metrics.chordScore !== undefined) {
      measuredParts.push(`Chord match: ${result.metrics.chordScore}%`);
    }
    if (result.metrics.rhythmScore !== null && result.metrics.rhythmScore !== undefined) {
      measuredParts.push(`Rhythm/timing: ${result.metrics.rhythmScore}%`);
    }
    if (result.metrics.durationScore !== null && result.metrics.durationScore !== undefined) {
      measuredParts.push(`Duration/sustain: ${result.metrics.durationScore}%`);
    }

    let nextStep = 'Great momentum — move to your next Guided Path activity.';
    if (result.score < 70) {
      if (result.metrics.rhythmScore !== null && result.metrics.rhythmScore < 70) {
        nextStep = 'Lock onto the metronome pulse first, then bring the notes/chords back in.';
      } else if (result.metrics.chordScore !== null && result.metrics.chordScore < 70) {
        nextStep = 'Play each chord slowly and check that every string/key rings cleanly before switching.';
      } else if (result.metrics.pitchScore !== null && result.metrics.pitchScore < 70) {
        nextStep = 'Check your tuning and hold the target note steadily for a full beat.';
      }
    } else if (conf === 'medium') {
      nextStep = 'Solid take (medium audio confidence). Repeat once in a quiet spot if you want a high-confidence independent record.';
    }

    return {
      headline: result.score >= 70 ? 'Solid musical evidence recorded' : 'Useful practice take — clear focus area identified',
      measuredSummary: measuredParts.join(' · ') || 'Task evidence captured.',
      notMeasured: nonClaims.slice(),
      nextStep
    };
  }

  // =========================================================================
  // 6. SIX INSTRUMENT-SPECIFIC ASSESSMENT ADAPTERS
  // =========================================================================

  function assessInstrumentAttempt(instrumentId, taskSpec, signalBundle, opts) {
    const contracts = getContracts();
    const id = typeof instrumentId === 'string' ? instrumentId.trim().toLowerCase() : '';
    const bp = contracts ? contracts.getInstrumentBlueprint(id) : null;
    if (!bp) {
      throw new Error(`Unsupported instrument for assessment: ${instrumentId}`);
    }
    const task = taskSpec || {};
    const sig = signalBundle || {};
    const options = opts || {};

    // Non-audio / self-check route (useful, never punished, explicitly classified)
    if (sig.nonAudioSelfCheck || task.inputMode === 'non_audio') {
      const selfOk = Boolean(sig.selfCheckPassed || sig.taskCompleted);
      const nonAudioScore = sig.taskScore !== undefined ? Math.max(0, Math.min(100, Math.round(Number(sig.taskScore)))) : (selfOk ? 75 : 50);
      return {
        instrumentId: id,
        taskId: task.taskId || 'non-audio-task',
        score: nonAudioScore,
        confidence: sig.taskScore !== undefined ? 'medium' : 'low',
        musicalOutcome: selfOk ? 'self_reported_pass' : 'practised',
        evidenceClass: sig.taskScore !== undefined ? 'non_audio_task' : 'self_check',
        metrics: { pitchScore: null, chordScore: null, rhythmScore: null, durationScore: null },
        signalReasons: sig.permissionDenied ? ['permission_denied'] : ['non_audio_route'],
        feedback: {
          headline: 'Non-microphone practice recorded',
          measuredSummary: sig.taskScore !== undefined
            ? `Non-audio task check score: ${nonAudioScore}%.`
            : 'Self-check completed without microphone audio.',
          notMeasured: ['Audio pitch, chord accuracy, and timing were not measured via microphone.'].concat(bp.nonClaims),
          nextStep: 'Continue your Guided Path; whenever a microphone is available, an independent audio take can confirm mastery.'
        },
        rawAudioRetained: false,
        rawAudioUploaded: false
      };
    }

    const sr = Number(sig.sampleRate) || 44100;
    const quality = analyzeSignalQuality(sig.pcm, sr, {
      permissionDenied: sig.permissionDenied,
      deviceUnsupported: sig.deviceUnsupported,
      noiseFloorRms: sig.noiseFloorRms,
      latencyMs: sig.latencyMs,
      maxHz: bp.pitchRangeHz.maxHz
    });

    if (!quality.usable) {
      const unassessable = {
        instrumentId: id,
        taskId: task.taskId || 'audio-task',
        score: null,
        confidence: 'unassessable',
        musicalOutcome: 'unassessable',
        evidenceClass: 'unassessable',
        metrics: { pitchScore: null, chordScore: null, rhythmScore: null, durationScore: null },
        signalReasons: quality.reasons,
        signalQuality: quality,
        rawAudioRetained: false,
        rawAudioUploaded: false
      };
      unassessable.feedback = buildHonestFeedback(id, task, unassessable);
      return unassessable;
    }

    let confidence = quality.confidence;
    const reasons = quality.reasons.slice();
    const metrics = {
      pitchScore: null,
      chordScore: null,
      rhythmScore: null,
      durationScore: null,
      detectedHz: null,
      detectedChord: null,
      centsError: null
    };

    const taskType = task.taskType || (id === 'bass' || id === 'harmonica' ? 'monophonic_note' : 'chord');

    // A. Monophonic pitch evaluation (Bass low-freq, Harmonica single-note, Ukulele/Guitar/Piano/Harmonium melody)
    if (taskType === 'monophonic_note' || taskType === 'melody' || task.expectedNote || task.expectedHz) {
      const expectedHz = Number(task.expectedHz) || (task.expectedNote ? midiToHz(noteNameToMidi(task.expectedNote)) : null);
      const pitchRes = estimatePitchYIN(sig.pcm, sr, {
        minHz: bp.pitchRangeHz.minHz,
        maxHz: bp.pitchRangeHz.maxHz,
        preferLowFundamental: id === 'bass'
      });

      if (pitchRes.hz <= 0) {
        confidence = minConfidence(confidence, 'low');
        if (pitchRes.reason && !reasons.includes(pitchRes.reason)) reasons.push(pitchRes.reason);
      } else {
        metrics.detectedHz = pitchRes.hz;
        confidence = minConfidence(confidence, pitchRes.confidence);

        if (pitchRes.hz < bp.pitchRangeHz.minHz || pitchRes.hz > bp.pitchRangeHz.maxHz) {
          confidence = minConfidence(confidence, 'low');
          reasons.push('out_of_range');
        }

        if (expectedHz) {
          const cents = Math.abs(centsDifference(pitchRes.hz, expectedHz));
          metrics.centsError = Math.round(cents);
          // Instrument-appropriate intonation tolerance (bass/harmonica slightly more forgiving on cents than keyboard)
          const perfectCents = id === 'bass' || id === 'harmonica' ? 22 : 18;
          const maxCents = id === 'bass' || id === 'harmonica' ? 70 : 60;
          if (cents <= perfectCents) {
            metrics.pitchScore = 100;
          } else if (cents >= maxCents) {
            metrics.pitchScore = Math.max(0, Math.round(40 * Math.max(0, 1 - (cents - maxCents) / 100)));
          } else {
            metrics.pitchScore = Math.round(100 - ((cents - perfectCents) / (maxCents - perfectCents)) * 45);
          }
        }
      }
    }

    // B. Polyphonic chord evaluation (Ukulele, Guitar with capo/voicing, Piano, Harmonium, supported Harmonica chord tasks — NOT Bass)
    if ((taskType === 'chord' || taskType === 'chord_and_rhythm') && task.expectedChord && id !== 'bass') {
      const hasUnsupportedTaskChords = Array.isArray(task.unsupportedChords) && task.unsupportedChords.length > 0;
      const incompleteCoverage = task.candidateCoverageComplete === false;
      if (hasUnsupportedTaskChords || incompleteCoverage) {
        confidence = 'unassessable';
        reasons.push('unsupported_chord_symbol');
        metrics.detectedChord = null;
        metrics.chordScore = null;
        metrics.bestChordScore = null;
        metrics.targetChordScore = null;
        metrics.chordMargin = 0;
        metrics.chordAmbiguous = false;
        metrics.candidateCount = Array.isArray(task.candidateChords) ? task.candidateChords.length : 0;
        metrics.candidateTaskId = task.taskId || null;
      } else {
        let resolvedCandidates = Array.isArray(task.candidateChords) ? task.candidateChords : undefined;
        if (!resolvedCandidates && contracts && typeof contracts.buildCandidateChordVocabulary === 'function') {
          const vocab = contracts.buildCandidateChordVocabulary(id, task.expectedProgression || [task.expectedChord], {
            taskId: task.taskId,
            taskType
          });
          if (vocab && vocab.supported && vocab.candidateChords.length >= 2) {
            resolvedCandidates = vocab.candidateChords;
          }
        }
        const chromaRes = computeChromaProfile(sig.pcm, sr, {
          minHz: bp.pitchRangeHz.minHz,
          maxHz: bp.pitchRangeHz.maxHz
        });
        const chordRes = matchChordFromChroma(chromaRes.chroma, task.expectedChord, {
          capoFret: id === 'guitar' ? (Number(task.capoFret) || 0) : 0,
          candidateChords: resolvedCandidates
        });
        metrics.detectedChord = chordRes.detectedChord;
        metrics.runnerUpChord = chordRes.runnerUpChord || null;
        metrics.bestChordScore = Math.round(chordRes.bestScore * 100);
        metrics.targetChordScore = Math.round(chordRes.targetScore * 100);
        metrics.chordMargin = chordRes.margin;
        metrics.chordAmbiguous = Boolean(chordRes.ambiguous);
        metrics.candidateCount = chordRes.candidateCount;
        metrics.candidateTaskId = task.taskId || null;
        if (chordRes.unsupportedChord) {
          confidence = 'unassessable';
          reasons.push('unsupported_chord_symbol');
          metrics.chordScore = null;
        } else if (chordRes.insufficientCandidates) {
          confidence = 'unassessable';
          reasons.push('insufficient_candidate_vocabulary');
          metrics.chordScore = null;
        } else {
          if (chordRes.ambiguous) {
            confidence = minConfidence(confidence, 'low');
            reasons.push('ambiguous_polyphony');
          }
          const isProgressionWindow = Array.isArray(task.expectedProgression) && task.expectedProgression.length >= 2;
          metrics.chordScore = isProgressionWindow ? metrics.bestChordScore : metrics.targetChordScore;
        }
      }
    }

    // C. Rhythm, onset & duration evaluation (all 6 instruments when beat/onset timestamps provided)
    if (Array.isArray(sig.observedOnsetsMs) && Array.isArray(task.expectedBeatsMs) && task.expectedBeatsMs.length) {
      const rhy = analyzeRhythmAndDuration(sig.observedOnsetsMs, task.expectedBeatsMs, task.bpm || 80, {
        latencyOffsetMs: sig.latencyMs || 0,
        observedDurationsMs: sig.observedDurationsMs,
        expectedDurationsMs: task.expectedDurationsMs
      });
      metrics.rhythmScore = rhy.score;
      metrics.durationScore = rhy.durationScore;
      confidence = minConfidence(confidence, rhy.confidence);
    }

    // D. Compute composite score ONLY when confidence is Medium or High; low confidence is NOT musical failure
    const scoreParts = [];
    if (metrics.pitchScore !== null) scoreParts.push(metrics.pitchScore);
    if (metrics.chordScore !== null) scoreParts.push(metrics.chordScore);
    if (metrics.rhythmScore !== null) scoreParts.push(metrics.rhythmScore);
    if (metrics.durationScore !== null) scoreParts.push(metrics.durationScore);

    const compositeScore = scoreParts.length
      ? Math.round(scoreParts.reduce((a, b) => a + b, 0) / scoreParts.length)
      : null;

    let musicalOutcome = 'inconclusive_signal';
    if (confidence === 'unassessable') {
      musicalOutcome = 'unassessable';
    } else if (confidence === 'low') {
      musicalOutcome = 'inconclusive_signal'; // NEVER musical failure
    } else if (compositeScore !== null) {
      const passCut = Number(task.passThreshold) || 70;
      musicalOutcome = compositeScore >= passCut ? 'passed' : 'needs_practice';
    }

    const result = {
      instrumentId: id,
      taskId: task.taskId || `${id}-${taskType}`,
      score: confidence === 'unassessable' ? null : compositeScore,
      confidence,
      musicalOutcome,
      evidenceClass: options.isIndependent ? 'audio_independent' : 'audio_guided',
      metrics,
      signalReasons: reasons,
      signalQuality: quality,
      notationContext: id === 'harmonium' ? (task.notationMode || 'sargam_western') : (id === 'guitar' ? { capoFret: Number(task.capoFret) || 0, tuning: task.tuning || 'standard' } : null),
      rawAudioRetained: false,
      rawAudioUploaded: false
    };
    result.feedback = buildHonestFeedback(id, task, result);
    if (sig.pcm && sig.pcm.length > 0 && quality && quality.usable !== false && confidence !== 'unassessable') {
      EVALUATED_AUDIO_RESULTS.set(result, Object.freeze({
        instrumentId: id,
        taskId: result.taskId,
        score: result.score,
        confidence: result.confidence,
        evidenceClass: result.evidenceClass,
        passed: result.passed !== false,
        musicalOutcome: result.musicalOutcome
      }));
    }
    return result;
  }

  // =========================================================================
  // 7. WP B (A15-A20): ORDERED NOTE SEQUENCE EVALUATOR (SCALES & MELODIES)
  // =========================================================================

  function assessNoteSequence(instrumentId, expectedSequence, observedEvents, opts) {
    const contracts = getContracts();
    const id = typeof instrumentId === 'string' ? instrumentId.trim().toLowerCase() : 'ukulele';
    const bp = contracts ? contracts.getInstrumentBlueprint(id) : null;
    const o = opts || {};
    const nonClaims = bp ? bp.nonClaims.slice() : [];

    if (!Array.isArray(expectedSequence) || expectedSequence.length < 2) {
      return {
        instrumentId: id,
        score: null,
        confidence: 'unassessable',
        musicalOutcome: 'unassessable',
        passed: false,
        reason: 'missing_verified_target_sequence',
        metrics: { completenessRatio: 0, orderMatchedCount: 0, totalExpected: 0, pitchScore: null, extraNotes: 0 },
        feedback: {
          headline: 'Sequence target not available — formative practice only',
          measuredSummary: 'This drill has no verified multi-note sequence target.',
          notMeasured: ['Ordered sequence completeness and pitch were not evaluated for mastery.'].concat(nonClaims),
          nextStep: 'Continue practicing on your Guided Path.'
        }
      };
    }

    const targetMidis = expectedSequence.map((n) => noteNameToMidi(n));
    const targetHzs = targetMidis.map((m) => (m !== null ? midiToHz(m) : null));
    const events = Array.isArray(observedEvents) ? observedEvents : [];

    // Filter usable high/medium confidence pitch observations
    const validObs = events.filter((e) => e && (e.confidence === 'high' || e.confidence === 'medium') && typeof e.detectedHz === 'number' && e.detectedHz > 0);
    if (validObs.length === 0) {
      const hasLow = events.some((e) => e && e.confidence === 'low');
      return {
        instrumentId: id,
        score: null,
        confidence: hasLow ? 'low' : 'unassessable',
        musicalOutcome: hasLow ? 'inconclusive_signal' : 'unassessable',
        passed: false,
        reason: hasLow ? 'low_confidence_signal' : 'insufficient_valid_events',
        metrics: { completenessRatio: 0, orderMatchedCount: 0, totalExpected: expectedSequence.length, pitchScore: null, extraNotes: 0 },
        feedback: {
          headline: hasLow ? 'Low-confidence audio — not treated as musical failure' : 'Insufficient sequence audio — not counted as a miss',
          measuredSummary: `0 usable note events detected for ${expectedSequence.length}-note sequence.`,
          notMeasured: nonClaims,
          nextStep: 'Play each note cleanly and distinctly closer to the microphone.'
        }
      };
    }

    // Collapse consecutive identical-pitch sustained windows into distinct note events (preserving intentional distinct notes)
    const distinctObs = [];
    validObs.forEach((ev) => {
      const midi = Math.round(hzToMidi(ev.detectedHz));
      const prev = distinctObs.length ? distinctObs[distinctObs.length - 1] : null;
      if (!prev || prev.midi !== midi || ev.isNewOnset) {
        distinctObs.push({ midi, hz: ev.detectedHz, confidence: ev.confidence });
      }
    });

    // Reject single sustained tonic or repeated single pitch immediately (A16)
    const uniqueMidisObserved = new Set(distinctObs.map((x) => x.midi));
    if (uniqueMidisObserved.size < 2) {
      return {
        instrumentId: id,
        score: Math.round((1 / expectedSequence.length) * 100),
        confidence: 'high',
        musicalOutcome: 'needs_practice',
        passed: false,
        reason: 'tonic_only_or_repeated_single_note',
        metrics: { completenessRatio: 1 / expectedSequence.length, orderMatchedCount: 1, totalExpected: expectedSequence.length, pitchScore: 100, extraNotes: Math.max(0, distinctObs.length - 1) },
        feedback: {
          headline: 'Incomplete sequence — only one pitch was played',
          measuredSummary: `Detected 1 unique pitch across ${distinctObs.length} event(s); ${expectedSequence.length} ordered notes required.`,
          notMeasured: nonClaims,
          nextStep: 'Play all notes of the scale/melody in order rather than repeating only the starting note.'
        }
      };
    }

    // Strict ordered alignment checking BOTH exact pitch AND exact octave (A16, A17)
    const maxCents = Number(o.pitchCentsTolerance) || (id === 'bass' || id === 'harmonica' ? 35 : 30);
    let targetIdx = 0;
    let pitchSum = 0;
    let extraNotes = 0;
    for (let i = 0; i < distinctObs.length; i++) {
      if (targetIdx >= targetHzs.length) {
        extraNotes++;
        continue;
      }
      const expHz = targetHzs[targetIdx];
      const cents = Math.abs(centsDifference(distinctObs[i].hz, expHz));
      if (cents <= maxCents) {
        // Exact pitch + octave match!
        const noteAcc = cents <= 15 ? 100 : Math.round(100 - ((cents - 15) / Math.max(1, maxCents - 15)) * 25);
        pitchSum += noteAcc;
        targetIdx++;
      } else {
        extraNotes++;
      }
    }

    const completenessRatio = targetIdx / expectedSequence.length;
    const pitchAccuracy = targetIdx > 0 ? Math.round(pitchSum / targetIdx) : 0;
    const extraPenalty = Math.min(35, extraNotes * 10);
    const compositeScore = Math.max(0, Math.min(100, Math.round(completenessRatio * 75 + (pitchAccuracy * 0.25) - extraPenalty)));

    // Only a COMPLETE, IN-ORDER sequence with acceptable extra-note tolerance and high/medium confidence can pass!
    const highCount = validObs.filter((v) => v.confidence === 'high').length;
    const confidence = highCount >= Math.ceil(validObs.length * 0.5) ? 'high' : 'medium';
    const passCut = Number(o.passScore) || 75;
    const completeAndOrdered = targetIdx === expectedSequence.length && extraNotes <= 1;
    const passed = completeAndOrdered && compositeScore >= passCut;

    let failReason = null;
    if (!completeAndOrdered) {
      failReason = targetIdx < expectedSequence.length ? 'incomplete_or_wrong_order_or_octave' : 'excess_extra_notes';
    }

    return {
      instrumentId: id,
      score: compositeScore,
      confidence,
      musicalOutcome: passed ? 'passed' : 'needs_practice',
      passed,
      reason: failReason,
      metrics: {
        completenessRatio: Math.round(completenessRatio * 1000) / 1000,
        orderMatchedCount: targetIdx,
        totalExpected: expectedSequence.length,
        pitchScore: pitchAccuracy,
        extraNotes
      },
      feedback: {
        headline: passed ? 'Full sequence accurately performed' : 'Sequence incomplete or out of order — keep practicing',
        measuredSummary: `Matched ${targetIdx}/${expectedSequence.length} ordered target notes (exact octave checked) · Pitch accuracy: ${pitchAccuracy}% · Extra/unmatched notes: ${extraNotes}.`,
        notMeasured: nonClaims,
        nextStep: passed ? 'Great full-sequence control — continue your Guided Path.' : 'Play every target note in exact order and octave cleanly.'
      }
    };
  }

  // =========================================================================
  // 8. M3.2.1.1: CHORD PROGRESSION DURATION & REPETITION INTEGRITY EVALUATOR
  // =========================================================================

  const DEFAULT_PROGRESSION_TOLERANCES = Object.freeze({
    calibrationStatus: 'provisional_heuristic',
    minDurationRatio: 0.65,
    maxDurationRatio: 1.65,
    sameChordRearticulationRatio: 0.78,
    sameChordRearticulationRatio68: 0.85,
    minRearticulationAbsoluteMs: 350,
    maxExtraUnmatchedEvents: 0
  });

  function resolveProgressionTargetForEvaluator(expectedProgressionOrTarget, opts, contracts) {
    const o = opts || {};
    if (o.expectedProgressionTarget && Array.isArray(o.expectedProgressionTarget.occurrences) && o.expectedProgressionTarget.occurrences.length >= 2) {
      return o.expectedProgressionTarget;
    }
    if (expectedProgressionOrTarget && typeof expectedProgressionOrTarget === 'object' && !Array.isArray(expectedProgressionOrTarget) && Array.isArray(expectedProgressionOrTarget.occurrences)) {
      return expectedProgressionOrTarget;
    }
    if (!Array.isArray(expectedProgressionOrTarget) || expectedProgressionOrTarget.length < 2) {
      return null;
    }
    // Build normalized progression target preserving EVERY occurrence including adjacent duplicates
    const pseudoDrill = {
      chords: expectedProgressionOrTarget.slice(),
      bpm: o.bpm,
      meter: o.meter,
      splitBar: o.splitBar,
      strumCode: o.strumCode,
      bars: o.bars,
      beatsPerSegment: o.beatsPerSegment,
      beatsPerBar: o.beatsPerBar,
      expectedSegmentDurationMs: o.expectedSegmentDurationMs,
      expectedDurationMs: o.expectedDurationMs,
      enforceDuration: o.enforceDuration,
      barLevelRepetition: o.barLevelRepetition
    };
    if (contracts && typeof contracts.buildExpectedProgressionTarget === 'function') {
      return contracts.buildExpectedProgressionTarget(pseudoDrill, expectedProgressionOrTarget);
    }
    const chords = expectedProgressionOrTarget.filter(Boolean);
    const hasAdjacentRepeats = chords.some((ch, idx) => idx > 0 && ch === chords[idx - 1]);
    const expDur = (typeof o.expectedSegmentDurationMs === 'number' && o.expectedSegmentDurationMs > 0)
      ? Math.round(o.expectedSegmentDurationMs)
      : ((typeof o.expectedDurationMs === 'number' && o.expectedDurationMs > 0) ? Math.round(o.expectedDurationMs) : null);
    const occurrences = chords.map((ch, idx) => ({
      occurrenceIndex: idx,
      barIndex: idx,
      segmentId: `bar_${idx + 1}`,
      chord: ch,
      isRepeatedFromPrevious: idx > 0 && ch === chords[idx - 1],
      beats: null,
      expectedDurationMs: expDur
    }));
    const durationMetadataAvailable = occurrences.length >= 2 && occurrences.every((x) => typeof x.expectedDurationMs === 'number' && x.expectedDurationMs > 0);
    return {
      occurrences,
      totalOccurrences: occurrences.length,
      hasAdjacentRepeats,
      durationEnforced: Boolean(hasAdjacentRepeats || expDur !== null || o.enforceDuration === true),
      durationMetadataAvailable,
      meter: o.meter || null,
      bpm: Number(o.bpm) || null,
      subdivision: null,
      beatsPerSegment: null,
      strumCode: o.strumCode || null,
      splitBar: Boolean(o.splitBar),
      timingProvenance: {
        meter: o.meter ? 'caller_options' : 'unavailable',
        bpm: Number(o.bpm) ? 'caller_options' : 'unavailable',
        subdivision: 'unavailable',
        barStructure: expDur !== null ? 'caller_options' : 'unavailable',
        segmentDuration: durationMetadataAvailable ? 'caller_options' : 'unavailable'
      },
      tolerances: Object.assign({}, DEFAULT_PROGRESSION_TOLERANCES)
    };
  }

  /**
   * Deduplicates raw observed chord events by windowId and segments them into bounded
   * chord segments without double-counting analyser frames or splitting sustained chords.
   */
  function segmentObservedChordEvents(observedChordEvents, target) {
    const rawEvents = Array.isArray(observedChordEvents) ? observedChordEvents : [];
    const seenWindowIds = new Set();
    const deduped = [];
    let duplicateWindowsIgnored = 0;

    for (let i = 0; i < rawEvents.length; i++) {
      const ev = rawEvents[i];
      if (!ev || typeof ev !== 'object') continue;
      if (ev.windowId !== undefined && ev.windowId !== null && ev.windowId !== '') {
        const key = String(ev.windowId);
        if (seenWindowIds.has(key)) {
          duplicateWindowsIgnored++;
          continue;
        }
        seenWindowIds.add(key);
      }
      deduped.push(ev);
    }

    let clippingCount = 0;
    let silenceCount = 0;
    let ambiguousCount = 0;
    let lowConfidenceCount = 0;
    const validObs = [];

    for (let i = 0; i < deduped.length; i++) {
      const ev = deduped[i];
      const reasons = Array.isArray(ev.signalReasons) ? ev.signalReasons : [];
      const isClipping = Boolean(ev.clipping || reasons.includes('clipping'));
      const isSilence = Boolean(ev.silence || reasons.includes('silence') || reasons.includes('low_signal'));
      const isAmbiguous = Boolean(ev.ambiguous || reasons.includes('ambiguous_polyphony'));
      if (isClipping) clippingCount++;
      if (isSilence) silenceCount++;
      if (isAmbiguous) ambiguousCount++;
      if (ev.confidence === 'low') lowConfidenceCount++;

      if ((ev.confidence === 'high' || ev.confidence === 'medium') && ev.detectedChord && !isAmbiguous && !isClipping && !isSilence) {
        validObs.push(ev);
      }
    }

    const tol = (target && target.tolerances) ? Object.assign({}, DEFAULT_PROGRESSION_TOLERANCES, target.tolerances) : DEFAULT_PROGRESSION_TOLERANCES;
    const durationEnforced = Boolean(target && target.durationEnforced);
    const occurrences = (target && Array.isArray(target.occurrences)) ? target.occurrences : [];
    const nominalExpectedDurMs = occurrences.length && typeof occurrences[0].expectedDurationMs === 'number' && occurrences[0].expectedDurationMs > 0
      ? occurrences[0].expectedDurationMs
      : null;
    const splitRatio = (target && target.meter === '6/8')
      ? tol.sameChordRearticulationRatio68
      : tol.sameChordRearticulationRatio;
    const sameChordSplitMs = nominalExpectedDurMs !== null
      ? Math.max(tol.minRearticulationAbsoluteMs, Math.round(nominalExpectedDurMs * splitRatio))
      : tol.minRearticulationAbsoluteMs;

    const segments = [];
    for (let i = 0; i < validObs.length; i++) {
      const ev = validObs[i];
      const evStartMs = typeof ev.startMs === 'number' && Number.isFinite(ev.startMs)
        ? ev.startMs
        : (typeof ev.frameTimeMs === 'number' && Number.isFinite(ev.frameTimeMs) ? ev.frameTimeMs : null);
      const evExplicitDurMs = typeof ev.durationMs === 'number' && Number.isFinite(ev.durationMs) && ev.durationMs > 0
        ? ev.durationMs
        : (typeof ev.endMs === 'number' && Number.isFinite(ev.endMs) && evStartMs !== null
          ? Math.max(0, ev.endMs - evStartMs)
          : (typeof ev.windowDurMs === 'number' && Number.isFinite(ev.windowDurMs) && ev.windowDurMs > 0 ? ev.windowDurMs : null));
      const evEndMs = typeof ev.endMs === 'number' && Number.isFinite(ev.endMs)
        ? ev.endMs
        : (evStartMs !== null && evExplicitDurMs !== null ? evStartMs + evExplicitDurMs : evStartMs);
      const evScore = typeof ev.chordScore === 'number' ? ev.chordScore : 85;
      const explicitNoBoundary = ev.rearticulationDetected === false && ev.isNewSegment !== true;
      const hasBoundary = !explicitNoBoundary && Boolean(ev.rearticulationDetected || ev.isNewSegment || ev.isNewOnset || ev.explicitBarBoundary);

      const prev = segments.length ? segments[segments.length - 1] : null;
      if (!prev) {
        segments.push({
          chord: ev.detectedChord,
          startMs: evStartMs,
          endMs: evEndMs,
          explicitDurationMs: evExplicitDurMs,
          windowCount: 1,
          intraSegmentOnsets: 0,
          rearticulatedFromPrev: false,
          scores: [evScore],
          confidences: [ev.confidence],
          windowIds: ev.windowId !== undefined && ev.windowId !== null ? [String(ev.windowId)] : []
        });
        continue;
      }

      if (prev.chord !== ev.detectedChord) {
        // Chord changed: close previous segment at this segment's start if later
        if (evStartMs !== null && (prev.endMs === null || evStartMs > prev.endMs)) {
          prev.endMs = evStartMs;
        }
        segments.push({
          chord: ev.detectedChord,
          startMs: evStartMs,
          endMs: evEndMs,
          explicitDurationMs: evExplicitDurMs,
          windowCount: 1,
          intraSegmentOnsets: 0,
          rearticulatedFromPrev: false,
          scores: [evScore],
          confidences: [ev.confidence],
          windowIds: ev.windowId !== undefined && ev.windowId !== null ? [String(ev.windowId)] : []
        });
        continue;
      }

      // Same chord as previous segment:
      // NEVER split a sustained chord without a genuine re-articulation/segment boundary,
      // and NEVER treat intra-bar strums as separate chord bars.
      const elapsedMs = (evStartMs !== null && prev.startMs !== null) ? (evStartMs - prev.startMs) : null;
      const meetsRearticulationSpacing = Boolean(
        ev.explicitBarBoundary === true ||
        (elapsedMs !== null && elapsedMs >= sameChordSplitMs) ||
        (!durationEnforced && elapsedMs === null && Boolean(ev.rearticulationDetected || ev.isNewSegment))
      );

      if (hasBoundary && meetsRearticulationSpacing) {
        if (evStartMs !== null && (prev.endMs === null || evStartMs > prev.endMs)) {
          prev.endMs = evStartMs;
        }
        segments.push({
          chord: ev.detectedChord,
          startMs: evStartMs,
          endMs: evEndMs,
          explicitDurationMs: evExplicitDurMs,
          windowCount: 1,
          intraSegmentOnsets: 0,
          rearticulatedFromPrev: true,
          scores: [evScore],
          confidences: [ev.confidence],
          windowIds: ev.windowId !== undefined && ev.windowId !== null ? [String(ev.windowId)] : []
        });
      } else {
        // Extend current segment (sustained chord or intra-bar re-strum)
        if (hasBoundary) prev.intraSegmentOnsets++;
        if (evEndMs !== null && (prev.endMs === null || evEndMs > prev.endMs)) {
          prev.endMs = evEndMs;
        }
        if (prev.explicitDurationMs !== null && evExplicitDurMs !== null && prev.startMs === null) {
          prev.explicitDurationMs += evExplicitDurMs;
        }
        prev.windowCount++;
        prev.scores.push(evScore);
        prev.confidences.push(ev.confidence);
        if (ev.windowId !== undefined && ev.windowId !== null) prev.windowIds.push(String(ev.windowId));
      }
    }

    const finalizedSegments = segments.map((seg, idx) => {
      let durationMs = null;
      if (seg.startMs !== null && seg.endMs !== null && seg.endMs > seg.startMs) {
        durationMs = Math.round(seg.endMs - seg.startMs);
      } else if (seg.explicitDurationMs !== null && seg.explicitDurationMs > 0) {
        durationMs = Math.round(seg.explicitDurationMs);
      }
      const meanScore = seg.scores.length ? Math.round(seg.scores.reduce((a, b) => a + b, 0) / seg.scores.length) : 0;
      const highCnt = seg.confidences.filter((c) => c === 'high').length;
      const segConfidence = highCnt >= Math.ceil(seg.confidences.length * 0.5) ? 'high' : 'medium';
      return {
        segmentIndex: idx,
        chord: seg.chord,
        startMs: seg.startMs,
        endMs: seg.endMs,
        durationMs,
        windowCount: seg.windowCount,
        intraSegmentOnsets: seg.intraSegmentOnsets,
        rearticulatedFromPrev: seg.rearticulatedFromPrev,
        score: meanScore,
        confidence: segConfidence
      };
    });

    return {
      dedupedCount: deduped.length,
      duplicateWindowsIgnored,
      validObs,
      clippingCount,
      silenceCount,
      ambiguousCount,
      lowConfidenceCount,
      segments: finalizedSegments
    };
  }

  /**
   * Detects when a repeated identical chord run in the expected target was played as a single
   * continuous span covering multiple bars without observable re-articulation boundaries.
   */
  function hasUnrearticulatedSustainedRepeat(requiredOccurrences, observedSegments, tolerances) {
    const minRatio = tolerances.minDurationRatio || 0.65;
    // Group requiredOccurrences into consecutive identical-chord runs
    const runs = [];
    for (let i = 0; i < requiredOccurrences.length; i++) {
      const occ = requiredOccurrences[i];
      const prev = runs.length ? runs[runs.length - 1] : null;
      if (prev && prev.chord === occ.chord) {
        prev.count++;
        prev.totalExpectedMs += (occ.expectedDurationMs || 0);
      } else {
        runs.push({ chord: occ.chord, count: 1, totalExpectedMs: occ.expectedDurationMs || 0 });
      }
    }
    // Check if any multi-bar identical run matches a single observed segment whose duration
    // spans >= minRatio of the combined multi-bar duration (sustained without re-articulation)
    let obsIdx = 0;
    for (let r = 0; r < runs.length; r++) {
      const run = runs[r];
      let matchedSameCount = 0;
      let combinedObsDur = 0;
      const startObsIdx = obsIdx;
      while (obsIdx < observedSegments.length && observedSegments[obsIdx].chord === run.chord && matchedSameCount < run.count) {
        matchedSameCount++;
        combinedObsDur += (observedSegments[obsIdx].durationMs || 0);
        obsIdx++;
      }
      if (run.count > 1 && matchedSameCount > 0 && matchedSameCount < run.count) {
        const singleSpanDur = observedSegments[startObsIdx].durationMs || 0;
        if (run.totalExpectedMs > 0 && singleSpanDur >= run.totalExpectedMs * minRatio) {
          return {
            detected: true,
            chord: run.chord,
            expectedBars: run.count,
            observedSegments: matchedSameCount,
            observedDurationMs: singleSpanDur,
            expectedCombinedDurationMs: run.totalExpectedMs
          };
        }
      }
    }
    return { detected: false };
  }

  function assessChordProgression(instrumentId, expectedProgression, observedChordEvents, opts) {
    const contracts = getContracts();
    const id = typeof instrumentId === 'string' ? instrumentId.trim().toLowerCase() : 'ukulele';
    const bp = contracts ? contracts.getInstrumentBlueprint(id) : null;
    const o = opts || {};
    const nonClaims = bp ? bp.nonClaims.slice() : [];

    // Bass is NEVER assessed as a generic polyphonic chord progression (A26 / C23)
    if (id === 'bass') {
      return {
        instrumentId: id,
        score: null,
        confidence: 'unassessable',
        evidenceClass: 'unassessable',
        musicalOutcome: 'unassessable',
        passed: false,
        reason: 'bass_not_polyphonic_chord_instrument',
        metrics: { matchedCount: 0, totalExpected: 0, chordScore: null, durationAccuracy: null, extraEvents: 0 },
        feedback: {
          headline: 'Polyphonic chord progression evaluation is not used for Bass',
          measuredSummary: 'Bass uses monophonic low-fundamental pitch and pocket timing rather than generic chord detection.',
          notMeasured: nonClaims,
          nextStep: 'Use Bass monophonic root/pattern tasks.'
        }
      };
    }

    const target = resolveProgressionTargetForEvaluator(expectedProgression, o, contracts);
    if (!target || !Array.isArray(target.occurrences) || target.occurrences.length < 2) {
      return {
        instrumentId: id,
        score: null,
        confidence: 'unassessable',
        evidenceClass: 'unassessable',
        musicalOutcome: 'unassessable',
        passed: false,
        reason: 'invalid_progression_target',
        metrics: { matchedCount: 0, totalExpected: 0, chordScore: null, durationAccuracy: null, extraEvents: 0 },
        feedback: { headline: 'Progression metadata unavailable', measuredSummary: '', notMeasured: nonClaims, nextStep: 'Continue your Guided Path.' }
      };
    }

    const requiredOccurrences = target.occurrences;
    const requiredChords = requiredOccurrences.map((occ) => occ.chord);
    const tol = Object.assign({}, DEFAULT_PROGRESSION_TOLERANCES, target.tolerances || {}, o.tolerances || {});

    // C05, C15, C20: If duration/repetition is required by this task but authoritative duration metadata
    // is absent, NEVER invent a timing target — return formative/unassessable!
    if (target.durationEnforced && !target.durationMetadataAvailable) {
      return {
        instrumentId: id,
        score: null,
        confidence: 'unassessable',
        evidenceClass: 'unassessable',
        musicalOutcome: 'unassessable',
        passed: false,
        reason: 'missing_authoritative_duration_metadata',
        metrics: {
          matchedCount: 0,
          totalExpected: requiredOccurrences.length,
          chordScore: null,
          durationAccuracy: null,
          extraEvents: 0,
          durationEnforced: true,
          durationMetadataAvailable: false,
          timingProvenance: target.timingProvenance
        },
        feedback: {
          headline: 'Authoritative bar/tempo timing metadata unavailable — formative practice only',
          measuredSummary: `Progression preserves all ${requiredOccurrences.length} expected occurrences (${requiredChords.join(' → ')}), but lacks authoritative meter/tempo/bar duration metadata.`,
          notMeasured: ['Bar durations and repeated-chord timing were not invented or evaluated for Independent mastery.'].concat(nonClaims),
          nextStep: 'Continue practicing freely on your Guided Path.'
        }
      };
    }

    const segResult = segmentObservedChordEvents(observedChordEvents, target);
    const validObs = segResult.validObs;
    const observedSegments = segResult.segments;

    if (validObs.length === 0) {
      const hasClipping = segResult.clippingCount > 0;
      const hasLow = segResult.lowConfidenceCount > 0 || segResult.ambiguousCount > 0 || hasClipping;
      const reason = hasClipping
        ? 'clipping_detected'
        : (hasLow ? 'ambiguous_or_noisy_signal' : 'insufficient_valid_chord_events');
      return {
        instrumentId: id,
        score: null,
        confidence: hasLow ? 'low' : 'unassessable',
        evidenceClass: hasLow ? undefined : 'unassessable',
        musicalOutcome: hasLow ? 'inconclusive_signal' : 'unassessable',
        passed: false,
        reason,
        metrics: {
          matchedCount: 0,
          totalExpected: requiredOccurrences.length,
          chordScore: null,
          durationAccuracy: null,
          extraEvents: 0,
          duplicateWindowsIgnored: segResult.duplicateWindowsIgnored,
          clippingCount: segResult.clippingCount,
          silenceCount: segResult.silenceCount,
          ambiguousCount: segResult.ambiguousCount
        },
        feedback: {
          headline: hasLow ? 'Ambiguous, clipped, or noisy chord audio — not treated as failure' : 'Insufficient chord audio — not counted as a miss',
          measuredSummary: `0 usable chord segments detected for ${requiredOccurrences.length}-occurrence progression.`,
          notMeasured: nonClaims,
          nextStep: 'Strum/play each chord clearly at a moderate level so each bar and change is distinct.'
        }
      };
    }

    // C07, C15, C19: When duration/repetition is enforced, require bounded timing evidence on observed segments
    if (target.durationEnforced) {
      const allHaveDuration = observedSegments.length > 0 && observedSegments.every((s) => typeof s.durationMs === 'number' && s.durationMs > 0);
      if (!allHaveDuration) {
        return {
          instrumentId: id,
          score: null,
          confidence: 'unassessable',
          evidenceClass: 'unassessable',
          musicalOutcome: 'unassessable',
          passed: false,
          reason: 'missing_timing_evidence',
          metrics: {
            matchedCount: 0,
            totalExpected: requiredOccurrences.length,
            observedSegments: observedSegments.length,
            chordScore: null,
            durationAccuracy: null,
            extraEvents: 0,
            duplicateWindowsIgnored: segResult.duplicateWindowsIgnored
          },
          feedback: {
            headline: 'Insufficient segment timing evidence — formative feedback only',
            measuredSummary: `Observed ${observedSegments.length} chord event(s) without complete bounded start/end duration timestamps.`,
            notMeasured: ['Bar/segment duration and repeated-chord timing could not be verified for Independent mastery.'].concat(nonClaims),
            nextStep: 'Play through the full progression with clear rhythmic boundaries, or continue your Guided Path.'
          }
        };
      }

      // C09, C15: Check for sustained chord covering multiple expected repeated bars without re-articulation
      if (target.hasAdjacentRepeats) {
        const sustainedCheck = hasUnrearticulatedSustainedRepeat(requiredOccurrences, observedSegments, tol);
        if (sustainedCheck.detected) {
          return {
            instrumentId: id,
            score: null,
            confidence: 'unassessable',
            evidenceClass: 'unassessable',
            musicalOutcome: 'unassessable',
            passed: false,
            reason: 'missing_rearticulation_evidence',
            metrics: {
              matchedCount: sustainedCheck.observedSegments,
              totalExpected: requiredOccurrences.length,
              observedSegments: observedSegments.length,
              chordScore: null,
              durationAccuracy: null,
              extraEvents: 0,
              duplicateWindowsIgnored: segResult.duplicateWindowsIgnored,
              sustainedRepeatDetail: sustainedCheck
            },
            feedback: {
              headline: 'Repeated chord re-articulation could not be distinguished from a held chord — formative only',
              measuredSummary: `Observed one continuous ${sustainedCheck.chord} span (${sustainedCheck.observedDurationMs}ms) without a distinct re-articulation boundary for ${sustainedCheck.expectedBars} expected bars.`,
              notMeasured: ['Separate bar re-articulation for repeated identical chords was not reliably observed; Independent mastery was not awarded.'].concat(nonClaims),
              nextStep: 'Clearly re-articulate the start of each repeated bar, or continue your Guided Path.'
            }
          };
        }
      }
    }

    // Strict anti-shortcut check (A22, A24): first chord only CANNOT pass!
    const distinctObsChords = new Set(observedSegments.map((s) => s.chord));
    if (distinctObsChords.size < 2) {
      return {
        instrumentId: id,
        score: Math.round((Math.min(1, distinctObsChords.size / requiredOccurrences.length)) * 50),
        confidence: observedSegments.length < 2 ? 'low' : 'medium',
        musicalOutcome: observedSegments.length < 2 ? 'inconclusive_signal' : 'needs_practice',
        passed: false,
        reason: 'first_chord_only_or_no_changes',
        metrics: {
          matchedCount: distinctObsChords.size,
          totalExpected: requiredOccurrences.length,
          observedSegments: observedSegments.length,
          chordScore: null,
          durationAccuracy: null,
          extraEvents: Math.max(0, observedSegments.length - 1),
          duplicateWindowsIgnored: segResult.duplicateWindowsIgnored
        },
        feedback: {
          headline: 'Full progression not yet demonstrated',
          measuredSummary: `Detected only 1 unique chord (${Array.from(distinctObsChords).join(', ')}); expected ${requiredOccurrences.length}-occurrence progression (${requiredChords.join(' → ')}).`,
          notMeasured: nonClaims,
          nextStep: 'Play through all chord changes and repeated bars in order rather than only the opening chord.'
        }
      };
    }

    // Strict ordered occurrence matching preserving ALL duplicates (C03, C11, C12, C13, C16, C17)
    let reqIdx = 0;
    let scoreSum = 0;
    let extraUnmatchedEvents = 0;
    const unmatchedEvents = [];
    const matchedPairs = [];

    for (let i = 0; i < observedSegments.length; i++) {
      const obs = observedSegments[i];
      if (reqIdx < requiredOccurrences.length && obs.chord === requiredOccurrences[reqIdx].chord) {
        scoreSum += obs.score;
        matchedPairs.push({ expected: requiredOccurrences[reqIdx], observed: obs });
        reqIdx++;
      } else {
        extraUnmatchedEvents++;
        unmatchedEvents.push({ segmentIndex: obs.segmentIndex, chord: obs.chord, durationMs: obs.durationMs });
      }
    }

    // Duration tolerance comparison ONLY where authoritative target duration exists (C14)
    let durationMatchedCount = 0;
    let shortenedCount = 0;
    let overlongCount = 0;
    const segmentComparisons = [];

    if (target.durationEnforced && target.durationMetadataAvailable) {
      matchedPairs.forEach((pair) => {
        const expMs = pair.expected.expectedDurationMs;
        const obsMs = pair.observed.durationMs;
        const ratio = expMs > 0 && typeof obsMs === 'number' ? Math.round((obsMs / expMs) * 1000) / 1000 : null;
        const tooShort = ratio !== null && ratio < tol.minDurationRatio;
        const tooLong = ratio !== null && ratio > tol.maxDurationRatio;
        const withinTol = ratio !== null && !tooShort && !tooLong;
        if (withinTol) durationMatchedCount++;
        else if (tooShort) shortenedCount++;
        else if (tooLong) overlongCount++;
        segmentComparisons.push({
          occurrenceIndex: pair.expected.occurrenceIndex,
          segmentId: pair.expected.segmentId,
          chord: pair.expected.chord,
          expectedDurationMs: expMs,
          observedDurationMs: obsMs,
          durationRatio: ratio,
          withinTolerance: withinTol
        });
      });
    }

    const completeness = reqIdx / requiredOccurrences.length;
    const meanChordScore = matchedPairs.length > 0 ? Math.round(scoreSum / matchedPairs.length) : 0;
    const durationAccuracy = (target.durationEnforced && target.durationMetadataAvailable)
      ? Math.round((durationMatchedCount / requiredOccurrences.length) * 100)
      : null;
    const extraPenalty = Math.min(35, extraUnmatchedEvents * 12);
    const compositeScore = durationAccuracy !== null
      ? Math.max(0, Math.min(100, Math.round(completeness * 55 + durationAccuracy * 0.25 + meanChordScore * 0.20 - extraPenalty)))
      : Math.max(0, Math.min(100, Math.round(completeness * 75 + meanChordScore * 0.25 - extraPenalty)));

    const highCount = validObs.filter((v) => v.confidence === 'high').length;
    const confidence = highCount >= Math.ceil(validObs.length * 0.5) ? 'high' : 'medium';
    const passCut = Number(o.passScore) || 72;

    const completeAndOrdered = (reqIdx === requiredOccurrences.length && extraUnmatchedEvents <= tol.maxExtraUnmatchedEvents);
    const allDurationsOk = !target.durationEnforced || (
      target.durationMetadataAvailable &&
      shortenedCount === 0 &&
      overlongCount === 0 &&
      durationMatchedCount === requiredOccurrences.length
    );
    const passed = completeAndOrdered && allDurationsOk && compositeScore >= passCut;

    let failReason = null;
    if (!passed) {
      if (reqIdx < requiredOccurrences.length && target.hasAdjacentRepeats && observedSegments.length < requiredOccurrences.length) {
        failReason = 'missing_repeated_occurrence';
      } else if (shortenedCount > 0) {
        failReason = 'shortened_segment_duration';
      } else if (overlongCount > 0) {
        failReason = 'segment_duration_out_of_tolerance';
      } else if (extraUnmatchedEvents > tol.maxExtraUnmatchedEvents && reqIdx === requiredOccurrences.length) {
        failReason = 'extra_or_unmatched_events';
      } else if (!completeAndOrdered) {
        failReason = 'wrong_order_or_missing_chord';
      } else {
        failReason = 'below_pass_threshold';
      }
    }

    const summaryParts = [
      `Matched ${reqIdx}/${requiredOccurrences.length} ordered occurrences (${requiredChords.join(' → ')})`,
      `Chord match: ${meanChordScore}%`
    ];
    if (durationAccuracy !== null) {
      summaryParts.push(`Segment duration: ${durationMatchedCount}/${requiredOccurrences.length} within provisional tolerance (${Math.round(tol.minDurationRatio * 100)}–${Math.round(tol.maxDurationRatio * 100)}%)`);
    }
    if (extraUnmatchedEvents > 0) {
      summaryParts.push(`Extra/unmatched segments: ${extraUnmatchedEvents}`);
    }

    const notMeasuredList = nonClaims.slice();
    if (!target.durationEnforced) {
      notMeasuredList.unshift('Per-bar segment duration was not enforced (drill did not specify an authoritative bar-duration contract).');
    } else {
      notMeasuredList.unshift('Timing tolerances are provisional heuristics pending physical-device calibration.');
    }

    return {
      instrumentId: id,
      score: compositeScore,
      confidence,
      musicalOutcome: passed ? 'passed' : 'needs_practice',
      passed,
      reason: failReason,
      metrics: {
        matchedCount: reqIdx,
        totalExpected: requiredOccurrences.length,
        observedSegments: observedSegments.length,
        chordScore: meanChordScore,
        durationAccuracy,
        durationMatchedCount: target.durationEnforced ? durationMatchedCount : null,
        shortenedSegments: shortenedCount,
        overlongSegments: overlongCount,
        mismatches: extraUnmatchedEvents,
        extraEvents: extraUnmatchedEvents,
        unmatchedEvents,
        duplicateWindowsIgnored: segResult.duplicateWindowsIgnored,
        durationEnforced: target.durationEnforced,
        timingProvenance: target.timingProvenance,
        toleranceCalibrationStatus: tol.calibrationStatus,
        segmentComparisons
      },
      feedback: {
        headline: passed
          ? 'Full chord progression demonstrated cleanly'
          : (failReason === 'shortened_segment_duration'
            ? 'Chord progression played too briefly — hold each bar for its full duration'
            : (failReason === 'missing_repeated_occurrence'
              ? 'Repeated chord bar(s) missing — play every bar in the progression'
              : (failReason === 'extra_or_unmatched_events'
                ? 'Extra or unmatched chord segment(s) detected'
                : 'Chord progression incomplete or out of order'))),
        measuredSummary: summaryParts.join(' · ') + '.',
        notMeasured: notMeasuredList,
        nextStep: passed
          ? 'Great progression control — move to your next Guided Path activity.'
          : 'Play every expected bar in order with steady full-bar duration and clear re-articulation on repeated chords.'
      }
    };
  }

  function releaseMediaStreamTracks(stream) {
    if (!stream || typeof stream.getTracks !== 'function') return 0;
    let stopped = 0;
    try {
      const tracks = stream.getTracks();
      for (let i = 0; i < tracks.length; i++) {
        if (tracks[i] && typeof tracks[i].stop === 'function') {
          tracks[i].stop();
          stopped++;
        }
      }
    } catch (e) {}
    return stopped;
  }

  const assessmentAudio = Object.freeze({
    normalizePitchClass,
    noteNameToMidi,
    midiToHz,
    hzToMidi,
    centsDifference,
    parseChordPitchClasses,
    analyzeSignalQuality,
    estimatePitchYIN,
    computeChromaProfile,
    matchChordFromChroma,
    analyzeRhythmAndDuration,
    assessInstrumentAttempt,
    assessNoteSequence,
    segmentObservedChordEvents,
    assessChordProgression,
    releaseMediaStreamTracks,
    __bindAudioResultVerifierOnce: function () {
      if (_audioVerifierBound) return null;
      _audioVerifierBound = true;
      return Object.freeze({
        verifyAudioResult: function (res) {
          if (!res || typeof res !== 'object') return null;
          return EVALUATED_AUDIO_RESULTS.has(res) ? EVALUATED_AUDIO_RESULTS.get(res) : null;
        }
      });
    }
  });

  QCoach.assessmentAudio = assessmentAudio;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = assessmentAudio;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
