/**
 * QCoach Studio — M5.7 Interactive Coach: Deterministic Learner Q&A & Contextual Explanation Engine
 *
 * Strictly local, deterministic intent classification and grounded response builder:
 * - Zero cloud AI, zero LLM endpoints, zero external network calls.
 * - Grounds every answer in approved QCoach curriculum (EMBEDDED_ALL_SYLLABI_BACKUP / packs),
 *   instrument specialist contracts (src/coach/specialist-registry.js), and verified live Stage context.
 * - Explicitly cites internal knowledge source IDs (`knowledgeSources`) on every response.
 * - Never fabricates chord voicings, fingerings, tab, notation, pitch measurements, or learning history.
 * - Rejects physical-technique diagnosis from mic-only evidence and rejects M5.8 longitudinal claims.
 * - Handles ambiguous and unsupported questions truthfully with safe supported topic suggestions.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});
  QCoach.coach = QCoach.coach || {};

  function resolveDep(nsKey, relPath) {
    if (QCoach.coach && QCoach.coach[nsKey]) return QCoach.coach[nsKey];
    if (typeof require === 'function') {
      try { return require(relPath); } catch (_) {}
    }
    return null;
  }

  const QA_ENGINE_VERSION = '1.0.0';
  const TEACHER_IDENTITY = 'QCoach';

  const INTENTS = Object.freeze({
    CURRENT_ACTIVITY_EXPLAIN: 'current_activity_explain',
    CHORD_OR_TARGET_HELP: 'chord_or_target_help',
    TEMPO_AND_RHYTHM: 'tempo_and_rhythm',
    WAIT_FOR_ME_AND_LISTENING: 'wait_for_me_and_listening',
    DEMONSTRATION_REQUEST: 'demonstration_request',
    GUIDED_PRACTICE_HELP: 'guided_practice_help',
    INSTRUMENT_SPECIFIC_BASICS: 'instrument_specific_basics',
    SUPPORTED_TOPICS: 'supported_topics',
    AMBIGUOUS: 'ambiguous',
    UNSUPPORTED: 'unsupported'
  });

  // Truthful six-instrument capability metadata grounded in QCoach's actual implementation
  const INSTRUMENT_CAPABILITY_FACTS = Object.freeze({
    ukulele: Object.freeze({
      displayName: 'Ukulele',
      tuning: 'G4-C4-E4-A4 (High-G or Low-G selectable in Tuner)',
      tunerSupported: true,
      demoRepresentation: 'WebAudio synthesized nylon ukulele chord/string playback plus Stage fretboard diagram',
      attemptMechanism: 'Play along on Stage with optional microphone Listen mode or Wait for Me chord matching',
      assessmentEvidence: 'Chord accuracy, strumming rhythm, single-note pitch, and transition continuity',
      countInSupport: true,
      tempoControlSupport: 'Supported on Stage songs and syllabus drills with BPM metadata via BPM slider or speed presets',
      repeatCallResponseSupport: 'Supported via Guided Practice cycles (teacher audio demo -> learner turn)',
      limitations: [
        'Microphone-only evidence cannot verify posture, finger placement, hand shape, or wrist angle.',
        'Polyphonic strumming in noisy rooms may reduce chord confidence.'
      ]
    }),
    guitar: Object.freeze({
      displayName: 'Guitar',
      tuning: 'E2-A2-D3-G3-B3-E4 standard 6-string tuning with Stage Capo support',
      tunerSupported: true,
      demoRepresentation: 'WebAudio synthesized 6-string guitar chord playback (capo-aware) plus Stage fretboard diagram',
      attemptMechanism: 'Play along on Stage with optional microphone Listen mode or Wait for Me chord matching',
      assessmentEvidence: 'Chord voicing accuracy, strumming/picking rhythm, single-note melody pitch, and transition fluency',
      countInSupport: true,
      tempoControlSupport: 'Supported on Stage songs and syllabus drills with BPM metadata via BPM slider or speed presets',
      repeatCallResponseSupport: 'Supported via Guided Practice cycles (teacher audio demo -> learner turn)',
      limitations: [
        'Microphone-only evidence cannot verify pick grip, finger placement, hand shape, wrist angle, or posture.',
        'Acoustic resonance and room noise can affect lower-string chord detection.'
      ]
    }),
    piano: Object.freeze({
      displayName: 'Piano',
      tuning: 'Fixed-pitch keyboard (Chromatic Tuner is scoped to Ukulele, Guitar, and Bass)',
      tunerSupported: false,
      demoRepresentation: 'WebAudio acoustic piano chord/note playback plus Stage keyboard visualizer and Grand Staff in sight-reading',
      attemptMechanism: 'Play along on Stage keyboard guide with optional microphone Listen mode or Wait for Me',
      assessmentEvidence: 'Note/melody accuracy, chord harmony accuracy, onset timing/rhythm, and phrase continuity',
      countInSupport: true,
      tempoControlSupport: 'Supported on Stage songs and syllabus drills with BPM metadata via BPM slider or speed presets',
      repeatCallResponseSupport: 'Supported via Guided Practice cycles (teacher audio demo -> learner turn)',
      limitations: [
        'Audio outputs cannot verify posture, hand shape, wrist alignment, finger curvature, or sustain pedal depth.',
        'Chromatic Tuner tab is not applicable to Piano.'
      ]
    }),
    bass: Object.freeze({
      displayName: 'Bass',
      tuning: 'E1-A1-D2-G2 standard 4-string bass tuning (monophonic)',
      tunerSupported: true,
      demoRepresentation: 'WebAudio monophonic bass root/fifth playback plus Stage 4-string fretboard diagram and Bass Clef in sight-reading',
      attemptMechanism: 'Play monophonic basslines on Stage with optional microphone Listen mode or Wait for Me',
      assessmentEvidence: 'Low-frequency pitch accuracy, root-fifth-octave pattern accuracy, pocket timing, and note duration control',
      countInSupport: true,
      tempoControlSupport: 'Supported on Stage songs and syllabus drills with BPM metadata via BPM slider or speed presets',
      repeatCallResponseSupport: 'Supported via Guided Practice cycles (teacher monophonic bass demo -> learner turn)',
      limitations: [
        'Bass is assessed monophonically; polyphonic chord assessment is never claimed for Bass.',
        'Microphone audio cannot prove string-muting hand placement, finger placement, or posture.',
        'Small laptop or phone speakers/mics can attenuate very low E1 fundamentals.'
      ]
    }),
    harmonica: Object.freeze({
      displayName: 'Harmonica',
      tuning: '10-hole C diatonic harmonica (Blow/Draw holes; Chromatic Tuner is scoped to Ukulele, Guitar, and Bass)',
      tunerSupported: false,
      demoRepresentation: 'WebAudio diatonic reed playback plus Stage Blow/Draw hole guide',
      attemptMechanism: 'Play Blow/Draw phrases on Stage with optional microphone Listen mode or Wait for Me',
      assessmentEvidence: 'Single-note pitch purity, note-to-note melody transitions, rhythm/onset timing, and phrasing continuity',
      countInSupport: true,
      tempoControlSupport: 'Supported on Stage songs and syllabus drills with BPM metadata via BPM slider or speed presets',
      repeatCallResponseSupport: 'Supported via Guided Practice cycles (teacher reed demo -> learner turn)',
      limitations: [
        'Microphone audio cannot verify embouchure, tongue blocking, breath technique, or hand cupping.',
        'Chromatic Tuner tab is not applicable to Harmonica.'
      ]
    }),
    harmonium: Object.freeze({
      displayName: 'Harmonium',
      tuning: 'Reed keyboard with Sa-Re-Ga / C-D-E toggle and movable-Sa Shruti selector (Chromatic Tuner is scoped to Ukulele, Guitar, and Bass)',
      tunerSupported: false,
      demoRepresentation: 'WebAudio harmonium reed chord/note playback plus Stage keyboard visualizer with Sargam/Western labels',
      attemptMechanism: 'Play along on Stage with optional microphone Listen mode or Wait for Me',
      assessmentEvidence: 'Pitch/swara accuracy, chord harmony accuracy, rhythmic steadiness, and phrase continuity',
      countInSupport: true,
      tempoControlSupport: 'Supported on Stage songs and syllabus drills with BPM metadata via BPM slider or speed presets',
      repeatCallResponseSupport: 'Supported via Guided Practice cycles (teacher reed demo -> learner turn)',
      limitations: [
        'Microphone audio cannot verify bellows pressure, bellows technique, finger placement, or seated posture.',
        'Chromatic Tuner tab is not applicable to Harmonium.'
      ]
    })
  });

  const SUPPORTED_TOPICS_LIST = Object.freeze([
    'Explain this activity (chords, meter, tempo, and goal)',
    'How to play the current chord or target in this lesson',
    'Slowing down tempo, BPM, count-in, or rhythm',
    'How Wait for Me, Listen mode, and scoring work',
    'Play a teacher demonstration for this step',
    'How Guided Practice and Call-and-Response work',
    'Instrument basics (tuning, capo, Sargam/Sa-Re-Ga, Blow/Draw, clef)'
  ]);

  const NON_MUSICAL_PATTERNS = Object.freeze([
    /\b(weather|forecast|temperature|rain|news|stock|nifty|crypto|bitcoin|recipe|cook|movie|cricket|football|politics|election|president|homework|math|algebra|code|javascript|python|poem|joke|story)\b/i
  ]);

  const PHYSICAL_TECHNIQUE_PATTERNS = Object.freeze([
    /\b(check|look at|watch|see|verify|correct|fix)\b.*\b(posture|finger placement|hand shape|wrist|thumb|grip|embouchure|tongue blocking|bellows pressure|elbow|shoulder)\b/i,
    /\b(is my|how is my)\b.*\b(posture|finger placement|hand shape|wrist|thumb|pick grip|embouchure|bellows|breath technique)\b/i
  ]);

  const LONGITUDINAL_OUT_OF_SCOPE_PATTERNS = Object.freeze([
    /\b(plateau|long[- ]term retention|sustained improvement|predict my grade|forecast my mastery|last month|across all sessions|history trend)\b/i
  ]);

  function sanitizeInput(raw) {
    if (typeof raw !== 'string') return '';
    return raw
      .replace(/[<>]/g, '')
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 240);
  }

  function escapeHtml(raw) {
    return String(raw == null ? '' : raw)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getSyllabiRoot(ctx) {
    if (ctx && ctx.syllabi && typeof ctx.syllabi === 'object') return ctx.syllabi;
    try {
      if (typeof EMBEDDED_ALL_SYLLABI_BACKUP !== 'undefined' && EMBEDDED_ALL_SYLLABI_BACKUP) {
        return EMBEDDED_ALL_SYLLABI_BACKUP;
      }
      if (root && root.EMBEDDED_ALL_SYLLABI_BACKUP) return root.EMBEDDED_ALL_SYLLABI_BACKUP;
    } catch (_) {}
    return null;
  }

  function findSyllabusDrill(instrumentId, activityId, syllabiRoot) {
    if (!syllabiRoot || !instrumentId || !activityId) return null;
    const syl = syllabiRoot[instrumentId];
    if (!syl || !syl.drillLibrary || typeof syl.drillLibrary !== 'object') return null;
    const panes = Object.keys(syl.drillLibrary);
    for (let i = 0; i < panes.length; i++) {
      const list = syl.drillLibrary[panes[i]];
      if (!Array.isArray(list)) continue;
      for (let j = 0; j < list.length; j++) {
        if (list[j] && list[j].id === activityId) {
          return Object.assign({ _pane: panes[i] }, list[j]);
        }
      }
    }
    return null;
  }

  function findDrillForChord(instrumentId, chordToken, syllabiRoot) {
    if (!syllabiRoot || !instrumentId || !chordToken) return null;
    const syl = syllabiRoot[instrumentId];
    if (!syl || !syl.drillLibrary || !Array.isArray(syl.drillLibrary.chords)) return null;
    const targetLower = chordToken.toLowerCase();
    return syl.drillLibrary.chords.find((d) => {
      if (!d) return false;
      if (Array.isArray(d.chords) && d.chords.some((c) => String(c).toLowerCase() === targetLower)) return true;
      return false;
    }) || null;
  }

  function extractMentionedChord(query) {
    const m = query.match(/\b([A-G](?:#|b)?(?:m|maj7|m7|7|sus4|add9|dim|6)?)\b(?=\s+(?:chord|triad|shape|root|note|voicing)|$|\?)/);
    return m ? m[1] : null;
  }

  function classifyIntent(cleanQuery) {
    if (!cleanQuery || cleanQuery.length < 2) {
      return { intent: INTENTS.AMBIGUOUS, confidence: 'none' };
    }

    // 1. Explicit out-of-scope / non-musical / physical diagnosis / M5.8 longitudinal
    if (NON_MUSICAL_PATTERNS.some((re) => re.test(cleanQuery))) {
      return { intent: INTENTS.UNSUPPORTED, confidence: 'high', subReason: 'non_musical_domain' };
    }
    if (PHYSICAL_TECHNIQUE_PATTERNS.some((re) => re.test(cleanQuery))) {
      return { intent: INTENTS.UNSUPPORTED, confidence: 'high', subReason: 'unobservable_physical_technique' };
    }
    if (LONGITUDINAL_OUT_OF_SCOPE_PATTERNS.some((re) => re.test(cleanQuery))) {
      return { intent: INTENTS.UNSUPPORTED, confidence: 'high', subReason: 'longitudinal_out_of_scope' };
    }

    const q = cleanQuery.toLowerCase();

    // 2. Ambiguous very short / vague prompts
    if (/^(help|help me|how|what|why|this|\?+|explain|stuck|hi|hello|hey)$/.test(q)) {
      return { intent: INTENTS.AMBIGUOUS, confidence: 'none' };
    }

    // 3. Supported topics listing
    if (/\b(what can i ask|supported topics|topics|commands|what can you do|menu)\b/.test(q)) {
      return { intent: INTENTS.SUPPORTED_TOPICS, confidence: 'high' };
    }

    // 4. Demonstration request
    if (/\b(demo|demonstrate|demonstration|play it|play this|hear it|hear the|show me how it sounds|listen to the teacher)\b/.test(q)) {
      return { intent: INTENTS.DEMONSTRATION_REQUEST, confidence: 'high' };
    }

    // 5. Guided practice / call-and-response / repeat loop
    if (/\b(guided practice|call and response|call-and-response|repeat loop|practice cycle|my turn|teacher turn)\b/.test(q)) {
      return { intent: INTENTS.GUIDED_PRACTICE_HELP, confidence: 'high' };
    }

    // 6. Wait for Me / listening / mic / scoring
    if (/\b(wait for me|wait mode|microphone|mic\b|listen mode|how.*scor|assessment|accuracy|confidence)\b/.test(q)) {
      return { intent: INTENTS.WAIT_FOR_ME_AND_LISTENING, confidence: 'high' };
    }

    // 7. Tempo / BPM / count-in / rhythm / strum / too fast
    if (/\b(tempo|bpm|too fast|slow down|slower|faster|speed|count[- ]?in|meter|time signature|rhythm|strum|waltz|keherwa|dadra|beat)\b/.test(q)) {
      return { intent: INTENTS.TEMPO_AND_RHYTHM, confidence: 'high' };
    }

    // 8. Instrument-specific basics (tuner, capo, sargam, blow/draw, clef, tuning)
    if (/\b(tuner|tuning|high[- ]?g|low[- ]?g|capo|sargam|sa[- ]?re[- ]?ga|shruti|blow|draw|hole|grand staff|bass clef|treble clef|monophonic)\b/.test(q)) {
      return { intent: INTENTS.INSTRUMENT_SPECIFIC_BASICS, confidence: 'high' };
    }

    // 9. Chord / target help
    if (/\b(chord|triad|next chord|current chord|fingering|voicing|play\s+[a-g]|how do i play|note|root|fifth|scale)\b/.test(q)) {
      return { intent: INTENTS.CHORD_OR_TARGET_HELP, confidence: 'high' };
    }

    // 10. Current activity explanation
    if (/\b(this lesson|this drill|this song|this activity|what am i|goal|objective|explain this|about this|tip)\b/.test(q)) {
      return { intent: INTENTS.CURRENT_ACTIVITY_EXPLAIN, confidence: 'high' };
    }

    // Fallback: if music words appear vaguely -> ambiguous; otherwise unsupported
    if (/\b(music|practice|play|learn|song|lesson|drill|stage|instrument|ukulele|guitar|piano|bass|harmonica|harmonium)\b/.test(q)) {
      return { intent: INTENTS.AMBIGUOUS, confidence: 'none' };
    }

    return { intent: INTENTS.UNSUPPORTED, confidence: 'medium', subReason: 'unsupported_topic' };
  }

  function applySafetyGuard(text, isStaticCurriculumQuote) {
    const reg = resolveDep('specialistRegistry', './specialist-registry.js');
    if (reg) {
      if (reg.containsProhibitedLongitudinalClaim(text)) {
        return 'I can only answer using verified QCoach lesson, song, and Stage information. Ask about your current activity, tempo, Wait for Me, or a demonstration.';
      }
      if (!isStaticCurriculumQuote && reg.containsProhibitedPhysicalClaim(text)) {
        return 'I can only answer using verified QCoach lesson, song, and Stage information. Ask about your current activity, tempo, Wait for Me, or a demonstration.';
      }
    }
    return text;
  }

  /**
   * Answers a learner question deterministically using approved QCoach sources only.
   * @param {Object} input - { question, instrumentId, activityId, activityTitle, currentTarget, nextTarget, targetDetail, bpm, meter, demoSupported, tempoSupported, syllabi }
   */
  function answer(input) {
    const ctx = (input && typeof input === 'object') ? input : {};
    const reg = resolveDep('specialistRegistry', './specialist-registry.js');
    const cleanQuery = sanitizeInput(ctx.question || '');
    const instId = reg ? (reg.normalizeInstrumentId(ctx.instrumentId) || 'ukulele') : (ctx.instrumentId || 'ukulele');
    const instFacts = INSTRUMENT_CAPABILITY_FACTS[instId] || INSTRUMENT_CAPABILITY_FACTS.ukulele;
    const syllabiRoot = getSyllabiRoot(ctx);
    const drill = findSyllabusDrill(instId, ctx.activityId, syllabiRoot);

    const classified = classifyIntent(cleanQuery);
    const intent = classified.intent;
    const knowledgeSources = [`specialist:${instId}`];
    let text = '';
    let supported = true;
    let ambiguous = false;
    let actionHint = null;
    let suggestedTopics = [];

    if (intent === INTENTS.CURRENT_ACTIVITY_EXPLAIN) {
      if (drill) {
        knowledgeSources.push(`syllabus:${instId}:${drill.id}`);
        const parts = [`You are working on ${drill.title} for ${instFacts.displayName}.`];
        if (drill.desc) parts.push(drill.desc);
        if (drill.meter || drill.bpm) {
          parts.push(`Settings: ${drill.meter || '4/4'} meter at ${drill.bpm || 72} BPM.`);
        }
        if (drill.tip) parts.push(`Curriculum note: ${drill.tip}`);
        text = parts.join(' ');
      } else if (ctx.activityTitle) {
        knowledgeSources.push('stage:live_context');
        const bpmNote = Number.isFinite(Number(ctx.bpm)) && Number(ctx.bpm) > 0 ? ` at ${Math.round(Number(ctx.bpm))} BPM` : '';
        const meterNote = ctx.meter ? ` in ${sanitizeInput(String(ctx.meter))}` : '';
        const targetNote = ctx.currentTarget ? ` Current target: ${sanitizeInput(String(ctx.currentTarget))}.` : '';
        text = `Current ${instFacts.displayName} activity: ${sanitizeInput(ctx.activityTitle)}${meterNote}${bpmNote}.${targetNote} Press Play or start Guided Practice to step through it cleanly.`;
      } else {
        knowledgeSources.push('qcoach_faq:activity_unavailable');
        text = `No lesson or song is loaded on Stage yet for ${instFacts.displayName}. Choose an activity from Learn or Songs first, then ask again for its details.`;
      }
    } else if (intent === INTENTS.CHORD_OR_TARGET_HELP) {
      const mentioned = extractMentionedChord(cleanQuery);
      const targetName = mentioned || sanitizeInput(ctx.currentTarget || '');
      const chordDrill = targetName ? findDrillForChord(instId, targetName, syllabiRoot) : null;

      if (instId === 'bass') {
        knowledgeSources.push('qcoach_faq:bass_monophonic');
        if (chordDrill) {
          knowledgeSources.push(`syllabus:bass:${chordDrill.id}`);
          text = `For Bass (${targetName}), QCoach focuses on monophonic root and fifth lines rather than polyphonic chords. From ${chordDrill.title}: ${chordDrill.desc}`;
        } else if (targetName) {
          knowledgeSources.push('stage:live_context');
          text = `For Bass on ${targetName}, follow the highlighted root and fifth positions on the Stage fretboard diagram. QCoach evaluates Bass monophonically rather than as polyphonic chords.`;
        } else {
          text = 'Load a Bass lesson or song on Stage to see the highlighted root and fifth target positions. QCoach evaluates Bass monophonically.';
        }
      } else if (chordDrill) {
        knowledgeSources.push(`syllabus:${instId}:${chordDrill.id}`);
        const detail = ctx.targetDetail && !mentioned ? ` Stage shape: ${sanitizeInput(ctx.targetDetail)}.` : '';
        text = `${instFacts.displayName} — ${chordDrill.title}: ${chordDrill.desc}${detail}`;
      } else if (targetName && ctx.currentTarget && targetName.toLowerCase() === String(ctx.currentTarget).trim().toLowerCase()) {
        knowledgeSources.push('stage:live_context');
        const detail = ctx.targetDetail ? ` (${sanitizeInput(ctx.targetDetail)})` : '';
        const nextStr = ctx.nextTarget ? ` Up next: ${sanitizeInput(ctx.nextTarget)}.` : '';
        text = `Current ${instFacts.displayName} target on Stage is ${targetName}${detail}.${nextStr} Follow the on-screen Stage diagram or tap Play Demo to hear it.`;
        actionHint = 'offer_demo';
      } else {
        knowledgeSources.push('qcoach_faq:chord_unverified');
        text = `I do not have a verified ${instFacts.displayName} syllabus entry for "${targetName || 'that target'}" in the current context, so I will not guess a voicing. Load the activity on Stage to inspect its verified diagram.`;
      }
    } else if (intent === INTENTS.TEMPO_AND_RHYTHM) {
      knowledgeSources.push('qcoach_faq:tempo_and_rhythm');
      if (ctx.tempoSupported === false) {
        text = `Tempo adjustment is not available for the current view. Load a song or syllabus drill on Stage to adjust BPM, use count-ins, or enable Wait for Me.`;
      } else {
        const bpmVal = Number.isFinite(Number(ctx.bpm)) && Number(ctx.bpm) > 0 ? Math.round(Number(ctx.bpm)) : (drill && drill.bpm ? drill.bpm : null);
        const bpmPhrase = bpmVal ? ` Current tempo is ${bpmVal} BPM.` : '';
        text = `You can slow the tempo using the Stage BPM controls or Guided Practice tempo step-down, or turn on Wait for Me to take each chord at your own pace.${bpmPhrase} Count-ins run before your turn so you can lock into the pulse.`;
      }
    } else if (intent === INTENTS.WAIT_FOR_ME_AND_LISTENING) {
      knowledgeSources.push('qcoach_faq:listening_and_evidence');
      text = `Wait for Me pauses progression until your target registers, and Listen mode evaluates supported audio metrics for ${instFacts.displayName} (${instFacts.assessmentEvidence}). Note: microphone-only evidence cannot inspect physical form or unobservable technique.`;
    } else if (intent === INTENTS.DEMONSTRATION_REQUEST) {
      knowledgeSources.push('qcoach_faq:demonstrations');
      if (ctx.demoSupported === false) {
        text = `An audio demonstration is not available for this view right now. Load a ${instFacts.displayName} lesson or song with chord or note targets on Stage to play a teacher demonstration.`;
      } else {
        text = `I can play a repeatable, cancellable ${instFacts.displayName} demonstration using QCoach's built-in audio (${instFacts.demoRepresentation}). Listening to a demonstration never awards lesson progress.`;
        actionHint = 'offer_demo';
      }
    } else if (intent === INTENTS.GUIDED_PRACTICE_HELP) {
      knowledgeSources.push('qcoach_faq:guided_practice');
      text = 'Guided Practice steps you through Ready, Count-In, Teacher Demo, Your Turn, optional non-blocking Hints, and learner-controlled Repeat cycles. You can stop or cancel at any time, and progress is only recorded when the activity itself confirms genuine completion.';
      actionHint = 'offer_guided_practice';
    } else if (intent === INTENTS.INSTRUMENT_SPECIFIC_BASICS) {
      knowledgeSources.push(`instrument_profile:${instId}`);
      const tunerLine = instFacts.tunerSupported
        ? `The Chromatic Tuner supports ${instFacts.displayName} (${instFacts.tuning}).`
        : `Note: the Chromatic Tuner tab is scoped to Ukulele, Guitar, and Bass, not ${instFacts.displayName} (${instFacts.tuning}).`;
      text = `${instFacts.displayName} in QCoach: ${tunerLine} Audio feedback covers supported musical metrics only and cannot verify unobservable physical form.`;
    } else if (intent === INTENTS.SUPPORTED_TOPICS) {
      knowledgeSources.push('qcoach_faq:supported_topics');
      suggestedTopics = SUPPORTED_TOPICS_LIST.slice(0, 4);
      text = `For ${instFacts.displayName}, you can ask about: your current lesson or song, the current chord/target, tempo and count-ins, Wait for Me and Listen mode, playing a demonstration, Guided Practice cycles, or ${instFacts.displayName} basics.`;
    } else if (intent === INTENTS.AMBIGUOUS) {
      supported = true;
      ambiguous = true;
      knowledgeSources.push('qcoach_faq:clarification');
      suggestedTopics = [
        'Explain this activity',
        'How do I slow down the tempo?',
        'Play a demonstration'
      ];
      text = `I want to make sure I answer the right thing for ${instFacts.displayName}. Try asking to explain this activity, slow down the tempo, explain Wait for Me, or play a demonstration.`;
    } else {
      supported = false;
      knowledgeSources.push('qcoach_policy:scope_boundary');
      suggestedTopics = [
        'Explain this activity',
        'How does Wait for Me work?',
        'What can I ask?'
      ];
      if (classified.subReason === 'unobservable_physical_technique') {
        text = `QCoach cannot inspect or verify unobservable physical technique from microphone-only evidence for ${instFacts.displayName}. I can help with your current activity, tempo, demonstrations, or supported audio cues.`;
      } else if (classified.subReason === 'longitudinal_out_of_scope') {
        text = 'Long-term trend analysis, plateau detection, and cross-session predictions are not available here. I can help with your current lesson, tempo, demonstrations, or guided practice.';
      } else {
        text = 'QCoach is focused strictly on music education for your six supported instruments. I cannot answer that topic, but I can explain your current activity, adjust tempo, or guide a practice cycle.';
      }
    }

    const isStaticCurriculumQuote = knowledgeSources.some((s) => s.startsWith('syllabus:'));
    const safeText = applySafetyGuard(text, isStaticCurriculumQuote);

    return Object.freeze({
      schemaVersion: 1,
      engineVersion: QA_ENGINE_VERSION,
      teacherIdentity: TEACHER_IDENTITY,
      instrumentId: instId,
      question: cleanQuery,
      intent,
      confidence: classified.confidence,
      supported,
      ambiguous,
      knowledgeSources: Object.freeze(Array.from(new Set(knowledgeSources))),
      text: safeText,
      safeHtml: escapeHtml(safeText),
      actionHint,
      suggestedTopics: Object.freeze(suggestedTopics.slice()),
      isAssessmentFinding: false
    });
  }

  function getSixInstrumentCapabilities() {
    return INSTRUMENT_CAPABILITY_FACTS;
  }

  const qaEngineModule = Object.freeze({
    QA_ENGINE_VERSION,
    TEACHER_IDENTITY,
    INTENTS,
    SUPPORTED_TOPICS_LIST,
    INSTRUMENT_CAPABILITY_FACTS,
    classifyIntent,
    answer,
    getSixInstrumentCapabilities
  });

  QCoach.coach.qaEngine = qaEngineModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = qaEngineModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
