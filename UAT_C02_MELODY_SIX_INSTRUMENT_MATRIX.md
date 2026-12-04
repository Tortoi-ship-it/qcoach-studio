# UAT Correction 02 (B4) — Six-Instrument Melody View Coverage Matrix

All six instruments render 4 melody notes at a time (`computeFourChordWindow`) with redundant legacy `#nowChordCard`/`#nextChordCard` hidden (`legacyHidden: true`) and zero horizontal overflow:

| Instrument | Melody Card Visual | Pattern Replacement | Truthfulness Guard |
|---|---|---|---|
| **Ukulele** | Actual note + real string:fret position badge | Plucking Pattern (`1 P · 2 I · 3 M · 4 A`) | No invented fingering |
| **Guitar** | Actual note + real string:fret position badge | Plucking Pattern (`1 P · 2 I · 3 M · 4 A`) | No invented fingering |
| **Bass** | Actual note + Bass fretboard SVG (`renderBassFretboardSvg`) | Plucking Pattern (`1 I · 2 M · 3 I · 4 M`) | Monophonic only |
| **Piano** | Actual note + Piano keyboard SVG (`renderPianoKeyboardSvg`) | Note Articulation (`1 ♪ · 2 ♪ · 3 ♪ · 4 —`) | Keyboard key position |
| **Harmonium** | Actual note + Harmonium keyboard/Sargam SVG (`renderHarmoniumKeyboardSvg`) | Note Articulation (`1 ♪ · 2 ♪ · 3 ♪ · 4 —`) | Supported key/Sargam only |
| **Harmonica** | Actual note + hole/blow/draw ONLY when explicitly in content model; otherwise neutral `Note pitch` | Note Articulation (`1 ♪ · 2 ♪ · 3 ♪ · 4 —`) | Never infers hole or blow/draw from pitch alone |
