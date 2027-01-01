import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  FilePlus2,
  FileText,
  Info,
  LockKeyhole,
  Search,
  Send,
  type LucideIcon,
} from 'lucide-react';
import type { BankId, Rfi, RfiPriority } from '../../types';
import { BANKS, BANK_MAP } from '../../data/banks';
import {
  complianceBand,
  effectiveCompliance,
  rfiDerivedStatus,
  rfiOverduePenalty,
} from '../../lib/risk';
import {
  cn,
  dateInputToIso,
  dueMeta,
  formatDate,
  formatDateTime,
  formatTime,
  timeAgo,
  toDateInputValue,
} from '../../lib/utils';
import { useAppStore } from '../../store/AppStore';
import { useToast } from '../../components/ui/Toast';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Field, Input, Select, Textarea } from '../../components/ui/Field';
import { Drawer, Modal, OverlayClose } from '../../components/ui/Overlay';
import { BankMark } from '../../components/brand/Brand';
import { RFI_PRIORITY_META, RFI_STATUS_META } from '../bank/bankUtils';
import {
  COMPLIANCE_BAND_META,
  caseTokenOptions,
  rfiSubmittedLate,
  todayLabel,
} from './adminUtils';

type RfiTab = 'all' | 'open' | 'overdue' | 'submitted';

const PRIORITY_ORDER: RfiPriority[] = ['low', 'medium', 'high'];

const PRIORITY_ACTIVE: Record<RfiPriority, string> = {
  low: 'border-ink/30 bg-paper text-ink shadow-[0_0_0_3px_rgba(15,33,28,0.05)]',
  medium: 'border-gold-400 bg-warn-soft/80 text-warn shadow-[0_0_0_3px_rgba(220,169,74,0.14)]',
  high: 'border-danger/40 bg-danger-soft text-danger shadow-[0_0_0_3px_rgba(185,71,55,0.1)]',
};

const PRIORITY_DOT: Record<RfiPriority, string> = {
  low: 'bg-ink/35',
  medium: 'bg-gold-500',
  high: 'bg-danger',
};

const PRIORITY_HINT: Record<RfiPriority, string> = {
  low: 'Routine — lowest urgency on the bank desk.',
  medium: 'Standard handling window.',
  high: 'Flagged in the register and surfaced first on the bank desk.',
};

const DETAIL_LABEL = 'text-[10px] font-bold uppercase tracking-[0.13em] text-faint';

interface RfiFormErrors {
  subject?: string;
  caseToken?: string;
  summary?: string;
  dueDate?: string;
  form?: string;
}

