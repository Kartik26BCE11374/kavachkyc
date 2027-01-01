import { useMemo } from 'react';
import {
  Clock,
  Download,
  LockKeyhole,
  Radar,
  RefreshCw,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import { useAppStore } from '../../store/AppStore';
import { useToast } from '../../components/ui/Toast';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Toggle } from '../../components/ui/Toggle';
import { downloadJson } from '../../lib/download';
import { cn, formatDate, timeAgo } from '../../lib/utils';
import type { Consent, ConsentIcon } from '../../types';

const CONSENT_ICONS: Record<ConsentIcon, LucideIcon> = {
  radar: Radar,
  refresh: RefreshCw,
  send: Send,
  sparkles: Sparkles,
};

const ICON_STYLES: Record<ConsentIcon, string> = {
  radar: 'bg-brand-50 text-brand-700',
  refresh: 'bg-[#EAF0FA] text-info',
  send: 'bg-gold-100 text-gold-600',
  sparkles: 'bg-[#EFECF8] text-[#51438D]',
};

export function CustomerConsent() {
  const { state, toggleConsent } = useAppStore();
  const { toast } = useToast();

  const activeCount = state.consents.filter((consent) => consent.active).length;
  const optionalActive = state.consents.filter((consent) => consent.nonEssential && consent.active).length;

  const consentHistory = useMemo(
    () =>
      state.accessLedger
        .filter((event) => event.category === 'consent')
        .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
        .slice(0, 5),
    [state.accessLedger],
  );

  const handleToggle = (consent: Consent) => {
    const nextActive = !consent.active;
    toggleConsent(consent.id);
    if (consent.id === 'rekyc_sharing' && !nextActive) {
      toast({
        title: 'Re-KYC attestation sharing paused',
        description: 'One-time Re-KYC refresh will stay paused until you re-enable this purpose.',
        tone: 'warn',
      });
      return;
    }
    if (consent.id === 'rekyc_sharing' && nextActive) {
      toast({
        title: 'Re-KYC attestation sharing enabled',
        description: 'You can complete a one-time refresh for pending banks again.',
        tone: 'success',
      });
      return;
    }
    toast({
      title: nextActive ? `Consent granted — ${consent.title}` : `Consent withdrawn — ${consent.title}`,
      description: nextActive
        ? 'You can withdraw it anytime. A receipt has been added to your access ledger.'
        : 'Sharing for this purpose stops immediately. A receipt has been added to your access ledger.',
      tone: nextActive ? 'success' : 'info',
    });
  };

  const downloadReceipt = () => {
    const generatedAt = new Date().toISOString();
    const receipt = {
      receipt_type: 'DPDP_CONSENT_RECEIPT',
      receipt_id: `CONSENT-${state.customer.token}-${Date.now()}`,
      generated_at: generatedAt,
      data_principal: {
        customer_token: state.customer.token,
        masked_identifiers: {
          pan: state.customer.maskedPan,
          aadhaar: state.customer.maskedAadhaar,
          mobile: state.customer.maskedMobile,
          email: state.customer.maskedEmail,
        },
      },
      notice: 'Raw identifiers are not included in this receipt or in the KavachKYC matching layer.',
      consents: state.consents.map((consent) => ({
        purpose_id: consent.id,
        title: consent.title,
        status: consent.active ? 'ACTIVE' : 'PAUSED',
        purpose: consent.purpose,
        data_categories: consent.dataCategories,
        retention: consent.retention,
        recipients: consent.recipients,
        non_essential: consent.nonEssential,
        updated_at: consent.updatedAt,
        if_withdrawn: consent.consequence,
      })),
      ledger_anchor: state.accessLedger[0]?.id ?? null,
    };
    const stamp = new Date().toISOString().slice(0, 10);
    downloadJson(`kavachkyc-consent-receipt-${stamp}.json`, receipt);
    toast({
      title: 'Consent receipt downloaded',
      description: 'Signed with your token and current choices. No raw identifiers are included.',
      tone: 'success',
    });
  };

  return (
    <div className="page-enter space-y-6">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-[760px]">
          <p className="text-[10.5px] font-extrabold uppercase tracking-[0.17em] text-brand-700">
            Customer portal · Consent centre
          </p>
          <h1 className="mt-2.5 font-display text-[36px] font-medium leading-[1.02] tracking-[-0.032em] text-ink sm:text-[42px]">
            Your data. Your terms.
          </h1>
          <p className="mt-3 max-w-[640px] text-[14px] leading-[1.7] text-muted">
            Purpose-level consent under the DPDP Act, 2023. Switch any purpose off and sharing for it stops immediately — no
            phone calls, no branch visits.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Badge tone="success" dot>
            {activeCount} of {state.consents.length} purposes active
          </Badge>
          <Badge tone="neutral">Optional sharing {optionalActive > 0 ? 'on' : 'off'}</Badge>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.42fr_1fr]">
        <div className="space-y-4">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-[14px] font-extrabold tracking-[-0.01em] text-ink">Sharing purposes</h2>
            <p className="hidden text-[12px] text-muted sm:block">Toggle independently · changes are immediate</p>
          </div>

          {state.consents.map((consent) => {
            const Icon = CONSENT_ICONS[consent.icon];
            return (
              <article
                key={consent.id}
                className={cn(
                  'rounded-[24px] border bg-white p-5 shadow-card transition-colors sm:p-6',
                  consent.active ? 'border-line' : 'border-line/90 bg-[#fdfcf9]',
                )}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex min-w-0 items-start gap-3.5">
                    <span
                      className={cn(
                        'flex size-10 shrink-0 items-center justify-center rounded-2xl transition',
                        consent.active ? ICON_STYLES[consent.icon] : 'bg-ink/[0.055] text-muted',
                      )}
                    >
                      <Icon className="size-[18px]" strokeWidth={2.1} />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-[15px] font-extrabold tracking-[-0.015em] text-ink">{consent.title}</h3>
                        <Badge tone={consent.active ? 'success' : 'neutral'} dot>
                          {consent.active ? 'Active' : 'Paused'}
                        </Badge>
                        {consent.nonEssential ? <Badge tone="violet">Optional</Badge> : null}
                      </div>
                      <p className="mt-1.5 max-w-[620px] text-[13px] leading-[1.65] text-muted">{consent.summary}</p>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1.5 pt-0.5">
                    <Toggle
                      checked={consent.active}
                      onChange={() => handleToggle(consent)}
                      label={`${consent.active ? 'Withdraw' : 'Grant'} consent for ${consent.title}`}
                    />
                    <span className="hidden text-[10.5px] font-semibold text-faint sm:block">
                      {consent.active ? 'Sharing on' : 'Sharing off'}
                    </span>
                  </div>
                </div>

                <div className="mt-5 sm:pl-[54px]">
                  <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-faint">Data categories released</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {consent.dataCategories.map((category) => (
                      <span
                        key={category}
                        className="inline-flex items-center rounded-lg border border-line bg-paper/60 px-2.5 py-1 text-[11.5px] font-semibold text-ink-soft"
                      >
                        {category}
                      </span>
                    ))}
                  </div>

                  <dl className="mt-4 grid gap-x-6 gap-y-3 rounded-2xl border border-line bg-paper/35 p-3.5 sm:grid-cols-2">
                    <div>
                      <dt className="text-[10px] font-bold uppercase tracking-[0.13em] text-faint">Purpose</dt>
                      <dd className="mt-1 text-[12px] font-semibold leading-snug text-ink-soft">{consent.purpose}</dd>
                    </div>
                    <div>
                      <dt className="text-[10px] font-bold uppercase tracking-[0.13em] text-faint">Retention</dt>
                      <dd className="mt-1 text-[12px] font-semibold leading-snug text-ink-soft">{consent.retention}</dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="text-[10px] font-bold uppercase tracking-[0.13em] text-faint">Shared with</dt>
                      <dd className="mt-1 text-[12px] font-semibold leading-snug text-ink-soft">{consent.recipients}</dd>
                    </div>
                  </dl>

                  <div className="mt-3.5 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <p className="max-w-[560px] text-[12px] leading-[1.65] text-muted">
                      <span className="font-bold text-ink-soft">{consent.active ? 'If withdrawn: ' : 'While paused: '}</span>
                      {consent.consequence}
                    </p>
                    <span className="inline-flex shrink-0 items-center gap-1.5 text-[11px] font-semibold text-faint">
                      <Clock className="size-3" /> Updated {formatDate(consent.updatedAt)}
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        <aside className="space-y-6">
          <section className="relative overflow-hidden rounded-[24px] bg-forest-900 p-5 text-[#f7f2e6] shadow-card sm:p-6">
            <div className="pointer-events-none absolute inset-0 bg-blueprint opacity-25" />
            <div className="pointer-events-none absolute -right-10 -top-14 size-44 rounded-full bg-gold-400/15 blur-2xl" />
            <div className="relative">
              <p className="flex items-center gap-2 text-[10.5px] font-extrabold uppercase tracking-[0.16em] text-gold-300">
                <ShieldCheck className="size-3.5" /> Portable proof
              </p>
              <h2 className="mt-2.5 font-display text-[26px] font-medium leading-tight tracking-[-0.025em] text-[#fbf7ec]">
                Your consent receipt
              </h2>
              <p className="mt-2 text-[12.5px] leading-[1.65] text-white/55">
                A timestamped, token-only record of every choice on this page. Download it and share it with any bank’s Data
                Protection Officer.
              </p>

              <div className="mt-4 flex items-center justify-between rounded-2xl border border-white/[0.09] bg-forest-950/60 px-3.5 py-3">
                <div>
                  <p className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-white/35">Receipt holder</p>
                  <p className="mt-1 font-mono text-[11.5px] font-semibold text-gold-100">{state.customer.token}</p>
                </div>
                <div className="text-right">
                  <p className="text-[9.5px] font-bold uppercase tracking-[0.14em] text-white/35">Active purposes</p>
                  <p className="mt-1 font-mono text-[11.5px] font-semibold text-brand-200">
                    {activeCount} / {state.consents.length}
                  </p>
                </div>
              </div>

              <Button variant="gold" className="mt-4 w-full" onClick={downloadReceipt}>
                <Download className="size-4" /> Download consent receipt
              </Button>
              <p className="mt-2.5 flex items-center justify-center gap-1.5 text-center text-[10.5px] font-medium text-white/35">
                <LockKeyhole className="size-3" /> JSON receipt · masked identifiers only
              </p>
            </div>
          </section>

          <section className="rounded-[24px] border border-line bg-white shadow-card">
            <div className="border-b border-line px-5 py-4">
              <h2 className="text-[15px] font-extrabold tracking-[-0.015em] text-ink">Consent history</h2>
              <p className="mt-0.5 text-[12px] text-muted">Every grant and withdrawal, time-stamped.</p>
            </div>
            <div className="px-5 py-4">
              {consentHistory.length === 0 ? (
                <p className="text-[12.5px] text-muted">No consent changes recorded yet.</p>
              ) : (
                <ol className="relative space-y-4 before:absolute before:bottom-2 before:left-[11px] before:top-2 before:w-px before:bg-line">
                  {consentHistory.map((event) => {
                    const isWithdrawal = event.action.startsWith('Consent withdrawn');
                    return (
                      <li key={event.id} className="relative flex items-start gap-3">
                        <span
                          className={cn(
                            'relative z-10 mt-0.5 flex size-[23px] shrink-0 items-center justify-center rounded-full border-2 border-white',
                            isWithdrawal ? 'bg-gold-100 text-gold-600' : 'bg-brand-50 text-brand-700',
                          )}
                        >
                          <SlidersHorizontal className="size-3" strokeWidth={2.3} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-[12.5px] font-bold leading-snug text-ink">{event.action}</p>
                          <p className="mt-0.5 text-[11.5px] text-muted">
                            {formatDate(event.at)} · {timeAgo(event.at)}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          </section>

          <section className="rounded-[24px] border border-line bg-white p-5 shadow-card">
            <h2 className="text-[15px] font-extrabold tracking-[-0.015em] text-ink">How consent works here</h2>
            <ul className="mt-4 space-y-3.5">
              {[
                ['Purpose-bound', 'Each toggle releases only the data categories listed under that purpose.'],
                ['Withdrawal is instant', 'Future sharing stops immediately. Records already required by law remain protected.'],
                ['Receipt in your ledger', 'Every change is added to your access ledger and can be exported anytime.'],
              ].map(([title, body]) => (
                <li key={title} className="flex items-start gap-2.5">
                  <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-brand-500" />
                  <p className="text-[12.5px] leading-[1.6] text-muted">
                    <span className="font-bold text-ink-soft">{title}.</span> {body}
                  </p>
                </li>
              ))}
            </ul>
            <p className="mt-4 border-t border-line pt-3.5 text-[11px] font-medium text-faint">
              Modelled on DPDP Act, 2023 · Section 6 (consent) & Section 8 (notice).
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
