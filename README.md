# KavachKYC

**A privacy-first, three-portal KYC and AML platform for India's banking consortium.**

KavachKYC lets banks share *risk* without sharing *data*. Customer identifiers are tokenised before they
ever leave an institution, raw KYC stays sealed inside per-bank vaults, and a rule-plus-ML engine runs on
tokenised metadata to catch cross-bank laundering patterns that no single bank could see on its own.

- **Live app:** https://work-1-rwrkrnqwtcawcxrm.prod-runtime.all-hands.dev/ (port 12000)
- **Backend:** FastAPI + SQLite · **Frontend:** React 18 + Vite + Tailwind 4
- **Demo password for every account:** `demo1234`

---

## 1. The problem

Banks operate in silos.

1. A customer splitting ₹4.8 lakh into ten ₹48,000 transfers across three banks never trips a single
   bank's ₹50,000 reporting threshold. Each bank sees a fraction of the pattern.
2. A customer with accounts at four banks must repeat Re-KYC four times, in four different apps, with no
   visibility into which bank is holding up the process.
3. Any central platform that solves this by pooling raw KYC becomes a national PII honeypot — the exact
   outcome DPDP Act 2023 is designed to prevent.
4. FIU-IND can see filings, but not the consortium-level risk concentration behind them.

KavachKYC resolves the tension: **correlation on tokens, custody at the bank, oversight without PII.**

---

## 2. How the blind architecture works

```
        ┌─────────────────────────── Customer portal ───────────────────────────┐
        │  masked KYC status · DPDP consent toggles · Re-KYC · own activity     │
        └───────────────────────────────┬───────────────────────────────────────┘
                                        │  token only (tok_…)
┌───────────────┐   tokenised txn   ┌───┴──────────────────┐   tokenised txn   ┌───────────────┐
│  HDFC vault   │ ────────────────► │   KAVACHKYC FABRIC   │ ◄──────────────── │  ICICI vault  │
│ (raw KYC,     │                   │  tokens · amounts    │                   │ (raw KYC,     │
│  bank-held    │ ◄──────────────── │  channels · scores   │ ────────────────► │  bank-held    │
│  key)         │   alert / action  │  NO raw identifiers  │   alert / action  │  key)         │
└───────────────┘                   └───┬──────────────┬───┘                   └───────────────┘
                                        │              │
                        ┌───────────────┴──┐        ┌──┴─────────────────────┐
                        │ Bank / Principal │        │ FIU-IND oversight      │
                        │ Officer portal   │        │ compliance · RFIs ·    │
                        │ alerts · holds   │        │ registry · 0 PII       │
                        └──────────────────┘        └────────────────────────┘
```

Three mechanisms make the blind model real rather than rhetorical:

| Mechanism | Implementation | File |
|---|---|---|
| **Tokenisation** | Every PAN, VPA, account number and mobile is replaced by `HMAC-SHA256(value, platform_key)` truncated to a namespaced token. The platform stores tokens and masked labels only. | `backend/app/crypto.py` |
| **Bank-held vaults** | Raw KYC payloads are encrypted with a key derived from the *bank's* secret (`SHA-256(bank_key)` → AES-CTR keystream, HMAC-SHA256 tag, `v1.` envelope). The platform can persist the blob but cannot open it without the bank key. | `crypto.py` |
| **Blind pipelines** | The detection engine and the AI model read only tokenised columns. The admin portal is served by an explicit projection that never joins the vault tables. | `risk.py`, `ai.py`, `routers/admin.py` |

Consequence: a full dump of the platform database reveals tokens, amounts, channels and timestamps — no
names, no PANs, no addresses, no account numbers.

---

## 3. The three portals

### 3.1 Customer portal — `/app/customer`

- **Masked KYC across banks.** One card per linked bank: status (`verified` / `re_kyc_due` / `expired`),
  masked account, verified-field chips, expiry countdown.
- **Re-KYC in one place.** Submitting new details encrypts them into that bank's vault and flips the
  status to `in_review`. The platform never sees the plaintext.
- **Privacy ledger.** Exactly what the platform holds: N tokenised attributes, N sealed vault blobs,
  **0 raw fields centrally**, whether cross-bank correlation is on, and the retention window.
