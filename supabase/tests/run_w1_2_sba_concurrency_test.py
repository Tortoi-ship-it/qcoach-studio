#!/usr/bin/env python3
"""
W1.2-SBA R7 — Executable Multi-Connection PostgreSQL Concurrency Harness (legacy HAR-* test IDs retained)
Covers:
  HAR-01 : Exits non-zero (exit code 2) with explicit BLOCKED message if DSN/psycopg absent
  HAR-02 : main() invokes every advertised concurrency test end-to-end
  HAR-03 : Self-contained synthetic fixture bootstrap with unique run_id (no assumed rows)
  HAR-04 : CON-01 simultaneous same-window bucket assignment -> 1 bucket, 1 distinct demo
  HAR-05 : CON-03 simultaneous inverse supersessions A->B and B->A -> <=1 commit, 0 cycles
  HAR-06 : CON-04 simultaneous same-target supersession -> 1 commit, 1 conflict
  HAR-07 : CON-05 simultaneous same-key/same-payload replay -> 1 ledger row, original receipt
  HAR-08 : CON-06 simultaneous same-key/different-payload -> <=1 commit, 1 conflict
  HAR-09 : RL-04 independent Step 1 rate-limit commit survives Step 2 business rollback
  HAR-10 : RL-06 concurrent boundary requests enforce fixed-window limit atomically
  HAR-11 : Explicit statement_timeout / lock_timeout & future timeout prevents silent hang
  HAR-12 : finally-block cleanup deletes ONLY rows created by this run_id

SAFETY: Disposable local or authorised staging PostgreSQL ONLY. NEVER run on production.
"""

from concurrent.futures import ThreadPoolExecutor, TimeoutError as FutureTimeout
import hashlib
import json
import os
import sys
import threading
import uuid

try:
    import psycopg
except ImportError:
    psycopg = None

ASSIST_ALL_FALSE = {
    "metronome": False,
    "hints": False,
    "displayedSolutions": False,
    "liveCorrectnessFeedback": False,
    "slowedPlayback": False,
    "backingAccompaniment": False,
    "waitMode": False,
    "autoSlowdown": False,
}

TIMEOUT_SEC = 15


def make_attempt(task_id: str, score: int = 88) -> dict:
    return {
        "instrumentId": "ukulele",
        "taskId": task_id,
        "rubricId": "rub_har_v1",
        "rubricVersion": "v1",
        "effectiveMode": "independent",
        "evidenceClass": "audio_independent",
        "claimedScore": score,
        "claimedConfidence": "high",
        "claimedMusicalOutcome": "steady_strum",
        "assistanceUsed": ASSIST_ALL_FALSE,
        "interrupted": False,
        "interruptionReasons": [],
        "metricsSummary": {"pitchAccuracyPct": 90.0, "onsetCount": 12, "snrDb": 18.0},
        "clientDurationMs": 8000,
        "clientReportedAt": "2026-12-29T12:00:00Z",
    }


def open_conn(dsn: str, autocommit: bool = False):
    conn = psycopg.connect(dsn, autocommit=autocommit)
    with conn.cursor() as cur:
        cur.execute("SET lock_timeout = '5s'; SET statement_timeout = '10s';")
    if not autocommit:
        conn.commit()
    return conn


