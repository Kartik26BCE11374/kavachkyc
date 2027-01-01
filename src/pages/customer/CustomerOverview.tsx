import { useSearchParams, Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  ChevronRight,
  Clock,
  Fingerprint,
  Landmark,
  LockKeyhole,
  Scale,
  ShieldCheck,
  SlidersHorizontal,
  UserRound,
} from 'lucide-react';
import { useAppStore } from '../../store/AppStore';
import { BANK_MAP } from '../../data/banks';
import { Badge } from '../../components/ui/Badge';
import { buttonClasses } from '../../components/ui/Button';
import { BankMark } from '../../components/brand/Brand';
import { cn, dueMeta, formatDate, timeAgo } from '../../lib/utils';
import { KYC_STATUS_META } from './kycMeta';
import { RekycModal } from './RekycModal';

function todayLabel(): string {
  return new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: '2-digit', month: 'long' }).format(new Date());
}

export function CustomerOverview() {
  const { state } = useAppStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const rekycOpen = searchParams.get('rekyc') === '1';

  const openRekyc = () => {
    const next = new URLSearchParams(searchParams);
    next.set('rekyc', '1');
    setSearchParams(next);
  };
  const closeRekyc = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('rekyc');
    setSearchParams(next, { replace: true });
  };

  const verifiedCount = state.linkedBanks.filter((link) => link.status === 'verified').length;
  const pendingCount = state.linkedBanks.length - verifiedCount;
  const activeConsents = state.consents.filter((consent) => consent.active).length;
  const pendingLinks = state.linkedBanks.filter((link) => link.status !== 'verified');
  const pendingNames = pendingLinks.map((link) => BANK_MAP[link.bankId].name).join(' and ');
  const recentEvents = [...state.accessLedger].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()).slice(0, 3);

  return (
    <div className="page-enter space-y-6">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-[760px]">
          <p className="text-[10.5px] font-extrabold uppercase tracking-[0.17em] text-brand-700">
            Customer portal · {todayLabel()}
          </p>
          <h1 className="mt-2.5 font-display text-[36px] font-medium leading-[1.02] tracking-[-0.032em] text-ink sm:text-[44px]">
            Namaste, {state.customer.firstName}.
          </h1>
          <p className="mt-3 max-w-[640px] text-[14px] leading-[1.7] text-muted">
            {pendingCount > 0 ? (
              <>
                Your identity is verified at <span className="font-semibold text-ink-soft">{verifiedCount} of {state.linkedBanks.length}</span>{' '}
                linked banks. {pendingNames} needs a periodic Re-KYC refresh — you can complete it once, here.
              </>
            ) : (
              <>
                Your identity is verified at <span className="font-semibold text-ink-soft">all {state.linkedBanks.length}</span>{' '}
                linked banks. You’re all caught up — and your consent stays in your hands.
              </>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link to="/customer/consent" className={buttonClasses('secondary', 'md')}>
            <SlidersHorizontal className="size-4" /> Manage consent
          </Link>
          {pendingCount > 0 ? (
            <button type="button" onClick={openRekyc} className={buttonClasses('primary', 'md')}>
              <ShieldCheck className="size-4" /> Start Re-KYC
            </button>
          ) : (
            <span className={buttonClasses('soft', 'md', 'cursor-default')}>
              <ShieldCheck className="size-4" /> All banks verified
            </span>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-[22px] border border-line bg-white p-5 shadow-card">
          <div className="flex items-center justify-between">
            <span className="flex size-9 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
              <Building2 className="size-[18px]" strokeWidth={2.1} />
            </span>
            <span className="text-[10.5px] font-bold uppercase tracking-[0.13em] text-faint">Linked</span>
          </div>
          <p className="mt-5 font-display text-[34px] font-semibold leading-none tracking-[-0.03em] text-ink">
            {state.linkedBanks.length}
          </p>
          <p className="mt-2 text-[12.5px] font-medium leading-snug text-muted">Banks linked to your KYC vault</p>
        </div>

        <div className="rounded-[22px] border border-line bg-white p-5 shadow-card">
          <div className="flex items-center justify-between">
            <span className="flex size-9 items-center justify-center rounded-xl bg-[#EAF0FA] text-info">
              <ShieldCheck className="size-[18px]" strokeWidth={2.1} />
            </span>
            <span className="text-[10.5px] font-bold uppercase tracking-[0.13em] text-faint">KYC health</span>
          </div>
          <p className="mt-5 font-display text-[34px] font-semibold leading-none tracking-[-0.03em] text-ink">
            {verifiedCount} <span className="text-[22px] font-normal text-faint">/ {state.linkedBanks.length}</span>
          </p>
          <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-ink/[0.07]">
            <div
              className="h-full rounded-full bg-brand-600 transition-all duration-500"
              style={{ width: `${(verifiedCount / state.linkedBanks.length) * 100}%` }}
            />
          </div>
          <p className="mt-2 text-[12.5px] font-medium leading-snug text-muted">
            {pendingCount > 0 ? `${pendingCount} bank needs a Re-KYC refresh` : 'Verified across every linked bank'}
          </p>
        </div>

        <div className="rounded-[22px] border border-line bg-white p-5 shadow-card">
          <div className="flex items-center justify-between">
            <span className="flex size-9 items-center justify-center rounded-xl bg-gold-100 text-gold-600">
              <SlidersHorizontal className="size-[18px]" strokeWidth={2.1} />
            </span>
            <span className="text-[10.5px] font-bold uppercase tracking-[0.13em] text-faint">DPDP consent</span>
          </div>
          <p className="mt-5 font-display text-[34px] font-semibold leading-none tracking-[-0.03em] text-ink">
            {activeConsents} <span className="text-[22px] font-normal text-faint">/ {state.consents.length}</span>
          </p>
          <p className="mt-2 text-[12.5px] font-medium leading-snug text-muted">
            Purposes active · {state.consents.length - activeConsents} optional sharing paused
          </p>
        </div>

        <div className="relative overflow-hidden rounded-[22px] bg-forest-900 p-5 text-[#f7f2e6] shadow-card">
          <div className="pointer-events-none absolute inset-0 bg-blueprint opacity-25" />
          <div className="pointer-events-none absolute -right-8 -top-10 size-32 rounded-full bg-gold-400/15 blur-2xl" />
          <div className="relative flex items-center justify-between">
            <span className="flex size-9 items-center justify-center rounded-xl bg-gold-400/15 text-gold-300">
              <LockKeyhole className="size-[18px]" strokeWidth={2.1} />
            </span>
            <span className="text-[10.5px] font-bold uppercase tracking-[0.13em] text-white/35">Privacy shield</span>
          </div>
          <p className="relative mt-5 font-display text-[34px] font-semibold leading-none tracking-[-0.03em] text-gold-300">0</p>
          <p className="relative mt-2 text-[12.5px] font-medium leading-snug text-white/55">
            Raw documents exchanged between banks
          </p>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.42fr_1fr]">
        <div className="space-y-6">
          <section className="overflow-hidden rounded-[24px] border border-line bg-white shadow-card">
            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
              <div>
                <h2 className="text-[15px] font-extrabold tracking-[-0.015em] text-ink">Linked banks & KYC status</h2>
                <p className="mt-0.5 text-[12px] text-muted">Masked references only — your identifiers stay vaulted.</p>
              </div>
              <Link
                to="/customer/kyc"
                className="inline-flex shrink-0 items-center gap-1 rounded-lg text-[12px] font-bold text-brand-700 transition hover:text-brand-800"
              >
                My KYC <ChevronRight className="size-3.5" />
              </Link>
            </div>

            <div className="divide-y divide-line">
              {state.linkedBanks.map((link) => {
                const bank = BANK_MAP[link.bankId];
                const meta = KYC_STATUS_META[link.status];
                const due = link.rekycDueAt ? dueMeta(link.rekycDueAt) : null;
                const verified = link.status === 'verified';
                return (
                  <div key={link.bankId} className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:px-6">
                    <div className="flex min-w-0 flex-1 items-center gap-3.5">
                      <BankMark bankId={link.bankId} size="md" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-[13.5px] font-extrabold tracking-[-0.01em] text-ink">{bank.name}</p>
                          <Badge tone={meta.tone} dot>
                            {meta.label}
                          </Badge>
                        </div>
                        <p className="mt-1 text-[12px] text-muted">
                          {bank.type} · <span className="font-mono text-[11px] text-ink-soft">{link.maskedRef}</span>
                        </p>
                        <p className="mt-0.5 flex items-center gap-1.5 text-[11.5px] text-muted">
                          {verified ? (
                            <>
                              <Clock className="size-3" /> Last verified {formatDate(link.lastVerifiedAt)} · valid until{' '}
                              {formatDate(link.validUntil)}
                            </>
                          ) : due ? (
                            <span className="font-semibold text-warn">
                              Periodic Re-KYC due in {Math.max(due.days, 0)} days · last verified {formatDate(link.lastVerifiedAt)}
                            </span>
                          ) : (
                            <>Last verified {formatDate(link.lastVerifiedAt)}</>
                          )}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2 pl-[54px] sm:pl-0">
                      {verified ? (
                        <Link to="/customer/kyc" className={buttonClasses('secondary', 'sm')}>
                          View details
                        </Link>
                      ) : (
                        <button type="button" onClick={openRekyc} className={buttonClasses('primary', 'sm')}>
                          Complete Re-KYC <ArrowRight className="size-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-start gap-2.5 border-t border-line bg-paper/45 px-5 py-3.5 text-[12px] leading-relaxed text-muted sm:px-6">
              <Fingerprint className="mt-0.5 size-4 shrink-0 text-brand-700" />
              <p>
                A bank refresh shares a signed <span className="font-semibold text-ink-soft">KYC_VERIFIED</span> attestation token. Raw
                documents and identifiers never cross between banks.
              </p>
            </div>
          </section>

          <section className="rounded-[24px] border border-line bg-white p-5 shadow-card sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-[15px] font-extrabold tracking-[-0.015em] text-ink">How one refresh reaches every bank</h2>
                <p className="mt-0.5 text-[12px] text-muted">You verify once. KavachKYC carries the proof, not your papers.</p>
              </div>
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              {[
                {
                  step: '01',
                  title: 'Verify once',
                  body: 'Confirm your details are current in your primary bank’s vault.',
                },
                {
                  step: '02',
                  title: 'Sign an attestation',
                  body: 'A KYC_VERIFIED token is signed against your customer token.',
                },
                {
                  step: '03',
                  title: 'Selected banks refresh',
                  body: 'They receive the proof — never a copy of your documents.',
                },
              ].map((item) => (
                <div key={item.step} className="rounded-2xl border border-line bg-paper/40 p-4">
                  <span className="font-mono text-[10.5px] font-bold tracking-[0.12em] text-brand-700">{item.step}</span>
                  <p className="mt-2 text-[13px] font-extrabold text-ink">{item.title}</p>
                  <p className="mt-1 text-[12px] leading-[1.6] text-muted">{item.body}</p>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="space-y-6">
          <section className="relative overflow-hidden rounded-[24px] bg-forest-950 p-5 text-[#f7f2e6] shadow-card sm:p-6">
            <div className="pointer-events-none absolute inset-0 bg-blueprint opacity-30" />
            <div className="relative flex items-start justify-between gap-3">
              <div>
                <p className="flex items-center gap-2 text-[10.5px] font-extrabold uppercase tracking-[0.16em] text-gold-300">
                  <Fingerprint className="size-3.5" /> Shared across the blind layer
                </p>
                <h2 className="mt-2 font-display text-[25px] font-medium leading-tight tracking-[-0.025em] text-[#fbf7ec]">
                  What banks actually receive
                </h2>
              </div>
              <LockKeyhole className="size-5 shrink-0 text-white/30" />
            </div>

            <div className="relative mt-5 rounded-2xl border border-white/[0.08] bg-forest-900/70 p-4 font-mono text-[11.5px] leading-relaxed">
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-white/38">customer_token</span>
                  <span className="text-right font-semibold text-gold-200">{state.customer.token}</span>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <span className="text-white/38">kyc_attestation</span>
                  <span className="font-semibold text-brand-200">VERIFIED · signed</span>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <span className="text-white/38">valid_until</span>
                  <span className="font-semibold text-white/80">
                    {formatDate(state.linkedBanks.find((link) => link.status === 'verified')?.validUntil ?? new Date().toISOString())}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <span className="text-white/38">risk_signal</span>
                  <span className="font-semibold text-brand-200">amount band + timestamp</span>
                </div>
              </div>

              <div className="my-4 border-t border-dashed border-white/15" />

              <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#e69a87]">Never shared</p>
              <p className="mt-2 text-[11px] leading-[1.7] text-white/42">
                name · PAN · Aadhaar · mobile · documents · raw transaction history
              </p>
            </div>

            <p className="relative mt-4 text-[11.5px] leading-[1.65] text-white/40">
              This is the complete payload a linked bank receives when your KYC refreshes. There is no reverse mapping table at the
              centre.
            </p>
          </section>

          <section className="rounded-[24px] border border-line bg-white shadow-card">
            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
              <div>
                <h2 className="text-[15px] font-extrabold tracking-[-0.015em] text-ink">Recent access</h2>
                <p className="mt-0.5 text-[12px] text-muted">Every read of your token is recorded.</p>
              </div>
              <Link
                to="/customer/ledger"
                className="inline-flex shrink-0 items-center gap-1 rounded-lg text-[12px] font-bold text-brand-700 transition hover:text-brand-800"
              >
                Full ledger <ChevronRight className="size-3.5" />
              </Link>
            </div>
            <div className="divide-y divide-line">
              {recentEvents.map((event) => {
                const Icon = event.actorType === 'customer' ? UserRound : event.actorType === 'fiu' ? Scale : Landmark;
                return (
                  <div key={event.id} className="flex items-start gap-3 px-5 py-3.5">
                    <span
                      className={cn(
                        'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl',
                        event.actorType === 'customer' && 'bg-brand-50 text-brand-700',
                        event.actorType === 'bank' && 'bg-[#EAF0FA] text-info',
                        event.actorType === 'fiu' && 'bg-gold-100 text-gold-600',
                      )}
                    >
                      <Icon className="size-4" strokeWidth={2.1} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[12.5px] font-bold leading-snug text-ink">{event.action}</p>
                      <p className="mt-0.5 text-[11.5px] text-muted">
                        {event.actor} · {timeAgo(event.at)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>

      <RekycModal open={rekycOpen} onClose={closeRekyc} />
    </div>
  );
}