- **DPDP consent, purpose by purpose.** Five purposes with lawful categories. Statutory purposes are
  locked; optional ones (marketing, cross-bank correlation) are freely withdrawable, and withdrawing
  cross-bank correlation immediately removes the subject from multi-bank analysis.
- **Own activity & consent history.** Tokenised transactions stream live, plus an immutable consent log.
- **Data export.** `GET /api/customer/export` returns everything held about the subject as JSON.

### 3.2 Bank / Principal Officer portal — `/app/bank`

- **Command centre.** Open/critical/held counts, consent-suppressed count, 7-day alert flow, detection
  mix by rule, priority queue, AI watchlist, enforcement log.
- **Alert queue with evidence.** Filters by status and severity; each case opens a dossier with the
  tokenised evidence extract, rule metrics, registry hits, an AI case summary with per-feature
  contribution, and officer actions: acknowledge, escalate, **hold**, **block**, release, dismiss,
  generate a Section 12A package. Every action is hash-chained.
- **Live ingestion console.** A background publisher writes tokenised transactions every few seconds;
  the UI streams them over SSE with a detection console showing engine runs and alerts as they fire.
  A scenario injector forces structuring, fan-in, registry-hit, remittance, velocity or routine
  behaviour against any linked customer.
- **Negative UPI Registry.** Screen a VPA in real time, report new ones (tokenised on write), and
  hold / block / re-arm / clear entries. Exposure to your own bank is computed on the spot.
- **Remittance screening.** Cross-border metadata only — corridor, amount, purpose code — with a
  pre-release scoring calculator and LRS-line logic.
- **Dynamic thresholds.** Band width, counts, values, windows, velocity caps, score floor and the
  cross-bank switch. Saving re-scores the book immediately and stores a version with the officer, the
  note and the diff. Presets: conservative / balanced / aggressive.
- **FIU-IND Section 12A RFI packages.** Auto-assembled from tokenised evidence with the threshold
  version in force, consent basis, risk findings and attestation. Downloadable JSON, submitted with one
  click.
- **AI risk analyst.** Model card, feature importance, blended ranking, and a grounded question box.
- **Logs & audit.** Shared with the admin portal.

### 3.3 FIU-IND / Government oversight — `/app/admin`

- **Consortium scorecard.** Compliance score per bank from five weighted components: KYC freshness,
  alert SLA, RFI responsiveness, registry participation, threshold hygiene. Grades A–D.
- **Macro telemetry.** Institutions, subjects, transactions screened, flagged VPAs, open and overdue
  RFIs, critical alerts — and **PII fields exposed: 0**.
- **RFI ageing.** Track due dates, flag overdue institutions, send audited reminders.
- **Registry oversight.** Which banks a flagged VPA touches, without identities.
- **AI intelligence.** Systemic insights, per-institution anomaly profile, typology concentration,
  top blended risk as tokens only.
- **Security posture.** Ten live controls evaluated against the running system, transport headers,
  traffic counters, and an honest list of known gaps.

---

## 4. Detection engine

`backend/app/risk.py` evaluates eight typologies on tokenised metadata:

| Code | Typology | What it measures |
|---|---|---|
| `R-STRUCT` | Structuring | ≥ N debits inside a band just under the reporting threshold, within a window |
| `R-LAYER` | Cross-bank layering | Value moved through ≥ K institutions in a short window |
| `R-FANIN` | Mule fan-in | Many distinct senders → one account, then rapid dispersal |
| `R-NUR` | Registry match | Counterparty VPA is on the Negative UPI Registry |
| `R-REMIT` | Remittance anomaly | Watch-list corridor, LRS-adjacent amount, purpose/value mismatch |
| `R-VELOCITY` | Velocity spike | Debit count above the per-window cap |
| `R-ROUND` | Round-amount pattern | Repeated identical round-value debits |
| `R-KYCDRIFT` | KYC drift | Verified KYC expired while high-value activity continues |

**Score** = weighted sum of rule-specific severity factors (0–100), compared against
`min_alert_score` from the bank's active threshold version. Severity bands: `critical ≥ 85`,
`high ≥ 72`, `medium ≥ 58`, else `low`.