function IssueRfiModal({
  open,
  initialBankId,
  onClose,
  onIssued,
}: {
  open: boolean;
  initialBankId?: BankId;
  onClose: () => void;
  onIssued: (rfi: Rfi) => void;
}) {
  const { state, issueRfi } = useAppStore();
  const { toast } = useToast();

  const [bankId, setBankId] = useState<BankId>(initialBankId ?? 'aranya');
  const [caseToken, setCaseToken] = useState('');
  const [subject, setSubject] = useState('');
  const [summary, setSummary] = useState('');
  const [priority, setPriority] = useState<RfiPriority>('high');
  const [dueDate, setDueDate] = useState('');
  const [errors, setErrors] = useState<RfiFormErrors>({});
  const [submitting, setSubmitting] = useState(false);

  const options = useMemo(() => caseTokenOptions(bankId, state.alerts), [bankId, state.alerts]);
  const selectedOption = options.find((option) => option.token === caseToken);

  const minDue = toDateInputValue(new Date(Date.now() + 86_400_000));
  const quickDueOptions = [3, 7, 14].map((days) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return { days, value: toDateInputValue(d), label: `${days} days` };
  });

  const defaultDueDate = () => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return toDateInputValue(d);
  };

  useEffect(() => {
    if (!open) return;
    const startBank = initialBankId ?? 'aranya';
    setBankId(startBank);
    setSubject('');
    setCaseToken(caseTokenOptions(startBank, state.alerts)[0]?.token ?? '');
    setSummary('');
    setPriority('high');
    setDueDate(defaultDueDate());
    setErrors({});
    setSubmitting(false);
    // Reset the form only when the dialog opens or its prefill target changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialBankId]);

  // Keep the selected case token valid if the bank's alert list changes while the dialog is open.
  useEffect(() => {
    if (!open) return;
    if (!caseToken || !options.some((option) => option.token === caseToken)) {
      setCaseToken(options[0]?.token ?? '');
    }
  }, [open, options, caseToken]);

  const handleBankChange = (nextBankId: BankId) => {
    setBankId(nextBankId);
    const nextOptions = caseTokenOptions(nextBankId, state.alerts);
    setCaseToken(nextOptions[0]?.token ?? '');
    setErrors((prev) => ({ ...prev, caseToken: undefined, form: undefined }));
  };

  const dueIsoPreview = dueDate ? dateInputToIso(dueDate) : '';
  const duePreviewValid = Boolean(dueIsoPreview) && !Number.isNaN(new Date(dueIsoPreview).getTime());

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    const nextErrors: RfiFormErrors = {};
    const trimmedSubject = subject.trim();
    const trimmedSummary = summary.trim();
    if (trimmedSubject.length < 6) nextErrors.subject = 'Add a short subject line (at least 6 characters).';
    if (!caseToken) nextErrors.caseToken = 'Select the customer token this request concerns.';
    if (trimmedSummary.length < 20) nextErrors.summary = 'Describe what the bank needs to provide (at least 20 characters).';

    let dueIso = '';
    if (!dueDate) {
      nextErrors.dueDate = 'Choose a response due date.';
    } else {
      dueIso = dateInputToIso(dueDate);
      if (Number.isNaN(new Date(dueIso).getTime())) nextErrors.dueDate = 'Enter a valid due date.';
      else if (new Date(dueIso).getTime() <= Date.now()) nextErrors.dueDate = 'The due date must be in the future.';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      const created = issueRfi({
        bankId,
        subject: trimmedSubject,
        caseToken,
        alertId: selectedOption?.alertId,
        summary: trimmedSummary,
        priority,
        dueAt: dueIso,
      });
      toast({
        title: 'Section 12A RFI issued',
        description: `${created.id} sent to ${BANK_MAP[bankId].name}, due ${formatDate(created.dueAt)}. It is live on the Principal Officer desk now.`,
        tone: 'success',
      });
      onIssued(created);
    } catch {
      setErrors({ form: 'The RFI could not be issued. Check the details and try again.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} size="lg" ariaLabel="Issue a Section 12A RFI">
      <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-5 sm:px-7">
        <div className="flex items-start gap-3.5">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-forest-900 text-gold-200">
            <FilePlus2 className="size-5" strokeWidth={2.1} />
          </span>
          <div>
            <p className="text-[10.5px] font-extrabold uppercase tracking-[0.16em] text-brand-700">
              FIU-IND oversight · Section 12A · PMLA 2002
            </p>
            <h2 className="mt-1.5 font-display text-[27px] font-semibold leading-tight tracking-[-0.028em] text-ink">
              Issue a Section 12A RFI
            </h2>
            <p className="mt-1 max-w-[480px] text-[13px] leading-relaxed text-muted">
              The request lands on the bank&rsquo;s Principal Officer desk the moment you issue it. Ask for tokenised records —
              never raw KYC documents.
            </p>
          </div>
        </div>
        <OverlayClose onClick={onClose} />
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-4 px-5 py-5 sm:px-7 sm:py-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Bank under supervision"
            htmlFor="rfi-bank"
            hint="The request appears on this bank’s Principal Officer desk immediately."
          >
            <Select
              id="rfi-bank"
              value={bankId}
              onChange={(event) => handleBankChange(event.target.value as BankId)}
              disabled={submitting}
            >
              {BANKS.map((bank) => (
                <option key={bank.id} value={bank.id}>
                  {bank.name}
                </option>
              ))}
            </Select>
          </Field>

          <div>
            <p className="mb-1.5 text-[12.5px] font-semibold text-ink-soft">Priority</p>
            <div className="grid grid-cols-3 gap-2" role="group" aria-label="RFI priority">
              {PRIORITY_ORDER.map((item) => {
                const active = priority === item;
                return (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={active}
                    disabled={submitting}
                    onClick={() => setPriority(item)}
                    className={cn(
                      'inline-flex h-11 items-center justify-center gap-2 rounded-xl border px-2 text-[12.5px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 disabled:opacity-60',
                      active ? PRIORITY_ACTIVE[item] : 'border-line bg-white text-muted hover:border-line-strong hover:text-ink',
                    )}
                  >
                    <span className={cn('size-1.5 shrink-0 rounded-full', active ? PRIORITY_DOT[item] : 'bg-ink/20')} />
                    {RFI_PRIORITY_META[item].label}
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-[12px] leading-[1.5] text-muted">{PRIORITY_HINT[priority]}</p>
          </div>
        </div>

        <Field
          label="Case token"
          htmlFor="rfi-case"
          error={errors.caseToken}
          hint={
            selectedOption?.alertId ? (
              <>
                Linked alert{' '}
                <span className="font-mono font-bold text-ink-soft">{selectedOption.alertId}</span> will travel with this
                request for context.
              </>
            ) : (
              'No linked alert — the bank answers from its own tokenised records for this case token.'
            )
          }
        >
          <Select
            id="rfi-case"
            value={caseToken}
            onChange={(event) => {
              setCaseToken(event.target.value);
              setErrors((prev) => ({ ...prev, caseToken: undefined, form: undefined }));
            }}
            disabled={submitting}
            aria-invalid={Boolean(errors.caseToken)}
          >
            {options.map((option) => (
              <option key={option.token} value={option.token}>
                {option.token} — {option.label}
              </option>
            ))}
          </Select>
        </Field>

        <Field
          label="Subject"
          htmlFor="rfi-subject"
          error={errors.subject}
          hint="Shown as the request headline on the bank desk and in this register."
        >
          <Input
            id="rfi-subject"
            value={subject}
            onChange={(event) => {
              setSubject(event.target.value);
              setErrors((prev) => ({ ...prev, subject: undefined, form: undefined }));
            }}
            maxLength={110}
            autoComplete="off"
            placeholder="e.g. Structuring pattern — tokenised chronology and risk rationale"
            disabled={submitting}
            aria-invalid={Boolean(errors.subject)}
          />
        </Field>

        <Field
          label="What the bank must provide"
          htmlFor="rfi-summary"
          error={errors.summary}
          hint="Be specific about tokenised evidence. Do not request names, account numbers, documents or raw VPAs."
        >
          <Textarea
            id="rfi-summary"
            value={summary}
            onChange={(event) => {
              setSummary(event.target.value);
              setErrors((prev) => ({ ...prev, summary: undefined, form: undefined }));
            }}
            rows={4}
            maxLength={640}
            placeholder="e.g. Provide the tokenised chronology of credits, the counterparty-bank linkage graph and the Principal Officer’s risk rationale for the linked alert."
            disabled={submitting}
            aria-invalid={Boolean(errors.summary)}
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-start">
          <Field
            label="Response due"
            htmlFor="rfi-due"
            error={errors.dueDate}
            hint={
              duePreviewValid
                ? `The bank will see this as due ${formatDate(dueIsoPreview)} at ${formatTime(dueIsoPreview)}.`
                : 'Pick the date by which the bank must submit its Section 12A response.'
            }
          >
            <Input
              id="rfi-due"
              type="date"
              min={minDue}
              value={dueDate}
              onChange={(event) => {
                setDueDate(event.target.value);
                setErrors((prev) => ({ ...prev, dueDate: undefined, form: undefined }));
              }}
              disabled={submitting}
              aria-invalid={Boolean(errors.dueDate)}
            />
          </Field>

          <div>
            <p className="mb-1.5 text-[12.5px] font-semibold text-ink-soft">Quick set</p>
            <div className="flex gap-1.5" role="group" aria-label="Quick due date">
              {quickDueOptions.map((option) => {
                const active = dueDate === option.value;
                return (
                  <button
                    key={option.days}
                    type="button"
                    aria-pressed={active}
                    disabled={submitting}
                    onClick={() => {
                      setDueDate(option.value);
                      setErrors((prev) => ({ ...prev, dueDate: undefined, form: undefined }));
                    }}
                    className={cn(
                      'inline-flex h-11 items-center rounded-xl border px-3 text-[12px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 disabled:opacity-60',
                      active
                        ? 'border-brand-400 bg-brand-50 text-brand-800 shadow-[0_0_0_3px_rgba(33,134,115,0.08)]'
                        : 'border-line bg-white text-muted hover:border-line-strong hover:text-ink',
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex items-start gap-2.5 rounded-2xl border border-line bg-paper/50 px-4 py-3 text-[11.5px] leading-relaxed text-muted">
          <LockKeyhole className="mt-0.5 size-4 shrink-0 text-brand-700" />
          <p>
            <span className="font-bold text-ink-soft">What travels:</span> subject, case token, linked alert reference (if any)
            and the requested line of enquiry. No raw customer identifiers are included in either direction.
          </p>
        </div>

        {errors.form ? (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-danger/20 bg-danger-soft px-3.5 py-2.5 text-[12px] font-medium leading-relaxed text-danger"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {errors.form}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-2.5 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[11.5px] font-medium text-muted">Section 12A · PMLA, 2002 · demo register</p>
          <div className="flex items-center justify-end gap-2.5">
            <Button variant="secondary" size="md" onClick={onClose} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" size="md" loading={submitting}>
              <Send className="size-4" /> Issue RFI
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

function TimelineStep({
  state,
  icon: Icon,
  title,
  body,
}: {
  state: 'done' | 'pending' | 'alert';
  icon: LucideIcon;
  title: string;
  body: string;
}) {
  return (
    <li className="relative flex items-start gap-3.5">
      <span
        className={cn(
          'relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full ring-4 ring-[#fcfbf8]',
          state === 'done' && 'bg-brand-700 text-white',
          state === 'pending' && 'bg-ink/[0.07] text-muted',
          state === 'alert' && 'bg-danger-soft text-danger',
        )}
      >
        <Icon className="size-3.5" strokeWidth={2.6} />
      </span>
      <div className="min-w-0">
        <p
          className={cn(
            'text-[12.5px] font-bold',
            state === 'pending' ? 'text-muted' : state === 'alert' ? 'text-danger' : 'text-ink',
          )}
        >
          {title}
        </p>
        <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">{body}</p>
      </div>
    </li>
  );
}

function RfiDetailContent({
  rfi,
  onClose,
  onIssueAnother,
}: {
  rfi: Rfi;
  onClose: () => void;
  onIssueAnother: (bankId: BankId) => void;
}) {
  const { state } = useAppStore();

  const bank = BANK_MAP[rfi.bankId];
  const derived = rfiDerivedStatus(rfi);
  const statusMeta = RFI_STATUS_META[derived];
  const priorityMeta = RFI_PRIORITY_META[rfi.priority];
  const due = dueMeta(rfi.dueAt);
  const alert = rfi.alertId ? state.alerts.find((item) => item.id === rfi.alertId) : undefined;

  const effective = effectiveCompliance(bank, state.rfis);
  const bandMeta = COMPLIANCE_BAND_META[complianceBand(effective)];
  const bankOpen = state.rfis.filter((item) => item.bankId === bank.id && item.status !== 'submitted');
  const penalty = bankOpen.reduce((sum, item) => sum + rfiOverduePenalty(item), 0);
  const late = rfiSubmittedLate(rfi);

  const panel: { icon: LucideIcon; wrap: string; iconWrap: string; title: string; body: string } = (() => {
    if (derived === 'submitted') {
      return {
        icon: CheckCircle2,
        wrap: 'border-brand-200/80 bg-brand-50',
        iconWrap: 'bg-brand-700 text-white',
        title: `Response received from ${bank.name}`,
        body: `Submitted ${formatDateTime(rfi.submittedAt ?? rfi.issuedAt)}. The Section 12A package is on record and no compliance deduction applies to this request.`,
      };
    }
    if (derived === 'overdue') {
      return {
        icon: AlertTriangle,
        wrap: 'border-danger/20 bg-danger-soft',
        iconWrap: 'bg-danger text-white',
        title: 'Overdue — response still pending',
        body: `This request passed its response deadline on ${formatDate(rfi.dueAt)}. Until ${bank.shortName} submits, it carries a 2.0-point deduction — effective compliance is ${effective} against a base of ${bank.baseCompliance}.`,
      };
    }
    if (rfi.status === 'in_progress') {
      return {
        icon: FileText,
        wrap: due.dueSoon ? 'border-gold-300/70 bg-warn-soft/70' : 'border-line bg-white',
        iconWrap: due.dueSoon ? 'bg-gold-500 text-forest-950' : 'bg-forest-900 text-gold-200',
        title: rfi.packagePreparedAt ? 'Package prepared — response pending' : 'In progress at the bank',
        body: rfi.packagePreparedAt
          ? `${bank.shortName} marked its Section 12A package prepared ${timeAgo(rfi.packagePreparedAt)}. Submission is still pending${due.dueSoon ? ', and a 1.0-point watch flag applies until it lands.' : '.'}`
          : `${bank.shortName}'s Principal Officer desk has acknowledged this request and is assembling a tokenised response package.`,
      };
    }
    return {
      icon: Send,
      wrap: due.dueSoon ? 'border-gold-300/70 bg-warn-soft/70' : 'border-line bg-white',
      iconWrap: due.dueSoon ? 'bg-gold-500 text-forest-950' : 'bg-forest-900 text-gold-200',
      title: due.dueSoon ? 'Issued — response due within 3 days' : 'Issued — awaiting the bank’s response',
      body: `Delivered to ${bank.shortName}'s Principal Officer desk ${timeAgo(rfi.issuedAt)}. Response due ${formatDate(rfi.dueAt)} at 17:00${due.dueSoon ? '; a 1.0-point watch flag applies until submission.' : '.'}`,
    };
  })();
  const PanelIcon = panel.icon;

  return (
    <>
      <div className="border-b border-line bg-[#fcfbf8] px-6 pb-6 pt-6">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[10.5px] font-extrabold uppercase tracking-[0.16em] text-brand-700">
              Section {rfi.section} request · {rfi.id}
            </p>
            <h2 className="mt-2 font-display text-[27px] font-semibold leading-[1.12] tracking-[-0.028em] text-ink">
              {rfi.subject}
            </h2>
          </div>
          <OverlayClose onClick={onClose} />
        </div>
        <div className="mt-3.5 flex flex-wrap items-center gap-2">
          <Badge tone={statusMeta.tone} dot pulse={derived === 'overdue'}>
            {statusMeta.label}
          </Badge>
          <Badge tone={priorityMeta.tone}>{priorityMeta.label} priority</Badge>
          <Badge tone="outline">Section {rfi.section} · PMLA 2002</Badge>
          <span className="ml-auto hidden items-center gap-1.5 text-[11px] font-semibold text-muted sm:inline-flex">
            <LockKeyhole className="size-3.5 text-brand-700" /> Aggregate oversight · no PII
          </span>
        </div>
      </div>

      <div className="flex-1 space-y-6 px-6 py-6">
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white p-4">
          <div className="flex min-w-0 items-center gap-3">
            <BankMark bankId={bank.id} size="md" />
            <div className="min-w-0">
              <p className={DETAIL_LABEL}>Addressed to</p>
              <p className="mt-0.5 text-[13.5px] font-extrabold text-ink">{bank.name}</p>
              <p className="mt-0.5 text-[11.5px] text-muted">
                {bank.type} · {bank.hq}
              </p>
            </div>
          </div>
          <Link
            to={`/admin/banks?bank=${bank.id}`}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-1 text-[12px] font-bold text-brand-700 transition hover:bg-brand-50 hover:text-brand-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
          >
            Oversight file <ArrowUpRight className="size-3.5" />
          </Link>
        </section>

        <section className={cn('rounded-2xl border p-4 sm:p-5', panel.wrap)}>
          <div className="flex items-start gap-3.5">
            <span
              className={cn(
                'flex size-10 shrink-0 items-center justify-center rounded-2xl shadow-[0_10px_20px_-14px_rgba(6,23,19,0.7)]',
                panel.iconWrap,
              )}
            >
              <PanelIcon className="size-[18px]" strokeWidth={2.1} />
            </span>
            <div className="min-w-0">
              <h3 className="text-[13.5px] font-extrabold tracking-[-0.01em] text-ink">{panel.title}</h3>
              <p className="mt-1 text-[12.5px] leading-[1.65] text-ink-soft/85">{panel.body}</p>
            </div>
          </div>
        </section>

        <section>
          <h3 className="text-[11px] font-bold uppercase tracking-[0.14em] text-faint">What FIU-IND asked for</h3>
          <p className="mt-2 text-[13.5px] leading-[1.75] text-ink-soft">{rfi.summary}</p>
        </section>

        <section className="grid grid-cols-2 gap-x-5 gap-y-4 rounded-2xl border border-line bg-white p-4 sm:p-5">
          <div>
            <p className={DETAIL_LABEL}>Case token</p>
            <code className="mt-1.5 inline-block rounded-lg bg-ink/[0.055] px-2 py-1 font-mono text-[11px] font-semibold text-ink-soft">
              {rfi.caseToken}
            </code>
          </div>
          <div>
            <p className={DETAIL_LABEL}>Linked alert</p>
            {rfi.alertId && alert ? (
              <>
                <p className="mt-1.5 font-mono text-[11.5px] font-bold text-brand-700">{rfi.alertId}</p>
                <p className="mt-0.5 text-[11px] font-medium text-muted">
                  {alert.typology} · score {alert.riskScore}
                </p>
              </>
            ) : (
              <p className="mt-1.5 text-[12px] font-semibold text-muted">Not linked to an alert</p>
            )}
          </div>
          <div>
            <p className={DETAIL_LABEL}>Issued</p>
            <p className="mt-1.5 text-[12px] font-semibold text-ink-soft">{formatDateTime(rfi.issuedAt)}</p>
            <p className="mt-0.5 text-[11px] font-medium text-muted">{rfi.issuedBy}</p>
          </div>
          <div>
            <p className={DETAIL_LABEL}>Response due</p>
            <p className="mt-1.5 text-[12px] font-semibold text-ink-soft">
              {formatDate(rfi.dueAt)} · {formatTime(rfi.dueAt)}
            </p>
            <p
              className={cn(
                'mt-0.5 text-[11px] font-semibold',
                derived === 'submitted'
                  ? 'text-brand-700'
                  : due.overdue
                    ? 'text-danger'
                    : due.dueSoon
                      ? 'text-warn'
                      : 'text-muted',
              )}
            >
              {derived === 'submitted' ? 'Response window closed' : due.label}
            </p>
          </div>
          <div>
            <p className={DETAIL_LABEL}>Package prepared</p>
            <p className="mt-1.5 text-[12px] font-semibold text-ink-soft">
              {rfi.packagePreparedAt ? formatDateTime(rfi.packagePreparedAt) : 'Not yet'}
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-muted">
              {rfi.packagePreparedAt ? `${timeAgo(rfi.packagePreparedAt)} · by the bank` : `Awaiting ${bank.shortName}`}
            </p>
          </div>
          <div>
            <p className={DETAIL_LABEL}>Submitted</p>
            <p className="mt-1.5 text-[12px] font-semibold text-ink-soft">
              {rfi.submittedAt ? formatDateTime(rfi.submittedAt) : 'Pending'}
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-muted">
              {rfi.submittedAt
                ? late
                  ? 'Submitted after the deadline'
                  : 'Submitted inside the window'
                : derived === 'overdue'
                  ? 'Past the response deadline'
                  : `Due ${formatDate(rfi.dueAt)}`}
            </p>
          </div>
        </section>

        <section>
          <h3 className="text-[13.5px] font-extrabold tracking-[-0.01em] text-ink">Request timeline</h3>
          <ol className="relative mt-4 space-y-5 before:absolute before:bottom-3 before:left-[13px] before:top-3 before:w-px before:bg-line">
            <TimelineStep
              state="done"
              icon={Send}
              title="RFI issued by FIU-IND"
              body={`${formatDateTime(rfi.issuedAt)} · ${rfi.issuedBy}`}
            />
            <TimelineStep
              state={rfi.packagePreparedAt ? 'done' : 'pending'}
              icon={FileText}
              title={rfi.packagePreparedAt ? 'Section 12A package prepared by the bank' : 'Package preparation pending'}
              body={
                rfi.packagePreparedAt
                  ? `${formatDateTime(rfi.packagePreparedAt)} · moved to In progress on the bank desk`
                  : 'The bank has not marked a response package prepared yet.'
              }
            />
            <TimelineStep
              state={rfi.submittedAt ? 'done' : derived === 'overdue' ? 'alert' : 'pending'}
              icon={rfi.submittedAt ? CheckCircle2 : derived === 'overdue' ? AlertTriangle : Clock}
              title={
                rfi.submittedAt
                  ? 'Response submitted to FIU-IND'
                  : derived === 'overdue'
                    ? `Submission overdue — ${due.label.toLowerCase()}`
                    : 'Response submission pending'
              }
              body={
                rfi.submittedAt
                  ? `${formatDateTime(rfi.submittedAt)} · ${late ? 'after the due date' : 'inside the response window'}`
                  : `Due ${formatDate(rfi.dueAt)} at ${formatTime(rfi.dueAt)}`
              }
            />
          </ol>
        </section>

        <section className="rounded-2xl border border-line bg-paper/50 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[10px] font-bold uppercase tracking-[0.13em] text-muted">
              Effect on {bank.shortName}&rsquo;s compliance
            </p>
            <Badge tone={bandMeta.tone} dot>
              {bandMeta.label}
            </Badge>
          </div>
          <div className="mt-3 flex flex-wrap items-end gap-x-5 gap-y-2">
            <div className="flex items-baseline gap-1.5">
              <span className="font-display text-[36px] font-semibold leading-none tracking-[-0.035em] text-ink">
                {effective}
              </span>
              <span className="text-[12px] font-semibold text-muted">/ 100</span>
            </div>
            <div className="pb-0.5 text-[11.5px] leading-relaxed text-muted">
              <p>
                <span className="font-bold text-ink-soft">Base {bank.baseCompliance}</span> · open RFI adjustment{' '}
                {penalty > 0 ? `−${penalty.toFixed(1)} pts` : '0.0 pts'}
              </p>
              <p>
                {bankOpen.length} open RFI{bankOpen.length === 1 ? '' : 's'} across {bank.shortName} today
              </p>
            </div>
          </div>
          <p className="mt-3 flex items-start gap-2 border-t border-line pt-3 text-[11.5px] leading-relaxed text-muted">
            <Info className="mt-0.5 size-3.5 shrink-0 text-brand-700" />
            Scores update the moment a bank submits or a deadline lapses: overdue requests cost 2.0 points, and requests due
            within 3 days carry a 1.0-point watch flag.
          </p>
        </section>
      </div>

      <div className="sticky bottom-0 z-10 mt-auto flex flex-col gap-2.5 border-t border-line bg-[#fcfbf8]/95 px-6 py-4 backdrop-blur sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[11.5px] leading-snug text-muted">
          {derived === 'submitted'
            ? 'Closed on the register — no further action needed.'
            : `Awaiting ${bank.shortName}'s Principal Officer desk.`}
        </p>
        <div className="flex items-center justify-end gap-2.5">
          <Button variant="secondary" size="md" onClick={onClose}>
            Close
          </Button>
          <Button variant="dark" size="md" onClick={() => onIssueAnother(bank.id)}>
            <FilePlus2 className="size-4" /> Issue related RFI
          </Button>
        </div>
      </div>
    </>
  );
}

function RfiDetailDrawer({
  rfi,
  onClose,
  onIssueAnother,
}: {
  rfi: Rfi | null;
  onClose: () => void;
  onIssueAnother: (bankId: BankId) => void;
}) {
  return (
    <Drawer open={Boolean(rfi)} onClose={onClose} ariaLabel={rfi ? `Section 12A request ${rfi.id}` : 'RFI details'}>
      {rfi ? <RfiDetailContent rfi={rfi} onClose={onClose} onIssueAnother={onIssueAnother} /> : null}
    </Drawer>
  );
}

export function AdminRfis() {
  const { state } = useAppStore();
  const [searchParams, setSearchParams] = useSearchParams();

  const issueParam = searchParams.get('issue');
  const rfiParam = searchParams.get('rfi');
  const issueOpen = issueParam !== null;
  const initialBankId: BankId | undefined =
    issueParam && issueParam in BANK_MAP ? (issueParam as BankId) : undefined;

  const [tab, setTab] = useState<RfiTab>('all');
  const [bankFilter, setBankFilter] = useState<'all' | BankId>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | RfiPriority>('all');
  const [query, setQuery] = useState('');

  const mutateParams = (mutate: (next: URLSearchParams) => void) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      mutate(next);
      return next;
    });
  };

  const openIssue = (bankId?: BankId) =>
    mutateParams((next) => {
      next.set('issue', bankId ?? '1');
    });
  const closeIssue = () =>
    mutateParams((next) => {
      next.delete('issue');
    });
  const openRfi = (id: string) =>
    mutateParams((next) => {
      next.set('rfi', id);
    });
  const closeRfi = () =>
    mutateParams((next) => {
      next.delete('rfi');
    });

  const handleIssued = (created: Rfi) => {
    setTab('all');
    setBankFilter('all');
    setPriorityFilter('all');
    setQuery('');
    mutateParams((next) => {
      next.delete('issue');
      next.set('rfi', created.id);
    });
  };

  const handleIssueAnother = (bankId: BankId) => {
    mutateParams((next) => {
      next.delete('rfi');
      next.set('issue', bankId);
    });
  };

  const enriched = useMemo(
    () =>
      state.rfis.map((rfi) => ({
        rfi,
        derived: rfiDerivedStatus(rfi),
        due: dueMeta(rfi.dueAt),
      })),
    [state.rfis],
  );

  const counts = useMemo(
    () => ({
      all: enriched.length,
      open: enriched.filter((item) => item.derived !== 'submitted').length,
      overdue: enriched.filter((item) => item.derived === 'overdue').length,
      submitted: enriched.filter((item) => item.derived === 'submitted').length,
      issued: enriched.filter((item) => item.derived === 'issued').length,
      inProgress: enriched.filter((item) => item.derived === 'in_progress').length,
      dueSoon: enriched.filter(
        (item) => item.derived !== 'submitted' && item.derived !== 'overdue' && item.due.dueSoon,
      ).length,
    }),
    [enriched],
  );

  const responseRate = counts.all > 0 ? Math.round((counts.submitted / counts.all) * 100) : 0;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enriched
      .filter(({ rfi, derived }) => {
        if (tab === 'open' && derived === 'submitted') return false;
        if (tab === 'overdue' && derived !== 'overdue') return false;
        if (tab === 'submitted' && derived !== 'submitted') return false;
        if (bankFilter !== 'all' && rfi.bankId !== bankFilter) return false;
        if (priorityFilter !== 'all' && rfi.priority !== priorityFilter) return false;
        if (q) {
          const haystack =
            `${rfi.id} ${rfi.subject} ${rfi.caseToken} ${rfi.alertId ?? ''} ${BANK_MAP[rfi.bankId].name} ${rfi.summary}`.toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const aOpen = a.derived !== 'submitted';
        const bOpen = b.derived !== 'submitted';
        if (aOpen !== bOpen) return aOpen ? -1 : 1;
        if (aOpen) return new Date(a.rfi.dueAt).getTime() - new Date(b.rfi.dueAt).getTime();
        return (
          new Date(b.rfi.submittedAt ?? b.rfi.issuedAt).getTime() -
          new Date(a.rfi.submittedAt ?? a.rfi.issuedAt).getTime()
        );
      });
  }, [enriched, tab, bankFilter, priorityFilter, query]);

  const filtersActive = tab !== 'all' || bankFilter !== 'all' || priorityFilter !== 'all' || query.trim() !== '';

  const clearFilters = () => {
    setTab('all');
    setBankFilter('all');
    setPriorityFilter('all');
    setQuery('');
  };

  const tabs: Array<{ key: RfiTab; label: string; count: number }> = [
    { key: 'all', label: 'All requests', count: counts.all },
    { key: 'open', label: 'Open', count: counts.open },
    { key: 'overdue', label: 'Overdue', count: counts.overdue },
    { key: 'submitted', label: 'Submitted', count: counts.submitted },
  ];

  const activeRfi = rfiParam ? (state.rfis.find((rfi) => rfi.id === rfiParam) ?? null) : null;

  return (
    <div className="page-enter space-y-6">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-[790px]">
          <p className="text-[10.5px] font-extrabold uppercase tracking-[0.17em] text-brand-700">
            FIU-IND oversight · RFI register · {todayLabel()}
          </p>
          <h1 className="mt-2.5 font-display text-[36px] font-medium leading-[1.02] tracking-[-0.032em] text-ink sm:text-[42px]">
            The RFI register.
          </h1>
          <p className="mt-3 max-w-[700px] text-[14px] leading-[1.7] text-muted">
            Issue Section 12A requests to any participating bank and watch them move from{' '}
            <span className="font-semibold text-ink-soft">Issued</span> to{' '}
            <span className="font-semibold text-ink-soft">Package prepared</span> to{' '}
            <span className="font-semibold text-ink-soft">Submitted</span> — live, with tokens only.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button size="md" onClick={() => openIssue()}>
            <FilePlus2 className="size-4" /> Issue RFI
          </Button>
        </div>
      </div>

      <div className="flex items-start gap-2.5 rounded-2xl border border-line bg-white px-4 py-3.5 text-[12.5px] leading-relaxed text-muted shadow-card">
        <LockKeyhole className="mt-0.5 size-4 shrink-0 text-brand-700" />
        <p>
          <span className="font-bold text-ink-soft">Tokens and timelines only.</span> A request carries a case token, the linked
          alert reference (if any) and a line of enquiry — never a customer name, raw VPA or KYC document. Bank submissions flow
          back here live and lift that bank&rsquo;s compliance adjustment.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <div className="rounded-[22px] border border-line bg-white p-4 shadow-card sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.13em] text-muted">Open requests</p>
            <span className="flex size-8 items-center justify-center rounded-xl bg-info-soft text-info">
              <FileText className="size-4" strokeWidth={2.1} />
            </span>
          </div>
          <p className="mt-3.5 font-display text-[30px] font-semibold leading-none tracking-[-0.03em] text-ink">
            {counts.open}
          </p>
          <p className="mt-2 text-[11.5px] font-medium text-muted">
            {counts.issued} issued · {counts.inProgress} in progress
          </p>
        </div>

        <div className="rounded-[22px] border border-line bg-white p-4 shadow-card sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.13em] text-muted">Overdue</p>
            <span
              className={cn(
                'flex size-8 items-center justify-center rounded-xl',
                counts.overdue > 0 ? 'bg-danger-soft text-danger' : 'bg-ink/[0.055] text-muted',
              )}
            >
              <AlertTriangle className="size-4" strokeWidth={2.1} />
            </span>
          </div>
          <p className="mt-3.5 font-display text-[30px] font-semibold leading-none tracking-[-0.03em] text-ink">
            {counts.overdue}
          </p>
          <p className="mt-2 text-[11.5px] font-medium text-muted">
            {counts.overdue > 0 ? '−2.0 pts per overdue request' : 'Every open request inside its window'}
          </p>
        </div>

        <div className="rounded-[22px] border border-line bg-white p-4 shadow-card sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.13em] text-muted">Due within 3 days</p>
            <span
              className={cn(
                'flex size-8 items-center justify-center rounded-xl',
                counts.dueSoon > 0 ? 'bg-warn-soft text-warn' : 'bg-ink/[0.055] text-muted',
              )}
            >
              <Clock className="size-4" strokeWidth={2.1} />
            </span>
          </div>
          <p className="mt-3.5 font-display text-[30px] font-semibold leading-none tracking-[-0.03em] text-ink">
            {counts.dueSoon}
          </p>
          <p className="mt-2 text-[11.5px] font-medium text-muted">
            {counts.dueSoon > 0 ? '−1.0 pt watch flag until submitted' : 'No deadlines inside 3 days'}
          </p>
        </div>

        <div className="rounded-[22px] border border-line bg-white p-4 shadow-card sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.13em] text-muted">Submitted</p>
            <span className="flex size-8 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
              <CheckCircle2 className="size-4" strokeWidth={2.1} />
            </span>
          </div>
          <p className="mt-3.5 font-display text-[30px] font-semibold leading-none tracking-[-0.03em] text-ink">
            {counts.submitted}
          </p>
          <p className="mt-2 text-[11.5px] font-medium text-muted">
            {responseRate}% of all requests closed
          </p>
        </div>
      </div>

      <section className="overflow-hidden rounded-[24px] border border-line bg-white shadow-card">
        <div className="flex flex-col gap-3.5 border-b border-line px-4 py-4 sm:px-6">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex gap-1.5 overflow-x-auto hide-scrollbar" role="tablist" aria-label="Filter RFIs by status">
              {tabs.map((item) => {
                const active = tab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setTab(item.key)}
                    className={cn(
                      'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40',
                      active ? 'bg-forest-900 text-[#f7f2e6]' : 'bg-ink/[0.045] text-ink-soft hover:bg-ink/[0.08]',
                    )}
                  >
                    {item.label}
                    <span className={cn('tabular text-[10.5px] font-bold', active ? 'text-gold-300' : 'text-faint')}>
                      {item.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[180px] flex-1 sm:w-[236px] sm:flex-none">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search ID, subject, token"
                  aria-label="Search RFIs"
                  className="h-9 w-full rounded-xl border border-line-strong bg-white pl-8.5 pr-3 text-[12.5px] font-medium text-ink placeholder:text-ink/35 transition focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/10"
                />
              </div>

              <div className="relative">
                <select
                  aria-label="Filter by bank"
                  value={bankFilter}
                  onChange={(event) => setBankFilter(event.target.value as 'all' | BankId)}
                  className="h-9 cursor-pointer appearance-none rounded-xl border border-line-strong bg-white pl-3 pr-8 text-[12.5px] font-semibold text-ink-soft transition focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/10"
                >
                  <option value="all">All banks</option>
                  {BANKS.map((bank) => (
                    <option key={bank.id} value={bank.id}>
                      {bank.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
              </div>

              <div className="relative">
                <select
                  aria-label="Filter by priority"
                  value={priorityFilter}
                  onChange={(event) => setPriorityFilter(event.target.value as 'all' | RfiPriority)}
                  className="h-9 cursor-pointer appearance-none rounded-xl border border-line-strong bg-white pl-3 pr-8 text-[12.5px] font-semibold text-ink-soft transition focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/10"
                >
                  <option value="all">All priorities</option>
                  {PRIORITY_ORDER.map((item) => (
                    <option key={item} value={item}>
                      {RFI_PRIORITY_META[item].label} priority
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
              </div>
            </div>
          </div>

          {filtersActive ? (
            <div className="flex items-center justify-between gap-3 text-[11.5px] text-muted">
              <span>
                Showing <span className="font-bold text-ink-soft">{filtered.length}</span> of {state.rfis.length} requests
              </span>
              <button
                type="button"
                onClick={clearFilters}
                className="rounded-lg px-2 py-1 font-bold text-brand-700 transition hover:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
              >
                Clear filters
              </button>
            </div>
          ) : null}
        </div>

        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-ink/[0.055] text-muted">
              <Search className="size-5" />
            </span>
            <p className="mt-3.5 text-[14px] font-extrabold text-ink">No RFIs match these filters</p>
            <p className="mt-1 max-w-[360px] text-[12.5px] leading-relaxed text-muted">
              Try a different status, bank or search term — or issue a new Section 12A request to a participating bank.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              {filtersActive ? (
                <Button variant="secondary" size="sm" onClick={clearFilters}>
                  Clear filters
                </Button>
              ) : null}
              <Button size="sm" onClick={() => openIssue()}>
                <FilePlus2 className="size-3.5" /> Issue RFI
              </Button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto scrollbar-thin">
            <table className="w-full min-w-[1060px] border-collapse text-left">
              <thead>
                <tr className="bg-paper/35">
                  <th className="px-5 py-3 text-[10px] font-bold uppercase tracking-[0.13em] text-faint sm:px-6">
                    RFI · subject
                  </th>
                  <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.13em] text-faint">Bank</th>
                  <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.13em] text-faint">Issued</th>
                  <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.13em] text-faint">
                    Due / response
                  </th>
                  <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.13em] text-faint">Priority</th>
                  <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.13em] text-faint">Status</th>
                  <th className="px-5 py-3 sm:px-6" />
                </tr>
              </thead>
              <tbody>
                {filtered.map(({ rfi, derived, due }) => {
                  const bank = BANK_MAP[rfi.bankId];
                  const statusMeta = RFI_STATUS_META[derived];
                  const priorityMeta = RFI_PRIORITY_META[rfi.priority];
                  const late = rfiSubmittedLate(rfi);
                  return (
                    <tr
                      key={rfi.id}
                      onClick={() => openRfi(rfi.id)}
                      className="cursor-pointer border-t border-line transition hover:bg-paper/40"
                    >
                      <td className="px-5 py-4 sm:px-6">
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            openRfi(rfi.id);
                          }}
                          className="group block max-w-[340px] text-left focus-visible:outline-none"
                        >
                          <span className="font-mono text-[11px] font-bold text-brand-700">{rfi.id}</span>
                          <span className="mt-1 block text-[13px] font-extrabold leading-snug text-ink transition group-hover:text-brand-800">
                            {rfi.subject}
                          </span>
                          <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10.5px] font-semibold text-muted">
                            <code className="rounded-md bg-ink/[0.055] px-1.5 py-0.5 font-mono text-[10px] text-ink-soft">
                              {rfi.caseToken}
                            </code>
                            {rfi.alertId ? (
                              <span className="font-mono text-[10px] text-faint">· {rfi.alertId}</span>
                            ) : (
                              <span className="text-faint">· no linked alert</span>
                            )}
                          </span>
                        </button>
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex items-center gap-2.5">
                          <BankMark bankId={bank.id} size="sm" />
                          <div className="min-w-0">
                            <p className="text-[12.5px] font-bold text-ink">{bank.shortName}</p>
                            <p className="mt-0.5 text-[10.5px] text-muted">{bank.type}</p>
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-4">
                        <p className="text-[12px] font-semibold text-ink-soft">{formatDate(rfi.issuedAt)}</p>
                        <p className="mt-0.5 text-[11px] text-muted">{timeAgo(rfi.issuedAt)}</p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-4">
                        {derived === 'submitted' ? (
                          <>
                            <p className="text-[12px] font-bold text-brand-700">
                              Submitted {formatDate(rfi.submittedAt ?? rfi.issuedAt)}
                            </p>
                            <p className="mt-0.5 text-[11px] text-muted">
                              {late ? 'After the deadline' : 'Inside the response window'}
                            </p>
                          </>
                        ) : (
                          <>
                            <p
                              className={cn(
                                'text-[12px] font-bold',
                                due.overdue ? 'text-danger' : due.dueSoon ? 'text-warn' : 'text-ink-soft',
                              )}
                            >
                              {due.label}
                            </p>
                            <p className="mt-0.5 text-[11px] text-muted">Due {formatDate(rfi.dueAt)}</p>
                          </>
                        )}
                      </td>
                      <td className="px-4 py-4">
                        <Badge tone={priorityMeta.tone} dot={rfi.priority === 'high'}>
                          {priorityMeta.label}
                        </Badge>
                      </td>
                      <td className="px-4 py-4">
                        <Badge tone={statusMeta.tone} dot pulse={derived === 'overdue'}>
                          {statusMeta.label}
                        </Badge>
                      </td>
                      <td className="px-5 py-4 text-right sm:px-6">
                        <ChevronRight className="ml-auto size-4 text-faint" />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-paper/35 px-5 py-3.5 text-[11.5px] font-medium text-muted sm:px-6">
          <span>Select a request to open its live timeline and compliance effect.</span>
          <span className="hidden sm:inline">Section 12A · PMLA 2002</span>
        </div>
      </section>

      <div className="flex items-start gap-2.5 rounded-2xl border border-line bg-white/70 px-4 py-3.5 text-[12px] leading-relaxed text-muted shadow-card">
        <LockKeyhole className="mt-0.5 size-4 shrink-0 text-brand-700" />
        <p>
          <span className="font-bold text-ink-soft">Closed loop with the bank desk.</span> When a Principal Officer prepares a
          package or submits a response, this register updates instantly and the bank&rsquo;s effective compliance score
          recomputes. Nothing customer-identifying crosses the boundary in either direction.
        </p>
      </div>

      <IssueRfiModal
        open={issueOpen}
        initialBankId={initialBankId}
        onClose={closeIssue}
        onIssued={handleIssued}
      />
      <RfiDetailDrawer rfi={activeRfi} onClose={closeRfi} onIssueAnother={handleIssueAnother} />
    </div>
  );
}
