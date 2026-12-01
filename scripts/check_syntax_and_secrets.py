#!/usr/bin/env python3
"""
QCoach Studio M0/M1 — Syntax & Secret-Handling Verification Script
1. Extracts every inline <script> from index.html and checks syntax via `node --check`.
2. Checks sw.js and every modular JS file under src/ via `node --check`.
3. Scans all client-facing files (index.html, sw.js, manifest.webmanifest, src/**/*.js, packs/*.json)
   for service-role keys, secret API keys, payment secrets, hard-coded admin credentials,
   and privileged email allow-lists.
"""
import os
import re
import subprocess
import sys
import tempfile

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))


def collect_src_js_files():
    src_dir = os.path.join(REPO_ROOT, "src")
    js_files = []
    if os.path.isdir(src_dir):
        for root, _, files in os.walk(src_dir):
            for fn in sorted(files):
                if fn.endswith(".js"):
                    full = os.path.join(root, fn)
                    js_files.append(os.path.relpath(full, REPO_ROOT))
    return sorted(js_files)


def check_js_syntax():
    html_path = os.path.join(REPO_ROOT, "index.html")
    with open(html_path, "r", encoding="utf-8") as f:
        html = f.read()

    scripts = re.findall(r"<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)</script>", html, re.IGNORECASE)
    assert len(scripts) >= 1, "No inline scripts found in index.html"

    for idx, code in enumerate(scripts, 1):
        if not code.strip():
            continue
        with tempfile.NamedTemporaryFile("w", suffix=f"_inline_{idx}.js", delete=False, encoding="utf-8") as tf:
            tf.write(code)
            tmp_path = tf.name
        try:
            res = subprocess.run(["node", "--check", tmp_path], capture_output=True, text=True)
            if res.returncode != 0:
                print(f"[SYNTAX ERROR] index.html inline script #{idx}:\n{res.stderr}", file=sys.stderr)
                sys.exit(1)
        finally:
            os.unlink(tmp_path)

    sw_path = os.path.join(REPO_ROOT, "sw.js")
    res = subprocess.run(["node", "--check", sw_path], capture_output=True, text=True)
    if res.returncode != 0:
        print(f"[SYNTAX ERROR] sw.js:\n{res.stderr}", file=sys.stderr)
        sys.exit(1)

    src_js_files = collect_src_js_files()
    for rel in src_js_files:
        full = os.path.join(REPO_ROOT, rel)
        res = subprocess.run(["node", "--check", full], capture_output=True, text=True)
        if res.returncode != 0:
            print(f"[SYNTAX ERROR] {rel}:\n{res.stderr}", file=sys.stderr)
            sys.exit(1)

    print(
        f"OK: Checked syntax of {len(scripts)} inline script block(s) in index.html + "
        f"sw.js + {len(src_js_files)} src/ module(s) (0 errors)."
    )


def scan_client_secrets():
    client_files = [
        "index.html",
        "sw.js",
        "manifest.webmanifest",
    ]
    client_files.extend(collect_src_js_files())

    packs_dir = os.path.join(REPO_ROOT, "packs")
    for fn in sorted(os.listdir(packs_dir)):
        if fn.endswith(".json"):
            client_files.append(os.path.join("packs", fn))

    forbidden_patterns = [
        ("Supabase service_role secret key", r"sb_secret_[A-Za-z0-9_\-]{6,}"),
        ("SUPABASE_SERVICE_ROLE_KEY reference", r"SUPABASE_SERVICE_ROLE_KEY"),
        ("Stripe live/secret key", r"\bsk_(?:live|test)_[A-Za-z0-9]{16,}"),
        ("Razorpay secret", r"rzp_(?:live|test)_secret"),
        ("AWS secret key", r"AKIA[0-9A-Z]{16}"),
        ("Hard-coded admin bootstrap email list", r"QCOACH_ADMIN_BOOTSTRAP_EMAILS"),
        ("Unsafe auto-admin promotion SQL", r"set\s+role\s*=\s*'admin'\s+where\s+lower"),
    ]

    findings = []
    for rel in client_files:
        full = os.path.join(REPO_ROOT, rel)
        with open(full, "r", encoding="utf-8", errors="ignore") as f:
            content = f.read()
        for label, pat in forbidden_patterns:
            for m in re.finditer(pat, content, re.IGNORECASE):
                findings.append((rel, label, m.group(0)[:60]))

    if findings:
        print("[SECRET SCAN FAILED] Forbidden patterns found in client files:", file=sys.stderr)
        for rel, label, sample in findings:
            print(f"  - {rel}: {label} ({sample})", file=sys.stderr)
        sys.exit(1)

    # Also confirm server-side GitHub Actions pipeline still uses environment secret safely
    wf_path = os.path.join(REPO_ROOT, ".github", "workflows", "sync-approved-songs.yml")
    with open(wf_path, "r", encoding="utf-8") as f:
        wf = f.read()
    assert "secrets.SUPABASE_SERVICE_ROLE_KEY" in wf, "GitHub Actions workflow lost SUPABASE_SERVICE_ROLE_KEY secret binding"

    print(f"OK: Secret scan passed across {len(client_files)} client files (0 secrets/hard-coded admin credentials found).")


if __name__ == "__main__":
    check_js_syntax()
    scan_client_secrets()