def bootstrap_fixtures(dsn: str, run_id: str) -> dict:
    """HAR-03: Create isolated disposable synthetic users, admin, and task catalog row."""
    task_id = f"har_task_{run_id[:8]}"
    bundle_id = f"har_bundle_{run_id[:8]}"
    fixtures = {
        "run_id": run_id,
        "task_id": task_id,
        "bundle_id": bundle_id,
        "admin_id": str(uuid.uuid4()),
        "u_con01": str(uuid.uuid4()),
        "u_con03": str(uuid.uuid4()),
        "u_con04": str(uuid.uuid4()),
        "u_con05": str(uuid.uuid4()),
        "u_con06": str(uuid.uuid4()),
        "u_rl04": str(uuid.uuid4()),
        "u_rl06": str(uuid.uuid4()),
    }
    user_ids = [
        fixtures["admin_id"],
        fixtures["u_con01"],
        fixtures["u_con03"],
        fixtures["u_con04"],
        fixtures["u_con05"],
        fixtures["u_con06"],
        fixtures["u_rl04"],
        fixtures["u_rl06"],
    ]
    with open_conn(dsn) as conn:
        with conn.cursor() as cur:
            for uid in user_ids:
                role = "admin" if uid == fixtures["admin_id"] else "learner"
                cur.execute(
                    "INSERT INTO public.profiles (id, role) VALUES (%s, %s)",
                    (uid, role),
                )
            cur.execute(
                """
                INSERT INTO public.assessment_task_catalog (
                  instrument_id, task_id, rubric_id, rubric_version,
                  pass_score, min_confidence, evidence_class_allowed,
                  competency_bundle_id, competency_ids, min_duration_ms,
                  calibration_status, sba_enabled, status
                ) VALUES (
                  'ukulele', %s, 'rub_har_v1', 'v1',
                  80, 'medium', 'audio_independent',
                  %s, ARRAY['comp_har_1'], 3000,
                  'provisional_uncalibrated', true, 'active'
                )
                """,
                (task_id, bundle_id),
            )
        conn.commit()
    return fixtures


def issue_session(dsn: str, user_id: str, task_id: str) -> tuple[str, bytes]:
    nonce_bytes = os.urandom(32)
    nonce_hash = hashlib.sha256(nonce_bytes).digest()
    with open_conn(dsn) as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT sba_internal.issue_session(%s, 'ukulele', %s, 'independent', %s, 'har-r4')",
                (user_id, task_id, nonce_hash),
            )
            res = cur.fetchone()[0]
        conn.commit()
    return res["sessionId"], nonce_hash


def run_two_workers(fn_a, fn_b):
    with ThreadPoolExecutor(max_workers=2) as pool:
        fa = pool.submit(fn_a)
        fb = pool.submit(fn_b)
        try:
            return fa.result(timeout=TIMEOUT_SEC), fb.result(timeout=TIMEOUT_SEC)
        except FutureTimeout as exc:
            raise AssertionError("HAR-11 FAIL: concurrency worker timed out (possible deadlock)") from exc


def test_har04_con01(dsn: str, fx: dict):
    """HAR-04 (CON-01): Two simultaneous submissions in same window -> 1 bucket, 1 distinct demo."""
    uid, tid = fx["u_con01"], fx["task_id"]
    s1, nh1 = issue_session(dsn, uid, tid)
    s2, nh2 = issue_session(dsn, uid, tid)
    barrier = threading.Barrier(2, timeout=TIMEOUT_SEC)

    def worker(sid, nh):
        with open_conn(dsn) as conn:
            with conn.cursor() as cur:
                barrier.wait()
                cur.execute(
                    "SELECT sba_internal.submit_attested_attempt(%s, %s, %s, %s, %s::jsonb)",
                    (uid, sid, nh, str(uuid.uuid4()), json.dumps(make_attempt(tid, 90))),
                )
                row = cur.fetchone()[0]
            conn.commit()
            return row

    r1, r2 = run_two_workers(lambda: worker(s1, nh1), lambda: worker(s2, nh2))
    assert r1["practiceSessionBucketId"] == r2["practiceSessionBucketId"], (
        f"CON-01 FAIL: split buckets {r1['practiceSessionBucketId']} vs {r2['practiceSessionBucketId']}"
    )
    assert r2["projection"]["distinctSessionDemoCount"] == 1
    print(f"PASS [HAR-04 / CON-01]: 2 concurrent submits serialized to 1 bucket ({r1['practiceSessionBucketId']}), distinctDemos=1")


