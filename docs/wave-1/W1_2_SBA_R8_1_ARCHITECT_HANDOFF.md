# W1.2-SBA R8.1 Architect Handoff

**Baseline:** `267a0300a6a8e8cb6f734d58597994298de1f675`  
**R8 publication:** `3ebc06cd137327fc397793484080413c56f9fd3c`  
**Assignment:** independent runtime validation and documentation remediation.

## Authority and boundaries

Product Owner decisions are authoritative; GitHub main is source of truth. R8 is accepted for repository publication, not hosted deployment or release. Wave 1 remains NOT_READY. No hosted migration, Edge deployment, secret provisioning, staging/production operation, billing or public release is authorised.

Normal consumer deletion is in-app, initiated by the signed-in owner, confirmed explicitly, server-identity-bound, recent-auth protected and completed only after server-side purge plus Auth identity absence verification. No routine two-person admin, enterprise IdP/bastion or external DSAR bridge is required. R5-02/R5-10 are retired from this path.

## Next actions

1. Verify live main and workflow commit.
2. Dispatch the external-runtime workflow only in disposable CI; inspect every step and artifact.
3. Resolve toolchain/PG17.12 mismatch if the runner fails; do not weaken the exact server-version assertion.
4. Build the separate MIG-01..MIG-08 → historical pre-seed → MIG-09 → assertion harness on PG17.12. Current runner explicitly records this phase NOT RUN.
5. Update open gates only from real evidence.
6. Obtain separate Counsel/Privacy and Security/Ops approvals.

Do not conflate publication, developer-reported tests, Architect-rerun tests, workflow existence, workflow success, specialist approval, hosted activation or Wave 1 readiness. Retain redacted logs and exact commit/run URL. Any failed/skipped/not-run check remains open.
