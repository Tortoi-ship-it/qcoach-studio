# M5.9 Known Limitations & Capability Gaps

1. **My Progress Chronological Trend (Class C data boundary):** When an instrument has fewer than 2 dated assessment records, My Progress displays a calm, honest insufficient-data state rather than fabricating or extrapolating trend points.
2. **QC-UX-002 Document:** Not present in the supplied reference pack; per `SOURCE_AUTHORITY_AND_GAPS.md`, implementation adheres strictly to the M5.9 Developer Kit, V2.2 Brief, Secondary-Screen Visual Fidelity Addendum V1.0, and the 18-screen visual grid.
3. **Offline Headless Browser Capture:** Headless Chromium verification ran completely offline with external CDN scripts stripped and local modules/SVGs inlined, demonstrating offline resilience; online Tailwind utility styling should also be spot-checked during manual Owner UAT on a real phone/browser.
4. **Owner UAT & Architect Review:** Automated and headless Chromium verification are complete; Independent Architect Review and manual Owner UAT remain pending.
