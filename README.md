# KavachKYC

**A privacy-first, three-portal KYC and AML platform for India's banking consortium.**

KavachKYC lets banks share *risk* without sharing *data*. Customer identifiers are tokenised before they
ever leave an institution, raw KYC stays sealed inside per-bank vaults, and a rule-plus-ML engine runs on
tokenised metadata to catch cross-bank laundering patterns that no single bank could see on its own.

| | |
|---|---|
| **Team name** | Team Kavach |
| **Members** | Kartik — VIT, register number 26BCE11374 — architecture, backend, frontend, AML rules, deployment (solo entry) |
| **Stack** | FastAPI + SQLite · React 18 + Vite + Tailwind 4 · Docker Compose |
| **Demo password** | `demo1234` for every seeded account |
| **Slides** | [ppt/ppt.md](ppt/ppt.md) · **Video** [demo/demo.md](demo/demo.md) |

---

## 1. The problem

Banks operate in silos.

1. A customer splitting ₹4.8 lakh into ten ₹48,000 transfers across three banks never trips a single
   bank's ₹50,000 reporting threshold. Each bank sees a fraction of the pattern.
2. A customer with accounts at four banks must repeat Re-KYC four times, in four different apps, with no
   visibility into which bank is holding up the process.
3. Any central platform that solves this by pooling raw KYC becomes a national PII honeypot — the exact
   outcome the DPDP Act 2023 is designed to prevent.
4. FIU-IND can see filings, but not the consortium-level risk concentration behind them.

KavachKYC resolves the tension: **correlation on tokens, custody at the bank, oversight without PII.**

---

## 2. Main features

**Customer portal**

- Masked KYC status across every linked bank, with validity dates and Re-KYC actions.
- Granular DPDP consent toggles (KYC verification, cross-bank risk scoring, regulatory reporting,
  marketing, retention) with a privacy ledger showing exactly what the platform holds.
- A CKYC record that can be submitted once and verified once for all banks (CERSAI-style numbering).
- Own activity footprint and a tamper-evident audit trail of who saw what.

**Bank / Principal Officer portal**

- Live AML alert queue from eight detection typologies, ranked by blended risk score.
- Dynamic risk thresholds per bank, versioned on every change.
- Remittance metadata screening (corridor, purpose, counterparty) for cross-border flows.
- Negative UPI Registry screening with Hold / Block enforcement actions.
- FIU-IND Section 12A RFI packages generated as downloadable response bundles.

**FIU-IND / Government oversight portal**

- Consortium compliance scores per bank: KYC freshness, alert SLA, RFI responsiveness, registry
  participation, threshold hygiene.
- Open RFI ageing, flagged VPA counts, critical alert counts — all on tokenised subjects.
- Zero PII: every admin query runs against a projection that never joins the vault tables.

**Platform**

- Two-gate privileged sign-in: network allow list, then a face check no portal can skip.
- Customer self-registration with mandatory face enrolment — no session exists before a face is enrolled.
- Hash-chained audit log with live chain verification, plus a live transaction stream over SSE.

---

## 3. Technologies

| Layer | Choice |
|---|---|
| Backend | Python 3.13, FastAPI, Starlette, Uvicorn, SQLite (WAL), Pydantic |
| Frontend | React 18, TypeScript, Vite 5, Tailwind CSS 4, React Router, hand-rolled SVG charts |
| Crypto | HMAC-SHA256 tokenisation, per-bank AES-CTR-style vault keystreams, PBKDF2 password hashing |
| Face step | 64-bit dHash computed on-device from `<canvas>` frames, Hamming matching server-side |
| AI | Local isolation-forest scorer plus grounded narrative templates (optionally phrased by an LLM) |
| Packaging | Docker Compose: nginx front service + Python API service |
| Tests | pytest + Starlette TestClient (backend), Vitest (frontend) |

---

## 4. Architecture