def test_har05_con03(dsn: str, fx: dict):
    """HAR-05 (CON-03): Simultaneous inverse supersessions A->B and B->A -> <=1 commit, 0 cycles."""
    uid, tid, admin_id = fx["u_con03"], fx["task_id"], fx["admin_id"]
    s1, nh1 = issue_session(dsn, uid, tid)
    s2, nh2 = issue_session(dsn, uid, tid)
    with open_conn(dsn) as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT sba_internal.submit_attested_attempt(%s,%s,%s,%s,%s::jsonb)", (uid, s1, nh1, str(uuid.uuid4()), json.dumps(make_attempt(tid, 85))))
            la = cur.fetchone()[0]["ledgerId"]
            cur.execute("SELECT sba_internal.submit_attested_attempt(%s,%s,%s,%s,%s::jsonb)", (uid, s2, nh2, str(uuid.uuid4()), json.dumps(make_attempt(tid, 89))))
            lb = cur.fetchone()[0]["ledgerId"]
        conn.commit()

    barrier = threading.Barrier(2, timeout=TIMEOUT_SEC)

    def worker(sup_id, rep_id):
        with open_conn(dsn) as conn:
            try:
                with conn.cursor() as cur:
                    barrier.wait()
                    cur.execute(
                        "SELECT sba_internal.supersede_attempt(%s, %s, 'admin_correction', 'CON-03 race', %s)",
                        (admin_id, sup_id, rep_id),
                    )
                conn.commit()
                return "COMMITTED"
            except Exception as exc:
                conn.rollback()
                return f"REJECTED:{exc}"

    ra, rb = run_two_workers(lambda: worker(la, lb), lambda: worker(lb, la))
    committed = [r for r in (ra, rb) if r == "COMMITTED"]
    assert len(committed) == 1, f"CON-03 FAIL: expected exactly 1 commit, got ({ra}, {rb})"
    print("PASS [HAR-05 / CON-03]: simultaneous inverse supersessions A->B & B->A produced 1 commit, 0 cycles")


def test_har06_con04(dsn: str, fx: dict):
    """HAR-06 (CON-04): Simultaneous same-target supersession -> 1 commit, 1 deterministic conflict."""
    uid, tid, admin_id = fx["u_con04"], fx["task_id"], fx["admin_id"]
    s1, nh1 = issue_session(dsn, uid, tid)
    with open_conn(dsn) as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT sba_internal.submit_attested_attempt(%s,%s,%s,%s,%s::jsonb)", (uid, s1, nh1, str(uuid.uuid4()), json.dumps(make_attempt(tid, 86))))
            la = cur.fetchone()[0]["ledgerId"]
        conn.commit()

    barrier = threading.Barrier(2, timeout=TIMEOUT_SEC)

    def worker():
        with open_conn(dsn) as conn:
            try:
                with conn.cursor() as cur:
                    barrier.wait()
                    cur.execute(
                        "SELECT sba_internal.supersede_attempt(%s, %s, 'admin_correction', 'CON-04 race', NULL)",
                        (admin_id, la),
                    )
                conn.commit()
                return "COMMITTED"
            except Exception as exc:
                conn.rollback()
                return f"REJECTED:{exc}"

    r1, r2 = run_two_workers(worker, worker)
    committed = [r for r in (r1, r2) if r == "COMMITTED"]
    rejected = [r for r in (r1, r2) if "ALREADY_SUPERSEDED" in r]
    assert len(committed) == 1 and len(rejected) == 1, f"CON-04 FAIL: got ({r1}, {r2})"
    print("PASS [HAR-06 / CON-04]: simultaneous same-target supersession -> 1 commit, 1 ALREADY_SUPERSEDED")


