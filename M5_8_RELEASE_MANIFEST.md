# QCoach Studio — M5.8 Release Manifest (Gate 1 Candidate)

- **Product:** QCoach Studio
- **Milestone:** M5.8 — Longitudinal Coaching Intelligence (Headless Core)
- **Technical Status:** **ARCHITECT-ACCEPTED — M5.8 GATE 1 CLOSED** (Owner UAT remains pending; GitHub commit and deployment are Owner-controlled)
- **Display Version:** `7.5.5` (unchanged)
- **Service Worker Cache Key:** `qcoach-studio-v7-5-5-m5-8-r1`
- **Governing Source Baseline:** `QCoach_Studio_M5_7_R1_1_Interactive_Coach_Return_2026-12-04.zip` (`8a11e2e6c8a4788e433567b5e8fb5a57896b4cbd330d570eef3ae7e6e2a46be3`)
- **Governing Architecture:** `QCoach_M5_8_Gate0_R2_Architecture_Decision_Pack_2026-12-04.zip` (`8e8890a45bf4ef57003ce67376496dbffe963fad7b98d6049dc81666bb1c6317`)
- **Contract Versions:** `schemaVersion: 1`, `algorithmVersion: 'm5.8-v1.0.0'`
- **New Runtime Module:** `src/coach/longitudinal-engine.js` (precached in `sw.js`, registered in `index.html`)
- **Database / Supabase Changes:** None (`0` migrations, `0` RLS/RPC changes)
- **GitHub / Deployment / Publication Actions Performed by Developer:** None
- **Checksums:** `CHECKSUMS_SHA256.txt` and `SHA256SUMS.txt` generated after freezing all files and verified via clean extraction.