```mermaid
flowchart TB
    subgraph Browser["Browser · single origin"]
        UI["React SPA<br/>customer · bank · FIU-IND portals"]
    end

    subgraph Front["front service · nginx :8080"]
        Static["Static bundle + SPA fallback"]
        Proxy["/api reverse proxy<br/>X-Forwarded-For preserved"]
    end

    subgraph Back["backend service · FastAPI :8000"]
        Perimeter["Perimeter<br/>allow list · access requests"]
        Auth["Auth<br/>password → face challenge → session"]
        Risk["Detection engine<br/>8 rules on tokens"]
        AI["AI scorer + narratives"]
        Audit["Hash-chained audit log"]
    end

    subgraph Store["SQLite volume"]
        Tokens["Tokens · amounts · channels<br/>masked labels only"]
        Vault["Per-bank encrypted vaults<br/>payload_enc"]
    end

    UI -->|HTTPS| Static
    UI -->|/api| Proxy
    Proxy --> Perimeter --> Auth
    Auth --> Risk --> AI
    Risk --> Tokens
    Auth --> Vault
    Auth --> Audit
```

**The parts, and why each exists**

| Part | What it does |
|---|---|
| **front service** (`src/frontend`, `docker/frontend.Dockerfile`) | Serves the built SPA and proxies `/api` to the backend, so the browser talks to one origin and the client IP survives as `X-Forwarded-For`. |
| **backend service** (`src/backend`, `docker/backend.Dockerfile`) | FastAPI app: perimeter, auth, AML rules, AI scoring, audit chain, SSE live stream. Seeds a deterministic demo dataset on first boot. |
| **Perimeter** (`src/backend/app/access.py`) | Allow list keyed by CIDR and portal, plus a request queue an unlisted officer can use to ask FIU-IND for entry. |
| **Auth** (`src/backend/app/routers/auth.py`, `face.py`) | A password never mints a session: every portal steps up to a face challenge, then a short-lived session carrying a face-freshness claim. |
| **Tokenisation** (`src/backend/app/crypto.py`) | `HMAC-SHA256(value, platform_key)` → namespaced `tok_…`, plus masked labels such as `XXXXXX821L`. |
| **Vaults** (`src/backend/app/crypto.py`) | Raw KYC is encrypted with a keystream derived from the *bank's* key and stored as an opaque blob, so the platform cannot decrypt it. |
| **Detection engine** (`src/backend/app/risk.py`) | Eight typologies over tokenised metadata, per-bank thresholds, incremental rebuild. |
| **AI layer** (`src/backend/app/ai.py`) | Isolation-forest percentile blended with the rule score, plus grounded narratives for analysts. |
| **Audit** (`src/backend/app/audit.py`) | Every privileged action appends a hash-chained entry; `/api/health` reports chain validity. |

---

## 5. Screenshots

| Sign-in with the face gate | Customer portal |
|---|---|
| ![Login](screenshots/login-face-gate.png) | ![Customer](screenshots/customer-portal.png) |

| Bank / Principal Officer console | FIU-IND oversight |
|---|---|
| ![Bank](screenshots/bank-command-centre.png) | ![FIU](screenshots/fiu-oversight.png) |

---

## 6. How to run it

```bash
docker compose -f docker/docker-compose.yml up --build
```

Then open **http://localhost:3000**.

The command builds both images, starts the API, waits for its health check, then serves the UI. The first
boot seeds the demo database into the `kavach-data` volume, so the platform is usable immediately. Sign in
with any seeded account below, click **Use demo template** at the face step, and you are in.

| Portal | Address | Notes |
|---|---|---|
| Customer | `priya.sharma@example.com` | three banks linked, clean profile |
| Customer | `rahul.verma@example.com` | structuring pattern, already holds a CKYC number |
| Bank (HDFC) | `officer@hdfcbank.in` | Principal Officer console |
| Bank (ICICI) | `officer@icicibank.in` | shows an overdue RFI |
| FIU-IND | `admin@fiu.gov.in` | consortium oversight, no PII |