Alerts are deduplicated per `(bank, customer, rule)`: a live rebuild updates the existing case instead of
creating duplicates, and clears it when the pattern no longer holds. **Consent gate:** customers who have
withdrawn cross-bank correlation are excluded from multi-bank rules, and the suppression is counted in
the engine statistics (`suppressed`).

Every alert records the `threshold_version` that produced it, so a regulator can replay history.

---

## 5. AI layer

`backend/app/ai.py` is deliberately narrow and auditable.

1. **Unsupervised scoring.** An isolation-forest-style anomaly score is computed from tokenised behaviour
   features (outbound share, channel diversity, distinct counterparties, round-value share, night-time
   share, velocity, cross-bank spread). Scores are calibrated to a **cohort percentile**, so they mean
   "unusual for this population", not an absolute probability.
2. **Blend.** `composite = 0.55 × rule_score + 0.45 × ai_percentile`. The AI re-ranks human review; it
   never raises an alert by itself.
3. **Explainability.** Every score ships with the top contributing features as z-scores against the
   population median, so an analyst sees *why* a subject surfaced.
4. **Case narratives.** Alert dossiers include a generated summary that states the rule evidence, the
   model's independent view, and three recommended next steps.
5. **Grounded assistant.** `POST /api/ai/chat` classifies the intent, queries the live ledger, and answers
   with real figures and the source tables it used. If `OPENAI_API_KEY` (or a compatible endpoint via
   `OPENAI_BASE_URL` / `OPENAI_MODEL`) is configured, the same grounded facts are handed to the LLM for
   phrasing; otherwise a deterministic template renders them. **No number in an answer is invented by a
   model.**

---

## 6. Security & privacy controls

| Control | Where |
|---|---|
| Tokenisation of every identifier (PAN, VPA, account, mobile) | `crypto.py` |
| Per-bank encrypted KYC vaults (bank-derived key, HMAC tag) | `crypto.py` |
| Stateless HMAC-SHA256 session tokens, 12 h TTL, role bound to portal | `deps.py`, `routers/auth.py` |
| Password hashing with per-user salt (PBKDF2-style iterations) | `crypto.py` |
| Login rate limiting + account lockout after 5 failures | `routers/auth.py` |
| Role guards on every route (`customer_only`, `bank_only`, `admin_only`) | `deps.py` |
| Bank scoping: an officer can only ever read their own institution's rows | `routers/bank.py` |
| Tamper-evident audit chain (each row hashes the previous hash) | `audit.py` |
| Security event stream (auth failures, denials, rate limits) | `security.py`, `db.py` |
| Hardened response headers: CSP, HSTS, X-Frame-Options, Referrer-Policy, no-store | `security.py` |
| Request monitor (count, latency, blocked, errors) | `security.py` |
| SSE tickets: short-lived, single-use, role-scoped | `routers/live.py` |
| Live posture self-assessment recomputed per request | `routers/admin.py` |

The admin portal is served by a projection that never touches `vault_kyc`, and a leak check asserts that
no raw identifier column can reach it.

---

## 7. Logs & observability

`/app/bank/logs` and `/app/admin/logs` expose one console with three merged streams:

- **Audit** — hash-chained business events (`auth.login`, `alert.hold`, `consent.granted`,
  `threshold.update`, `rfi.submitted`, …) with the row hash and previous hash on expand.
- **Security** — `auth.failure`, `authz.denied`, `rate_limit.*`, with actor and source IP.
- **Ingest** — `txn.ingested`, `alert.raised`, rendered as readable one-liners
  (`OUT ₹48,473 · UPI · Divya Menon → bi***@ybl · LIVE0000318`).

Alongside: chain verification (with the first broken id if tampering occurred), a live HTTP traffic
monitor, and derived security counters. `GET /api/logs/verify` re-walks the chain independently.

---

## 8. Repository layout

```
backend/
  app/
    main.py            FastAPI app, router wiring, SPA hosting, startup seed/live threads
    db.py              SQLite schema + connection helpers
    crypto.py          tokenisation, hashing, vault encryption, password hashing
    audit.py           hash-chained audit log (log / seal_chain / verify_chain)
    risk.py            eight AML rules, scoring, incremental rebuild, consent gate
    ai.py              isolation-forest scorer, explanations, narratives, grounded assistant
    live.py            in-process pub/sub event bus + transaction simulator
    security.py        security middleware, headers, request monitor
    seed.py            deterministic demo dataset (4 banks, 12 customers, ~300 txns)
    deps.py            session parsing and role guards
    routers/           auth, customer, bank, admin, live, ai, logs
frontend/
  src/
    pages/             Login, Logs, customer/*, bank/*, admin/*
    components/        Shell, ui primitives, LiveTicker, Copilot
    lib/               api client, auth + live contexts, hooks, formatters
```

