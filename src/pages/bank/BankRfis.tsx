import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Eye,
  FileText,
  LockKeyhole,
  Send,
  Sparkles,
} from 'lucide-react';
import type { Rfi } from '../../types';
import { BANK_MAP, PRIMARY_BANK_ID } from '../../data/banks';
import { bankRfiCounts, rfiDerivedStatus } from '../../lib/risk';
import { downloadJson } from '../../lib/download';
import { cn, dueMeta, formatDate, formatDateTime, formatTime, timeAgo } from '../../lib/utils';
import { useAppStore } from '../../store/AppStore';
import { useToast } from '../../components/ui/Toast';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Modal, OverlayClose } from '../../components/ui/Overlay';
import { RFI_PRIORITY_META, RFI_STATUS_META } from './bankUtils';
import { buildRfiPackage } from './rfiPackage';

type RfiTab = 'open' | 'submitted' | 'all';

const FIELD_LABEL = 'text-[10px] font-bold uppercase tracking-[0.13em] text-faint';

function RfiPackageDialog({ rfi, onClose }: { rfi: Rfi; onClose: () => void }) {
  const { state, markRfiPrepared, submitRfi } = useAppStore();
  const { toast } = useToast();

  const [generatedAt] = useState(() => new Date().toISOString());
  const [confirming, setConfirming] = useState(false);

  const pkg = useMemo(() => buildRfiPackage(state, rfi, generatedAt), [state, rfi, generatedAt]);
  const json = useMemo(() => JSON.stringify(pkg, null, 2), [pkg]);

  const isSubmitted = rfi.status === 'submitted';
  const isPrepared = Boolean(rfi.packagePreparedAt);
  const derived = rfiDerivedStatus(rfi);
  const statusMeta = RFI_STATUS_META[derived];
  const priorityMeta = RFI_PRIORITY_META[rfi.priority];
  const due = dueMeta(rfi.dueAt);
  const alert = rfi.alertId ? state.alerts.find((item) => item.id === rfi.alertId) : undefined;

  const download = () => {
    downloadJson(`kavachkyc-${rfi.id.toLowerCase()}-section12a-package.json`, pkg);
    toast({
      title: 'Section 12A package downloaded',
      description: `${rfi.id} · tokenised response package saved as JSON. No raw customer data included.`,
      tone: 'success',
    });
  };

  const copyJson = async () => {
    try {
      await navigator.clipboard.writeText(json);
      toast({ title: 'Package JSON copied to clipboard', tone: 'success' });
    } catch {
      toast({ title: 'Clipboard unavailable', description: 'Use “Download JSON” to save the package instead.', tone: 'warn' });
    }
  };

  const prepare = () => {
    markRfiPrepared(rfi.id);
    toast({
      title: 'Package marked prepared',
      description: `${rfi.id} moved to In progress. Submit it to FIU-IND when you are ready.`,
      tone: 'info',
    });
  };

  const submit = () => {
    submitRfi(rfi.id);
    setConfirming(false);
    toast({
      title: 'Section 12A response submitted',
      description: `${rfi.id} now shows as Submitted in FIU-IND oversight and the compliance adjustment lifts.`,
      tone: 'success',
    });
  };

  const contents = [
    {
      label: alert ? 'Linked alert summary, score and exposure' : 'Case reference and request summary',
      detail: alert ? `${alert.id} · ${alert.typology} · score ${alert.riskScore}` : `${rfi.caseToken} · no linked alert`,
      ready: true,
    },
    {
      label: 'Signal factors and Principal Officer rationale',
      detail: alert ? `${alert.factors.length} weighted factors` : 'To be completed by the desk',
      ready: Boolean(alert),
    },
    {
      label: 'Tokenised transaction trail',
      detail: alert ? `${alert.trail.length} of ${alert.txnCount} hops · amounts, channels, bank tokens` : 'No linked trail',
      ready: Boolean(alert),
    },
    {
      label: 'Linked remittance screens and registry matches',
      detail: `${pkg.linked_remittance_screens.length} screen${pkg.linked_remittance_screens.length === 1 ? '' : 's'} · ${pkg.negative_registry_matches.length} registry match${pkg.negative_registry_matches.length === 1 ? '' : 'es'}`,
      ready: true,
    },
    {
      label: 'Data-minimisation attestation',
      detail: 'No raw PII, documents or VPA handles included',
      ready: true,
    },
  ];

  return (
    <Modal open onClose={onClose} size="xl" ariaLabel={`Section 12A response package for ${rfi.id}`}>
      <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-5 sm:px-7">
        <div className="flex min-w-0 items-start gap-3.5">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-forest-900 text-gold-200">
            <FileText className="size-5" strokeWidth={2.1} />
          </span>
          <div className="min-w-0">
            <p className="text-[10.5px] font-extrabold uppercase tracking-[0.16em] text-brand-700">
              FIU-IND · Section {rfi.section} response package
            </p>
            <h2 className="mt-1.5 font-display text-[25px] font-semibold leading-[1.1] tracking-[-0.028em] text-ink sm:text-[29px]">
              {rfi.subject}
            </h2>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11.5px] font-bold text-ink-soft">{rfi.id}</span>
              <Badge tone={statusMeta.tone} dot pulse={derived === 'overdue'}>
                {statusMeta.label}
              </Badge>
              <Badge tone={priorityMeta.tone}>{priorityMeta.label} priority</Badge>
              <Badge tone="outline">{isPrepared ? 'Package prepared' : 'Draft package'}</Badge>
            </div>
          </div>
        </div>
        <OverlayClose onClick={onClose} />
      </div>

      <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-[1fr_0.94fr]">
        <div className="space-y-5">
          <section className="rounded-2xl border border-line bg-white p-4 sm:p-5">
            <p className={FIELD_LABEL}>Request from FIU-IND Oversight</p>
            <p className="mt-2 text-[13px] leading-[1.7] text-ink-soft">{rfi.summary}</p>
            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3.5 border-t border-line pt-4">
              <div>
                <dt className={FIELD_LABEL}>Case token</dt>
                <dd className="mt-1">
                  <code className="rounded-lg bg-ink/[0.055] px-2 py-1 font-mono text-[11px] font-semibold text-ink-soft">
                    {rfi.caseToken}
                  </code>
                </dd>
              </div>
              <div>
                <dt className={FIELD_LABEL}>Linked alert</dt>
                <dd className="mt-1">
                  {rfi.alertId && alert ? (
                    <Link
                      to={`/bank/alerts?alert=${rfi.alertId}`}
                      onClick={onClose}
                      className="inline-flex items-center gap-1 font-mono text-[11.5px] font-bold text-brand-700 transition hover:text-brand-800"
                    >
                      {rfi.alertId} <ArrowUpRight className="size-3" />
                    </Link>
                  ) : (
                    <span className="text-[12px] font-semibold text-muted">General request</span>
                  )}
                </dd>
              </div>
              <div>
                <dt className={FIELD_LABEL}>Issued</dt>
                <dd className="mt-1 text-[12px] font-semibold text-ink-soft">
                  {formatDate(rfi.issuedAt)} · {formatTime(rfi.issuedAt)}
                  <span className="mt-0.5 block text-[11px] font-medium text-muted">{rfi.issuedBy}</span>
                </dd>
              </div>
              <div>
                <dt className={FIELD_LABEL}>Response due</dt>
                <dd className="mt-1 text-[12px] font-semibold text-ink-soft">
                  {formatDate(rfi.dueAt)} · {formatTime(rfi.dueAt)}
                  <span className="mt-1 block">
                    {isSubmitted ? (
                      <Badge tone="success" dot>
                        Submitted
                      </Badge>
                    ) : (
                      <Badge tone={due.overdue ? 'danger' : due.dueSoon ? 'warning' : 'outline'} dot={due.overdue || due.dueSoon}>
                        {due.label}
                      </Badge>
                    )}
                  </span>
                </dd>
              </div>
            </dl>
          </section>

          <section>
            <h3 className="text-[13.5px] font-extrabold tracking-[-0.01em] text-ink">What this package contains</h3>
            <ul className="mt-3 space-y-2.5">
              {contents.map((item) => (
                <li key={item.label} className="flex items-start gap-3 rounded-xl border border-line bg-white px-3.5 py-3">
                  <span
                    className={cn(
                      'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full',
                      item.ready ? 'bg-brand-50 text-brand-700' : 'bg-gold-100 text-gold-600',
                    )}
                  >
                    {item.ready ? <Check className="size-3" strokeWidth={3} /> : <Clock className="size-3" strokeWidth={2.6} />}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-bold leading-snug text-ink">{item.label}</p>
                    <p className="mt-0.5 text-[11.5px] leading-snug text-muted">{item.detail}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h3 className="text-[13.5px] font-extrabold tracking-[-0.01em] text-ink">Response timeline</h3>
            <ol className="relative mt-3.5 space-y-4 before:absolute before:bottom-2 before:left-[13px] before:top-2 before:w-px before:bg-line">
              <li className="relative flex items-start gap-3.5">
                <span className="relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700 ring-4 ring-[#fcfbf8]">
                  <Check className="size-3.5" strokeWidth={2.8} />
                </span>
                <div>
                  <p className="text-[12.5px] font-bold text-ink">Request received from FIU-IND</p>
                  <p className="mt-0.5 text-[11.5px] text-muted">{formatDateTime(rfi.issuedAt)} · {rfi.issuedBy}</p>
                </div>
              </li>
              <li className="relative flex items-start gap-3.5">
                <span
                  className={cn(
                    'relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full ring-4 ring-[#fcfbf8]',
                    isPrepared ? 'bg-brand-600 text-white' : 'bg-ink/[0.07] text-muted',
                  )}
                >
                  {isPrepared ? <Check className="size-3.5" strokeWidth={2.8} /> : <FileText className="size-3.5" />}
                </span>
                <div>
                  <p className={cn('text-[12.5px] font-bold', isPrepared ? 'text-ink' : 'text-muted')}>
                    {isPrepared ? 'Package auto-assembled and marked prepared' : 'Package awaiting preparation'}
                  </p>
                  <p className="mt-0.5 text-[11.5px] text-muted">
                    {rfi.packagePreparedAt
                      ? `${formatDateTime(rfi.packagePreparedAt)} · moved to In progress`
                      : 'Mark prepared below, or submit to assemble automatically.'}
                  </p>
                </div>
              </li>
              <li className="relative flex items-start gap-3.5">
                <span
                  className={cn(
                    'relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full ring-4 ring-[#fcfbf8]',
                    isSubmitted
                      ? 'bg-brand-700 text-white'
                      : derived === 'overdue'
                        ? 'bg-danger-soft text-danger'
                        : 'bg-ink/[0.07] text-muted',
                  )}
                >
                  {isSubmitted ? (
                    <CheckCircle2 className="size-4" />
                  ) : derived === 'overdue' ? (
                    <AlertTriangle className="size-3.5" />
                  ) : (
                    <Send className="size-3.5" />
                  )}
                </span>
                <div>
                  <p
                    className={cn(
                      'text-[12.5px] font-bold',
                      isSubmitted ? 'text-ink' : derived === 'overdue' ? 'text-danger' : 'text-muted',
                    )}
                  >
                    {isSubmitted
                      ? 'Response submitted to FIU-IND'
                      : derived === 'overdue'
                        ? `Submission overdue — ${due.label.toLowerCase()}`
                        : 'Submission pending'}
                  </p>
                  <p className="mt-0.5 text-[11.5px] text-muted">
                    {rfi.submittedAt
                      ? `${formatDateTime(rfi.submittedAt)} · compliance adjustment lifted`
                      : `Due ${formatDate(rfi.dueAt)} · overdue responses reduce Aranya’s compliance score by 2 points`}
                  </p>
                </div>
              </li>
            </ol>
          </section>

          <div className="flex items-start gap-2.5 rounded-2xl border border-line bg-paper/50 px-4 py-3.5 text-[11.5px] leading-relaxed text-muted">
            <LockKeyhole className="mt-0.5 size-4 shrink-0 text-brand-700" />
            <p>
              This package is generated in your browser from tokenised records Aranya Bank already holds. No raw identifiers,
              documents or VPA handles are attached, requested or transmitted.
            </p>
          </div>
        </div>

        <div className="min-w-0">
          <div className="overflow-hidden rounded-[22px] border border-white/[0.06] bg-forest-950 text-[#f7f2e6] shadow-float lg:sticky lg:top-4">
            <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-4 py-3.5">
              <div className="flex items-center gap-2.5">
                <span className="flex size-7 items-center justify-center rounded-lg bg-gold-400/15 text-gold-300">
                  <FileText className="size-3.5" strokeWidth={2.2} />
                </span>
                <div>
                  <p className="text-[11.5px] font-bold text-white/90">package.json</p>
                  <p className="font-mono text-[9.5px] text-white/35">tokenised · no raw PII</p>
                </div>
              </div>
              <button
                type="button"
                onClick={copyJson}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.05] px-2.5 text-[11px] font-bold text-white/70 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-300/60"
              >
                <Copy className="size-3.5" /> Copy
              </button>
            </div>
            <pre className="max-h-[480px] overflow-auto scrollbar-thin p-4 font-mono text-[10.5px] leading-[1.65] text-white/62">
              {json}
            </pre>
            <div className="flex items-center justify-between gap-2 border-t border-white/[0.08] px-4 py-2.5 text-[10px] font-semibold text-white/35">
              <span>{json.split('\n').length} lines · JSON</span>
              <span className="inline-flex items-center gap-1.5">
                <LockKeyhole className="size-3 text-gold-300/80" /> generated locally
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="sticky bottom-0 z-20 border-t border-line bg-[#fcfbf8]/95 px-5 py-4 backdrop-blur sm:px-7">
        {isSubmitted ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-start gap-2.5 text-[12px] leading-relaxed text-ink-soft">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand-700" />
              <span>
                <span className="font-bold text-ink">Response submitted.</span> {rfi.id} was delivered to FIU-IND oversight on{' '}
                {formatDateTime(rfi.submittedAt ?? rfi.issuedAt)}.
              </span>
            </p>
            <div className="flex shrink-0 items-center justify-end gap-2.5">
              <Button variant="secondary" size="md" onClick={download}>
                <Download className="size-4" /> Download JSON
              </Button>
              <Button size="md" onClick={onClose}>
                Done
              </Button>
            </div>
          </div>
        ) : confirming ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-start gap-2.5 text-[12px] leading-relaxed text-ink-soft">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-gold-600" />
              <span>
                <span className="font-bold text-ink">Submit to FIU-IND now?</span> The package will be locked as prepared and
                submitted for {BANK_MAP[rfi.bankId].name}. This cannot be undone in the demo.
              </span>
            </p>
            <div className="flex shrink-0 items-center justify-end gap-2.5">
              <Button variant="secondary" size="md" onClick={() => setConfirming(false)}>
                Not yet
              </Button>
              <Button size="md" onClick={submit}>
                <Send className="size-4" /> Confirm &amp; submit
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <p className="text-[11.5px] font-medium text-muted">
              {isPrepared
                ? `Package prepared ${timeAgo(rfi.packagePreparedAt ?? rfi.issuedAt)} · ready for submission.`
                : 'Download a draft, mark the package prepared, then submit to FIU-IND.'}
            </p>
            <div className="flex flex-wrap shrink-0 items-center gap-2.5 lg:justify-end">
              <Button variant="secondary" size="md" onClick={download}>
                <Download className="size-4" /> Download JSON
              </Button>
              {!isPrepared ? (
                <Button variant="dark" size="md" onClick={prepare}>
                  <Check className="size-4" /> Mark package prepared
                </Button>
              ) : null}
              <Button size="md" onClick={() => setConfirming(true)}>
                <Send className="size-4" /> Submit to FIU-IND
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

export function BankRfis() {
  const { state } = useAppStore();
  const [tab, setTab] = useState<RfiTab>('open');
  const [packageRfiId, setPackageRfiId] = useState<string | null>(null);

  const bankRfis = useMemo(
    () => state.rfis.filter((rfi) => rfi.bankId === PRIMARY_BANK_ID),
    [state.rfis],
  );
  const counts = useMemo(() => bankRfiCounts(state.rfis, PRIMARY_BANK_ID), [state.rfis]);
  const openRfis = useMemo(() => bankRfis.filter((rfi) => rfi.status !== 'submitted'), [bankRfis]);
  const dueSoon = useMemo(
    () =>
      openRfis.filter((rfi) => {
        const derived = rfiDerivedStatus(rfi);
        return derived !== 'overdue' && dueMeta(rfi.dueAt).dueSoon;
      }).length,
    [openRfis],
  );
  const overdue = useMemo(() => openRfis.filter((rfi) => rfiDerivedStatus(rfi) === 'overdue').length, [openRfis]);

  const sorted = useMemo(
    () =>
      [...bankRfis].sort((a, b) => {
        const aOpen = a.status !== 'submitted';
        const bOpen = b.status !== 'submitted';
        if (aOpen !== bOpen) return aOpen ? -1 : 1;
        if (aOpen) return new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime();
        return new Date(b.submittedAt ?? b.issuedAt).getTime() - new Date(a.submittedAt ?? a.issuedAt).getTime();
      }),
    [bankRfis],
  );

  const tabs: Array<{ key: RfiTab; label: string; count: number }> = [
    { key: 'open', label: 'Awaiting response', count: openRfis.length },
    { key: 'submitted', label: 'Submitted', count: counts.submitted },
    { key: 'all', label: 'All requests', count: bankRfis.length },
  ];

  const visible = sorted.filter((rfi) => {
    if (tab === 'open') return rfi.status !== 'submitted';
    if (tab === 'submitted') return rfi.status === 'submitted';
    return true;
  });

  const packageRfi = packageRfiId ? (bankRfis.find((rfi) => rfi.id === packageRfiId) ?? null) : null;

  return (
    <div className="page-enter space-y-6">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-[780px]">
          <p className="text-[10.5px] font-extrabold uppercase tracking-[0.17em] text-brand-700">
            Principal Officer desk · FIU-IND requests
          </p>
          <h1 className="mt-2.5 font-display text-[36px] font-medium leading-[1.02] tracking-[-0.032em] text-ink sm:text-[42px]">
            Answer Section 12A once. Automatically.
          </h1>
          <p className="mt-3 max-w-[680px] text-[14px] leading-[1.7] text-muted">
            Each request from FIU-IND becomes a tokenised response package — assembled from the linked alert, signal factors,
            transaction trail and remittance checks already in your desk. Review it, mark it prepared and submit.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {overdue > 0 ? (
            <Badge tone="danger" dot pulse>
              {overdue} overdue · −2 pts each
            </Badge>
          ) : (
            <Badge tone="success" dot>
              No overdue RFIs
            </Badge>
          )}
          <Badge tone="outline">Section 12A · PMLA 2002</Badge>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <div className="rounded-[22px] border border-line bg-white p-4 shadow-card sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.13em] text-muted">Awaiting response</p>
            <span className="flex size-8 items-center justify-center rounded-xl bg-info-soft text-info">
              <FileText className="size-4" strokeWidth={2.1} />
            </span>
          </div>
          <p className="mt-3.5 font-display text-[30px] font-semibold leading-none tracking-[-0.03em] text-ink">{counts.open}</p>
          <p className="mt-2 text-[11.5px] font-medium text-muted">
            {dueSoon > 0 ? `${dueSoon} due within 3 days` : 'No deadlines within 3 days'}
          </p>
        </div>

        <div className="rounded-[22px] border border-line bg-white p-4 shadow-card sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.13em] text-muted">Package in progress</p>
            <span className="flex size-8 items-center justify-center rounded-xl bg-gold-100 text-gold-600">
              <Sparkles className="size-4" strokeWidth={2.1} />
            </span>
          </div>
          <p className="mt-3.5 font-display text-[30px] font-semibold leading-none tracking-[-0.03em] text-ink">
            {counts.inProgress}
          </p>
          <p className="mt-2 text-[11.5px] font-medium text-muted">Acknowledged or package prepared</p>
        </div>

        <div className="rounded-[22px] border border-line bg-white p-4 shadow-card sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.13em] text-muted">Overdue</p>
            <span
              className={cn(
                'flex size-8 items-center justify-center rounded-xl',
                overdue > 0 ? 'bg-danger-soft text-danger' : 'bg-ink/[0.055] text-muted',
              )}
            >
              <AlertTriangle className="size-4" strokeWidth={2.1} />
            </span>
          </div>
          <p className="mt-3.5 font-display text-[30px] font-semibold leading-none tracking-[-0.03em] text-ink">{overdue}</p>
          <p className="mt-2 text-[11.5px] font-medium text-muted">
            {overdue > 0 ? 'Each overdue request costs 2 compliance points' : 'All responses inside their window'}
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
          <p className="mt-2 text-[11.5px] font-medium text-muted">Delivered to FIU-IND oversight</p>
        </div>
      </div>

      <section className="overflow-hidden rounded-[24px] border border-line bg-white shadow-card">
        <div className="flex flex-col gap-3.5 border-b border-line px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex gap-1.5 overflow-x-auto hide-scrollbar" role="tablist" aria-label="Filter RFIs">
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
          <p className="flex items-center gap-1.5 text-[11.5px] font-semibold text-muted">
            <Sparkles className="size-3.5 text-gold-600" /> Packages auto-assembled from tokenised records only
          </p>
        </div>

        {visible.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
              <CheckCircle2 className="size-5" />
            </span>
            <p className="mt-3.5 text-[14px] font-extrabold text-ink">
              {tab === 'open' ? 'Desk is clear — no RFIs awaiting a response' : 'Nothing here yet'}
            </p>
            <p className="mt-1 max-w-[350px] text-[12.5px] leading-relaxed text-muted">
              {tab === 'open'
                ? 'When FIU-IND issues a new Section 12A request it lands here immediately, with a package ready to review.'
                : 'Submitted responses will appear here once you complete a package.'}
            </p>
          </div>
        ) : (
          <div className="space-y-4 bg-paper/25 p-4 sm:p-5">
            {visible.map((rfi) => {
              const derived = rfiDerivedStatus(rfi);
              const statusMeta = RFI_STATUS_META[derived];
              const priorityMeta = RFI_PRIORITY_META[rfi.priority];
              const due = dueMeta(rfi.dueAt);
              const alert = rfi.alertId ? state.alerts.find((item) => item.id === rfi.alertId) : undefined;
              const isSubmitted = rfi.status === 'submitted';
              const packageReady = Boolean(rfi.packagePreparedAt);

              return (
                <article
                  key={rfi.id}
                  className={cn(
                    'rounded-[22px] border bg-white p-5 shadow-[0_1px_2px_rgba(10,32,27,0.03)] transition sm:p-6',
                    derived === 'overdue' ? 'border-danger/30' : 'border-line',
                  )}
                >
                  <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11.5px] font-bold text-ink">{rfi.id}</span>
                        <Badge tone="outline">Section {rfi.section}</Badge>
                        <Badge tone={priorityMeta.tone} dot={rfi.priority === 'high'}>
                          {priorityMeta.label} priority
                        </Badge>
                        <Badge tone={statusMeta.tone} dot pulse={derived === 'overdue'}>
                          {statusMeta.label}
                        </Badge>
                      </div>
                      <h3 className="mt-3 font-display text-[24px] font-semibold leading-[1.12] tracking-[-0.022em] text-ink">
                        {rfi.subject}
                      </h3>
                      <p className="mt-2 max-w-[760px] text-[13px] leading-[1.7] text-muted">{rfi.summary}</p>
                    </div>

                    <div className="flex shrink-0 flex-col gap-2 lg:w-[236px]">
                      <Button
                        variant={isSubmitted ? 'secondary' : 'primary'}
                        size="md"
                        onClick={() => setPackageRfiId(rfi.id)}
                        className="w-full"
                      >
                        {isSubmitted ? <Eye className="size-4" /> : <FileText className="size-4" />}
                        {isSubmitted
                          ? 'View response package'
                          : packageReady
                            ? 'Review & submit package'
                            : 'Preview 12A package'}
                      </Button>
                      {isSubmitted ? (
                        <p className="text-center text-[11.5px] font-bold text-brand-700">
                          Submitted {formatDate(rfi.submittedAt ?? rfi.issuedAt)}
                        </p>
                      ) : (
                        <p
                          className={cn(
                            'flex items-center justify-center gap-1.5 text-[11.5px] font-bold',
                            due.overdue ? 'text-danger' : due.dueSoon ? 'text-warn' : 'text-muted',
                          )}
                        >
                          <Clock className="size-3.5" /> {due.label}
                        </p>
                      )}
                    </div>
                  </div>

                  <dl className="mt-5 grid gap-x-6 gap-y-3.5 rounded-2xl border border-line bg-paper/35 p-4 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <dt className={FIELD_LABEL}>Case token</dt>
                      <dd className="mt-1.5">
                        <code className="rounded-lg bg-ink/[0.055] px-2 py-1 font-mono text-[11px] font-semibold text-ink-soft">
                          {rfi.caseToken}
                        </code>
                      </dd>
                    </div>
                    <div>
                      <dt className={FIELD_LABEL}>Linked alert</dt>
                      <dd className="mt-1.5">
                        {rfi.alertId && alert ? (
                          <Link
                            to={`/bank/alerts?alert=${rfi.alertId}`}
                            className="inline-flex items-center gap-1 font-mono text-[11.5px] font-bold text-brand-700 transition hover:text-brand-800"
                          >
                            {rfi.alertId} <ArrowUpRight className="size-3" />
                          </Link>
                        ) : (
                          <span className="text-[12px] font-semibold text-muted">General request</span>
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className={FIELD_LABEL}>Issued</dt>
                      <dd className="mt-1.5 text-[12px] font-semibold text-ink-soft">
                        {formatDate(rfi.issuedAt)}
                        <span className="mt-0.5 block text-[11px] font-medium text-muted">
                          {formatTime(rfi.issuedAt)} · {rfi.issuedBy}
                        </span>
                      </dd>
                    </div>
                    <div>
                      <dt className={FIELD_LABEL}>Response due</dt>
                      <dd className="mt-1.5 text-[12px] font-semibold text-ink-soft">
                        {formatDate(rfi.dueAt)}
                        <span
                          className={cn(
                            'mt-0.5 block text-[11px] font-medium',
                            !isSubmitted && due.overdue ? 'text-danger' : !isSubmitted && due.dueSoon ? 'text-warn' : 'text-muted',
                          )}
                        >
                          {isSubmitted
                            ? `Submitted ${formatDateTime(rfi.submittedAt ?? rfi.issuedAt)}`
                            : `${formatTime(rfi.dueAt)} · ${due.label}`}
                        </span>
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-2 text-[11.5px] font-semibold">
                    <span className="inline-flex items-center gap-1.5 text-ink-soft">
                      <Check className="size-3.5 text-brand-600" strokeWidth={2.8} /> Request received {timeAgo(rfi.issuedAt)}
                    </span>
                    <ChevronRight className="hidden size-3.5 text-faint sm:block" />
                    <span className={cn('inline-flex items-center gap-1.5', packageReady ? 'text-ink-soft' : 'text-faint')}>
                      {packageReady ? (
                        <Check className="size-3.5 text-brand-600" strokeWidth={2.8} />
                      ) : (
                        <Clock className="size-3.5" />
                      )}
                      {packageReady && rfi.packagePreparedAt
                        ? `Package prepared ${timeAgo(rfi.packagePreparedAt)}`
                        : 'Package not prepared yet'}
                    </span>
                    <ChevronRight className="hidden size-3.5 text-faint sm:block" />
                    {isSubmitted ? (
                      <span className="inline-flex items-center gap-1.5 text-brand-700">
                        <CheckCircle2 className="size-3.5" /> Submitted {timeAgo(rfi.submittedAt ?? rfi.issuedAt)}
                      </span>
                    ) : derived === 'overdue' ? (
                      <span className="inline-flex items-center gap-1.5 text-danger">
                        <AlertTriangle className="size-3.5" /> Overdue — submit to stop the compliance penalty
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-faint">
                        <Clock className="size-3.5" /> Awaiting submission
                      </span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <div className="flex items-start gap-2.5 rounded-2xl border border-line bg-white/70 px-4 py-3.5 text-[12px] leading-relaxed text-muted shadow-card">
        <LockKeyhole className="mt-0.5 size-4 shrink-0 text-brand-700" />
        <p>
          <span className="font-bold text-ink-soft">Why packages are safe to share.</span> FIU-IND asks for the tokenised
          chronology and rationale, never the customer’s raw KYC record. Every line in a response package already lives inside
          Aranya Bank’s own tokenised desk — the blind layer carries proof, not paperwork.
        </p>
      </div>

      {packageRfi ? <RfiPackageDialog key={packageRfi.id} rfi={packageRfi} onClose={() => setPackageRfiId(null)} /> : null}
    </div>
  );
}
