import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  Database,
  Fingerprint,
  LockKeyhole,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useAppStore } from '../../store/AppStore';
import { BANK_MAP } from '../../data/banks';
import { Badge } from '../../components/ui/Badge';
import { buttonClasses } from '../../components/ui/Button';
import { BankMark, CustomerAvatar } from '../../components/brand/Brand';
import { cn, dueMeta, formatDate } from '../../lib/utils';
import { KYC_STATUS_META } from './kycMeta';

const CHECKS = [
  { label: 'PAN token match', detail: 'Format validated and matched on a token — full PAN not stored.' },
  { label: 'Aadhaar offline XML', detail: 'Signed offline e-KYC token verified inside the source vault.' },
  { label: 'Liveness & video KYC', detail: 'Video KYC completed with the source bank; result carried as a token.' },
  { label: 'Address proof attestation', detail: 'Utility bill held by the source bank; only the attestation is shared.' },
];

export function CustomerKyc() {
  const { state } = useAppStore();
  const verifiedCount = state.linkedBanks.filter((link) => link.status === 'verified').length;
  const pendingCount = state.linkedBanks.length - verifiedCount;
  const { customer } = state;

  const maskedFields = [
    { label: 'PAN', value: customer.maskedPan },
    { label: 'Aadhaar', value: customer.maskedAadhaar },
    { label: 'Mobile', value: customer.maskedMobile },
    { label: 'Email', value: customer.maskedEmail },
  ];

  return (
    <div className="page-enter space-y-6">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-[760px]">
          <p className="text-[10.5px] font-extrabold uppercase tracking-[0.17em] text-brand-700">Customer portal · My KYC</p>
          <h1 className="mt-2.5 font-display text-[36px] font-medium leading-[1.02] tracking-[-0.032em] text-ink sm:text-[42px]">
            One identity. Every bank in sync.
          </h1>
          <p className="mt-3 max-w-[640px] text-[14px] leading-[1.7] text-muted">
            Your KYC lives in your source bank’s vault. KavachKYC carries only signed attestations and masked references between
            the banks you link.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link to="/customer/consent" className={buttonClasses('secondary', 'md')}>
            Manage sharing
          </Link>
          {pendingCount > 0 ? (
            <Link to="/customer?rekyc=1" className={buttonClasses('primary', 'md')}>
              <RefreshCw className="size-4" /> Complete Re-KYC
            </Link>
          ) : (
            <span className={buttonClasses('soft', 'md', 'cursor-default')}>
              <ShieldCheck className="size-4" /> All banks verified
            </span>
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.08fr_0.92fr]">
        <section className="relative overflow-hidden rounded-[24px] border border-line bg-white p-5 shadow-card sm:p-6">
          <div className="pointer-events-none absolute right-0 top-0 size-48 bg-dot-grid opacity-40 [mask-image:linear-gradient(to_bottom_left,black,transparent)]" />
          <div className="relative flex items-center justify-between gap-3">
            <h2 className="text-[15px] font-extrabold tracking-[-0.015em] text-ink">Identity snapshot</h2>
            <Badge tone="gold" icon={BadgeCheck}>
              VCIP verified
            </Badge>
          </div>

          <div className="relative mt-5 flex flex-wrap items-center gap-4">
            <CustomerAvatar initials={customer.initials} size="lg" className="size-14 text-[17px]" />
            <div className="min-w-0 flex-1">
              <p className="font-display text-[26px] font-semibold leading-tight tracking-[-0.025em] text-ink">{customer.name}</p>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-[12px] text-muted">
                Customer token
                <code className="rounded-lg bg-ink/[0.055] px-2 py-0.5 font-mono text-[11px] font-semibold text-ink-soft">
                  {customer.token}
                </code>
              </p>
            </div>
            <div className="rounded-2xl border border-line bg-paper/50 px-3.5 py-2.5 text-right">
              <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-faint">Verified banks</p>
              <p className="mt-0.5 font-display text-[22px] font-semibold leading-none text-ink">
                {verifiedCount}<span className="text-[15px] font-normal text-faint"> / {state.linkedBanks.length}</span>
              </p>
            </div>
          </div>

          <div className="relative mt-6 grid gap-x-6 gap-y-4 border-t border-line pt-5 sm:grid-cols-2">
            {maskedFields.map((field) => (
              <div key={field.label}>
                <p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-faint">{field.label}</p>
                <p className="mt-1 font-mono text-[13px] font-semibold tracking-[0.01em] text-ink-soft">{field.value}</p>
              </div>
            ))}
          </div>

          <div className="relative mt-6 flex items-start gap-2.5 rounded-2xl border border-line bg-paper/45 px-4 py-3 text-[12px] leading-relaxed text-muted">
            <LockKeyhole className="mt-0.5 size-4 shrink-0 text-brand-700" />
            <p>
              These values are masked at source. Even the KavachKYC matching layer only ever handles your token,{' '}
              <span className="font-mono text-[11px] text-ink-soft">{customer.token}</span>.
            </p>
          </div>
        </section>

        <section className="rounded-[24px] border border-line bg-white p-5 shadow-card sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[15px] font-extrabold tracking-[-0.015em] text-ink">Verification checks</h2>
            <Badge tone="success" dot>
              4 of 4 passed
            </Badge>
          </div>
          <p className="mt-1 text-[12px] text-muted">Completed with your source bank · {formatDate(customer.vcipOn)}</p>

          <div className="mt-5 space-y-4">
            {CHECKS.map((check) => (
              <div key={check.label} className="flex items-start gap-3">
                <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700">
                  <CheckCircle2 className="size-4" strokeWidth={2.3} />
                </span>
                <div>
                  <p className="text-[13px] font-bold text-ink">{check.label}</p>
                  <p className="mt-0.5 text-[12px] leading-[1.55] text-muted">{check.detail}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-5 flex items-start gap-2.5 rounded-2xl bg-forest-900 px-4 py-3.5 text-[11.5px] leading-relaxed text-white/60">
            <Database className="mt-0.5 size-4 shrink-0 text-gold-300" />
            <p>
              Supporting documents stay in the source bank’s vault. Other banks verify the signed attestation, not the paperwork.
            </p>
          </div>
        </section>
      </div>

      <section>
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-[16px] font-extrabold tracking-[-0.015em] text-ink">KYC across your banks</h2>
            <p className="mt-0.5 text-[12.5px] text-muted">Each bank sees the same token and its own signed attestation.</p>
          </div>
          <p className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-muted">
            <Fingerprint className="size-3.5 text-brand-700" /> Token scheme: HMAC-SHA256
          </p>
        </div>

        <div className="mt-4 grid gap-5 lg:grid-cols-3">
          {state.linkedBanks.map((link) => {
            const bank = BANK_MAP[link.bankId];
            const meta = KYC_STATUS_META[link.status];
            const verified = link.status === 'verified';
            const due = link.rekycDueAt ? dueMeta(link.rekycDueAt) : null;
            return (
              <article
                key={link.bankId}
                className={cn(
                  'flex flex-col rounded-[24px] border bg-white p-5 shadow-card',
                  verified ? 'border-line' : 'border-gold-300/80 bg-gradient-to-b from-gold-50/60 to-white',
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <BankMark bankId={link.bankId} size="md" />
                    <div>
                      <h3 className="text-[13.5px] font-extrabold leading-tight tracking-[-0.01em] text-ink">{bank.name}</h3>
                      <p className="mt-0.5 text-[11.5px] text-muted">{bank.type}</p>
                    </div>
                  </div>
                  <Badge tone={meta.tone} dot>
                    {meta.label}
                  </Badge>
                </div>

                <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3.5 rounded-2xl border border-line bg-paper/40 p-3.5">
                  <div>
                    <dt className="text-[10px] font-bold uppercase tracking-[0.13em] text-faint">Bank reference</dt>
                    <dd className="mt-1 font-mono text-[11.5px] font-semibold text-ink-soft">{link.maskedRef}</dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-bold uppercase tracking-[0.13em] text-faint">Attestation</dt>
                    <dd className={cn('mt-1 font-mono text-[11.5px] font-semibold', verified ? 'text-brand-700' : 'text-warn')}>
                      {verified ? 'KYC_VERIFIED' : 'REFRESH_DUE'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-bold uppercase tracking-[0.13em] text-faint">Last verified</dt>
                    <dd className="mt-1 text-[12px] font-semibold text-ink-soft">{formatDate(link.lastVerifiedAt)}</dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-bold uppercase tracking-[0.13em] text-faint">
                      {verified ? 'Valid until' : 'Refresh due'}
                    </dt>
                    <dd className={cn('mt-1 text-[12px] font-semibold', verified ? 'text-ink-soft' : 'text-warn')}>
                      {verified ? formatDate(link.validUntil) : due?.label ?? formatDate(link.validUntil)}
                    </dd>
                  </div>
                </dl>

                {!verified ? (
                  <p className="mt-4 text-[12px] leading-[1.6] text-muted">
                    Refresh once here. {bank.name} will receive a signed attestation token — no documents need to be re-uploaded.
                  </p>
                ) : (
                  <p className="mt-4 flex items-center gap-1.5 text-[12px] font-semibold text-brand-700">
                    <BadgeCheck className="size-4" /> Signed attestation active
                  </p>
                )}

                <div className="mt-5 pt-1">
                  {verified ? (
                    <Link to="/customer/ledger" className={buttonClasses('secondary', 'sm', 'w-full')}>
                      View access history
                    </Link>
                  ) : (
                    <Link to="/customer?rekyc=1" className={buttonClasses('primary', 'sm', 'w-full')}>
                      Complete Re-KYC once <ArrowRight className="size-3.5" />
                    </Link>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
