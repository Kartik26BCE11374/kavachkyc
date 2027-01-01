# AGENTS.md — working notes for this repository

KavachKYC: privacy-first KYC/AML platform with three isolated portals (customer, bank officer, FIU-IND
admin). FastAPI + SQLite backend, React 18 + Vite + Tailwind 4 frontend, served from one origin.

## Commands

```bash
# backend (serves API + prebuilt UI on one origin — this is the deployed setup)
cd backend
python3 -m app.seed                                   # rebuild kavach.db from scratch
python3 -m uvicorn app.main:app --host 0.0.0.0 --port 12000

# frontend
cd frontend
npm install
npm run dev            # vite :12000, proxies /api → 127.0.0.1:12001
npx tsc --noEmit       # type check (build does NOT run tsc)
npm run build          # emits dist/, which the backend then serves

# quick API checks
curl -s localhost:12000/api/health | python3 -m json.tool
curl -s -X POST localhost:12000/api/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"officer@hdfcbank.in","password":"demo1234","portal":"bank"}'
```

## Architecture map

| Concern | File |
|---|---|
| App wiring, SPA mount, startup threads | `backend/app/main.py` |
| Schema + connection helpers | `backend/app/db.py` |
| Tokenisation, vault encryption, password hashing | `backend/app/crypto.py` |
| Hash-chained audit log | `backend/app/audit.py` |
| Eight AML rules, scoring, incremental rebuild | `backend/app/risk.py` |
| Isolation-forest scorer, narratives, grounded assistant | `backend/app/ai.py` |
| Pub/sub bus + transaction simulator | `backend/app/live.py` |
| Security middleware, headers, traffic monitor | `backend/app/security.py` |
| Deterministic demo dataset | `backend/app/seed.py` |
| Session parsing + role guards | `backend/app/deps.py` |
| HTTP layer | `backend/app/routers/{auth,customer,bank,admin,live,ai,logs}.py` |

Frontend: `src/App.tsx` (routes + role guards), `src/components/Shell.tsx` (nav per portal),
`src/lib/{api,auth,hooks,format}.ts(x)`, pages under `src/pages/{customer,bank,admin}` plus `Logs.tsx`.

## Conventions and gotchas

- **Never expose raw identifiers.** New endpoints must project tokens (`tok_…`) and masked labels
  (`XXXXXX821L`, `ra***@okl`) only. The admin portal must never join `vault_kyc`.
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
