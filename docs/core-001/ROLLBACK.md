# Rollback Instructions

## Reversing the Full Unified Patch
If `PATCH.diff` was applied to pinned baseline `045fe8533b9174953ac1f846bf8b883870218d90`:
```bash
git apply -R PATCH.diff
```
Or reset a working branch directly to the pinned baseline:
```bash
git checkout 045fe8533b9174953ac1f846bf8b883870218d90 -- index.html sw.js src/ tests/
rm -f src/core/policy-consent.js src/core/account-deletion.js src/coach/coach-welcome.js \
      tests/qcoach_core_001_phase1_and_deletion.test.js \
      tests/qcoach_core_001_closure_and_welcome.test.js \
      tests/qcoach_core_001_final_remediation.test.js
```

## Local Client Storage Implications
- Removing `src/coach/coach-welcome.js` leaves at most harmless daily seen-marker keys (`qcoach_u_<scope>_<inst?>coach_welcome_seen_v1`) in `localStorage`; they do not affect any other module and can be ignored or cleared.
- `createProviderReauthTracker()` is strictly volatile in-memory and writes zero keys to `localStorage`.
- No database migrations, cloud records, or server endpoints were modified, so no backend rollback is required.
