# QCoach Studio — M3 Six-Instrument Assessment Blueprint (`v7.3.0-m3`)

The six instruments remain first-class in the long-term product scope, each with distinct, instrument-appropriate signal methods, competency dimensions, and explicit physical-technique non-claims (defined in `src/core/assessment-contracts.js` and `src/core/assessment-audio.js`). **Delivery priority was superseded by the Product Owner on 17 December 2026:** Wave 1 Ukulele + Guitar; Wave 2 Piano + Bass; Wave 3 Harmonium + Harmonica. This blueprint preserves the six-instrument assessment design scope; implementation and validation are staged by wave. See `docs/PRODUCT_OWNER_DECISION_2026-12-17_INSTRUMENT_ROLLOUT_AND_SUBSCRIPTION_TIERS.md`.

| Instrument | Frequency Band | Primary Signal Modes | Competency Dimensions | Explicit Non-Claims (Never Claimed from Audio) |
|---|---|---|---|---|
| **Ukulele** | 145–720 Hz | Chord chroma, monophonic pitch, rhythm onset | Chord accuracy, strum rhythm/beat alignment, single-note pitch, fluency, musical understanding | Left-hand fingering, barre pressure, palm muting, chucking motion, posture |
| **Guitar** | 70–1100 Hz | Chord chroma (capo/voicing pitch-class shift), monophonic pitch, rhythm onset | Chord voicings & transitions, strumming/picking rhythm, single-note melody, fluency, musical understanding | Left-hand fingering, thumb position, pick grip, strumming wrist angle, posture |
| **Piano** | 60–2100 Hz | Chord chroma, monophonic pitch, onset timing, optional Web MIDI (no paid dep) | Note/melody accuracy, chord & two-hand harmony, onset timing, fluency, staff reading/understanding | Fingering numbers, finger independence, sustain pedal technique, wrist posture |
| **Bass** | 36–420 Hz | Dedicated YIN low-fundamental monophonic pitch (`preferLowFundamental`), pluck onset, note duration (no generic chord detector) | Low-freq pitch accuracy (E1 41.2 Hz+), root-fifth-octave patterns, pluck onset/pocket timing, note duration control, bass-clef understanding | Alternating plucking fingers (index/middle), fretting posture, string-muting hand placement |
| **Harmonica** | 240–2200 Hz | Monophonic pitch purity, melodic sequence, breath onset, sustain stability | Single-note purity, melodic sequence, rhythm/timing, breath sustain, phrasing/understanding | Hole selection, blow-vs-draw direction from pitch alone, tongue-blocking, embouchure |
| **Harmonium** | 110–1800 Hz | Monophonic pitch, reed chord chroma, onset timing, reed sustain, Sargam/Western notation context | Note & Sargam/Western melody, reed chord/drone harmony, rhythm & sustain, Sargam/Western notation, worship accompaniment | Right-hand fingering patterns, left-hand bellows pumping control, air-valve posture |

## Confidence Separation (All 6 Instruments)
- **High:** Clean SNR, stable pitch/chroma, no clipping, unambiguous harmonic match.
- **Medium:** Usable signal with mild clipping, moderate SNR, or elevated latency; disclosed in feedback.
- **Low:** Severe clipping, broadband noise, unstable pitch, out-of-range pitch, or ambiguous polyphony → classified as `inconclusive_signal` (**never** musical failure).
- **Unassessable:** Silence, permission denied, unsupported device, or short buffer → `score: null`, `musicalOutcome: 'unassessable'`, non-microphone self-check offered.
