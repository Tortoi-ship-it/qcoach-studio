# QCoach Studio — Local Personal Audio-File Option: Feasibility & Risk Assessment (Workstream B5)
**Date:** 4 December 2026  
**Status:** Architecture & risk assessment **ONLY** — NO audio file import or playback was implemented in UAT Correction 04.

## 1. Proposed Architecture (If Separately Approved Later)
- **Local-only selection:** Learner selects an existing audio file they lawfully possess on their device via standard browser/OS file picker (`<input type="file" accept="audio/*">` or File System Access API where supported).
- **In-memory playback & processing:** Create a short-lived `URL.createObjectURL(file)` / `AudioContext.decodeAudioData(arrayBuffer)` strictly inside the active tab's memory.
- **Zero persistence / zero transmission:** Never upload to QCoach/Supabase servers, never sync to cloud, never cache in `sw.js` CacheStorage or IndexedDB, never include file contents/names in analytics or telemetry, and revoke object URLs (`URL.revokeObjectURL`) immediately on session end, tab leave, or page unload.
- **No DRM bypass:** Strictly reject DRM-protected / encrypted formats; rely solely on standard browser Web Audio decoding of user-accessible local files.

## 2. Data-Flow Diagram (Local-Only Isolation)
```
[User Device Storage (User's Lawful Copy)]
        │  OS File Picker (explicit user gesture)
        ▼
[Browser Tab RAM: File -> ObjectURL / AudioBuffer]
        │  Web Audio playback + local tempo/pitch display
        ▼
[Session End / Navigation -> URL.revokeObjectURL() + GC]

BLOCKED PATHS (Enforced by Architecture):
  ✗ No HTTP POST / Supabase Storage / Cloud Sync
  ✗ No Service Worker CacheStorage / IndexedDB persistence
  ✗ No Analytics / Telemetry / Crash-log payload containing file metadata
  ✗ No Sharing / Setlist export of audio files
```

## 3. Legal & Copyright Risk Assessment (Not Legal Advice)
- **Hosting/distribution exposure reduced, NOT eliminated:** Keeping audio strictly on-device avoids QCoach hosting, redistributing, or publicly performing copyrighted sound recordings, which substantially reduces direct hosting liability compared to server uploads.
- **Residual legal risks requiring qualified counsel review (India & international):**
  - Local-only storage does **not** verify that the user's source copy was lawfully acquired.
  - Under the **Indian Copyright Act, 1957** (and US/EU/UK equivalents), private personal study/practice exceptions ("fair dealing" under Section 52(1)(a) in India) have nuanced boundaries; facilitating synchronized chord/lyric overlays alongside copyrighted recordings may still raise derivative-work or contributory-liability questions depending on jurisdiction.
  - QCoach must **never** promise legal immunity, must require user attestation that they lawfully possess the local file for private personal practice, and must obtain qualified IP counsel sign-off before enabling this feature.

## 4. Threat Model & Browser / Mobile PWA Limitations
- **Threats:** Accidental SW caching of blob/file URLs (mitigated by `sw.js` only caching same-origin `http(s):` GET responses); memory exhaustion on large lossless WAV/FLAC files on low-RAM phones (mitigate with file-size cap e.g. 25 MB and streaming `<audio>` element instead of full `decodeAudioData`); metadata leakage in error logs (mitigate by stripping filenames from diagnostics).
- **Mobile PWA feasibility:** iOS Safari and Android Chrome both support `<input type="file" accept="audio/*">` in installed PWAs, though iOS Files picker requires explicit re-selection per session (no persistent file handles) — which aligns cleanly with the zero-persistence privacy goal.