You can also register a brand new customer from the login screen: registration returns a face challenge
and no session, and the first dashboard only appears once the face is enrolled.

### Settings

Copy `.env.example` to `.env` to change any of these; the defaults are the demo values.

| Variable | Default | Purpose |
|---|---|---|
| `KAVACH_PLATFORM_KEY` | demo master key | HMAC tokenisation and session signing. Rotate outside the demo. |
| `KAVACH_BANK_KEY_SEED` | `bank-vault-seed-v1` | Per-bank vault key derivation. |
| `KAVACH_DB` | `/data/kavach.db` in Docker | SQLite location. |
| `KAVACH_ALLOW_LOOPBACK` | `1` | Treat loopback as allow-listed. |
| `KAVACH_IP_BOOTSTRAP` | `1` | First non-loopback sign-in becomes perimeter owner, keeping the demo reachable behind a proxy. |
| `KAVACH_FACE_MAX_DISTANCE` | `12` | dHash Hamming ceiling for a face match. |
| `KAVACH_FACE_MIN_MOTION` | `1.5` | Minimum liveness motion; a still photo scores near zero. |
| `KAVACH_FACE_TTL` | `7200` | Seconds a face check stays fresh. |
| `KAVACH_LLM_API_KEY` | unset | Optional external LLM for narrative phrasing. |

---

## 7. Repository layout

```
.
├── src/
│   ├── backend/            FastAPI app, rules, crypto, seed       (app/)
│   └── frontend/           React + Vite SPA                       (src/)
├── test/
│   ├── backend/            pytest suite: auth, perimeter, privacy, rules, health
│   └── frontend/           Vitest suite: formatters, face hashing
├── docker/
│   ├── docker-compose.yml  the one-command start
│   ├── backend.Dockerfile
│   ├── frontend.Dockerfile
│   └── dev-server.sh       single-process launcher for machines without Docker
├── screenshots/            images used in this README
├── ppt/ppt.md              slide deck link
├── demo/demo.md            demo video link
├── .env.example
└── README.md
```

---

## 8. Tests

```bash
pytest test/backend
cd src/frontend && npm test
```

The backend suite seeds a throwaway database, so it never touches demo data.

| File | What it proves |
|---|---|
| `test/backend/test_health.py` | Audit chain verifies, seeded dataset is intact, security headers are sent. |
| `test/backend/test_registration.py` | Registration returns a face challenge and no session, stores masks only, seeds consent defaults, rejects malformed/duplicate/staff emails, throttles abuse. |
| `test/backend/test_face_gate.py` | A password alone never mints a token for any portal; a wrong face or forged challenge is refused. |
| `test/backend/test_perimeter.py` | Unlisted addresses are refused by privileged portals, allow-listed addresses still face the face step, customers are unaffected, an unlisted officer can request access. |
| `test/backend/test_privacy.py` | No portal response contains a raw PAN, mobile or email; vault blobs are unreadable at rest. |
| `test/backend/test_risk_engine.py` | Planted typologies fire, clean customers stay below threshold, rule codes are the documented set. |
| `test/backend/test_login_throttle.py` | Per-address throttling answers 429 once the window is spent. |

---

## 9. How the blind model holds up

| Mechanism | Implementation |
|---|---|
| **Tokenisation** | Every PAN, VPA, account number and mobile becomes `HMAC-SHA256(value, platform_key)` truncated to a namespaced token. Only tokens and masked labels are stored (`src/backend/app/crypto.py`). |
| **Bank-held vaults** | Raw KYC payloads are encrypted with a key derived from the bank's secret and stored as an opaque blob, so a platform dump reveals nothing (`crypto.encrypt_vault`). |
| **Blind pipelines** | The detection engine and AI layer read tokenised columns only; the admin portal is served by a projection that never joins the vault tables (`risk.py`, `ai.py`, `routers/admin.py`). |
| **Consent gating** | Cross-bank correlation is suppressed per customer unless `cross_bank_risk_scoring` consent is granted, and the bank portal counts those suppressions. |

