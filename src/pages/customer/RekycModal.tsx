import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  FileText,
  Fingerprint,
  LoaderCircle,
  LockKeyhole,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import type { BankId } from '../../types';
import { BANK_MAP } from '../../data/banks';
import { useAppStore } from '../../store/AppStore';
import { useToast } from '../../components/ui/Toast';
import { Modal, OverlayClose } from '../../components/ui/Overlay';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { BankMark } from '../../components/brand/Brand';
import { cn, daysFromNow, dueMeta, formatDate } from '../../lib/utils';
import { KYC_STATUS_META } from './kycMeta';

type Step = 'banks' | 'confirm' | 'processing' | 'done';

interface RekycModalProps {
  open: boolean;
  onClose: () => void;
}

const PROCESS_STEPS = [
  'Validating your KYC status',
  'Signing a fresh attestation token',
  'Sharing the token with selected banks',
];

export function RekycModal({ open, onClose }: RekycModalProps) {
  const { state, completeRekyc, toggleConsent } = useAppStore();
  const { toast } = useToast();
  const navigate = useNavigate();

  const pending = state.linkedBanks.filter((link) => link.status !== 'verified');
  const sharingConsent = state.consents.find((consent) => consent.id === 'rekyc_sharing');

  const [step, setStep] = useState<Step>('banks');
  const [selected, setSelected] = useState<BankId[]>([]);
  const [confirmed, setConfirmed] = useState(false);
  const [progressIndex, setProgressIndex] = useState(0);
  const timersRef = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((timer) => window.clearTimeout(timer));
    timersRef.current = [];
  }, []);

  useEffect(() => {
    if (open) {
      clearTimers();
      setStep('banks');
      setSelected(pending.map((link) => link.bankId));
      setConfirmed(false);
      setProgressIndex(0);
    }
    // We intentionally reset only when the modal opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, clearTimers]);

  useEffect(() => clearTimers, [clearTimers]);

  const handleClose = useCallback(() => {
    if (step === 'processing') return;
    clearTimers();
    onClose();
  }, [clearTimers, onClose, step]);

  const toggleBank = (bankId: BankId) => {
    setSelected((prev) => (prev.includes(bankId) ? prev.filter((id) => id !== bankId) : [...prev, bankId]));
  };

  const startProcessing = () => {
    if (selected.length === 0 || !sharingConsent?.active || !confirmed) return;
    setStep('processing');
    setProgressIndex(0);
    clearTimers();
    timersRef.current.push(
      window.setTimeout(() => setProgressIndex(1), 560),
      window.setTimeout(() => setProgressIndex(2), 1120),
      window.setTimeout(() => {
        completeRekyc(selected);
        setStep('done');
        const names = selected.map((id) => BANK_MAP[id].shortName).join(' & ');
        toast({
          title: 'Re-KYC completed once',
          description: `A signed attestation token was shared with ${names}. No documents were transferred.`,
          tone: 'success',
        });
      }, 1720),
    );
  };

  const firstName = state.customer.firstName;
  const selectedNames = selected.map((id) => BANK_MAP[id].name);
  const validUntilPreview = daysFromNow(365);

  const heading =
    step === 'done'
      ? 'Re-KYC complete — once.'
      : step === 'processing'
        ? 'Signing your attestation'
        : step === 'confirm'
          ? 'Confirm and consent'
          : 'Refresh your KYC once';

  const subheading =
    step === 'done'
      ? 'Your banks now hold a fresh verification token.'
      : step === 'processing'
        ? 'This takes a moment. No documents leave your bank vaults.'
        : step === 'confirm'
          ? 'Review exactly what will be shared and confirm your details are current.'
          : 'Choose the banks that need an updated KYC attestation. No document uploads.';

  return (
    <Modal open={open} onClose={handleClose} size="lg" ariaLabel="Re-KYC refresh">
      <div className="p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <span
              className={cn(
                'flex size-11 shrink-0 items-center justify-center rounded-2xl',
                step === 'done' ? 'bg-brand-50 text-brand-700' : 'bg-forest-900 text-gold-200',
              )}
            >
              {step === 'done' ? <CheckCircle2 className="size-5" strokeWidth={2.2} /> : <RefreshCw className="size-5" strokeWidth={2.1} />}
            </span>
            <div>
              <h2 className="font-display text-[27px] font-semibold leading-tight tracking-[-0.03em] text-ink">{heading}</h2>
              <p className="mt-1 text-[13px] leading-relaxed text-muted">{subheading}</p>
            </div>
          </div>
          <OverlayClose onClick={handleClose} />
        </div>

        {(step === 'banks' || step === 'confirm') ? (
          <div className="mt-6 flex items-center gap-2">
            {[
              { key: 'banks', label: '1 · Choose banks' },
              { key: 'confirm', label: '2 · Consent & confirm' },
            ].map((item) => {
              const active = step === item.key;
              const complete = step === 'confirm' && item.key === 'banks';
              return (
                <div
                  key={item.key}
                  className={cn(
                    'flex flex-1 items-center gap-2 rounded-xl border px-3 py-2 text-[11.5px] font-bold',
                    active
                      ? 'border-brand-300 bg-brand-50 text-brand-800'
                      : complete
                        ? 'border-line bg-white text-ink-soft'
                        : 'border-line bg-white/50 text-faint',
                  )}
                >
                  {complete ? (
                    <Check className="size-3.5 text-brand-700" strokeWidth={2.8} />
                  ) : (
                    <span className={cn('size-1.5 rounded-full', active ? 'bg-brand-600' : 'bg-ink/20')} />
                  )}
                  {item.label}
                </div>
              );
            })}
          </div>
        ) : null}

        {step === 'banks' ? (
          <div className="mt-6">
            {pending.length === 0 ? (
              <div className="rounded-2xl border border-brand-200 bg-brand-50 p-5 text-[13px] font-medium leading-relaxed text-brand-800">
                All your linked banks already hold a valid KYC attestation. There is nothing to refresh right now.
              </div>
            ) : (
              <>
                <div className="space-y-2.5">
                  {pending.map((link) => {
                    const bank = BANK_MAP[link.bankId];
                    const active = selected.includes(link.bankId);
                    const due = link.rekycDueAt ? dueMeta(link.rekycDueAt) : null;
                    const meta = KYC_STATUS_META[link.status];
                    return (
                      <button
                        key={link.bankId}
                        type="button"
                        onClick={() => toggleBank(link.bankId)}
                        aria-pressed={active}
                        className={cn(
                          'flex w-full items-center gap-3.5 rounded-2xl border p-3.5 text-left transition',
                          active
                            ? 'border-brand-400 bg-brand-50/70 shadow-[0_0_0_3px_rgba(33,134,115,0.08)]'
                            : 'border-line bg-white hover:border-line-strong',
                        )}
                      >
                        <BankMark bankId={link.bankId} size="md" />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-[13.5px] font-bold text-ink">{bank.name}</p>
                            <Badge tone={meta.tone} dot>
                              {meta.label}
                            </Badge>
                          </div>
                          <p className="mt-1 text-[12px] text-muted">
                            Ref <span className="font-mono text-[11px]">{link.maskedRef}</span> · Last verified{' '}
                            {formatDate(link.lastVerifiedAt)}
                          </p>
                          {due ? (
                            <p className="mt-0.5 text-[12px] font-semibold text-warn">
                              Periodic updation {due.label.toLowerCase()} · valid until {formatDate(link.validUntil)}
                            </p>
                          ) : null}
                        </div>
                        <span
                          className={cn(
                            'flex size-5 shrink-0 items-center justify-center rounded-md border transition',
                            active ? 'border-brand-600 bg-brand-600 text-white' : 'border-line-strong bg-white text-transparent',
                          )}
                        >
                          <Check className="size-3.5" strokeWidth={3} />
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-line bg-white/70 px-4 py-3 text-[12px] leading-relaxed text-muted">
                  <LockKeyhole className="mt-0.5 size-4 shrink-0 text-brand-700" />
                  <p>
                    You’ll complete this once. Each selected bank receives a signed <span className="font-semibold text-ink-soft">KYC_VERIFIED</span>{' '}
                    token — never your documents, PAN or Aadhaar.
                  </p>
                </div>
              </>
            )}

            <div className="mt-7 flex items-center justify-end gap-2.5">
              <Button variant="secondary" onClick={handleClose}>
                Cancel
              </Button>
              <Button disabled={selected.length === 0} onClick={() => setStep('confirm')}>
                Continue
                <ArrowRight className="size-4" />
              </Button>
            </div>
          </div>
        ) : null}

        {step === 'confirm' ? (
          <div className="mt-6 space-y-4">
            <div className="rounded-2xl border border-line bg-white p-4">
              <p className="text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-faint">Sharing with</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {selected.map((bankId) => (
                  <span
                    key={bankId}
                    className="inline-flex items-center gap-2 rounded-full border border-line bg-paper/50 py-1 pl-1 pr-3 text-[12px] font-bold text-ink"
                  >
                    <BankMark bankId={bankId} size="sm" className="size-6 rounded-full text-[12px]" />
                    {BANK_MAP[bankId].name}
                  </span>
                ))}
              </div>
              <p className="mt-3 text-[12px] leading-relaxed text-muted">
                After completion, the attestation is valid until{' '}
                <span className="font-semibold text-ink-soft">{formatDate(validUntilPreview)}</span>.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-brand-200/70 bg-brand-50/60 p-4">
                <p className="flex items-center gap-2 text-[12px] font-extrabold text-brand-800">
                  <Fingerprint className="size-3.5" /> Shared as tokens
                </p>
                <ul className="mt-2.5 space-y-1.5 text-[12px] leading-snug text-ink-soft">
                  {['KYC_VERIFIED attestation', 'Verification date', 'Tokenised customer reference'].map((item) => (
                    <li key={item} className="flex items-center gap-2">
                      <Check className="size-3.5 shrink-0 text-brand-600" strokeWidth={2.8} /> {item}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-2xl border border-line bg-white p-4">
                <p className="flex items-center gap-2 text-[12px] font-extrabold text-ink-soft">
                  <FileText className="size-3.5 text-muted" /> Never leaves your vault
                </p>
                <ul className="mt-2.5 space-y-1.5 text-[12px] leading-snug text-muted">
                  {['PAN & Aadhaar', 'Uploaded documents', 'Transaction history'].map((item) => (
                    <li key={item} className="flex items-center gap-2">
                      <span className="flex size-3.5 shrink-0 items-center justify-center rounded-full bg-ink/[0.06]">
                        <span className="h-px w-1.5 bg-ink/40" />
                      </span>
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {sharingConsent?.active ? (
              <div className="flex items-start gap-2.5 rounded-2xl border border-brand-200/70 bg-white px-4 py-3">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand-700" />
                <p className="text-[12px] leading-relaxed text-ink-soft">
                  <span className="font-bold text-ink">Attestation sharing consent is active.</span> You can pause it anytime in
                  the Consent centre.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-3 rounded-2xl border border-gold-300/70 bg-gold-50 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-gold-600" />
                  <p className="text-[12px] leading-relaxed text-ink-soft">
                    <span className="font-bold text-ink">Re-KYC sharing is paused.</span> Enable the “Re-KYC attestation sharing”
                    purpose to continue.
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="dark"
                  onClick={() => {
                    toggleConsent('rekyc_sharing');
                    toast({
                      title: 'Re-KYC sharing consent enabled',
                      description: 'You can withdraw it anytime in the Consent centre.',
                      tone: 'info',
                    });
                  }}
                >
                  Enable consent
                </Button>
              </div>
            )}

            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl px-1 py-1 text-[12.5px] leading-relaxed text-ink-soft">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(event) => setConfirmed(event.target.checked)}
                className="mt-0.5 size-4 shrink-0 accent-[#0b5a4d]"
              />
              <span>
                I confirm that my KYC details are current and consent to sharing a signed verification attestation with{' '}
                <span className="font-bold text-ink">{selectedNames.join(', ')}</span>.
              </span>
            </label>

            <div className="flex items-center justify-between gap-2.5 pt-1">
              <Button variant="ghost" onClick={() => setStep('banks')}>
                <ArrowLeft className="size-4" /> Back
              </Button>
              <Button disabled={!confirmed || !sharingConsent?.active || selected.length === 0} onClick={startProcessing}>
                Complete Re-KYC
                <ArrowRight className="size-4" />
              </Button>
            </div>
          </div>
        ) : null}

        {step === 'processing' ? (
          <div className="mt-7 rounded-2xl border border-line bg-white p-5">
            <div className="space-y-3.5">
              {PROCESS_STEPS.map((label, index) => {
                const done = index < progressIndex;
                const active = index === progressIndex;
                return (
                  <div key={label} className="flex items-center gap-3">
                    <span
                      className={cn(
                        'flex size-7 shrink-0 items-center justify-center rounded-full',
                        done && 'bg-brand-600 text-white',
                        active && 'bg-brand-50 text-brand-700',
                        !done && !active && 'bg-ink/[0.05] text-faint',
                      )}
                    >
                      {done ? (
                        <Check className="size-3.5" strokeWidth={3} />
                      ) : active ? (
                        <LoaderCircle className="size-3.5 animate-spin" />
                      ) : (
                        <span className="size-1.5 rounded-full bg-current" />
                      )}
                    </span>
                    <span
                      className={cn(
                        'text-[13px] font-semibold',
                        done ? 'text-ink-soft' : active ? 'text-ink' : 'text-faint',
                      )}
                    >
                      {label}
                    </span>
                    {active ? <span className="ml-auto text-[11px] font-semibold text-muted">working…</span> : null}
                  </div>
                );
              })}
            </div>
            <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-ink/[0.07]">
              <div
                className="h-full rounded-full bg-brand-600 transition-all duration-500 ease-out"
                style={{ width: `${((progressIndex + 1) / 3) * 100}%` }}
              />
            </div>
          </div>
        ) : null}

        {step === 'done' ? (
          <div className="mt-6">
            <div className="relative overflow-hidden rounded-[22px] border border-brand-200/70 bg-gradient-to-br from-brand-50 via-white to-gold-50 p-5">
              <div className="pointer-events-none absolute -right-8 -top-10 size-36 rounded-full bg-gold-300/20 blur-2xl" />
              <div className="relative flex items-start gap-4">
                <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-brand-700 text-white shadow-[0_12px_24px_-12px_rgba(11,90,77,0.9)]">
                  <Check className="size-6" strokeWidth={2.8} />
                </span>
                <div>
                  <p className="text-[14px] font-extrabold text-ink">
                    Attestation shared with {selectedNames.join(' & ')}.
                  </p>
                  <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
                    No documents were copied. The token is valid until {formatDate(validUntilPreview)}, and a receipt has been
                    added to your access ledger.
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-4 space-y-2">
              {selected.map((bankId) => (
                <div
                  key={bankId}
                  className="flex items-center gap-3 rounded-2xl border border-line bg-white px-3.5 py-3"
                >
                  <BankMark bankId={bankId} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-bold text-ink">{BANK_MAP[bankId].name}</p>
                    <p className="text-[11.5px] text-muted">KYC status refreshed · token-only update</p>
                  </div>
                  <Badge tone="success" dot>
                    Verified
                  </Badge>
                </div>
              ))}
            </div>

            <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-line bg-white/70 px-4 py-3 text-[12px] leading-relaxed text-muted">
              <Building2 className="mt-0.5 size-4 shrink-0 text-brand-700" />
              Thanks, {firstName}. Your linked banks are now in sync. You won’t need to repeat this at each bank.
            </div>

            <div className="mt-7 flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <Button
                variant="ghost"
                onClick={() => {
                  clearTimers();
                  onClose();
                  navigate('/customer/ledger');
                }}
              >
                View access ledger
                <ArrowRight className="size-4" />
              </Button>
              <Button onClick={handleClose}>Done</Button>
            </div>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
