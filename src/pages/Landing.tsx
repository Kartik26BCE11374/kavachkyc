import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  Ban,
  Check,
  CheckCircle2,
  ChevronRight,
  Database,
  EyeOff,
  Fingerprint,
  LockKeyhole,
  Network,
  RefreshCw,
  Scale,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  UserRound,
  Zap,
} from 'lucide-react';
import { Logo, LogoMark, BankMark } from '../components/brand/Brand';
import { Badge } from '../components/ui/Badge';
import { buttonClasses } from '../components/ui/Button';
import { cn } from '../lib/utils';

const NAV_LINKS = [
  { label: 'Portals', href: '#portals' },
  { label: 'How it works', href: '#how-it-works' },
  { label: 'Architecture', href: '#architecture' },
];

function HeroDiagram() {
  return (
    <div className="relative mx-auto w-full max-w-[550px]">
      <div className="absolute -inset-8 rounded-[48px] bg-[radial-gradient(closest-side,rgba(220,169,74,0.22),transparent_72%)] blur-2xl" />

      <div className="relative rounded-[32px] border border-white/[0.12] bg-white/[0.055] p-3.5 shadow-[0_44px_110px_-36px_rgba(0,0,0,0.8)] backdrop-blur-xl sm:p-4">
        <div className="flex items-center justify-between px-2 pb-3 pt-1">
          <div className="flex items-center gap-2">
            <span className="flex size-6 items-center justify-center rounded-lg bg-gold-400/15 text-gold-300">
              <ShieldCheck className="size-3.5" strokeWidth={2.2} />
            </span>
            <span className="text-[11.5px] font-bold uppercase tracking-[0.15em] text-white/60">Blind matching layer</span>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-300/25 bg-brand-400/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-brand-200">
            <span className="relative flex size-1.5">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-brand-300 opacity-70" />
              <span className="relative inline-flex size-1.5 rounded-full bg-brand-300" />
            </span>
            Live
          </span>
        </div>

        <div className="relative h-[356px] overflow-hidden rounded-[22px] border border-white/[0.07] bg-forest-950/75 bg-blueprint sm:h-[372px]">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-[radial-gradient(280px_120px_at_50%_0%,rgba(33,134,115,0.22),transparent)]" />

          <svg
            viewBox="0 0 400 360"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full"
            aria-hidden="true"
          >
            <path d="M56 70 C56 118 184 108 196 140" fill="none" stroke="rgba(220,169,74,0.42)" strokeWidth="1.4" className="signal-line" />
            <path d="M200 70 L200 140" fill="none" stroke="rgba(220,169,74,0.5)" strokeWidth="1.4" className="signal-line" />
            <path d="M344 70 C344 118 216 108 204 140" fill="none" stroke="rgba(220,169,74,0.42)" strokeWidth="1.4" className="signal-line" />
            <path d="M192 238 C146 252 112 250 102 274" fill="none" stroke="rgba(137,199,183,0.55)" strokeWidth="1.4" className="signal-line" />
            <path d="M208 238 C254 252 288 250 298 274" fill="none" stroke="rgba(137,199,183,0.55)" strokeWidth="1.4" className="signal-line" />
            <circle cx="200" cy="70" r="3" fill="rgba(220,169,74,0.8)" />
            <circle cx="200" cy="140" r="3" fill="rgba(220,169,74,0.9)" />
            <circle cx="102" cy="272" r="2.5" fill="rgba(137,199,183,0.8)" />
            <circle cx="298" cy="272" r="2.5" fill="rgba(137,199,183,0.8)" />
          </svg>

          <div className="relative z-10 flex h-full flex-col items-center justify-between px-3 py-4 sm:px-4">
            <div className="grid w-full grid-cols-3 gap-2">
              {(['aranya', 'meridian', 'sagar'] as const).map((bankId) => {
                const names = { aranya: 'Aranya', meridian: 'Meridian', sagar: 'Sagar' } as const;
                return (
                  <div
                    key={bankId}
                    className="flex flex-col items-center gap-1.5 rounded-2xl border border-white/[0.09] bg-white/[0.06] px-2 py-2.5 text-center sm:flex-row sm:gap-2 sm:px-2.5 sm:text-left"
                  >
                    <BankMark bankId={bankId} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-bold text-white/90">{names[bankId]}</p>
                      <p className="mt-0.5 flex items-center justify-center gap-1 text-[9.5px] font-medium text-white/38 sm:justify-start">
                        <LockKeyhole className="size-2.5" /> vault sealed
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="relative w-[264px] rounded-[20px] border border-gold-300/25 bg-[#0d2b24] p-3.5 shadow-[0_22px_44px_-22px_rgba(0,0,0,0.9)] sm:w-[288px]">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.15em] text-gold-200/80">
                  <Fingerprint className="size-3.5" /> Blind token
                </span>
                <span className="rounded-full bg-gold-400/15 px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-[0.1em] text-gold-200">
                  HMAC · salted
                </span>
              </div>
              <p className="mt-2.5 font-mono text-[16px] font-semibold tracking-[0.01em] text-[#fbf6e8] sm:text-[17px]">
                CUST-8F3A-2C91
              </p>
              <div className="mt-3 flex items-center justify-between border-t border-white/[0.08] pt-2.5 text-[10px] font-medium text-white/42">
                <span>amount band · timestamp · bank token</span>
                <span className="flex items-center gap-1 text-gold-200/80">
                  <EyeOff className="size-3" /> no PII
                </span>
              </div>
            </div>

            <div className="grid w-full grid-cols-2 gap-2.5">
              <div className="rounded-2xl border border-white/[0.09] bg-white/[0.06] p-3">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-semibold text-white/45">Cross-bank signal</span>
                  <span className="rounded-full bg-danger/25 px-1.5 py-0.5 text-[9px] font-bold text-[#ffb4a8]">High</span>
                </div>
                <div className="mt-2 flex items-end gap-2">
                  <span className="font-display text-[26px] font-semibold leading-none text-white">86</span>
                  <span className="mb-0.5 text-[10px] leading-tight text-white/42">
                    structuring
                    <br />
                    across 2 banks
                  </span>
                </div>
                <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full w-[86%] rounded-full bg-gradient-to-r from-gold-400 to-[#e8896b]" />
                </div>
              </div>
              <div className="rounded-2xl border border-white/[0.09] bg-white/[0.06] p-3">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-semibold text-white/45">Re-KYC attestation</span>
                  <span className="flex items-center gap-1 rounded-full bg-brand-400/20 px-1.5 py-0.5 text-[9px] font-bold text-brand-200">
                    <Check className="size-2.5" strokeWidth={3} /> Valid
                  </span>
                </div>
                <p className="mt-2.5 text-[12px] font-bold leading-snug text-white/90">Verified once.</p>
                <p className="text-[11px] leading-snug text-white/42">Shared as a token. 0 documents moved.</p>
                <div className="mt-2.5 flex items-center gap-1.5">
                  <span className="h-1.5 w-8 rounded-full bg-brand-300/80" />
                  <span className="h-1.5 w-5 rounded-full bg-brand-300/40" />
                  <span className="h-1.5 w-2.5 rounded-full bg-brand-300/25" />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between px-2.5 pb-1 pt-3.5 text-[10.5px] font-semibold text-white/40">
          <span className="flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-brand-300" /> 0 raw identifiers cross the boundary
          </span>
          <span className="hidden items-center gap-1.5 sm:flex">
            consent-checked <CheckCircle2 className="size-3 text-brand-300" />
          </span>
        </div>
      </div>

      <div className="animate-slow-float absolute -right-4 -top-6 hidden items-center gap-2.5 rounded-2xl border border-white/50 bg-[#fbf7ec] px-3.5 py-2.5 text-ink shadow-[0_22px_44px_-20px_rgba(0,0,0,0.7)] sm:flex lg:-right-7">
        <span className="flex size-8 items-center justify-center rounded-xl bg-brand-700 text-gold-100">
          <LockKeyhole className="size-4" strokeWidth={2.2} />
        </span>
        <div>
          <p className="text-[11.5px] font-extrabold leading-tight">Raw PAN stays sealed</p>
          <p className="mt-0.5 text-[10px] font-medium text-muted">Inside the bank’s private vault</p>
        </div>
      </div>

      <div className="absolute -bottom-5 -left-3 hidden items-center gap-2 rounded-full border border-white/10 bg-forest-950/90 px-3.5 py-2 text-[10.5px] font-semibold text-white/65 shadow-float backdrop-blur sm:flex lg:-left-7">
        <span className="flex size-5 items-center justify-center rounded-full bg-gold-400/18 text-gold-300">
          <Zap className="size-3" />
        </span>
        14 minutes from signal to alert — across 2 banks
      </div>
    </div>
  );
}

function PortalPreviewCustomer() {
  return (
    <div className="relative h-[224px] overflow-hidden rounded-[20px] bg-gradient-to-br from-[#0f3d35] via-[#0b2f28] to-[#08241f] p-4 text-white">
      <div className="pointer-events-none absolute -right-10 -top-14 size-44 rounded-full bg-brand-400/20 blur-2xl" />
      <div className="relative flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="flex size-8 items-center justify-center rounded-full bg-gold-300 text-[11px] font-extrabold text-forest-950">AM</span>
          <div>
            <p className="text-[12px] font-bold leading-none">Aarav Mehta</p>
            <p className="mt-1 font-mono text-[9px] text-white/40">CUST-8F3A-2C91</p>
          </div>
        </div>
        <span className="rounded-full border border-white/10 bg-white/[0.07] px-2.5 py-1 text-[9.5px] font-bold text-gold-200">2 of 3 verified</span>
      </div>

      <div className="relative mt-2.5 space-y-1.5">
        {[
          { bankId: 'aranya' as const, name: 'Aranya Bank', status: 'Verified' },
          { bankId: 'meridian' as const, name: 'Meridian Bank', status: 'Verified' },
          { bankId: 'sagar' as const, name: 'Sagar Commercial', status: 'Re-KYC due' },
        ].map((row, index) => (
          <div key={row.bankId} className="flex items-center gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.055] px-2.5 py-2">
            <BankMark bankId={row.bankId} size="sm" className="size-7 rounded-lg text-[12px]" />
            <span className="flex-1 truncate text-[11px] font-semibold text-white/85">{row.name}</span>
            <span
              className={cn(
                'rounded-full px-2 py-0.5 text-[9px] font-bold',
                index === 2 ? 'bg-gold-400/20 text-gold-200' : 'bg-brand-400/20 text-brand-200',
              )}
            >
              {row.status}
            </span>
          </div>
        ))}
      </div>

      <div className="relative mt-2.5 flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.04] px-2.5 py-2">
        <div>
          <p className="text-[10.5px] font-semibold text-white/80">Re-KYC attestation sharing</p>
          <p className="text-[9px] text-white/38">Consent active · withdraw anytime</p>
        </div>
        <span className="relative inline-flex h-5 w-9 shrink-0 items-center rounded-full bg-brand-500" aria-hidden="true">
          <span className="ml-[19px] size-4 rounded-full bg-white shadow-[0_2px_4px_rgba(0,0,0,0.25)]" />
        </span>
      </div>
    </div>
  );
}

function PortalPreviewBank() {
  return (
    <div className="relative h-[224px] overflow-hidden rounded-[20px] border border-line bg-[#f2eee4] p-4">
      <div className="absolute inset-0 bg-dot-grid opacity-40" />
      <div className="relative flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="size-2 rounded-full bg-brand-500" />
          <span className="text-[10.5px] font-bold uppercase tracking-[0.13em] text-ink/55">AML alert stream</span>
        </div>
        <span className="rounded-full bg-white px-2 py-0.5 font-mono text-[9px] font-semibold text-muted shadow-sm">live</span>
      </div>

      <div className="relative mt-3 rounded-2xl border border-line bg-white p-3 shadow-soft">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[9.5px] font-semibold text-muted">AL-2027-0912</span>
          <Badge tone="danger" dot>
            High · 86
          </Badge>
        </div>
        <p className="mt-2 text-[12.5px] font-extrabold text-ink">Structuring (Smurfing)</p>
        <p className="mt-0.5 text-[10px] font-medium text-muted">11 credits below ₹50k · 2 counterparty banks</p>
        <div className="mt-2.5 flex gap-1">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((bar) => (
            <span
              key={bar}
              className="h-1.5 flex-1 rounded-full"
              style={{ backgroundColor: bar < 7 ? '#0e6f5e' : 'rgba(15,33,28,0.1)', opacity: bar < 7 ? 0.35 + bar * 0.09 : 1 }}
            />
          ))}
        </div>
      </div>

      <div className="relative mt-2.5 grid grid-cols-2 gap-2.5">
        <div className="rounded-xl border border-line bg-white/85 px-2.5 py-2">
          <p className="text-[9px] font-bold uppercase tracking-[0.1em] text-muted">Remittance</p>
          <p className="mt-1 flex items-center gap-1.5 text-[11px] font-bold text-danger">
            <span className="size-1.5 rounded-full bg-danger" /> Hold for review
          </p>
        </div>
        <div className="rounded-xl border border-line bg-white/85 px-2.5 py-2">
          <p className="text-[9px] font-bold uppercase tracking-[0.1em] text-muted">UPI registry</p>
          <p className="mt-1 flex items-center gap-1.5 text-[11px] font-bold text-ink">
            <Ban className="size-3 text-danger" /> VPA blocked
          </p>
        </div>
      </div>

      <div className="relative mt-2.5 flex items-center justify-between rounded-xl bg-forest-900 px-3 py-2 text-white">
        <span className="text-[10px] font-semibold text-white/65">Section 12A response package</span>
        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-gold-200">
          Auto-generate <ArrowUpRight className="size-3" />
        </span>
      </div>
    </div>
  );
}

function PortalPreviewAdmin() {
  return (
    <div className="relative h-[224px] overflow-hidden rounded-[20px] border border-[#eadbc0] bg-gradient-to-br from-[#f8eedb] via-[#f6e9d1] to-[#f2e2c6] p-4">
      <div className="pointer-events-none absolute -right-12 -top-16 size-48 rounded-full bg-gold-300/30 blur-2xl" />
      <div className="relative flex items-start justify-between">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-gold-600/80">Network compliance · 90 days</p>
          <div className="mt-1.5 flex items-end gap-2">
            <span className="font-display text-[38px] font-semibold leading-none tracking-[-0.04em] text-ink">85.8</span>
            <span className="mb-1 rounded-full bg-brand-700/10 px-2 py-0.5 text-[9.5px] font-bold text-brand-800">+2.5 pts</span>
          </div>
        </div>
        <span className="flex size-8 items-center justify-center rounded-xl border border-gold-500/20 bg-white/70 text-gold-600">
          <Scale className="size-4" />
        </span>
      </div>

      <div className="relative mt-3.5 space-y-2">
        {[
          { name: 'Aranya Bank', score: 90, width: '90%' },
          { name: 'Meridian Bank', score: 88, width: '88%' },
          { name: 'Northstar SFB', score: 86, width: '86%' },
          { name: 'Sagar Commercial', score: 79, width: '79%' },
        ].map((row) => (
          <div key={row.name} className="flex items-center gap-2.5">
            <span className="w-[92px] shrink-0 truncate text-[10px] font-bold text-ink/70">{row.name}</span>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink/[0.08]">
              <div
                className={cn('h-full rounded-full', row.score >= 85 ? 'bg-brand-600' : 'bg-gold-500')}
                style={{ width: row.width }}
              />
            </div>
            <span className="tabular w-6 text-right text-[10px] font-extrabold text-ink">{row.score}</span>
          </div>
        ))}
      </div>

      <div className="relative mt-3.5 flex items-center justify-between rounded-xl border border-gold-500/15 bg-white/65 px-3 py-2">
        <span className="text-[10px] font-bold text-ink/65">Open RFIs · 7</span>
        <span className="text-[10px] font-bold text-ink/65">Flagged VPA tokens · 1,208</span>
        <span className="flex items-center gap-1 text-[9.5px] font-extrabold text-gold-600">
          <EyeOff className="size-3" /> No PII
        </span>
      </div>
    </div>
  );
}

const PORTAL_CARDS = [
  {
    eyebrow: '01 · Customer portal',
    title: 'Your KYC, your consent',
    description: 'A single, calm place to see how every bank sees you — and to decide what each may share.',
    bullets: [
      'Masked KYC status across every linked bank',
      'Complete Re-KYC once; share an attestation token, not documents',
      'Purpose-level DPDP consent toggles with a personal access ledger',
    ],
    route: '/customer',
    cta: 'Enter customer portal',
    preview: <PortalPreviewCustomer />,
  },
  {
    eyebrow: '02 · Principal Officer desk',
    title: 'See across silos. Hold no raw data.',
    description: 'The AML command centre for a bank’s Principal Officer — cross-bank patterns, tokenised trails, decisive controls.',
    bullets: [
      'Real-time cross-bank AML alerts with explainable risk scores',
      'Dynamic thresholds, blind remittance screening and Negative UPI Registry Hold / Block',
      'Auto-assembled FIU-IND Section 12A RFI response packages',
    ],
    route: '/bank',
    cta: 'Enter Principal Officer desk',
    preview: <PortalPreviewBank />,
  },
  {
    eyebrow: '03 · FIU-IND oversight',
    title: 'Supervise the system, not the citizen.',
    description: 'Macro-level supervision of participating banks, built on aggregates and counts — never individual records.',
    bullets: [
      'Live compliance scores across every participating bank',
      'Open RFIs, overdue responses and flagged VPA counts in aggregate',
      'Issue Section 12A RFIs that land straight on a bank’s desk',
    ],
    route: '/admin',
    cta: 'Enter oversight portal',
    preview: <PortalPreviewAdmin />,
  },
];

const STEPS = [
  {
    number: '01',
    icon: Database,
    title: 'Tokenise at source',
    body: 'Each bank turns identifiers into salted tokens inside its own vault. Raw PAN, Aadhaar and full transaction history never leave.',
    tag: 'raw PAN  →  HMAC-SHA256  →  CUST-8F3A-2C91',
  },
  {
    number: '02',
    icon: Network,
    title: 'Match on blind tokens',
    body: 'The matching layer compares tokens, amount bands and timestamps across banks. There is no central mapping table to leak or reverse.',
    tag: 'counterparty token  ↔  bank token  ↔  time window',
  },
  {
    number: '03',
    icon: Zap,
    title: 'Score tokenised signals',
    body: 'Rules and risk models surface cross-bank typologies — smurfing, layering, mule rings and round-tripping — with explainable factor weights.',
    tag: 'structuring  +32  ·  cross-bank velocity  +26  ·  counterparty risk  +18',
  },
  {
    number: '04',
    icon: SlidersHorizontal,
    title: 'Act with consent',
    body: 'Banks act on alerts, customers control purpose-level sharing, and FIU-IND sees only aggregates. Every access is written to a personal ledger.',
    tag: 'purpose  →  retention  →  consent receipt  →  revoke',
  },
];

const ARCHITECTURE_LAYERS = [
  {
    icon: Database,
    title: 'Source vaults',
    subtitle: 'Aranya · Meridian · Sagar · Northstar private environments',
    badge: 'Raw data stays here',
    flow: 'token + amount band + timestamp',
  },
  {
    icon: Network,
    title: 'Tokenisation & blind matching',
    subtitle: 'Salted HMAC-SHA256 tokens · no central reverse map',
    badge: 'Tokens only',
    flow: 'explainable risk signals — no PII',
  },
  {
    icon: UserRound,
    title: 'Policy & risk engine',
    subtitle: 'Purpose-level consent, dynamic thresholds, remittance rules',
    badge: 'Consent-aware',
    flow: 'aggregates + tokenised case refs',
  },
  {
    icon: Scale,
    title: 'Oversight & action',
    subtitle: 'Bank desks act · FIU-IND supervises · customers stay in control',
    badge: 'Aggregates + 12A RFIs',
    flow: '',
  },
];

const TRUST_POINTS = [
  {
    icon: Fingerprint,
    title: 'Tokenised identifiers',
    body: 'Salted HMAC-SHA256 tokens with per-bank salts. No global mapping table exists, so there is nothing central to reverse or leak.',
  },
  {
    icon: EyeOff,
    title: 'No raw data at the core',
    body: 'The matching layer only sees tokens, amount bands, timestamps and bank tokens — never names, PAN, Aadhaar or documents.',
  },
  {
    icon: SlidersHorizontal,
    title: 'Purpose-level DPDP consent',
    body: 'Every share is bound to a purpose, a retention window and a receipt the customer can revoke without asking a bank.',
  },
  {
    icon: Scale,
    title: 'Aggregate-only oversight',
    body: 'Regulators track compliance scores, counts and RFI timeliness. Individual customer records stay out of the oversight view.',
  },
];

export function Landing() {
  return (
    <div className="min-h-dvh overflow-x-clip bg-[#f5f1e7] text-ink">
      <section className="relative overflow-hidden bg-forest-950 text-[#f7f2e6]">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute -right-40 -top-48 size-[680px] rounded-full bg-[radial-gradient(closest-side,rgba(33,134,115,0.36),transparent)] blur-2xl" />
          <div className="absolute -left-40 top-1/3 size-[560px] rounded-full bg-[radial-gradient(closest-side,rgba(220,169,74,0.13),transparent)] blur-2xl" />
          <div className="absolute inset-0 bg-blueprint opacity-[0.35] [mask-image:linear-gradient(to_bottom,black,transparent_82%)]" />
        </div>

        <header className="relative z-20 mx-auto flex h-20 w-full max-w-[1240px] items-center justify-between px-5 sm:px-6 lg:px-8">
          <Link to="/" aria-label="KavachKYC home" className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-300/60">
            <Logo dark size={34} wordmarkClassName="text-[21px]" />
          </Link>
          <nav className="hidden items-center gap-8 lg:flex" aria-label="Landing navigation">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="text-[13px] font-semibold text-white/58 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-300/60 rounded-md"
              >
                {link.label}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-2.5">
            <Link to="/customer" className={buttonClasses('glass', 'md', 'hidden sm:inline-flex')}>
              Customer view
            </Link>
            <Link to="/bank" className={buttonClasses('gold', 'md')}>
              Open live demo
              <ArrowUpRight className="size-4" strokeWidth={2.4} />
            </Link>
          </div>
        </header>

        <div className="relative z-10 mx-auto grid w-full max-w-[1240px] items-center gap-14 px-5 pb-20 pt-10 sm:px-6 lg:grid-cols-[1.04fr_0.96fr] lg:gap-12 lg:px-8 lg:pb-24 lg:pt-16">
          <div>
            <span className="inline-flex items-center gap-2.5 rounded-full border border-white/[0.12] bg-white/[0.045] px-3.5 py-1.5 text-[10.5px] font-bold uppercase tracking-[0.16em] text-gold-200">
              <span className="size-1.5 rounded-full bg-gold-300" />
              Sovereign-grade RegTech · Built for India
            </span>

            <h1 className="mt-7 font-display text-[47px] font-medium leading-[0.98] tracking-[-0.038em] text-[#fbf7ec] sm:text-[62px] lg:text-[70px] xl:text-[78px]">
              One customer.
              <br />
              Many banks.
              <br />
              <span className="font-light italic text-gold-300">Zero raw data</span> shared.
            </h1>

            <p className="mt-6 max-w-[565px] text-[15.5px] leading-[1.72] text-white/62 sm:text-[16.5px]">
              KavachKYC links KYC updates and cross-bank AML signals using tokenised identifiers — so banks, RBI and FIU-IND can
              act on patterns without ever exchanging raw customer data.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link to="/bank" className={buttonClasses('gold', 'lg', 'group')}>
                Open live demo
                <ArrowUpRight className="size-[17px] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" strokeWidth={2.3} />
              </Link>
              <a href="#how-it-works" className={buttonClasses('glass', 'lg')}>
                See how the blind layer works
                <ChevronRight className="size-4 rotate-90" />
              </a>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-[12px] font-semibold text-white/44">
              <span className="inline-flex items-center gap-1.5">
                <Check className="size-3.5 text-gold-300" strokeWidth={2.6} /> DPDP Act 2023 aligned
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="size-3.5 text-gold-300" strokeWidth={2.6} /> PMLA / Section 12A ready
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="size-3.5 text-gold-300" strokeWidth={2.6} /> Synthetic demo data
              </span>
            </div>
          </div>

          <HeroDiagram />
        </div>

        <div className="relative z-10 border-t border-white/[0.09]">
          <div className="mx-auto grid w-full max-w-[1240px] grid-cols-2 gap-x-6 gap-y-8 px-5 py-9 sm:px-6 lg:grid-cols-4 lg:px-8">
            {[
              { value: '0', label: 'raw identifiers in the matching layer' },
              { value: '3', label: 'isolated portals, one consent fabric' },
              { value: '1,208', label: 'flagged VPA tokens tracked in aggregate' },
              { value: '100%', label: 'consent actions written to a personal ledger' },
            ].map((stat) => (
              <div key={stat.label} className="min-w-0">
                <p className="font-display text-[36px] font-medium leading-none tracking-[-0.03em] text-gold-300 sm:text-[42px]">{stat.value}</p>
                <p className="mt-2.5 max-w-[210px] text-[12px] font-medium leading-[1.5] text-white/46">{stat.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="portals" className="scroll-mt-6 bg-[#f5f1e7] py-20 lg:py-28">
        <div className="mx-auto w-full max-w-[1240px] px-5 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-[720px]">
              <p className="flex items-center gap-3 text-[11px] font-extrabold uppercase tracking-[0.18em] text-brand-700">
                <span className="h-px w-8 bg-brand-700/45" />
                Three portals. One blind fabric.
              </p>
              <h2 className="mt-4 font-display text-[36px] font-medium leading-[1.06] tracking-[-0.03em] text-ink sm:text-[46px] lg:text-[52px]">
                Every stakeholder gets a purpose-built view.
              </h2>
            </div>
            <p className="max-w-[360px] text-[14px] leading-[1.7] text-muted lg:pb-1.5">
              Customers control sharing. Principal Officers act on risk. FIU-IND supervises the system. None of them needs raw
              customer data in the middle.
            </p>
          </div>

          <div className="mt-11 grid gap-6 lg:grid-cols-3">
            {PORTAL_CARDS.map((card) => (
              <Link
                key={card.route}
                to={card.route}
                className="group flex flex-col rounded-[28px] border border-line bg-[#fffefb] p-3.5 shadow-[0_1px_2px_rgba(10,32,27,0.03)] transition-all duration-300 hover:-translate-y-1.5 hover:border-line-strong hover:shadow-float focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f5f1e7]"
              >
                {card.preview}
                <div className="flex flex-1 flex-col px-3 pb-3 pt-6 sm:px-4">
                  <p className="text-[10.5px] font-extrabold uppercase tracking-[0.16em] text-brand-700">{card.eyebrow}</p>
                  <h3 className="mt-2.5 font-display text-[27px] font-medium leading-[1.08] tracking-[-0.025em] text-ink">{card.title}</h3>
                  <p className="mt-2.5 text-[13px] leading-[1.65] text-muted">{card.description}</p>
                  <ul className="mt-5 space-y-2.5">
                    {card.bullets.map((bullet) => (
                      <li key={bullet} className="flex items-start gap-2.5 text-[12.5px] font-medium leading-[1.55] text-ink-soft">
                        <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700">
                          <Check className="size-2.5" strokeWidth={3} />
                        </span>
                        {bullet}
                      </li>
                    ))}
                  </ul>
                  <span className="mt-7 inline-flex items-center gap-2 text-[12.5px] font-extrabold text-ink transition-colors group-hover:text-brand-700">
                    {card.cta}
                    <span className="flex size-7 items-center justify-center rounded-full border border-line bg-white transition-all duration-200 group-hover:border-brand-700 group-hover:bg-brand-700 group-hover:text-white">
                      <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" strokeWidth={2.3} />
                    </span>
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section id="how-it-works" className="relative scroll-mt-6 overflow-hidden bg-forest-900 py-20 text-[#f7f2e6] lg:py-28">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute right-0 top-0 h-[420px] w-[560px] bg-[radial-gradient(closest-side,rgba(220,169,74,0.12),transparent)]" />
          <div className="absolute inset-0 bg-blueprint opacity-20" />
        </div>
        <div className="relative mx-auto w-full max-w-[1240px] px-5 sm:px-6 lg:px-8">
          <div className="max-w-[760px]">
            <p className="flex items-center gap-3 text-[11px] font-extrabold uppercase tracking-[0.18em] text-gold-300">
              <span className="h-px w-8 bg-gold-300/50" />
              How the blind layer works
            </p>
            <h2 className="mt-4 font-display text-[36px] font-medium leading-[1.06] tracking-[-0.03em] sm:text-[46px] lg:text-[52px]">
              Privacy isn’t a policy.
              <br />
              It’s the <span className="font-light italic text-gold-300">architecture.</span>
            </h2>
            <p className="mt-5 max-w-[610px] text-[14.5px] leading-[1.72] text-white/55">
              Instead of pooling raw records in a central honeypot, KavachKYC moves only what is needed to make a decision: a
              token, an amount band, a timestamp. Here is the journey.
            </p>
          </div>

          <div className="mt-14 grid gap-x-6 gap-y-10 md:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, index) => {
              const Icon = step.icon;
              return (
                <div
                  key={step.number}
                  className={cn(
                    'group relative border-t border-white/[0.13] pt-7 transition-colors',
                    index === 0 && 'lg:border-t-gold-300/60',
                  )}
                >
                  <span className="absolute -top-[5px] left-0 size-[9px] rounded-full border-2 border-forest-900 bg-white/25 transition group-hover:bg-gold-300" />
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] font-semibold tracking-[0.12em] text-white/32">{step.number}</span>
                    <span className="flex size-10 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.055] text-gold-200 transition group-hover:border-gold-300/35 group-hover:bg-gold-400/12">
                      <Icon className="size-[18px]" strokeWidth={2} />
                    </span>
                  </div>
                  <h3 className="mt-6 font-display text-[25px] font-medium leading-[1.1] tracking-[-0.02em] text-[#fbf7ec]">{step.title}</h3>
                  <p className="mt-3 text-[13px] leading-[1.7] text-white/53">{step.body}</p>
                  <p className="mt-5 rounded-xl border border-white/[0.07] bg-forest-950/45 px-3 py-2.5 font-mono text-[10px] leading-[1.65] text-gold-200/70">
                    {step.tag}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="mt-14 flex flex-col items-start justify-between gap-4 rounded-2xl border border-white/[0.09] bg-white/[0.04] px-5 py-4 sm:flex-row sm:items-center">
            <p className="flex items-center gap-2.5 text-[13px] font-semibold text-white/72">
              <LockKeyhole className="size-4 shrink-0 text-gold-300" />
              A central honeypot would become the single biggest target in Indian banking. So we didn’t build one.
            </p>
            <a
              href="#architecture"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg text-[12.5px] font-bold text-gold-200 transition hover:text-gold-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-300/60"
            >
              See the reference architecture <ArrowRight className="size-3.5" />
            </a>
          </div>
        </div>
      </section>

      <section id="architecture" className="scroll-mt-6 bg-[#f5f1e7] py-20 lg:py-28">
        <div className="mx-auto grid w-full max-w-[1240px] items-center gap-12 px-5 sm:px-6 lg:grid-cols-[0.92fr_1.08fr] lg:gap-16 lg:px-8">
          <div>
            <p className="flex items-center gap-3 text-[11px] font-extrabold uppercase tracking-[0.18em] text-brand-700">
              <span className="h-px w-8 bg-brand-700/45" />
              Blind by design
            </p>
            <h2 className="mt-4 font-display text-[36px] font-medium leading-[1.06] tracking-[-0.03em] text-ink sm:text-[46px] lg:text-[48px]">
              A central honeypot —
              <br />
              <span className="italic text-brand-700">without the honeypot.</span>
            </h2>
            <p className="mt-5 max-w-[520px] text-[14.5px] leading-[1.75] text-muted">
              Traditional fraud platforms ask every bank to ship customer data into one shared lake. KavachKYC flips that: raw
              data stays home, and a narrow blind layer carries only what a decision needs.
            </p>

            <div className="mt-8 space-y-6">
              {TRUST_POINTS.map((point) => {
                const Icon = point.icon;
                return (
                  <div key={point.title} className="flex gap-4">
                    <span className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-2xl border border-line bg-white text-brand-700 shadow-soft">
                      <Icon className="size-[18px]" strokeWidth={2} />
                    </span>
                    <div>
                      <h3 className="text-[14px] font-extrabold tracking-[-0.01em] text-ink">{point.title}</h3>
                      <p className="mt-1 max-w-[470px] text-[13px] leading-[1.68] text-muted">{point.body}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="relative">
            <div className="pointer-events-none absolute -inset-6 rounded-[44px] bg-[radial-gradient(closest-side,rgba(14,111,94,0.14),transparent_75%)] blur-xl" />
            <div className="relative overflow-hidden rounded-[30px] border border-white/[0.08] bg-forest-950 p-5 text-[#f7f2e6] shadow-float sm:p-7">
              <div className="pointer-events-none absolute inset-0 bg-blueprint opacity-30" />
              <div className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-[radial-gradient(closest-side,rgba(33,134,115,0.35),transparent)]" />
              <div className="relative flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <LogoMark size={26} />
                  <span className="text-[12px] font-bold tracking-[-0.01em] text-white/85">KavachKYC reference architecture</span>
                </div>
                <span className="rounded-full border border-white/12 bg-white/[0.05] px-2.5 py-1 font-mono text-[9.5px] font-semibold uppercase tracking-[0.1em] text-white/45">
                  blind by default
                </span>
              </div>

              <div className="relative mt-6">
                {ARCHITECTURE_LAYERS.map((layer, index) => {
                  const Icon = layer.icon;
                  return (
                    <div key={layer.title}>
                      <div className="flex items-center gap-3.5 rounded-[20px] border border-white/[0.1] bg-white/[0.055] p-3.5 transition hover:border-gold-300/25 hover:bg-white/[0.075] sm:p-4">
                        <span className="hidden size-7 shrink-0 items-center justify-center rounded-lg bg-white/[0.07] font-mono text-[10px] font-semibold text-white/40 sm:flex">
                          0{index + 1}
                        </span>
                        <span
                          className={cn(
                            'flex size-10 shrink-0 items-center justify-center rounded-2xl',
                            index === 0 && 'bg-brand-400/16 text-brand-200',
                            index === 1 && 'bg-gold-400/16 text-gold-200',
                            index === 2 && 'bg-[#8aa4d8]/15 text-[#b8c9eb]',
                            index === 3 && 'bg-[#dea184]/15 text-[#f0b89d]',
                          )}
                        >
                          <Icon className="size-[18px]" strokeWidth={2} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px] font-bold text-white/92">{layer.title}</p>
                          <p className="mt-0.5 text-[11.5px] leading-[1.45] text-white/42">{layer.subtitle}</p>
                        </div>
                        <span className="hidden shrink-0 rounded-full border border-white/10 bg-forest-950/55 px-2.5 py-1 text-[9.5px] font-bold text-white/62 md:inline-flex">
                          {layer.badge}
                        </span>
                      </div>
                      {layer.flow ? (
                        <div className="flex h-8 items-center pl-[36px] sm:pl-[48px]">
                          <span className="h-full w-px border-l border-dashed border-white/20" />
                          <span className="ml-3 font-mono text-[9.5px] tracking-[0.02em] text-white/32">{layer.flow}</span>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>

              <div className="relative mt-6 grid grid-cols-3 gap-2.5 border-t border-white/[0.09] pt-5">
                {[
                  { label: 'Token scheme', value: 'HMAC-SHA256' },
                  { label: 'Raw PII at core', value: 'None' },
                  { label: 'Oversight view', value: 'Aggregates' },
                ].map((item) => (
                  <div key={item.label}>
                    <p className="text-[9.5px] font-bold uppercase tracking-[0.12em] text-white/32">{item.label}</p>
                    <p className="mt-1 font-mono text-[11px] font-semibold text-gold-200/85">{item.value}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-[#f5f1e7] pb-20 lg:pb-28">
        <div className="mx-auto w-full max-w-[1240px] px-5 sm:px-6 lg:px-8">
          <div className="relative overflow-hidden rounded-[32px] bg-forest-900 px-6 py-10 text-[#f7f2e6] shadow-float sm:px-10 sm:py-12 lg:px-14 lg:py-14">
            <div className="pointer-events-none absolute inset-0 bg-blueprint opacity-20" />
            <div className="pointer-events-none absolute -right-10 -top-24 size-[440px] rounded-full bg-[radial-gradient(closest-side,rgba(220,169,74,0.2),transparent)]" />
            <LogoMark size={320} className="pointer-events-none absolute -bottom-24 -right-6 hidden opacity-[0.07] lg:block" />

            <div className="relative flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-end">
              <div className="max-w-[600px]">
                <p className="flex items-center gap-2 text-[10.5px] font-extrabold uppercase tracking-[0.18em] text-gold-300">
                  <Sparkles className="size-3.5" /> Explore all three portals
                </p>
                <h2 className="mt-4 font-display text-[34px] font-medium leading-[1.06] tracking-[-0.03em] sm:text-[44px]">
                  Open a portal. Make a decision.
                  <br />
                  <span className="font-light italic text-gold-300">Reset the demo anytime.</span>
                </h2>
                <p className="mt-4 max-w-[510px] text-[14px] leading-[1.7] text-white/55">
                  Every persona is one click away. Change a consent toggle as the customer, escalate an alert as the Principal
                  Officer, then watch it surface as the regulator.
                </p>
              </div>

              <div className="flex w-full flex-col gap-2.5 sm:w-auto">
                <Link to="/bank" className={buttonClasses('gold', 'lg', 'w-full sm:w-[280px]')}>
                  <UserRound className="size-4" /> Enter as Principal Officer
                </Link>
                <Link to="/customer" className={buttonClasses('glass', 'lg', 'w-full sm:w-[280px]')}>
                  <RefreshCw className="size-4" /> Enter as Customer
                </Link>
                <Link to="/admin" className={buttonClasses('glass', 'lg', 'w-full sm:w-[280px]')}>
                  <Scale className="size-4" /> Enter FIU-IND oversight
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-line bg-[#f0ece1]">
        <div className="mx-auto flex w-full max-w-[1240px] flex-col gap-8 px-5 py-10 sm:px-6 lg:flex-row lg:items-start lg:justify-between lg:px-8">
          <div className="max-w-[360px]">
            <Logo size={30} wordmarkClassName="text-[19px]" />
            <p className="mt-3.5 text-[12.5px] leading-[1.65] text-muted">
              A privacy-first RegTech prototype for consent-led Re-KYC and cross-bank AML intelligence.
            </p>
          </div>
          <div className="flex gap-12 text-[12.5px]">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-faint">Portals</p>
              <div className="mt-3 flex flex-col gap-2.5 font-semibold text-ink-soft">
                <Link to="/customer" className="transition hover:text-brand-700">Customer</Link>
                <Link to="/bank" className="transition hover:text-brand-700">Principal Officer</Link>
                <Link to="/admin" className="transition hover:text-brand-700">FIU-IND oversight</Link>
              </div>
            </div>
            <div className="max-w-[300px]">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-faint">Prototype note</p>
              <p className="mt-3 text-[12px] leading-[1.65] text-muted">
                Independent concept demo. Not affiliated with RBI, FIU-IND or any bank. All institutions, people, alerts and
                identifiers shown are synthetic.
              </p>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