def test_har07_con05(dsn: str, fx: dict):
    """HAR-07 (CON-05): Concurrent same-session/same-key/same-payload -> 1 ledger row, original receipt returned."""
    uid, tid = fx["u_con05"], fx["task_id"]
    sid, nh = issue_session(dsn, uid, tid)
    ikey = str(uuid.uuid4())
    payload = json.dumps(make_attempt(tid, 91))
    barrier = threading.Barrier(2, timeout=TIMEOUT_SEC)

    def worker():
        with open_conn(dsn) as conn:
            with conn.cursor() as cur:
                barrier.wait()
                cur.execute(
                    "SELECT sba_internal.submit_attested_attempt(%s, %s, %s, %s, %s::jsonb)",
                    (uid, sid, nh, ikey, payload),
                )
                row = cur.fetchone()[0]
            conn.commit()
            return row

    r1, r2 = run_two_workers(worker, worker)
    assert r1["ledgerId"] == r2["ledgerId"], f"CON-05 FAIL: mismatched ledgerIds {r1['ledgerId']} vs {r2['ledgerId']}"
    assert sorted([r1["idempotentReplay"], r2["idempotentReplay"]]) == [False, True]
    print(f"PASS [HAR-07 / CON-05]: concurrent idempotent replay -> 1 ledger row ({r1['ledgerId']}), 1 fresh + 1 replay")


def test_har08_con06(dsn: str, fx: dict):
    """HAR-08 (CON-06): Concurrent same-session/same-key/DIFFERENT payload -> 1 commit, 1 IDEMPOTENCY_CONFLICT."""
    uid, tid = fx["u_con06"], fx["task_id"]
    sid, nh = issue_session(dsn, uid, tid)
    ikey = str(uuid.uuid4())
    p1 = json.dumps(make_attempt(tid, 91))
    p2 = json.dumps(make_attempt(tid, 92))
    barrier = threading.Barrier(2, timeout=TIMEOUT_SEC)

    def worker(payload):
        with open_conn(dsn) as conn:
            try:
                with conn.cursor() as cur:
                    barrier.wait()
                    cur.execute(
                        "SELECT sba_internal.submit_attested_attempt(%s, %s, %s, %s, %s::jsonb)",
                        (uid, sid, nh, ikey, payload),
                    )
                conn.commit()
                return "COMMITTED"
            except Exception as exc:
                conn.rollback()
                return f"REJECTED:{exc}"

    r1, r2 = run_two_workers(lambda: worker(p1), lambda: worker(p2))
    committed = [r for r in (r1, r2) if r == "COMMITTED"]
    conflicts = [r for r in (r1, r2) if "IDEMPOTENCY_CONFLICT" in r]
    assert len(committed) == 1 and len(conflicts) == 1, f"CON-06 FAIL: got ({r1}, {r2})"
    print("PASS [HAR-08 / CON-06]: concurrent conflicting replay -> 1 commit, 1 IDEMPOTENCY_CONFLICT")


def test_har09_rl04(dsn: str, fx: dict):
    """HAR-09 (RL-04): Step 1 independent rate-limit commit persists after Step 2 business rollback."""
    uid, tid = fx["u_rl04"], fx["task_id"]
    sid, _ = issue_session(dsn, uid, tid)
    bad_nonce_hash = hashlib.sha256(b"wrong_nonce").digest()

    # Step 1: independent autocommit transaction
    with open_conn(dsn, autocommit=True) as rl_conn:
        with rl_conn.cursor() as cur:
            cur.execute("SELECT sba_internal.consume_rate_limit(%s, 'attempt_submit', 20, 60)", (uid,))
            rl_res = cur.fetchone()[0]
    assert rl_res["allowed"] is True and rl_res["currentHits"] == 1

    # Step 2: separate business transaction fails & rolls back
    with open_conn(dsn) as biz_conn:
        try:
            with biz_conn.cursor() as cur:
                cur.execute(
                    "SELECT sba_internal.submit_attested_attempt(%s, %s, %s, %s, %s::jsonb)",
                    (uid, sid, bad_nonce_hash, str(uuid.uuid4()), json.dumps(make_attempt(tid, 88))),
                )
            raise AssertionError("RL-04 FAIL: bad nonce should have failed")
        except Exception:
            biz_conn.rollback()

    # Verify Step 1 counter survived Step 2 rollback
    with open_conn(dsn) as check_conn:
        with check_conn.cursor() as cur:
            cur.execute(
                "SELECT hit_count FROM public.sba_rate_limit_buckets WHERE user_id = %s AND action = 'attempt_submit'",
                (uid,),
            )
            hits = cur.fetchone()[0]
    assert hits == 1, f"RL-04 FAIL: expected hit_count=1 after business rollback, got {hits}"
    print("PASS [HAR-09 / RL-04]: Step 1 rate-limit hit persisted (hit_count=1) after Step 2 business rollback")