---

## 9. Running it

### Requirements

- Python 3.11+ (3.13 tested)
- Node 20+ (24 tested) for rebuilding the UI

### Backend only (serves the prebuilt UI)

```bash
cd backend
python3 -m pip install fastapi uvicorn
python3 -m app.seed                      # create + populate kavach.db
python3 -m uvicorn app.main:app --host 0.0.0.0 --port 12000
```

Open http://localhost:12000 — the API and the SPA share one origin, which is what the CSP expects.

### Frontend development (hot reload)

```bash
cd backend && python3 -m uvicorn app.main:app --port 12001 &
cd frontend && npm install && npm run dev     # vite on :12000, proxies /api → :12001
```

### Production build

```bash
cd frontend && npm run build                  # emits frontend/dist
cd ../backend && python3 -m uvicorn app.main:app --port 12000
```

`main.py` mounts `frontend/dist` and serves `index.html` for client-side routes when the directory
exists; in dev mode the Vite server handles the UI instead.

### Environment variables (all optional)

| Variable | Purpose |
|---|---|
| `KAVACH_DB` | SQLite path (default `backend/kavach.db`) |
| `KAVACH_PLATFORM_KEY` | Platform tokenisation/session key |
| `KAVACH_DEMO_MODE` | `1` keeps the live simulator running (default on) |
| `OPENAI_API_KEY` / `OPENAI_BASE_URL` / `OPENAI_MODEL` | Enable LLM phrasing for the assistant |

---

## 10. Demo walkthrough (5 minutes)

1. **Sign in as `officer@hdfcbank.in`** (Bank tab) → Command centre. Note the live ticker at the top:
   tokenised transactions are landing continuously.
2. Open **AML alerts → Review** on the `R-STRUCT` case. Read the evidence extract and the AI case
   summary, then **Hold** the account with a reason. Watch the enforcement log and the case history update.
3. Go to **Live ingestion** and inject **"Structuring burst"** against any subject. Within seconds the
   detection console prints the engine run and, if the pattern crosses the floor, a new alert.
4. Open **Negative UPI registry**, screen `sunita.mule@okhdfcbank` → listed, with exposure inside your
   bank. Report a VPA of your own and watch the exposure count recompute.
5. Open **Risk thresholds**, apply the **aggressive** preset. The engine re-scores and the queue changes;
   the version history records who changed what.
6. Open **FIU-IND RFI 12A**, generate a package for the case you held, open it, and download the JSON.
7. Sign in as **`admin@fiu.gov.in`** (FIU-IND tab) → consortium scorecard, RFI ageing, and
   **Security posture** (score, controls, headers, known gaps). Notice the portal cannot resolve a single
   customer name.
8. Sign in as **`priya.sharma@example.com`** (Customer tab) → masked KYC across three banks, the privacy
   ledger showing 0 raw fields centrally, and consent toggles. Withdraw **cross-bank correlation**, then
   return to the bank portal and watch the consent-suppressed counter move.

### Credentials

| Portal | Email | Password | Notes |
|---|---|---|---|
| Customer | `priya.sharma@example.com` | `demo1234` | 3 banks, Re-KYC due at Axis |
| Customer | `rahul.verma@example.com` | `demo1234` | Structuring case at HDFC/ICICI |
| Customer | `meera.iyer@example.com` | `demo1234` | Mule fan-in case at ICICI |
| Bank | `officer@hdfcbank.in` | `demo1234` | Rohan Mehta, HDFC Bank |
| Bank | `officer@icicibank.in` | `demo1234` | Neha Kulkarni, ICICI Bank |
| Bank | `officer@sbi.co.in` | `demo1234` | S. Ramachandran, State Bank of India |
| Bank | `officer@axisbank.in` | `demo1234` | Imran Qureshi, Axis Bank |
| Admin | `admin@fiu.gov.in` | `demo1234` | A. Krishnan, FIU-IND oversight |

