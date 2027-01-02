# KavachKYC

**A privacy-first, three-portal KYC and AML platform for India's banking consortium.**

KavachKYC lets banks share *risk* without sharing *data*. Customer identifiers are tokenised before they
ever leave an institution, raw KYC stays sealed inside per-bank vaults, and a rule-plus-ML engine runs on
tokenised metadata to catch cross-bank laundering patterns that no single bank could see on its own.

| | |
|---|---|
| **Team name** | Team Kavach |
| **Members** | Kartik Goyal · Subodh Kedia · Bhavya Shrishti (VIT) — roles in [section 15](#15-team) |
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
- Mule-account detection: fan-in, pass-through ratio, velocity and registry links scored per account,
  with the evidence behind each verdict and a one-click hold.
- Per-account thresholds (daily, monthly, single transaction, velocity) with today's usage against them.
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

- Password sign-in for the bank and FIU-IND consoles, with every privileged session pinned to the network
  it was opened from — a stolen token cannot be replayed from elsewhere.
- Customer self-registration with mandatory face enrolment — no session exists before a face is enrolled,
  and each later sign-in for that account pairs the password with a face match.
- A new registration instantly seeds realistic sample activity plus exactly two demo mule accounts, so the
  bank console has something to detect from the first sign-in.
- Hash-chained audit log with live chain verification, plus a live transaction stream over SSE.

---

## 3. Technologies

| Layer | Choice |
|---|---|
| Backend | Python 3.13, FastAPI, Starlette, Uvicorn, SQLite (WAL), Pydantic |
| Frontend | React 18, TypeScript, Vite 5, Tailwind CSS 4, React Router, hand-rolled SVG charts |
| UI layer | Design-token theme, canvas network field, CSS-only ambient depth, reduced-motion aware |
| Crypto | HMAC-SHA256 tokenisation, per-bank AES-CTR-style vault keystreams, PBKDF2 password hashing |
| Face step (customer enrolment) | 64-bit dHash computed on-device from `<canvas>` frames, Hamming matching server-side |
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
        Bind["Session binding<br/>network pin"]
        Auth["Auth<br/>password → session<br/>customers: + face"]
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
    Proxy --> Bind --> Auth
    Auth --> Risk --> AI
    Risk --> Tokens
    Auth --> Vault
    Auth --> Audit
```

**The parts, and why each exists**

| Part | What it does |
|---|---|
| **front service** (`src/frontend`, `docker/frontend.Dockerfile`) | Serves the built SPA and proxies `/api` to the backend, so the browser talks to one origin and the client IP survives as `X-Forwarded-For`. |
| **backend service** (`src/backend`, `docker/backend.Dockerfile`) | FastAPI app: session binding, auth, AML rules, AI scoring, audit chain, SSE live stream. Seeds a deterministic demo dataset on first boot. |
| **Perimeter** (`src/backend/app/access.py`) | The bank and FIU-IND portals answer only allow-listed addresses. An address that is not listed raises an access request that FIU-IND approves from the oversight console, which writes the matching entry. Every privileged session is also pinned to the /24 it was opened from and re-checked per request. The very first non-loopback caller enrols its site network once, so a fresh deployment stays reachable; revoking that entry really does close the perimeter. |
| **Auth** (`src/backend/app/routers/auth.py`, `face.py`) | The consoles take a password and hand back a network-pinned session. A customer who enrolled a face gets a challenge instead, and only a matching face mints the token. |
| **Tokenisation** (`src/backend/app/crypto.py`) | `HMAC-SHA256(value, platform_key)` → namespaced `tok_…`, plus masked labels such as `XXXXXX821L`. |
| **Vaults** (`src/backend/app/crypto.py`) | Raw KYC is encrypted with a keystream derived from the *bank's* key and stored as an opaque blob, so the platform cannot decrypt it. |
| **Detection engine** (`src/backend/app/risk.py`) | Eight typologies over tokenised metadata, per-bank thresholds, incremental rebuild. |
| **AI layer** (`src/backend/app/ai.py`) | Isolation-forest percentile blended with the rule score, plus grounded narratives for analysts. |
| **Audit** (`src/backend/app/audit.py`) | Every privileged action appends a hash-chained entry; `/api/health` reports chain validity. |

---

## 5. Screenshots

| Sign-in and portal choice | Customer portal |
|---|---|
| ![Login](screenshots/login.png) | ![Customer](screenshots/customer-portal.png) |

| Bank / Principal Officer console | Mule account detection |
|---|---|
| ![Bank](screenshots/bank-command-centre.png) | ![Mules](screenshots/mule-detection.png) |

| FIU-IND oversight |
|---|
| ![FIU](screenshots/fiu-oversight.png) |

---

## 5b. The interface layer

The visual layer is a self-contained skin: routes, data hooks, handlers and API contracts are
untouched, so every screen behaves exactly as the backend specifies.

- **Design tokens** live in `src/frontend/src/index.css` as CSS custom properties
  (`--void`, `--glass`, `--line`, `--accent`, severity colours, easing curves, depth shadows).
  A portal-scoped `[data-portal]` block re-tints the accent — emerald for customers, cyan for
  banks, violet for FIU-IND — so the three portals read as one product with three trust levels.
- **Surfaces** are a small set of primitives in `src/frontend/src/components/ui.tsx`:
  `Panel` (glass slab with a light edge and a pointer-tracked bloom), `StatBand` + `BandStat`
  (one hairline-divided readout instead of a grid of identical cards), `Stat`, `Tabs`, `Toggle`,
  `Modal`, `ScoreRing`, `Progress`, toasts.
- **Ambient depth** comes from `Scene.tsx` (aurora blooms, perspective grid, horizon vignette) and
  `components/viz/NetworkField.tsx`, a hand-rolled canvas network with drifting nodes, proximity
  edges and travelling packets. It is lazy-loaded into its own chunk and pauses when the tab is
  hidden, when reduced motion is requested, or when the canvas is off-screen.
- **Motion** is centralised in `src/lib/motion.tsx`: `useSpotlight`, `useTilt`, `useMagnetic`,
  `useScrollLock`, `useCountUp` and a `Reveal` wrapper. Every hook degrades to a no-op when
  `prefers-reduced-motion: reduce` is set, and `index.css` additionally disables animation,
  transitions and the ticker for those users.
- **Typography** pairs Space Grotesk for display, Inter for body and JetBrains Mono for tokens,
  account masks and money, so identifiers never shift width as numbers stream in.

No new runtime dependency was added for any of this: the canvas field, the counters, the
reveal-on-scroll and the chart gradients are all hand-written.

---

## 6. How to run it

```bash
docker compose -f docker/docker-compose.yml up --build
```

Then open **http://localhost:3000**.

The command builds both images, starts the API, waits for its health check, then serves the UI. The first
boot seeds the demo database into the `kavach-data` volume, so the platform is usable immediately. Sign in
with any seeded account below — the password is all those identities ask for — and you are in.

| Portal | Address | Notes |
|---|---|---|
| Customer | `priya.sharma@example.com` | three banks linked, clean profile |
| Customer | `rahul.verma@example.com` | structuring pattern, already holds a CKYC number |
| Bank (HDFC) | `officer@hdfcbank.in` | Principal Officer console |
| Bank (ICICI) | `officer@icicibank.in` | shows an overdue RFI |
| FIU-IND | `admin@fiu.gov.in` | consortium oversight, no PII |

You can also register a brand new customer from the login screen. That account enrols a face: registration
returns a challenge and no session, the first dashboard only appears once the face is enrolled, and every
sign-in after that asks for the password and then the face. Camera-less machines get a **Use demo template**
button in the capture panel.

### Settings

Copy `.env.example` to `.env` to change any of these; the defaults are the demo values.

| Variable | Default | Purpose |
|---|---|---|
| `KAVACH_PLATFORM_KEY` | demo master key | HMAC tokenisation and session signing. Rotate outside the demo. |
| `KAVACH_BANK_KEY_SEED` | `bank-vault-seed-v1` | Per-bank vault key derivation. |
| `KAVACH_DB` | `/data/kavach.db` in Docker | SQLite location. |
| `KAVACH_DEMO_MODE` | `1` | Seeded accounts share the documented password and `/api/auth/demo-accounts` answers; `0` randomises them. |
| `KAVACH_SESSION_TTL` | `14400` | Session lifetime in seconds. |
| `KAVACH_MAX_BODY_BYTES` | `262144` | Largest request body the API accepts. |
| `KAVACH_IP_ALLOWLIST` | `1` | Gate the bank and FIU-IND portals on the `ip_allowlist` table. `0` opens them to any address. |
| `KAVACH_ALLOW_LOOPBACK` | `1` | Keep loopback open for health checks and operations. |
| `KAVACH_IP_BOOTSTRAP` | `1` | Until the first entry exists, the first non-loopback caller enrols its own block as owner — the whole RFC1918 site network when it arrives over a private address, its /24 when it arrives over a public one. It never fires twice. |
| `KAVACH_ALLOWED_ORIGINS` | unset | Extra cross-origin callers; unset means same-origin only, which is what the single-origin deployment needs. |
| `KAVACH_FACE_MAX_DISTANCE` | `12` | dHash Hamming ceiling for a face match. |
| `KAVACH_FACE_MIN_MOTION` | `1.5` | Minimum liveness motion; a still photo scores near zero. |
| `KAVACH_LLM_API_KEY` | unset | Optional external LLM for narrative phrasing. |

---

## 7. Repository layout

```
.
├── src/
│   ├── backend/            FastAPI app, rules, crypto, seed       (app/)
│   └── frontend/           React + Vite SPA                       (src/)
├── test/
│   ├── backend/            pytest suite: auth, face gate, privacy, rules, mules, health
│   └── frontend/           Vitest suite: formatters, face hashing
├── docker/
│   ├── docker-compose.yml  the one-command start
│   ├── backend.Dockerfile
│   └── frontend.Dockerfile
├── screenshots/            images used in this README
├── ppt/ppt.md              slide deck link
├── demo/demo.md            demo video link
├── .env.example
└── README.md
```

---

## 8. Tests

The backend suite runs with `pytest test/backend` from the repo root; the Vitest suite runs with
`npm test` inside `src/frontend`. The backend suite seeds a throwaway database, so it never touches
demo data.

| File | What it proves |
|---|---|
| `test/backend/test_health.py` | Audit chain verifies, seeded dataset is intact, security headers are sent. |
| `test/backend/test_registration.py` | Registration returns a face challenge and no session, stores masks only, seeds consent defaults, rejects malformed/duplicate/staff emails, throttles abuse. |
| `test/backend/test_face_gate.py` | Staff and seeded customers sign in with the password alone; registered customers must match their face, and a wrong face, a forged challenge or a staff challenge on the customer face endpoints is refused. |
| `test/backend/test_privacy.py` | No portal response contains a raw PAN, mobile or email; vault blobs are unreadable at rest. |
| `test/backend/test_risk_engine.py` | Planted typologies fire, clean customers stay below threshold, rule codes are the documented set; the anomaly feature matches its brute-force reference and the forest is not retrained by every ingested row. |
| `test/backend/test_login_throttle.py` | Per-address throttling answers 429 once the window is spent. |
| `test/backend/test_sample_data_and_mules.py` | A new registration seeds usable sample activity and two demo mule accounts; mule scoring, limit breaches and the bank-side views stay consistent with the tokenised data. |
| `test/backend/test_security_checklist.py` | One test per point of the security checklist in section 11, including the unauthenticated-route sweep and the cross-tenant IDOR set. |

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

### 11.1 Sign-in, perimeter and session binding

| Control | Where |
|---|---|
| Bank and FIU-IND sign-in refused from an address that is not on the allow list (`ip_blocked`) | `app/access.py`, `routers/auth.py`, `app/deps.py` |
| Unlisted address can request access; FIU-IND approves or denies from the oversight console | `routers/access.py`, `routers/admin.py`, `pages/admin/Access.tsx` |
| Privileged sign-in mints a session bound to the network it was opened from | `src/backend/app/access.py`, `routers/auth.py` |
| Face enrolment required before a new customer gets a session, and a face match on every later sign-in for that account | `routers/auth.py` |
| Liveness measurement required — a still photo cannot enrol or verify | `src/frontend/src/lib/face.ts`, `app/face.py` |
| Customer face step is customer-only; the session carries the network it was opened from, re-checked per request | `app/deps.py`, `app/access.py` |
| Short-lived, single-purpose stream ticket for SSE (never the session in a URL) | `routers/live.py` |
| Sliding-window login throttle, per-identity lockout, per-route throttles | `app/security.py` |
| CSP, frame denial, nosniff, referrer policy, body-size cap | `app/security.py`, `docker/frontend.Dockerfile` |
| Hash-chained audit log with live verification | `app/audit.py` |
| Privileged actions audited with actor, IP and reason | `app/audit.py`, `routers/admin.py` |

### 11.2 The 24-point checklist

Every row states the finding, the fix and the test that keeps it fixed. Tests live in
`test/backend/test_security_checklist.py` and are named after the item number.

| # | Item | Finding in this codebase | Control | Test |
|---|---|---|---|---|
| 1 | SQL injection | All values bound as `?` parameters; the one interpolated statement (`pragma_table_info`) now takes the table name as a parameter. | Parameterised SQL only | `test_1_*` |
| 2 | XSS | No `dangerouslySetInnerHTML`/`innerHTML`; React escapes; CSP has `script-src 'self'` with no `unsafe-inline`, plus `frame-ancestors 'none'`. | Escape on render, CSP as backstop | `test_2_*` |
| 3 | CSRF | No cookie authentication at all: the only credential is an `Authorization` header the browser never attaches on its own. | Header-bound sessions | `test_3_*` |
| 4 | SSRF | The backend makes no outbound HTTP request; the copilot answers from SQL only. | No egress path | `test_4_*` |
| 5 | CORS | Was `allow_origins=["*"]` **with** `allow_credentials=True`. Now no CORS grant at all (single-origin app); opt in with `KAVACH_ALLOWED_ORIGINS`, credentials off. | Same-origin by default | `test_5_*` |
| 6 | RCE | No `eval`/`exec`/`pickle`/`yaml.load`/`subprocess`; vault payloads stay data. | No dynamic execution | `test_6_*` |
| 7 | Prompt injection | Copilot text could steer intent selection with no refusal path. Now a marker tripwire refuses and logs the attempt, and the copilot stays scoped whatever the text says. | Treat input as data, log attempts | `test_7_*` |
| 8 | Session hijacking | Token in `localStorage`, 12 h TTL, the client address recorded but never checked; a live-stream ticket was accepted as a full session. Now 4 h default (`KAVACH_SESSION_TTL`), pinned to the network the session was opened from, and scope tokens are rejected. Pinning is per /24 (IPv4) or /64 (IPv6) because the demo front end's egress address rotates — a token carried to another network still fails, a NAT rebind does not. | Pinned, short, single-purpose | `test_8_*` |
| 9 | Exposed API keys | `/api/auth/demo-accounts` was unauthenticated and returned the shared demo password. Now gated by `KAVACH_DEMO_MODE`, throttled, and returns identities only. | Gate demo affordances | `test_9_*` |
| 10 | Unauthenticated endpoints | Nine public routes by design; everything else demands a session. | Default deny | `test_10_*` |
| 11 | Mass assignment | Every body is an explicit model and `extra="forbid"` wherever a dict is merged; `role` never comes from a body. | Allow-list fields | `test_11_*` |
| 12 | Unverified webhooks | No inbound webhook surface exists. | No surface | `test_12_*` |
| 13 | Public storage | SQLite plus a static mount of `dist`; the SPA fallback resolves and rejects traversal. | No bucket, traversal checked | `test_13_*` |
| 14 | Input validation | Lengths, patterns, ranges and finite numbers on every body; 256 KB body cap; 422 shape that does not echo input. | Constrain at the edge | `test_14_*` |
| 15 | File uploads | No upload endpoint; the only generated file is JSON built server-side. | No upload path | `test_15_*` |
| 16 | Excessive AI permissions | The copilot has no tools, no write SQL, and needs a bank or FIU-IND session bound to the network it was opened from. | Read-only, guarded | `test_16_*` |
| 17 | Privilege escalation | Roles come from the staff tables at sign-in; each portal compares an exact role. | Role from source of truth | `test_17_*` |
| 18 | Auth bypass | A password alone returns a challenge, never a token; liveness is now mandatory, so a staged photo cannot finish the step. | Two-gate, mandatory liveness | `test_18_*` |
| 19 | Test admin account | `admin@fiu.gov.in` exists only because demo mode is on; with `KAVACH_DEMO_MODE=0` the seed installs random secrets instead and the app refuses to start without real keys. | Demo switch | `test_19_*` |
| 20 | Keys on the server | Keys read from the environment only, never sent to the client; startup fails when a key is missing outside demo mode. | Server-side secrets | `test_20_*` |
| 21 | Client-supplied amounts | Scores, bands and decisions are computed server-side; bounds keep NaN/Infinity/negatives out, and a client-supplied `score` is rejected. | Compute, never accept | `test_21_*` |
| 22 | Users pick their own role | `RegisterBody` has no role field and `extra="forbid"` rejects one; the `portal` value only selects which table authenticates. | Role not user input | `test_22_*` |
| 23 | AI delete access | No DELETE route exists in the API and the AI layer issues no writes, so the copilot cannot delete anything. | No destructive tools | `test_23_*` |
| 24 | Row-level security | SQLite has no RLS, so the equivalent guarantee is a tenant filter on every query — proven by walking the bank surface with one bank's session against another bank's rows. Two leaks were found and fixed: `PATCH /api/bank/nur/{id}` could rewrite another institution's registry entry, and the copilot looked up subjects across the whole consortium. | Tenant scope + IDOR sweep | `test_24_*` |

### 11.3 Before a real deployment

1. Set `KAVACH_DEMO_MODE=0`. The known demo password, the demo directory endpoint and the
   demo token keys all switch off; the app refuses to start without `KAVACH_PLATFORM_KEY`.
2. Set `KAVACH_PLATFORM_KEY`, `KAVACH_BANK_KEY_SEED` and rotate any existing data.
3. Bind sessions to the client address at the edge (terminate the proxy yourself) so the network
   pin in `app/access.py` cannot be spoofed with `X-Forwarded-For`.
4. Remove the seeded identities: `DELETE FROM admins WHERE email='admin@fiu.gov.in';` and the
   matching `officers`/`customers` rows.
5. Terminate TLS in front of the app and keep `KAVACH_ALLOWED_ORIGINS` empty unless another
   origin really must call the API.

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
| `POST /api/auth/login` | Password step: a session for staff and seeded customers, a face challenge for a customer who enrolled one |
| `POST /api/auth/face/enroll`, `/api/auth/face/verify` | Complete the customer face step, mint the session |
| `GET /api/customer/overview` | Masked KYC status, consents, footprint |
| `GET /api/bank/dashboard`, `/api/bank/alerts` | Officer console data |
| `POST /api/bank/registry/action` | Hold or block a VPA |
| `GET /api/bank/mules`, `/api/bank/account-limits` | Mule-account verdicts and per-account limit usage |
| `GET /api/admin/overview`, `/api/admin/rfis` | Tokenised oversight projections |
| `GET /api/live/stream` | SSE live transaction and alert feed |
| `GET /api/health` | Service, audit chain and stream health |

---

## 14. Known limitations

- SQLite and in-process scheduling are deliberate: this is a demo, not a production core-banking system.
- The face step uses a 64-bit dHash, not a certified liveness or face-matching SDK.
- Session binding reads the client address from `X-Forwarded-For` because the demo runs behind the
  platform proxy; production would pin that header at the edge and verify the proxy chain.
- AI narratives are template-grounded; an external LLM only rephrases them.
- Amounts in the seeded dataset are synthetic.

---

## 15. Team

Three members, three lanes. Roles below cover what each person owned end to end.

| Member | Registration number | Role |
|---|---|---|
| **Kartik Goyal** | 26BCE11374 | Backend and Cybersecurity Engineer — FastAPI surface, tokenisation and per-bank vaults, the face step and session binding, the AML rule engine and mule detection, the hash-chained audit log, and the Docker deployment. |
| **Subodh Kedia** | 26BAI10207 | UI/UX and Frontend Development Lead — information architecture for the three portals, the design system and motion language, the React + Vite implementation, and the data visualisations. |
| **Bhavya Shrishti** | 26BCE11554 | Backend and Technical Documentation Lead — data model and seeded dataset, the FIU-IND RFI and compliance mapping, the API reference, this README, the slide deck and the demo script. |
