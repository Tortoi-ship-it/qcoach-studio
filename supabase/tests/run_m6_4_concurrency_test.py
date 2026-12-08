#!/usr/bin/env python3
"""
QCoach Studio — M6.4-R2 Reproducible PostgreSQL 15 Concurrency, Window-Boundary & pgTAP Harness
Runs in a 100% disposable local PostgreSQL 15 instance (NEVER accesses production).
Verifies:
  1. Canonical schema + M6.1 + M6.4-R2 migration (idempotent 2x apply).
  2. 24-assertion pgTAP security suite (supabase/tests/m6_4_experimentation_security.pgtap.sql).
  3. R2-02: Disjoint UTC calendar-bucket SQL reporting boundary (get_safe_analytics_rollup_window)
     rejecting shifted/unaligned dates, enforcing service_role-only grants, and applying primary+complementary k=10 suppression.
  4. R2-04: TRUE two-session concurrent PostgreSQL race tests using separate libpq connections
     synchronized via threading.Barrier(2):
       - Race A: Simultaneous same-account, same-experiment assignment -> 1 durable row, identical variant.
       - Race B: Simultaneous same-account, competing same-layer experiments -> exactly 1 assigned, 1 LAYER_OVERLAP_BLOCKED.
       - Coexistence C: Different-layer experiments for same account -> both succeed.
  5. Non-destructive operational rollback verification.
"""
import ctypes, json, shutil, subprocess, tempfile, threading
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
PG_BIN = Path("/usr/lib/postgresql/15/bin")

libpq = ctypes.CDLL("libpq.so.5")
libpq.PQconnectdb.argtypes = [ctypes.c_char_p]
libpq.PQconnectdb.restype = ctypes.c_void_p
libpq.PQstatus.argtypes = [ctypes.c_void_p]
libpq.PQstatus.restype = ctypes.c_int
libpq.PQerrorMessage.argtypes = [ctypes.c_void_p]
libpq.PQerrorMessage.restype = ctypes.c_char_p
libpq.PQexec.argtypes = [ctypes.c_void_p, ctypes.c_char_p]
libpq.PQexec.restype = ctypes.c_void_p
libpq.PQresultStatus.argtypes = [ctypes.c_void_p]
libpq.PQresultStatus.restype = ctypes.c_int
libpq.PQresultErrorMessage.argtypes = [ctypes.c_void_p]
libpq.PQresultErrorMessage.restype = ctypes.c_char_p
libpq.PQntuples.argtypes = [ctypes.c_void_p]
libpq.PQntuples.restype = ctypes.c_int
libpq.PQnfields.argtypes = [ctypes.c_void_p]
libpq.PQnfields.restype = ctypes.c_int
libpq.PQgetvalue.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_int]
libpq.PQgetvalue.restype = ctypes.c_char_p
libpq.PQclear.argtypes = [ctypes.c_void_p]
libpq.PQfinish.argtypes = [ctypes.c_void_p]


def pg_connect(connstr):
    c = libpq.PQconnectdb(connstr.encode("utf-8"))
    if libpq.PQstatus(c) != 0:
        err = libpq.PQerrorMessage(c).decode("utf-8", errors="replace")
        libpq.PQfinish(c)
        raise RuntimeError(f"Connect failed: {err}")
    return c


def pg_exec(conn, sql, label="SQL"):
    res = libpq.PQexec(conn, sql.encode("utf-8"))
    st = libpq.PQresultStatus(res)
    if st not in (1, 2):
        err = libpq.PQresultErrorMessage(res).decode("utf-8", errors="replace")
        libpq.PQclear(res)
        raise RuntimeError(f"[{label}] PG error (status={st}): {err}")
    rows = []
    if st == 2:
        nt = libpq.PQntuples(res)
        nf = libpq.PQnfields(res)
        for r in range(nt):
            rows.append([libpq.PQgetvalue(res, r, c).decode("utf-8", errors="replace") for c in range(nf)])
    libpq.PQclear(res)
    return rows