---

## 11. API surface (abridged)

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/auth/login` | Portal-scoped login, returns a signed session token |
| `GET` | `/api/auth/me` · `/api/auth/demo-accounts` | Session profile · demo credentials |
| `GET` | `/api/customer/overview` · `/consents` · `/activity` · `/export` | Customer views |
| `POST` | `/api/customer/rekyc` · `/consents` | Re-KYC submission · consent toggle |
| `GET` | `/api/bank/dashboard` · `/alerts` · `/alerts/{id}` · `/customers` | Officer views |
| `POST` | `/api/bank/alerts/{id}/status` · `/action` | Triage · hold / block / release |
| `GET/POST` | `/api/bank/nur` · `/nur/screen` · `PATCH /nur/{id}` | Negative UPI registry |
| `GET` | `/api/bank/remittances` · `POST /remittance/screen` | Cross-border screening |
| `GET/PUT` | `/api/bank/thresholds` · `POST /thresholds/preset` | Dynamic thresholds + re-score |
| `GET/POST` | `/api/bank/rfis` · `/rfis/{id}` · `/rfis/{id}/submit` · `/download` | Section 12A packages |
| `GET` | `/api/admin/overview` · `/banks` · `/rfis` · `/nur` · `/audit` | Oversight (no PII) |
| `POST` | `/api/admin/rfis/{id}/remind` | Audited reminder |
| `GET` | `/api/ai/model` · `/scores` · `/alert/{id}` · `/macro` · `POST /chat` | AI layer |
| `GET` | `/api/logs` · `/api/logs/verify` | Merged log console · chain verification |
| `GET` | `/api/security/posture` · `/traffic` | Live posture · request monitor |
| `POST` | `/api/live/ticket` · `/toggle` · `/inject` · `GET /api/live/stream` | Ingestion control + SSE |
| `GET` | `/api/health` | Service and chain health |

---

## 12. Compliance mapping

| Requirement | How KavachKYC addresses it |
|---|---|
| **DPDP 2023** — purpose limitation, consent | Five purpose-scoped consents, withdrawable, enforced in the engine, logged immutably |
| **DPDP 2023** — data minimisation | Tokenised identifiers only; raw KYC sealed per bank; 0 raw fields centrally |
| **DPDP 2023** — right to access | `/api/customer/export` returns the subject's complete record |
| **PMLA 2002** — reporting thresholds | Configurable reporting line with a sub-threshold band detector |
| **PMLA 2002** — STR/SAR support | Section 12A package generation with evidence, versioning and attestation |
| **RBI KYC Master Direction** — periodic Re-KYC | Per-bank status, expiry countdown and a single Re-KYC workflow |
| **RBI — UPI fraud controls** | Consortium Negative UPI Registry with hold/block controls |
| **FIU-IND oversight** | Macro compliance scoring, RFI ageing, zero-PII regulator view |

---

## 13. Known limitations

- Demo keys are compiled in for portability. Production must inject `KAVACH_PLATFORM_KEY` and per-bank
  keys from an HSM or KMS.
- SQLite is single-node. Production needs Postgres with row-level security and a partitioned audit table.
- Sessions are stateless HMAC tokens; add refresh rotation and a revocation list for scale.
- The isolation forest is a compact in-process implementation calibrated on the demo cohort; a real
  deployment would train offline and version the model alongside thresholds.
- SSE tickets live 120 seconds and are not yet bound to a device fingerprint.
- The live simulator runs in-process; production ingestion would come from the bank's switch.

---

## 14. Why the demo holds up under scrutiny

- The **AI never invents a number**: answers are assembled from live SQL and the source tables are shown.
- The **audit chain is real**: `/api/logs/verify` recomputes every hash, and editing a row breaks every
  later link.
- **Isolation is enforced server-side**, not by hiding buttons: an admin session hitting `/api/bank/alerts`
  gets `403` and the denial lands in the security log.
- **Consent is behavioural**: withdrawing cross-bank correlation changes what the engine can compute, and
  the suppressed count is visible to the bank.

Built as a single deployable: one Python process serving the API and the compiled React app on port 12000.
