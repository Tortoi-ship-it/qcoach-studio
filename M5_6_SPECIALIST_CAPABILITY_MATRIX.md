# M5.6 Virtual Coach Foundation — Six-Instrument Specialist Capability Matrix

All six specialists are internal capability providers under the single **QCoach** teacher identity (`registryVersion: 1.0.0`). Minimum usable confidence: `medium`.

| Instrument | Supported Baseline Metrics (`assessment-contracts.js`) | Explicitly Blocked / Unsupported | Key Limitations |
|---|---|---|---|
| **Ukulele** | `chord_accuracy`, `strum_rhythm`, `single_note_pitch`, `fluency` | `posture`, `finger_placement`, `hand_shape`, `wrist_angle` | Mic audio cannot verify posture, finger placement, hand shape, or wrist angle. |
| **Guitar** | `chord_voicing_accuracy`, `strum_pick_rhythm`, `melody_single_note`, `fluency` | `posture`, `pick_grip`, `finger_placement`, `hand_shape`, `wrist_angle` | Mic audio cannot verify pick grip, finger placement, hand shape, or posture. |
| **Piano** | `note_melody_accuracy`, `chord_voicing_accuracy`, `onset_timing`, `fluency` | `posture`, `hand_shape`, `finger_placement`, `pedal_depth`, `wrist_angle` | Audio cannot verify posture, hand shape, wrist alignment, or finger curvature. |
| **Bass** | `low_freq_pitch_accuracy`, `root_fifth_octave_pattern`, `pluck_onset_timing`, `note_duration_control` | `chord_accuracy`, `chord_voicing_accuracy`, `polyphonic_chord`, `posture`, `string_muting_hand` | Assessed monophonically only; polyphonic chord assessment is never claimed; mic cannot prove muting hand placement. |
| **Harmonica** | `single_note_pitch`, `melodic_sequence`, `rhythm_timing`, `breath_sustain` | `breath_technique`, `embouchure`, `tongue_blocking`, `blow_vs_draw_proof`, `posture` | Pitch alone cannot prove exact hole selection, blow vs. draw direction, embouchure, or breath technique. |
| **Harmonium** | `note_melody_accuracy`, `chord_harmony_accuracy`, `rhythm_sustain` | `bellows_technique`, `bellows_pressure`, `posture`, `finger_placement`, `hand_shape` | Audio cannot verify bellows technique, pressure, finger placement, or posture. |
