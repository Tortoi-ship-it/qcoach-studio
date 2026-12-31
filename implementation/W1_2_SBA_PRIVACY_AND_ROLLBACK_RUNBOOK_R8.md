# W1.2-SBA Consumer Self-Service Deletion & Recovery Runbook — R8

**Current design reference; documentation only.** Counsel/Privacy and Security/Ops approvals remain OPEN. Hosted deployment is NOT AUTHORISED.

## Consumer path

1. Signed-in account owner starts deletion in-app and reviews consequences.
2. User explicitly confirms; cancel remains available before execution.
3. Recent authentication is enforced server-side. Client does not provide a target user ID.
4. Edge Function verifies the live Supabase Auth JWT, derives target from the verified caller, rejects service-role callers and validates request bounds, exact `DELETE` confirmation, UUID idempotency and rate limits.
5. Server-side purge runs; Auth identity deletion follows and is verified independently. Completion is not shown until durable completion is confirmed.
6. If purge succeeds but Auth deletion/verification is incomplete, access remains blocked and the request remains pending/reconcilable. Never claim completion prematurely.
7. Signed-out receipt/reconciliation may resolve only an already-purged request; it cannot initiate deletion of an active account.

Normal consumer deletion does not require two-person admin approval, enterprise IdP/bastion operator attestation, support contact or external DSAR bridge. R5-02 and R5-10 are retired from this normal path; preserve historical records.

## Data and retention

MIG-09 backfills SHA-256 `user_id_hash` and scrubs raw UUIDs from completed deletion requests and corresponding completed access-block rows. Pending and reconciliation-required records preserve raw identifiers while needed to complete deletion and maintain access blocking. SHA-256 hashes are pseudonymous personal data, not anonymous data. Backup/PITR and infrastructure-log expiry must reflect actual configured retention; do not invent a TTL or promise immediate backup erasure. Counsel/Privacy approval of retention, pseudonymisation, legal basis and disclosures remains OPEN.

## Failure and recovery

- Rejected request: no deletion claimed.
- Purge/RPC ambiguous: fail closed; inspect approved read-only evidence and retry safely.
- Auth deletion or verification incomplete: retain access block; use existing receipt/idempotency reconciliation.
- Auth identity still present or lookup ambiguous: do not mark complete.
- Completion marking unavailable: do not tell the user deletion is complete until durable state is confirmed.

Do not directly edit deletion rows or bypass the Edge Function/RPC state machine. Do not use destructive rollback to remove RLS/security controls. Security migration recovery is by reviewed forward-fix migration only. Production intervention requires separately approved operating procedures and authority.