Consequence: a full dump of the platform database reveals tokens, amounts, channels and timestamps — no
names, no PANs, no addresses, no account numbers.

---

## 10. Detection engine

`src/backend/app/risk.py` evaluates eight typologies on tokenised metadata:

| Rule | Catches |
|---|---|
| `R-STRUCT` | transfers parked just below the reporting threshold |
| `R-FANIN` | many counterparties funding one subject (mule fan-in) |
| `R-VELOCITY` | abnormal transaction frequency in a short window |
| `R-LAYER` | funds hopping across banks in transit |
| `R-ROUND` | repeated round-value transfers |
| `R-REMIT` | cross-border remittance anomalies |
| `R-NUR` | counterparty matches on the Negative UPI Registry |
| `R-KYCDRIFT` | KYC staleness combined with rising risk |

Each bank carries its own thresholds (`thresholds`, `threshold_version`), so a change re-runs the rebuild
for that bank only. Scores are blended with the AI percentile before ranking.

---

## 11. Security and privacy controls

| Control | Where |
|---|---|
| Two-gate privileged sign-in (allow list, then face) | `src/backend/app/access.py`, `routers/auth.py` |
| Face enrolment required before a new customer gets a session | `routers/auth.py` |
| Liveness check rejects still photos | `src/frontend/src/lib/face.ts`, `app/face.py` |
| Session with face-freshness claim, re-checked per request | `app/deps.py` |
| Sliding-window login throttle and per-identity lockout | `app/security.py` |
| CSP, frame denial, nosniff, referrer policy | `app/security.py`, `docker/frontend.Dockerfile` |
| Hash-chained audit log with live verification | `app/audit.py` |
| Allow list changes audited and versioned | `routers/admin.py` |

---

## 12. Compliance mapping

| Obligation | How KavachKYC answers it |
|---|---|
| DPDP Act 2023 — purpose limitation, consent | Per-purpose consent records with timestamps, revocable, enforced server-side |
| DPDP Act 2023 — data minimisation | Tokens and masks only; raw KYC never leaves the bank vault |
| PMLA — suspicious transaction reporting | Eight typologies, an alert queue, enforcement actions |
| FIU-IND Section 12A — RFI response | RFI packages assembled per alert with tokenised evidence |
| CKYC / CERSAI — do KYC once | Central record with one CERSAI-style number reused across banks |
| RBI KYC Master Direction — periodic Re-KYC | Validity tracking with a "needs action" state per bank |

---

## 13. API surface (abridged)

| Endpoint | Purpose |
|---|---|
| `POST /api/auth/register` | Create a customer, return a face challenge (no session) |
| `POST /api/auth/login` | Password step, returns a face challenge |
| `POST /api/auth/face/enroll`, `/api/auth/face/verify` | Complete the face step, mint the session |
| `GET /api/customer/overview` | Masked KYC status, consents, footprint |
| `GET /api/bank/dashboard`, `/api/bank/alerts` | Officer console data |
| `POST /api/bank/registry/action` | Hold or block a VPA |
| `GET /api/admin/overview`, `/api/admin/rfis` | Tokenised oversight projections |
| `POST /api/access/requests` | Ask FIU-IND to allow-list your address |
| `GET /api/live/stream` | SSE live transaction and alert feed |
| `GET /api/health` | Service, audit chain and stream health |

---

## 14. Known limitations

- SQLite and in-process scheduling are deliberate: this is a demo, not a production core-banking system.
- The face step uses a 64-bit dHash, not a certified liveness or face-matching SDK.
- The allow list trusts `X-Forwarded-For` so the demo works behind a proxy; production would pin the
  header at the edge and verify the proxy chain.
- AI narratives are template-grounded; an external LLM only rephrases them.
- Amounts in the seeded dataset are synthetic.