def main():
    tmp = Path(tempfile.mkdtemp(prefix="qcoach_m64_r2_pg15_"))
    pgdata = tmp / "data"
    pgsock = tmp / "sock"
    pgsock.mkdir()
    port = 55434
    logs = []
    try:
        pg_ver = subprocess.check_output([str(PG_BIN / "postgres"), "--version"], text=True).strip()
        logs.append(f"PostgreSQL Version: {pg_ver}")
        logs.append(f"libpq Version: {libpq.PQlibVersion()}")
        logs.append("Environment: 100% disposable local PostgreSQL 15 instance (NO production DB accessed)")
        logs.append("")

        subprocess.check_call([str(PG_BIN / "initdb"), "-D", str(pgdata), "--auth=trust", "--no-locale", "--encoding=UTF8"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        subprocess.check_call([str(PG_BIN / "pg_ctl"), "-D", str(pgdata), "-o", f"-k {pgsock} -h '' -p {port}", "-l", str(tmp / "pg.log"), "start"], stdout=subprocess.DEVNULL)

        conn = pg_connect(f"host={pgsock} port={port} dbname=postgres")
        pg_exec(conn, "create database qcoach_m64_r2_test;", "create db")
        libpq.PQfinish(conn)

        dsn = f"host={pgsock} port={port} dbname=qcoach_m64_r2_test"
        conn = pg_connect(dsn)

        # 1. Supabase role & auth harness
        pg_exec(conn, """
          create extension if not exists pgcrypto;
          create extension if not exists pgtap;
          create role anon nologin;
          create role authenticated nologin;
          create role service_role nologin bypassrls;
          create schema if not exists auth;
          create table auth.users (id uuid primary key, email text, last_sign_in_at timestamptz default now());
          create or replace function auth.uid() returns uuid language sql stable as $$
            select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
          $$;
          grant usage on schema auth to anon, authenticated, service_role;
          grant execute on function auth.uid() to anon, authenticated, service_role;
          insert into auth.users (id, email) values
            ('11111111-1111-1111-1111-111111111111', 'alice@example.com'),
            ('22222222-2222-2222-2222-222222222222', 'bob@example.com'),
            ('33333333-3333-3333-3333-333333333333', 'admin@example.com');
        """, "harness")

        pg_exec(conn, (REPO_ROOT / "supabase/schema.sql").read_text(encoding="utf-8"), "schema.sql")
        pg_exec(conn, """
          insert into public.profiles (id, display_name, role) values
            ('11111111-1111-1111-1111-111111111111', 'Alice', 'user'),
            ('22222222-2222-2222-2222-222222222222', 'Bob', 'user'),
            ('33333333-3333-3333-3333-333333333333', 'Admin', 'admin')
          on conflict (id) do nothing;
        """, "profiles")
        pg_exec(conn, (REPO_ROOT / "supabase/migrations/20261206120000_m6_1_analytics_foundation.sql").read_text(encoding="utf-8"), "m6.1")
        m64_sql = (REPO_ROOT / "supabase/migrations/20261207120000_m6_4_experimentation_cohort_insights.sql").read_text(encoding="utf-8")
        pg_exec(conn, m64_sql, "m6.4 pass 1")
        pg_exec(conn, m64_sql, "m6.4 pass 2 (idempotent)")
        logs.append("MIGRATION_APPLY (2x idempotent): PASS")

        # 2. Run 24-assertion pgTAP suite
        pgtap_sql = (REPO_ROOT / "supabase/tests/m6_4_experimentation_security.pgtap.sql").read_text(encoding="utf-8")
        stmts, cur, in_dollar = [], [], False
        for line in pgtap_sql.splitlines():
            s = line.strip()
            if not in_dollar and (not s or s.startswith("--")):
                continue
            cur.append(line)
            if "$$" in line and line.count("$$") % 2 == 1:
                in_dollar = not in_dollar
            if not in_dollar and s.endswith(";"):
                stmts.append("\n".join(cur)); cur = []
        tap_lines = []
        for st in stmts:
            for r in pg_exec(conn, st, "pgTAP"):
                tap_lines.append(" | ".join(r))
        ok_lines = [l for l in tap_lines if l.startswith("ok ")]
        not_ok = [l for l in tap_lines if l.startswith("not ok")]
        assert len(ok_lines) == 24 and len(not_ok) == 0, f"pgTAP failed: {not_ok}"
        logs.append(f"PGTAP_SUITE: PASS ({len(ok_lines)}/24 assertions OK, 0 failed)")

        # 3. R2-04: TRUE TWO-SESSION CONCURRENT ASSIGNMENT RACE TESTS
        pg_exec(conn, """
          insert into public.experiment_definitions (experiment_key, layer, status, version, variants)
          values
            ('race_same_exp_v1', 'learn_surface', 'active', 1, '["control","treatment"]'::jsonb),
            ('race_layer_exp_a', 'stage_hud', 'active', 1, '["control","hud_a"]'::jsonb),
            ('race_layer_exp_b', 'stage_hud', 'active', 1, '["control","hud_b"]'::jsonb),
            ('coexist_coach_v1', 'coach_prompts', 'active', 1, '["control","brief"]'::jsonb)
          on conflict (experiment_key) do nothing;

          insert into public.account_analytics_preferences (user_id, analytics_consent, experiment_consent, age_band_flag, eligibility_epoch)
          values
            ('11111111-1111-1111-1111-111111111111', true, true, 'adult', 1),
            ('22222222-2222-2222-2222-222222222222', true, true, 'adult', 1)
          on conflict (user_id) do update set
            analytics_consent = true, experiment_consent = true, age_band_flag = 'adult', eligibility_epoch = 1;
        """, "seed race fixtures")

        def run_concurrent_two_sessions(user_uuid, key_t1, key_t2):
            barrier = threading.Barrier(2)
            results = [None, None]
            errors = [None, None]
            def worker(idx, exp_key):
                c = pg_connect(dsn)
                try:
                    pg_exec(c, "begin;", f"w{idx} begin")
                    pg_exec(c, "set local role authenticated;", f"w{idx} role")
                    pg_exec(c, f"select set_config('request.jwt.claim.sub', '{user_uuid}', true);", f"w{idx} sub")
                    barrier.wait(timeout=5)
                    rows = pg_exec(c, f"select public.get_or_create_experiment_assignment('{exp_key}')::text;", f"w{idx} rpc")
                    pg_exec(c, "commit;", f"w{idx} commit")
                    results[idx] = json.loads(rows[0][0])
                except Exception as exc:
                    errors[idx] = str(exc)
                    try: pg_exec(c, "rollback;", f"w{idx} rb")
                    except Exception: pass
                finally:
                    libpq.PQfinish(c)
            t1 = threading.Thread(target=worker, args=(0, key_t1))
            t2 = threading.Thread(target=worker, args=(1, key_t2))
            t1.start(); t2.start()
            t1.join(timeout=10); t2.join(timeout=10)
            assert errors == [None, None], f"Concurrency errors: {errors}"
            return results

        # Race A: Same account (Alice), same experiment ('race_same_exp_v1') simultaneously in 2 PG sessions
        race_a = run_concurrent_two_sessions("11111111-1111-1111-1111-111111111111", "race_same_exp_v1", "race_same_exp_v1")
        cnt_a = int(pg_exec(conn, "select count(*) from public.experiment_assignments where user_id='11111111-1111-1111-1111-111111111111' and experiment_key='race_same_exp_v1';")[0][0])
        assert cnt_a == 1, f"Expected 1 row in Race A, got {cnt_a}"
        assert race_a[0]["assigned"] is True and race_a[1]["assigned"] is True
        assert race_a[0]["variant_key"] == race_a[1]["variant_key"]
        assert race_a[0]["assigned_at"] == race_a[1]["assigned_at"]
        logs.append(f"\n=== R2-04 RACE A (2 simultaneous PG sessions, same account + same experiment) ===")
        logs.append(f"Session 1: {json.dumps(race_a[0])}")
        logs.append(f"Session 2: {json.dumps(race_a[1])}")
        logs.append(f"Persisted DB row count: {cnt_a} (PASS: exactly 1 immutable assignment)")

        # Race B: Same account (Bob), competing experiments in SAME layer ('stage_hud') simultaneously in 2 PG sessions
        race_b = run_concurrent_two_sessions("22222222-2222-2222-2222-222222222222", "race_layer_exp_a", "race_layer_exp_b")
        cnt_b = int(pg_exec(conn, "select count(*) from public.experiment_assignments where user_id='22222222-2222-2222-2222-222222222222' and layer='stage_hud';")[0][0])
        assigned_flags = sorted([race_b[0]["assigned"], race_b[1]["assigned"]])
        reasons = [r.get("reason") for r in race_b if not r["assigned"]]
        assert cnt_b == 1 and assigned_flags == [False, True] and reasons == ["LAYER_OVERLAP_BLOCKED"], f"Race B failed: {race_b}, cnt={cnt_b}"
        logs.append(f"\n=== R2-04 RACE B (2 simultaneous PG sessions, same account + competing same-layer experiments) ===")
        logs.append(f"Session 1: {json.dumps(race_b[0])}")
        logs.append(f"Session 2: {json.dumps(race_b[1])}")
        logs.append(f"Persisted DB row count in stage_hud: {cnt_b} (PASS: transactional layer exclusivity enforced)")

        # Coexistence C: Different layers for Alice ('stage_hud' + 'coach_prompts') simultaneously
        race_c = run_concurrent_two_sessions("11111111-1111-1111-1111-111111111111", "race_layer_exp_a", "coexist_coach_v1")
        assert race_c[0]["assigned"] is True and race_c[1]["assigned"] is True
        logs.append(f"\n=== R2-04 COEXISTENCE C (2 simultaneous PG sessions, different layers) ===")
        logs.append(f"Session 1 (stage_hud): assigned={race_c[0]['assigned']} variant={race_c[0]['variant_key']}")
        logs.append(f"Session 2 (coach_prompts): assigned={race_c[1]['assigned']} variant={race_c[1]['variant_key']} (PASS)")

        # 4. R2-02 SQL Disjoint-Window Boundary RPC Verification
        # Negative grant test: authenticated CANNOT execute get_safe_analytics_rollup_window
        denied = False
        try:
            pg_exec(conn, "begin; set local role authenticated; select public.get_safe_analytics_rollup_window('utc_day', current_date, 'experiment.exposed');")
        except RuntimeError as e:
            denied = "permission denied" in str(e).lower()
            pg_exec(conn, "rollback;")
        assert denied, "authenticated was NOT denied get_safe_analytics_rollup_window"

        # Negative shifted-window test: iso_week starting on Tuesday (2026-12-01 is Tuesday) MUST be rejected!
        shifted_rejected = False
        try:
            pg_exec(conn, "begin; set local role service_role; select public.get_safe_analytics_rollup_window('iso_week', date '2026-12-01', 'experiment.exposed');")
        except RuntimeError as e:
            shifted_rejected = "monday" in str(e).lower()
            pg_exec(conn, "rollback;")
        assert shifted_rejected, "shifted non-Monday iso_week was NOT rejected"

        # Negative utc_month starting on day 2 MUST be rejected!
        shifted_month_rejected = False
        try:
            pg_exec(conn, "begin; set local role service_role; select public.get_safe_analytics_rollup_window('utc_month', date '2026-12-02', 'experiment.exposed');")
        except RuntimeError as e:
            shifted_month_rejected = "day 1" in str(e).lower()
            pg_exec(conn, "rollback;")
        assert shifted_month_rejected, "shifted day-2 utc_month was NOT rejected"

        # Positive disjoint iso_week starting Monday 2026-11-30 succeeds as service_role
        pg_exec(conn, "begin; set local role service_role;"); ok_win = pg_exec(conn, "select public.get_safe_analytics_rollup_window('iso_week', date '2026-11-30', 'experiment.exposed')::text;"); pg_exec(conn, "commit;")
        logs.append(f"\n=== R2-02 SQL DISJOINT WINDOW BOUNDARY RPC ===")
        logs.append("authenticated role denied: PASS")
        logs.append("shifted non-Monday iso_week rejected (22023): PASS")
        logs.append("shifted day-2 utc_month rejected (22023): PASS")
        logs.append(f"service_role valid Monday iso_week: {ok_win[0][0]}")

        # 4b. R4-01 & R4-03: Trusted Canonical Scope, Cross-Scope Bypass, Reverse-Order, Fresh-Session, Concurrent & Missing-Config Tests
        logs.append("\n=== R4-01 & R4-03 POSTGRESQL TRUSTED DISCLOSURE BOUNDARY ADVERSARIAL SUITE ===")

        # Seed fixture with cohorts above (ukulele=12) and below (piano=3) k=10 across completed dates in Sep/Oct/Nov 2026
        seed_sql = []
        for i in range(1, 16):
            uid = f"99990000-0000-4000-8000-{i:012d}"
            inst = "ukulele" if i <= 12 else "piano"
            seed_sql.append(f"insert into auth.users (id, email) values ('{uid}', 'adv_{i}@example.com') on conflict do nothing;")
            seed_sql.append(f"insert into public.profiles (id) values ('{uid}') on conflict do nothing;")
            seed_sql.append(f"insert into public.account_analytics_preferences (user_id, analytics_consent, experiment_consent, age_band_flag) values ('{uid}', true, true, 'adult') on conflict (user_id) do update set analytics_consent=true, experiment_consent=true, age_band_flag='adult';")
            for dt in ("2026-09-08", "2026-09-15", "2026-09-22", "2026-10-06", "2026-11-03", "2026-11-10", "2026-11-11", "2026-11-24"):
                seed_sql.append(
                    f"insert into public.analytics_events (user_id, client_event_id, session_id, event_name, instrument_id, app_surface, client_occurred_at, metadata) "
                    f"values ('{uid}', 'adv_ev_{i}_{dt}', 'adv_sess_{i}', 'practice.drill_completed', '{inst}', 'stage', '{dt}T12:00:00Z', '{{}}'::jsonb);"
                )
        pg_exec(conn, "\n".join(seed_sql), "seed R4 adversarial fixture")

        def call_rollup(policy, bucket_start, metric, shape="metric_by_instrument_segment", consumer="consumer_a", role="service_role", c_conn=None):
            c = c_conn or conn
            try:
                pg_exec(c, "begin;", "adv begin")
                pg_exec(c, f"set local role {role};", "adv role")
                rows = pg_exec(
                    c,
                    f"select public.get_safe_analytics_rollup_window('{policy}', date '{bucket_start}', '{metric}', '{shape}', '{consumer}')::text;",
                    "adv rpc",
                )
                pg_exec(c, "commit;", "adv commit")
                return True, json.loads(rows[0][0])
            except RuntimeError as e:
                try:
                    pg_exec(c, "rollback;", "adv rollback")
                except Exception:
                    pass
                return False, str(e)

        # AT-01: Forged caller-supplied scope (old 6-arg signature) MUST NOT EXIST / FAIL CLOSED
        forged_scope_rejected = False
        try:
            pg_exec(conn, "begin; set local role service_role; select public.get_safe_analytics_rollup_window('utc_day', date '2026-11-10', 'practice.drill_completed', 'metric_by_instrument_segment', 'attacker_scope_b', 'attacker');")
        except RuntimeError as e:
            forged_scope_rejected = "does not exist" in str(e).lower()
            pg_exec(conn, "rollback;")
        assert forged_scope_rejected, "AT-01 failed: forged 6-arg scope signature was not rejected!"
        logs.append("AT-01 (Forged caller-supplied SQL scope rejected — signature removed): PASS")

        # AT-03: Daily (2026-11-10) -> Weekly (2026-11-09) -> Monthly (2026-11-01) under different consumer_ids -> ALL share canonical scope & BLOCK
        ok_d1, res_d1 = call_rollup("utc_day", "2026-11-10", "practice.drill_completed", consumer="consumer_daily")
        assert ok_d1 and res_d1["ok"] is True and res_d1["authoritative"] is True and res_d1["governance_scope"] == "canonical_qcoach_reporting"
        assert res_d1["parent_suppressed"] is True and res_d1["parent_unique_accounts"] is None, f"Expected k=10 complementary suppression: {res_d1}"
        ok_wk, err_wk = call_rollup("iso_week", "2026-11-09", "practice.drill_completed", consumer="consumer_weekly_attempt")
        ok_mo, err_mo = call_rollup("utc_month", "2026-11-01", "practice.drill_completed", consumer="consumer_monthly_attempt")
        assert ok_wk is False and "DISCLOSURE_GRANULARITY_CONFLICT" in err_wk
        assert ok_mo is False and "DISCLOSURE_GRANULARITY_CONFLICT" in err_mo
        logs.append("AT-03 (Daily 2026-11-10 -> Weekly 2026-11-09 & Monthly 2026-11-01 across distinct consumers): BOTH BLOCKED (DISCLOSURE_GRANULARITY_CONFLICT)")

        # AT-04: Reverse ordering — Monthly (2026-10-01) -> Daily (2026-10-06) -> Weekly (2026-10-05) -> BOTH BLOCKED
        ok_rev_mo, res_rev_mo = call_rollup("utc_month", "2026-10-01", "practice.drill_completed", consumer="consumer_oct_mo")
        assert ok_rev_mo and res_rev_mo["governance_scope"] == "canonical_qcoach_reporting"
        ok_rev_day, err_rev_day = call_rollup("utc_day", "2026-10-06", "practice.drill_completed", consumer="consumer_oct_day")
        ok_rev_wk, err_rev_wk = call_rollup("iso_week", "2026-10-05", "practice.drill_completed", consumer="consumer_oct_wk")
        assert ok_rev_day is False and "DISCLOSURE_GRANULARITY_CONFLICT" in err_rev_day
        assert ok_rev_wk is False and "DISCLOSURE_GRANULARITY_CONFLICT" in err_rev_wk
        logs.append("AT-04 (Reverse order Monthly 2026-10-01 -> Daily 2026-10-06 & Weekly 2026-10-05): BOTH BLOCKED")

        # AT-05: Fresh PostgreSQL session (new libpq connection + different consumer) sees persistent ledger & BLOCKS
        conn_fresh = pg_connect(dsn)
        try:
            ok_fresh_wk, err_fresh_wk = call_rollup("iso_week", "2026-11-09", "practice.drill_completed", consumer="fresh_session_consumer", c_conn=conn_fresh)
            ok_fresh_shape, err_fresh_shape = call_rollup("utc_month", "2026-10-01", "practice.drill_completed", shape="instrument_overview", consumer="fresh_session_consumer", c_conn=conn_fresh)
            assert ok_fresh_wk is False and "DISCLOSURE_GRANULARITY_CONFLICT" in err_fresh_wk
            assert ok_fresh_shape is False and "DISCLOSURE_ALTERNATE_SHAPE_OR_METRIC_BLOCKED" in err_fresh_shape
            logs.append("AT-05 (Fresh PG session sees persistent canonical ledger — blocks overlap & alternate shape): PASS")
        finally:
            libpq.PQfinish(conn_fresh)

        # AT-06a: Concurrent 2-session race across granularities (utc_day 2026-11-03 vs iso_week 2026-11-02)
        def run_disclosure_race(req1, req2):
            b = threading.Barrier(2)
            out = [None, None]
            def w(idx, pol, dt_str, shp, cons):
                c = pg_connect(dsn)
                try:
                    pg_exec(c, "begin;", f"rw{idx} begin")
                    pg_exec(c, "set local role service_role;", f"rw{idx} role")
                    b.wait(timeout=5)
                    rows = pg_exec(
                        c,
                        f"select public.get_safe_analytics_rollup_window('{pol}', date '{dt_str}', 'practice.drill_completed', '{shp}', '{cons}')::text;",
                        f"rw{idx} rpc",
                    )
                    pg_exec(c, "commit;", f"rw{idx} commit")
                    out[idx] = ("ALLOW", json.loads(rows[0][0]))
                except Exception as exc:
                    try: pg_exec(c, "rollback;", f"rw{idx} rb")
                    except Exception: pass
                    out[idx] = ("BLOCK", str(exc).splitlines()[0])
                finally:
                    libpq.PQfinish(c)
            t1 = threading.Thread(target=w, args=(0, *req1))
            t2 = threading.Thread(target=w, args=(1, *req2))
            t1.start(); t2.start()
            t1.join(timeout=10); t2.join(timeout=10)
            return out

        race_gran = run_disclosure_race(
            ("utc_day", "2026-11-03", "metric_by_instrument_segment", "race_c1"),
            ("iso_week", "2026-11-02", "metric_by_instrument_segment", "race_c2"),
        )
        assert sorted([race_gran[0][0], race_gran[1][0]]) == ["ALLOW", "BLOCK"], f"AT-06a failed: {race_gran}"
        blk_gran = [m for st, m in race_gran if st == "BLOCK"][0]
        assert "DISCLOSURE_GRANULARITY_CONFLICT" in blk_gran
        cnt_nov3 = int(pg_exec(conn, "select count(*) from public.analytics_disclosure_ledger where bucket_start <= date '2026-11-03' and bucket_end >= date '2026-11-03';")[0][0])
        assert cnt_nov3 == 1
        logs.append(f"AT-06a (2-session concurrent granularity race 11-03 vs week 11-02): PASS (1 ALLOW, 1 BLOCK, ledger_rows={cnt_nov3})")

        # AT-06b: Concurrent 2-session race across alternate report shapes (iso_week 2026-09-21)
        race_shape = run_disclosure_race(
            ("iso_week", "2026-09-21", "metric_by_instrument_segment", "race_s1"),
            ("iso_week", "2026-09-21", "instrument_overview", "race_s2"),
        )
        assert sorted([race_shape[0][0], race_shape[1][0]]) == ["ALLOW", "BLOCK"], f"AT-06b failed: {race_shape}"
        blk_shape = [m for st, m in race_shape if st == "BLOCK"][0]
        assert "DISCLOSURE_ALTERNATE_SHAPE_OR_METRIC_BLOCKED" in blk_shape
        cnt_sep21 = int(pg_exec(conn, "select count(*) from public.analytics_disclosure_ledger where bucket_start = date '2026-09-21';")[0][0])
        assert cnt_sep21 == 1
        logs.append(f"AT-06b (2-session concurrent alternate-shape race week 09-21): PASS (1 ALLOW, 1 BLOCK, ledger_rows={cnt_sep21})")

        # AT-02: Verify 100% of ledger rows use the single canonical scope 'canonical_qcoach_reporting'
        distinct_scopes = pg_exec(conn, "select distinct governance_scope from public.analytics_disclosure_ledger;")
        assert distinct_scopes == [["canonical_qcoach_reporting"]], f"AT-02 failed: unexpected scopes {distinct_scopes}"
        logs.append(f"AT-02 (All disclosure ledger rows use single canonical scope): PASS ({distinct_scopes[0][0]})")

        # AT-11: Missing / inactive trusted scope configuration fails closed (tested inside rolled-back tx)
        missing_cfg_rejected = False
        try:
            pg_exec(conn, "begin;")
            pg_exec(conn, "update public.analytics_reporting_domains set is_active = false where domain_key = 'qcoach_analytics_v1';")
            pg_exec(conn, "set local role service_role;")
            pg_exec(conn, "select public.get_safe_analytics_rollup_window('iso_week', date '2026-09-07', 'practice.drill_completed');")
        except RuntimeError as e:
            missing_cfg_rejected = "TRUSTED_SCOPE_CONFIG_MISSING" in str(e)
            pg_exec(conn, "rollback;")
        assert missing_cfg_rejected, "AT-11 failed: missing/inactive scope config did NOT fail closed!"
        logs.append("AT-11 (Missing/inactive trusted reporting domain config fails closed): PASS (TRUSTED_SCOPE_CONFIG_MISSING)")

        # AT-12: Direct access to all privileged tables/RPCs denied to anon & authenticated
        for rname in ("anon", "authenticated"):
            for stmt in (
                "select public.get_safe_analytics_rollup_window('iso_week', date '2026-09-07', 'practice.drill_completed');",
                "select public.refresh_analytics_daily_rollups(date '2026-09-07', date '2026-09-07');",
                "select count(*) from public.analytics_reporting_domains;",
                "select count(*) from public.analytics_disclosure_ledger;",
                "select count(*) from public.analytics_daily_rollups;",
            ):
                denied_direct = False
                try:
                    pg_exec(conn, f"begin; set local role {rname}; {stmt}")
                except RuntimeError as e:
                    denied_direct = "permission denied" in str(e).lower()
                    pg_exec(conn, "rollback;")
                assert denied_direct, f"AT-12 failed: Direct access NOT denied for {rname}: {stmt}"
        logs.append("AT-12 (Direct access to gateway RPC, refresh RPC, reporting_domains, disclosure_ledger, daily_rollups by anon/authenticated): ALL DENIED")

        # Safe disjoint path + idempotent repeat still work cleanly
        ok_s1, res_s1 = call_rollup("iso_week", "2026-09-07", "practice.drill_completed", consumer="safe_consumer")
        ok_s2, res_s2 = call_rollup("iso_week", "2026-09-14", "practice.drill_completed", consumer="safe_consumer")
        ok_s1_rep, res_s1_rep = call_rollup("iso_week", "2026-09-07", "practice.drill_completed", consumer="safe_consumer_2")
        assert ok_s1 and ok_s2 and ok_s1_rep and res_s1_rep["idempotent_repeat"] is True
        logs.append(f"SAFE_DISJOINT_AND_IDEMPOTENT_PATH: PASS (09-07 + 09-14 disjoint, repeat idempotent_repeat={res_s1_rep['idempotent_repeat']})")

        # 5. Operational rollback test
        pg_exec(conn, (REPO_ROOT / "supabase/migrations/20261207120000_m6_4_operational_rollback.sql").read_text(encoding="utf-8"), "rollback")
        logs.append("\nOPERATIONAL_ROLLBACK_TEST: PASS")

        libpq.PQfinish(conn)
        print("\n".join(logs))
    finally:
        subprocess.run([str(PG_BIN / "pg_ctl"), "-D", str(pgdata), "-m", "immediate", "stop"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    main()