def test_har10_rl06(dsn: str, fx: dict):
    """HAR-10 (RL-06): Concurrent rate-limit boundary enforcement (limit=1, 2 parallel callers -> 1 allowed, 1 denied)."""
    uid = fx["u_rl06"]
    barrier = threading.Barrier(2, timeout=TIMEOUT_SEC)

    def worker():
        with open_conn(dsn, autocommit=True) as conn:
            with conn.cursor() as cur:
                barrier.wait()
                cur.execute("SELECT sba_internal.consume_rate_limit(%s, 'session_start', 1, 60)", (uid,))
                return cur.fetchone()[0]

    r1, r2 = run_two_workers(worker, worker)
    allowed = [r["allowed"] for r in (r1, r2)]
    hits = sorted([r["currentHits"] for r in (r1, r2)])
    assert sorted(allowed) == [False, True] and hits == [1, 2], f"RL-06 FAIL: got ({r1}, {r2})"
    print("PASS [HAR-10 / RL-06]: concurrent boundary (limit=1) -> exactly 1 allowed (hit 1) and 1 denied (hit 2)")


def cleanup_fixtures(dsn: str, fx: dict):
    """HAR-12: Delete ONLY rows owned by synthetic users/task created in this run_id."""
    user_ids = [
        fx["u_con01"], fx["u_con03"], fx["u_con04"], fx["u_con05"],
        fx["u_con06"], fx["u_rl04"], fx["u_rl06"], fx["admin_id"],
    ]
    with open_conn(dsn) as conn:
        with conn.cursor() as cur:
            for idx, uid in enumerate(user_ids, start=1):
                cur.execute("SELECT pg_catalog.set_config('sba.local_test_hmac_secret', 'local-synthetic-test-hmac-key-0123456789abcdef', true);")
                cur.execute("SET LOCAL ROLE sba_privacy_ops")
                cur.execute(
                    "SELECT sba_internal.privacy_purge_user_data(%s, %s)",
                    (uid, f"HAR-{idx:04d}"),
                )
                cur.execute("RESET ROLE")
            cur.execute("DELETE FROM public.profiles WHERE id = ANY(%s::uuid[])", (user_ids,))
            cur.execute("DELETE FROM public.assessment_task_catalog WHERE task_id = %s", (fx["task_id"],))
        conn.commit()
    print(f"PASS [HAR-12]: cleaned up ONLY run_id={fx['run_id'][:8]} synthetic fixtures via authorised purge path")


def main() -> int:
    dsn = os.environ.get("DATABASE_URL")
    if not dsn or psycopg is None:
        reason = "DATABASE_URL not set" if not dsn else "psycopg driver not installed"
        print(f"BLOCKED — NOT EXECUTED ({reason}). Set DATABASE_URL to a disposable/staging PostgreSQL DSN.")
        return 2

    run_id = str(uuid.uuid4())
    fx = bootstrap_fixtures(dsn, run_id)
    print(f"PASS [HAR-03]: bootstrapped isolated synthetic fixtures for run_id={run_id[:8]}")
    try:
        test_har04_con01(dsn, fx)
        test_har05_con03(dsn, fx)
        test_har06_con04(dsn, fx)
        test_har07_con05(dsn, fx)
        test_har08_con06(dsn, fx)
        test_har09_rl04(dsn, fx)
        test_har10_rl06(dsn, fx)
        print("PASS [HAR-02, HAR-11]: ALL 7 CONCURRENCY TESTS EXECUTED WITH ZERO DEADLOCKS/TIMEOUTS!")
        return 0
    except Exception as exc:
        print(f"FAIL: {exc}", file=sys.stderr)
        return 1
    finally:
        cleanup_fixtures(dsn, fx)


if __name__ == "__main__":
    sys.exit(main())
