# Implementation Report — QCoach M6.4-R4 Trusted Disclosure Boundary Closure

## 1. Baseline, repository publication and reconciliation

- **Developer execution baseline:** `045fe8533b9174953ac1f846bf8b883870218d90` plus consolidated R4 overlay; developer-reported resulting tree hash `ed696c3757ce53b1cb873f95183c244ac33a7f3b`.
- **GitHub publication verification:** R4 source overlay and M6.4 documentation were subsequently uploaded to repository `Tortoi-ship-it/qcoach-studio`, branch `main`.
- **Verified GitHub head at documentation refresh (8 December 2026):** `b1b047902806b4cd70213153f4f87dc4daaffd4d` (`Add files via upload`), parent `8c077586d6e86d3f43d45862a0ecde9c00308497`.
- The GitHub publication commit is distinct from the developer's test baseline. Do not describe the GitHub commit as the exact test execution tree without reconciling its contents.

## 2. Disposition of R4-01 through R4-05

- **R4-01 (Trusted server-derived SQL governance scope): CLOSED.** Added read-only server-side configuration `public.analytics_reporting_domains` mapping `qcoach_analytics_v1` to `canonical_qcoach_reporting`. Prior `get_safe_analytics_rollup_window` overloads, including the caller-supplied `p_governance_scope` signature, were dropped and replaced with a five-argument function accepting no caller scope. Lock, ledger lookup and ledger write use the single canonical scope; missing/inactive configuration fails closed.
- **R4-02 (No caller-created JS authoritative ledgers): CLOSED.** Removed `createDisclosureLedger` and `resetDisclosureLedgerForTests` from public `QCoach.experimentation` exports. `fetchAuthoritativeCohortReport(params)` is the authoritative JS entry point and routes to the SQL gateway without a scope parameter. `buildCohortReport(params)` rejects caller-supplied `disclosureLedger` or `governanceScope`, uses a private non-resettable internal ledger and labels output `authoritative: false` / `local_non_authoritative_preview`.
- **R4-03 (Adversarial cross-scope, cross-session and fresh-ledger tests): CLOSED.** Added adversarial tests `AT-01`–`AT-13` across SQL/concurrency and JS suites.
- **R4-04 (Single authoritative reporting boundary call graph): CLOSED.** Authoritative SQL reporting is restricted to the service-role gateway; local preview remains non-authoritative. Negative tests cover direct/alternate bypass paths.
- **R4-05 (Regression, docs and release evidence): CLOSED per developer return.** Developer reports full repository Node suite 266/266, syntax/secret check exit 0, local PostgreSQL 15.20 suite with 24/24 pgTAP plus race/adversarial/rollback checks, and Chromium 5/5.

## 3. Authoritative reporting boundary

| Entry point / consumer | Authority class | Enforcement |
|---|---|---|
| `QCoach.experimentation.fetchAuthoritativeCohortReport(params)` | Authoritative JS gateway client | Routes to restricted SQL RPC; no caller governance scope |
| `public.get_safe_analytics_rollup_window(text, date, text, text, text)` | Authoritative SQL gateway | Service-role only; canonical server-derived scope; persistent disclosure ledger and advisory lock |
| `QCoach.experimentation.buildCohortReport(params)` | Non-authoritative local preview | Private in-memory ledger; marked `local_non_authoritative_preview`; cannot be treated as authoritative |
| `applyKAndComplementarySuppression` | Pure suppression primitive | No trusted provenance; not an authoritative report |
| Rollup, disclosure-ledger, reporting-domain tables and refresh function | Restricted internal storage/maintenance | No direct `anon`/`authenticated` reporting access |

**Critical deployment constraint:** service-role credentials must never be exposed in browser code. An authoritative reporting consumer must invoke the SQL gateway through a trusted server-side component. No production reporting consumer is currently authorised/deployed.

## 4. Tests and evidence — provenance

The developer return reports:
- `python3 scripts/check_syntax_and_secrets.py` — PASS; zero syntax errors and zero secrets across 84 client files.
- `node --test tests/*.test.js` — PASS; 266/266, zero failures/skips.
- `python3 supabase/tests/run_m6_4_concurrency_test.py` — PASS; migration idempotency, 24/24 pgTAP, assignment races, R4 adversarial tests and rollback on disposable local PostgreSQL 15.20.
- Headless Chromium CDP regression — PASS; 5/5 scenarios, zero console/page errors, distinct screenshot hashes.

**Verification qualification:** these are developer-reported results supported by return-package evidence. The prior architect inspected the ZIP, manifests, source and evidence but did not independently recreate the PostgreSQL environment or rerun every Node/Chromium suite. Do not state that all suites were independently rerun by the architect.

## 5. Architect decision and outstanding gates

**Architect decision:** M6.4 R4 technically accepted, with deployment/external-review qualifications.

**Not implied or completed by technical acceptance:**
- Owner UAT — deferred.
- Counsel, Privacy, Security/IAM and Operations approvals — outstanding.
- Live Supabase cloud migration/RPC grants — not run/authorised.
- `pg_cron` registration — not run/authorised.
- Production reporting consumer or production activation — not deployed/authorised.
- Admin UI — deferred.
- Billing experiments, paid services and new event taxonomy — not authorised.
- Production deployment — not authorised by this report.

## 6. Operational and rollback references

Use the accompanying M6.4 documentation:
- `ACCEPTANCE_MATRIX.md`
- `DATA_RETENTION_AND_CONSENT_WITHDRAWAL.md`
- `PRIVACY_SECURITY_AND_COST_REVIEW.md`
- `ROLLBACK.md`

The existence of migrations, rollback scripts or service-role functions in the repository does not authorise live execution. Obtain separate explicit Product Owner authorisation and required external approvals before any operational action.
