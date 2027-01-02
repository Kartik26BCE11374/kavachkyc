# AGENTS.md — working notes for this repository

KavachKYC: privacy-first KYC/AML platform with three isolated portals (customer, bank officer, FIU-IND
admin). FastAPI + SQLite backend, React 18 + Vite + Tailwind 4 frontend, served from one origin.

## Commands

```bash
# one-shot deploy: bootstraps .venv, seeds if the DB is missing, builds if dist/ is missing, then serves
setsid nohup docker/dev-server.sh > /tmp/kavach.log 2>&1 < /dev/null &   # survives the shell; `setsid` matters
curl -s localhost:12000/api/health | python3 -m json.tool

# backend (serves API + prebuilt UI on one origin — this is the deployed setup)
cd src/backend
python3 -m app.seed                                   # rebuild kavach.db from scratch
python3 -m uvicorn app.main:app --host 0.0.0.0 --port 12000

# frontend
cd src/frontend
npm install
npm run dev            # vite :12000, proxies /api → 127.0.0.1:12001
npx tsc --noEmit       # type check (build does NOT run tsc)
npm run build          # emits dist/, which the backend then serves

# tests (both suites must stay green; they use a throwaway database)
cd /workspace/project && .venv/bin/python -m pytest test/backend -q      # 91 tests
cd /workspace/project/src/frontend && npx vitest run --config vitest.config.ts   # or: npm test (14 tests)

# judged start path: the docker stack (backend :8000, nginx front :3000)
sudo docker compose -f docker/docker-compose.yml up --build    # daemon needs sudo in this sandbox
sudo docker compose -f docker/docker-compose.yml down          # keeps the kavach-data volume
# the docker socket is root-owned here: `sudo chmod 666 /var/run/docker.sock` once per session

# quick API checks
curl -s localhost:12000/api/health | python3 -m json.tool
curl -s -X POST localhost:12000/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"officer@hdfcbank.in","password":"demo1234","portal":"bank"}'
```

## Repo rules (organisers' `rules.md.pdf`) — all six must pass before freeze

1. Public repo, everything on the default branch `main`.
2. Code under `src/<service>/` (`backend`, `frontend`), tests under `test/<same service>/` named
   `test_*.py` / `*.test.ts`; no test files inside `src/`; no code files outside `src/`, `test/`,
   `docker/` (`docker/` holds the compose file, Dockerfiles and may hold `.sh`/`.sql`).
3. `README.md` at the root: team name + members, problem, solution, features, tech, mermaid diagram,
   screenshots, one start command, address, settings, role split.
4. `ppt/ppt.md` and `demo/demo.md`, each containing exactly one link.
5. `docker/docker-compose.yml` with at least two Dockerfiles in `docker/`, README quoting exactly one
   start command (a fenced `docker compose -f docker/docker-compose.yml up --build`); test commands
   stay in prose so the README never shows a second way to start the platform.
6. `/tmp/kavach_rules_check.py` (kept outside the repo on purpose) validates all of the above:
   `GITHUB_TOKEN=… .venv/bin/python /tmp/kavach_rules_check.py --local` (or without `--local` to read
   the pushed tree from GitHub).

**Blocked:** `git push` is refused (`403 Resource not accessible by integration`) — the sandbox's GitHub
token is read-only for `Kartik26BCE11374/kavachkyc`. Local `main` is already the merge of the older
prototype history, so a fast-forward push works as soon as a write-capable token is available:
`git push origin refs/remotes/origin/main:refs/heads/legacy-client-only && git push origin main`.

## Security invariants (do not regress)

`test/backend/test_security_checklist.py` has one test per checklist item; the README
(section 11.2) carries the same table with the reasoning. The invariants that are easy to
break by accident:

- **Guards are dependencies, not inline checks.** `bank_only`/`admin_only`/`officer_or_admin`
  each enforce role → the /24 the session was opened from (`session_ip`, set at sign-in). A new
  privileged route must use them; `current_user` alone is for the customer app.
- **Tenant scope on every query.** SQLite has no RLS. Bank-facing reads filter on
  `bank_id`; the shared Negative UPI Registry filters writes on `reported_by`. The AI copilot
  takes `bank_id` and scopes subject lookups, scores and aggregates to it (`None` = oversight).
- **Bodies are allow-listed.** `model_config = ConfigDict(extra="forbid")` on anything that
  merges a dict; numeric fields need finite/positive bounds because browsers can send NaN or
  Infinity (`1e999`) and Starlette's default 422 handler would turn that into a 500.
- **Demo affordances are switches.** `KAVACH_DEMO_MODE=0` disables `/api/auth/demo-accounts`,
  randomises the seeded passwords, and makes a missing `KAVACH_PLATFORM_KEY` fatal at import.
