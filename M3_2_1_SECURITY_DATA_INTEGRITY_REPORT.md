# QCoach Studio — M3.2.1 Security & Data-Integrity Report (`v7.3.2-m3.2.1`)

- **On-Device Transient Audio (`A30`):** All pitch, sequence, and progression analysis executes locally in-memory on bounded transient PCM buffers (max 4 retained windows, explicitly cleared on attempt end/cancel). Zero raw audio is persisted to localStorage/IndexedDB or uploaded to any server.
- **No Paid or External Dependencies (`A31`):** Zero npm packages, paid APIs, cloud audio services, or build pipelines introduced.
- **Static Secret & Syntax Scan (`A33`):** `python3 scripts/check_syntax_and_secrets.py` scanned 49 client files with 0 secrets and 0 syntax errors.
- **Account, Instrument, Queue & Session Integrity (`A34`):** All M0/M1/M2/M2.3-R1/R1.1/M3.1/M3.2 isolation, idempotency, conflict detection, chronological mastery, selective offline queue acknowledgement, and 30-min idle session rotation tests pass (`143/143`).
- **Trust Boundary & Governance (`A37`):** All client evidence remains `client_reported` (never promoted to `server_verified`); zero GitHub, Supabase, schema/RLS, or production operations were performed.
