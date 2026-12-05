# QCoach Studio — M5.9 R1.4.2 Known Limitations

1. **No Live Network YouTube/LRCLIB Verification in Sandbox:** YouTube IFrame API playback, live Piped/Invidious/YouTube Data API v3 candidate responses, and live LRCLIB HTTP fetches were verified via deterministic unit and DOM/VM harnesses rather than live internet calls in this offline sandbox.
2. **Lyric Anchors vs. Verified Bar Downbeats:** Lyric-line timestamps aligned from transcripts or LRC files are strictly stored as `lyric_anchors` (`isVerifiedBarDownbeat: false`) and never treated as verified musical bar downbeats; bar progression between anchors remains tempo/meter-bounded estimation.
3. **User-Pinned YouTube URLs:** User-pasted URLs (`song.youtubeUrlCustom = true`) remain playable and are never overwritten by auto-find, but are truthfully labelled `Video linked · offline chords/lyrics` unless a validated v2 alignment passes.
4. **Rhythm Challenge Scope:** Fixed 4-bar / 80 BPM (24 active slots) configuration for Ukulele, Guitar, and Bass; early-finished runs are intentionally excluded from completed session scores and personal-best comparisons.