- **The perimeter is two layers, both in `app/access.py`.** `ip_allowlist` gates the bank and
  FIU-IND portals (`allowed`/`require_ip`); `access_requests` is the queue an unlisted address
  fills and FIU-IND drains from `/app/admin/access`. Separately every privileged session is pinned
  to the /24 it was opened from (`session_ip` claim), which is why the demo proxy's shifting egress
  (10.1.1.58 → 10.1.1.186 observed) needs a /24 rather than an exact address. Loopback is open for
  health checks and operations, and the first non-loopback caller auto-enrols its block as owner
  until the first entry exists — the RFC1918 site network for a private caller (observed egress
  10.1.0.240 and 10.2.22.152, so a /16 is not enough), a /24 otherwise. It never fires twice, so
  revoking every entry really closes the perimeter. The client address comes from the last proxy
  hop, so a spoofed `X-Forwarded-For` cannot walk through the list. `KAVACH_IP_ALLOWLIST=0`
  turns the perimeter off entirely, `KAVACH_ALLOW_LOOPBACK=0` closes loopback, `KAVACH_IP_BOOTSTRAP=0`
  disables the auto-enrolment (the test suite sets it).
- **The anomaly model caches on a clock, not on row count.** The live-ingestion simulator writes
  transactions continuously, so a count-keyed cache retrained the forest on almost every request.
  `MODEL_REFRESH_SECONDS = 30` plus a customer-count check keeps `/api/ai/scores` at ~0.1 s.
- **No CORS grant by default.** The app is single-origin; `KAVACH_ALLOWED_ORIGINS` is opt-in
  and `allow_credentials` stays off.

## Architecture map

| Concern | File |
|---|---|
| App wiring, SPA mount, startup threads | `src/backend/app/main.py` |
| Schema + connection helpers | `src/backend/app/db.py` |
| Tokenisation, vault encryption, password hashing | `src/backend/app/crypto.py` |
| Hash-chained audit log | `src/backend/app/audit.py` |
| Eight AML rules, scoring, incremental rebuild | `src/backend/app/risk.py` |
| Isolation-forest scorer, narratives, grounded assistant | `src/backend/app/ai.py` |
| Pub/sub bus + transaction simulator | `src/backend/app/live.py` |
| Security middleware, headers, traffic monitor | `src/backend/app/security.py` |
| Client-IP parsing, allow list, access requests, session binding | `src/backend/app/access.py` |
| Sample activity seeded on registration | `src/backend/app/sample.py` |
| Demo mule accounts + fan-in/pass-through scoring | `src/backend/app/mules.py` |
| Self-registration, password login, customer face stage | `src/backend/app/routers/auth.py` |
| Face templates: dHash enrolment, Hamming matching | `src/backend/app/face.py` |
| Central CKYC record (submit → CERSAI number → verify) | `src/backend/app/ckyc.py` |
| Deterministic demo dataset | `src/backend/app/seed.py` |
| Session parsing + role and network-binding guards | `src/backend/app/deps.py` |
| HTTP layer | `src/backend/app/routers/{auth,access,ckyc,customer,bank,admin,live,ai,logs}.py` |

Frontend: `src/App.tsx` (routes + role guards), `src/components/Shell.tsx` (nav per portal, session badge),
`src/components/FaceCapture.tsx` (on-device dHash capture), `src/lib/{api,auth,face,hooks,format}.ts(x)`,
pages under `src/pages/{customer,bank,admin}` plus `Logs.tsx`.

## Conventions and gotchas

- **Never expose raw identifiers.** New endpoints must project tokens (`tok_…`) and masked labels
  (`XXXXXX821L`, `ra***@okl`) only. The admin portal must never join `vault_kyc`.
- **Privileged routes inherit two gates.** `bank_only` / `admin_only` come from `deps.require()`, which runs
  role → `require_bound_network` (`session_ip` claim). Never hand-roll a guard for those portals or the
  binding silently disappears.
- **Login is one step for staff, two for registered customers.** `POST /api/auth/login` returns
  `{"stage":"done","token":…}` for the bank and FIU-IND portals and for seeded customers, and
  `{"stage":"face","challenge":…}` for a customer with `face_login` set and a template on file — that
  second case is minted by `/api/auth/face/verify`. Scripted sign-ins must branch on `stage`; the template
  a camera-less demo capture sends is `demoHash(email)` from `src/frontend/src/lib/face.ts`, and
  `face.demo_template()` is the exact Python mirror (JS int32/float64 semantics matter).
- **Customers self-register, then enrol.** `POST /api/auth/register` takes name, email, password, 10-digit
  mobile, PAN and optional city, stores only masks (`pan_masked`, `mobile_masked`, `email_masked`), seeds the
  DPDP consent defaults in `auth.DEFAULT_CONSENTS` (KYC / regulatory reporting / retention on, cross-bank
  scoring and marketing off), and returns a `stage: "face"` challenge. No session exists until that
  enrolment lands, so `customers.password_hash` alone never gets anyone in. Registration is throttled to five
  completed accounts per address per ten minutes (`security.registration_guard` / `note_registration`) and
  rejects emails that already belong to a bank or FIU-IND login.
- **Face templates are hashes, never images.** Keep the client-side reduction (`lib/face.ts`) and the
  16-hex validation in `face.py`; do not start accepting frames server-side.
- **A failed face is a failed credential.** `face_verify` calls `security.note_failure(email)`, so five bad
  frames lock the identity exactly like five bad passwords; `security.login_guard` also runs inside
  `_open_challenge`.
- **Only registered customers see the face step.** `customers.face_login` is set to 1 by `register()` and
  left at 0 by the seed, and `login()` asks for a face only when that flag *and* an enrolled template are
  both present. Bank and FIU-IND officers sign in with the password alone. Do not infer the step from
  "a template exists" — the seeded CKYC customer has one and still signs in with the password.
- **The face endpoints are customer-only.** `_open_challenge` rejects any role but `customer`, so a forged
  staff challenge cannot enroll or verify. The CKYC in-app capture goes through `ckyc.record_face`, not
  through these routes.
- **Session binding keys on the proxy-reported address.** `security.client_ip` reads the first
  `X-Forwarded-For` hop; tests should set that header instead of trying to bind a real interface.
- **Reseeding clears face templates.** The first sign-in after a reseed re-enrols the caller's face, so
  local demos keep working. Seeded templates use `face.demo_template(email)`, so the "Use demo template"
  button in `FaceCapture` matches them.
- **A session is bound to the network it was opened from, not to the workstation.** A rebuilt container or
  a new proxy hop hands the caller a different NAT address; the binding compares /24s, and a token minted
  off-network (e.g. by a script with a different `X-Forwarded-For`) is rejected — mint demo tokens with the
  same header the browser will send.
- **Bank scoping is mandatory.** Officer routes filter by `user["bank_id"]`; do not trust client input.
- **Audit everything mutating.** Use `audit.log(...)`; rows with empty hashes are sealed by `seal_chain()`.
- **Consent gate.** Cross-bank rules must skip subjects without `cross_bank_risk_scoring` consent and
  report them in `stats["suppressed"]`.
- **Threshold versions.** Every alert stores `threshold_version`; any change must create a new version row
  and re-run `rebuild_alerts`.
- **CSP forbids inline scripts.** The frontend must ship as an external bundle; do not add inline `<script>`
  or `style="…"` in `index.html` (inline `style` attributes on elements are fine, `unsafe-inline` styles are
  allowed).
- **Single origin in production.** The API and the built SPA are served by the same uvicorn process on
  port 12000; the SSE stream and the API share that origin.
- **Redeploy = rebuild `dist/`, then restart one process.** A shipped `dist/` is only picked up on the
  next page load, but backend code needs a restart. Kill the exact PID from
  `pgrep -f "uvicorn app.main:app"` and confirm the port is free before starting again: a lingering
  instance keeps answering with the old code while the new one reports healthy, and both pass
  `/api/health`. `docker/dev-server.sh` skips seeding when `kavach.db` exists, so a restart keeps the
  allow list and ingested data.
- **SSE auth flow:** `POST /api/live/ticket` (Bearer) → `GET /api/live/stream?ticket=…`. Tickets are
  single-use and expire in 120 s.
- **Re-seeding wipes the database**, including live-ingested transactions. Stop the server, run
  `python3 -m app.seed`, then restart.
- **Tailwind 4 via `@tailwindcss/vite`**; the design system lives in `src/index.css` as CSS variables
  (`--bg`, `--panel`, `--line`, `--accent`, severity colours) plus component classes (`.panel`, `.btn`,
  `.pill`, `.data`, `.input`, `.select`).
- **Formatting helpers** in `src/lib/format.ts` (`inr`, `inrCompact`, `dt`, `rel`, `severityClass`,
  `statusClass`, `kycClass`, `truncate`) — prefer them over ad-hoc formatting.

## Demo data facts

- 4 banks (HDFC, ICICI, SBIN, UTIB), 12 customers, ~300 seeded transactions, 8 typologies.
- Deterministic seed relative to "now"; re-running shifts timestamps but keeps patterns.
- Threshold updates are `PUT /api/bank/thresholds` (not POST).
- Passwords are all `demo1234`; demo credentials are served at `GET /api/auth/demo-accounts` and shown on
  the login screen.
- Seeded workflow state: part of each bank's queue is already triaged (`under_review`, `sar_filed`) and
  three RFIs are `submitted` so the compliance scorecard is not uniformly zero.
