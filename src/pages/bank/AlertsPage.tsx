import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  ChevronRight,
  LockKeyhole,
  Search,
  Siren,
  SlidersHorizontal,
  X,
  Zap,
} from 'lucide-react';
import type { Alert, AlertStatus, RiskBand } from '../../types';
import { PRIMARY_BANK_ID, getBank } from '../../data/banks';
import { getSimulatedAlerts } from '../../data/seed';
import { useAppStore } from '../../store/AppStore';
import { useToast } from '../../components/ui/Toast';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Select } from '../../components/ui/Field';
import { Drawer, OverlayClose } from '../../components/ui/Overlay';
import { BankMark } from '../../components/brand/Brand';
import { countBands, getRiskBand, RISK_BAND_META } from '../../lib/risk';
import { cn, formatDateTime, formatINR, timeAgo } from '../../lib/utils';
import { ThresholdModal } from './ThresholdModal';
import { ALERT_STATUS_META, RISK_BAND_BAR, RISK_BAND_TONE } from './bankUtils';

type StatusFilter = 'all' | AlertStatus;
type BandFilter = 'all' | RiskBand;
type SortKey = 'risk' | 'newest' | 'amount';

const STATUS_TABS: Array<{ key: StatusFilter; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'open', label: 'Open' },
  { key: 'reviewing', label: 'Reviewing' },
  { key: 'escalated', label: 'Escalated' },
  { key: 'closed', label: 'Closed' },
];

const BAND_FILTERS: Array<{ key: BandFilter; label: string }> = [
  { key: 'all', label: 'All bands' },
  { key: 'high', label: 'High' },
  { key: 'medium', label: 'Medium' },
  { key: 'low', label: 'Low' },
];

const BAND_ORDER: RiskBand[] = ['high', 'medium', 'low'];

function windowLabel(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 1440) return `${Math.round((minutes / 60) * 10) / 10} hr`;
  return `${Math.round(minutes / 1440)} day${minutes >= 2880 ? 's' : ''}`;
}

function AlertDetailDrawer({ alert, onClose }: { alert: Alert | null; onClose: () => void }) {
  const { state, setAlertStatus } = useAppStore();
  const { toast } = useToast();
  const navigate = useNavigate();
  if (!alert) return null;

  const thresholds = state.thresholds;
  const band = getRiskBand(alert.riskScore, thresholds);
  const bandMeta = RISK_BAND_META[band];
  const statusMeta = ALERT_STATUS_META[alert.status];
  const maxWeight = Math.max(...alert.factors.map((factor) => factor.weight), 1);
  const reviewPct = Math.min(100, Math.max(0, thresholds.review));
  const escalatePct = Math.min(100, Math.max(0, thresholds.escalate));

  const escalate = () => {
    setAlertStatus(alert.id, 'escalated');
    toast({
      title: 'Alert escalated to FIU-IND',
      description: `${alert.id} · ${alert.customerToken} moved into the FIU case pool as a tokenised reference.`,
      tone: 'success',
    });
  };
  const markReviewing = () => {
    setAlertStatus(alert.id, 'reviewing');
    toast({
      title: 'Alert marked under review',
      description: `${alert.id} stays in your queue while you assess the signal factors.`,
      tone: 'info',
    });
  };
  const dismiss = () => {
    setAlertStatus(alert.id, 'closed');
    toast({
      title: 'Alert closed as false positive',
      description: `${alert.id} is now excluded from live bands and queues. You can reopen it from the closed tab.`,
      tone: 'info',
    });
  };
  const reopen = () => {
    setAlertStatus(alert.id, 'reviewing');
    toast({
      title: 'Alert reopened for review',
      description: `${alert.id} is back in your queue as under review.`,
      tone: 'info',
    });
  };

  return (
    <Drawer open onClose={onClose} ariaLabel={`Alert details ${alert.id}`}>
      <div className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-line bg-[#fcfbf8]/95 px-6 py-4 backdrop-blur">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-mono text-[11.5px] font-semibold text-muted">{alert.id}</span>
          <Badge tone={statusMeta.tone} dot>
            {statusMeta.label}
          </Badge>
          <Badge tone={RISK_BAND_TONE[band]}>{bandMeta.label} · {bandMeta.action}</Badge>
        </div>
        <OverlayClose onClick={onClose} />
      </div>

      <div className="flex-1 px-6 py-6">
        <p className="text-[10.5px] font-extrabold uppercase tracking-[0.16em] text-brand-700">AML alert · Aranya Bank</p>
        <h2 className="mt-2 font-display text-[31px] font-semibold leading-[1.05] tracking-[-0.03em] text-ink">{alert.typology}</h2>
        <p className="mt-2 text-[12.5px] text-muted">
          Detected {timeAgo(alert.detectedAt)} · {formatDateTime(alert.detectedAt)}
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-ink/[0.055] px-2.5 py-1.5 font-mono text-[11.5px] font-semibold text-ink-soft">
            <LockKeyhole className="size-3 text-brand-700" /> {alert.customerToken}
          </span>
          <span className="text-[11.5px] text-muted">blind customer token · no PII attached</span>
        </div>

        <div className="mt-5 rounded-2xl border border-line bg-white p-4 sm:p-5">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-faint">Risk score</p>
              <p className="mt-1 font-display text-[42px] font-semibold leading-none tracking-[-0.035em] text-ink">
                {alert.riskScore}
                <span className="text-[18px] font-normal text-faint"> / 100</span>
              </p>
            </div>
            <Badge tone={RISK_BAND_TONE[band]} dot>
              {bandMeta.label} · {bandMeta.action}
            </Badge>
          </div>

          <div className="relative mt-6 h-2 rounded-full bg-ink/[0.07]">
            <div
              className={cn('h-full rounded-full transition-all duration-500', RISK_BAND_BAR[band])}
              style={{ width: `${alert.riskScore}%` }}
            />
            <span
              className="absolute -top-1 h-4 w-0.5 rounded-full bg-white shadow-[0_0_0_1px_rgba(15,33,28,0.18)]"
              style={{ left: `${reviewPct}%` }}
              title={`Review threshold: ${thresholds.review}`}
            />
            <span
              className="absolute -top-1 h-4 w-0.5 rounded-full bg-white shadow-[0_0_0_1px_rgba(15,33,28,0.18)]"
              style={{ left: `${escalatePct}%` }}
              title={`Escalation threshold: ${thresholds.escalate}`}
            />
          </div>
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[10.5px] font-semibold text-faint">
            <span>0</span>
            <span>Review marker · {thresholds.review}</span>
            <span>Escalate marker · {thresholds.escalate}</span>
            <span>100</span>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-line bg-white px-4 py-3.5">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-faint">Exposure</p>
            <p className="mt-1.5 text-[16px] font-extrabold tracking-[-0.015em] text-ink">{formatINR(alert.amount)}</p>
          </div>
          <div className="rounded-2xl border border-line bg-white px-4 py-3.5">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-faint">Pattern window</p>
            <p className="mt-1.5 text-[16px] font-extrabold tracking-[-0.015em] text-ink">
              {alert.txnCount} txns <span className="text-[12px] font-semibold text-muted">in {windowLabel(alert.windowMinutes)}</span>
            </p>
          </div>
        </div>

        <div className="mt-6">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-faint">Counterparty bank tokens</p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {alert.counterpartyBankIds.map((bankId) => (
              <span
                key={bankId}
                className="inline-flex items-center gap-2 rounded-full border border-line bg-white py-1 pl-1 pr-3 text-[12px] font-bold text-ink-soft"
              >
                <BankMark bankId={bankId} size="sm" className="size-6 rounded-full text-[11px]" />
                {getBank(bankId).name}
              </span>
            ))}
          </div>
        </div>

        <div className="mt-6">
          <h3 className="text-[13.5px] font-extrabold tracking-[-0.01em] text-ink">Why the blind layer flagged this</h3>
          <p className="mt-2.5 rounded-2xl border border-line bg-white p-4 text-[13px] leading-[1.75] text-ink-soft">
            {alert.reason}
          </p>
        </div>

        <div className="mt-6">
          <div className="flex items-end justify-between gap-3">
            <div>
              <h3 className="text-[13.5px] font-extrabold tracking-[-0.01em] text-ink">Signal factors</h3>
              <p className="mt-0.5 text-[11.5px] text-muted">Explainable weights that sum to the risk score.</p>
            </div>
            <span className="shrink-0 rounded-lg bg-ink/[0.055] px-2 py-1 font-mono text-[10.5px] font-semibold text-ink-soft">
              Σ {alert.factors.reduce((sum, factor) => sum + factor.weight, 0)}
            </span>
          </div>
          <div className="mt-4 space-y-4">
            {alert.factors.map((factor) => (
              <div key={factor.label}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[12.5px] font-bold text-ink">{factor.label}</p>
                    <p className="mt-0.5 text-[11.5px] leading-snug text-muted">{factor.detail}</p>
                  </div>
                  <span className="shrink-0 font-mono text-[12px] font-bold text-ink-soft">+{factor.weight}</span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink/[0.06]">
                  <div
                    className="h-full rounded-full bg-brand-500"
                    style={{ width: `${(factor.weight / maxWeight) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-6">
          <h3 className="text-[13.5px] font-extrabold tracking-[-0.01em] text-ink">Tokenised transaction trail</h3>
          <p className="mt-0.5 text-[11.5px] text-muted">Amounts, channels and counterparty bank tokens only — no names or account numbers.</p>
          <div className="mt-3 space-y-2">
            {alert.trail.map((txn, index) => {
              const credit = txn.direction === 'credit';
              return (
                <div
                  key={`${txn.offset}-${index}`}
                  className="flex items-center gap-3 rounded-xl border border-line bg-white px-3.5 py-2.5"
                >
                  <span className="w-11 shrink-0 font-mono text-[10.5px] font-semibold text-muted">{txn.offset}</span>
                  <span
                    className={cn(
                      'flex size-8 shrink-0 items-center justify-center rounded-xl',
                      credit ? 'bg-brand-50 text-brand-700' : 'bg-gold-100 text-gold-600',
                    )}
                  >
                    {credit ? <ArrowDownLeft className="size-4" strokeWidth={2.2} /> : <ArrowUpRight className="size-4" strokeWidth={2.2} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[12.5px] font-bold text-ink">
                      {credit ? 'Credit' : 'Debit'} <span className="font-medium text-muted">· {txn.channel}</span>
                    </p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted">
                      <BankMark bankId={txn.bankId} size="sm" className="size-4 rounded-[5px] text-[9px] shadow-none" />
                      {getBank(txn.bankId).name}
                    </p>
                  </div>
                  <span className="tabular shrink-0 text-[12.5px] font-extrabold text-ink">{formatINR(txn.amount)}</span>
                </div>
              );
            })}
          </div>
          {alert.trail.length < alert.txnCount ? (
            <p className="mt-2.5 text-[11.5px] font-medium text-faint">
              Showing {alert.trail.length} of {alert.txnCount} tokenised hops in the {windowLabel(alert.windowMinutes)} window.
            </p>
          ) : null}
        </div>

        <div className="mt-6 flex items-start gap-2.5 rounded-2xl border border-line bg-paper/50 px-4 py-3.5 text-[11.5px] leading-relaxed text-muted">
          <LockKeyhole className="mt-0.5 size-4 shrink-0 text-brand-700" />
          <p>
            This alert references tokens, amount bands and counterparty bank tokens only. Raw KYC records and full transaction
            histories were never accessed by the matching layer.
          </p>
        </div>
      </div>

      <div className="sticky bottom-0 z-20 border-t border-line bg-[#fcfbf8]/95 px-6 py-4 backdrop-blur">
        {alert.status === 'open' ? (
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <Button variant="ghost" size="sm" onClick={dismiss} className="text-muted hover:text-danger">
              <X className="size-3.5" /> Dismiss
            </Button>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button variant="secondary" size="md" onClick={markReviewing}>
                Mark reviewing
              </Button>
              <Button variant="danger" size="md" onClick={escalate}>
                <AlertTriangle className="size-4" /> Escalate to FIU-IND
              </Button>
            </div>
          </div>
        ) : null}

        {alert.status === 'reviewing' ? (
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <Button variant="ghost" size="sm" onClick={dismiss} className="text-muted hover:text-danger">
              <X className="size-3.5" /> Dismiss as false positive
            </Button>
            <Button variant="danger" size="md" onClick={escalate}>
              <AlertTriangle className="size-4" /> Escalate to FIU-IND
            </Button>
          </div>
        ) : null}

        {alert.status === 'escalated' ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[12.5px] font-bold text-ink">In the FIU-IND case pool</p>
              <p className="mt-0.5 text-[11.5px] text-muted">Use the RFI desk to answer any Section 12A request.</p>
            </div>
            <Button variant="secondary" size="sm" onClick={() => navigate('/bank/rfis')}>
              Open RFI desk <ChevronRight className="size-3.5" />
            </Button>
          </div>
        ) : null}

        {alert.status === 'closed' ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[12.5px] font-bold text-ink">Closed — no further action</p>
              <p className="mt-0.5 text-[11.5px] text-muted">Excluded from live bands and the active queue.</p>
            </div>
            <Button variant="secondary" size="sm" onClick={reopen}>
              Reopen for review
            </Button>
          </div>
        ) : null}
      </div>
    </Drawer>
  );
}

export function AlertsPage() {
  const { state, injectAlert } = useAppStore();
  const { toast } = useToast();
  const thresholds = state.thresholds;
  const [searchParams, setSearchParams] = useSearchParams();

  const [thresholdsOpen, setThresholdsOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [bandFilter, setBandFilter] = useState<BandFilter>('all');
  const [sortKey, setSortKey] = useState<SortKey>('risk');
  const [query, setQuery] = useState('');

  const alerts = state.alerts.filter((alert) => alert.bankId === PRIMARY_BANK_ID);
  const liveAlerts = useMemo(() => alerts.filter((alert) => alert.status !== 'closed'), [alerts]);
  const liveBands = useMemo(() => countBands(liveAlerts, thresholds), [liveAlerts, thresholds]);

  const statusCounts = useMemo(() => {
    const counts: Record<StatusFilter, number> = { all: alerts.length, open: 0, reviewing: 0, escalated: 0, closed: 0 };
    for (const alert of alerts) counts[alert.status] += 1;
    return counts;
  }, [alerts]);

  const remainingSimulated = useMemo(() => {
    const pool = getSimulatedAlerts();
    return pool.filter((candidate) => !state.alerts.some((alert) => alert.id === candidate.id)).length;
  }, [state.alerts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = alerts.filter((alert) => {
      if (statusFilter !== 'all' && alert.status !== statusFilter) return false;
      const band = getRiskBand(alert.riskScore, thresholds);
      if (bandFilter !== 'all' && band !== bandFilter) return false;
      if (q) {
        const haystack = `${alert.id} ${alert.typology} ${alert.customerToken}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
    return list.sort((a, b) => {
      if (sortKey === 'newest') return new Date(b.detectedAt).getTime() - new Date(a.detectedAt).getTime();
      if (sortKey === 'amount') return b.amount - a.amount;
      return b.riskScore - a.riskScore || new Date(b.detectedAt).getTime() - new Date(a.detectedAt).getTime();
    });
  }, [alerts, statusFilter, bandFilter, query, thresholds, sortKey]);

  const selectedId = searchParams.get('alert');
  const selectedAlert = alerts.find((alert) => alert.id === selectedId) ?? null;

  const openAlert = (id: string) => {
    const next = new URLSearchParams(searchParams);
    next.set('alert', id);
    setSearchParams(next);
  };
  const closeAlert = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('alert');
    setSearchParams(next, { replace: true });
  };

  const handleSimulate = () => {
    const created = injectAlert();
    if (!created) {
      toast({
        title: 'Demo feed is caught up',
        description: 'All simulated signals are already in the stream. Reset the demo to replay them.',
        tone: 'info',
      });
      return;
    }
    toast({
      title: 'New cross-bank signal matched',
      description: `${created.typology} · score ${created.riskScore} · ${created.customerToken}. Tokenised metadata only.`,
      tone: 'info',
    });
    openAlert(created.id);
  };

  const filtersActive = statusFilter !== 'all' || bandFilter !== 'all' || query.trim() !== '';
  const clearFilters = () => {
    setStatusFilter('all');
    setBandFilter('all');
    setQuery('');
  };

  return (
    <div className="page-enter space-y-6">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-[760px]">
          <p className="text-[10.5px] font-extrabold uppercase tracking-[0.17em] text-brand-700">
            Principal Officer desk · AML alert stream
          </p>
          <h1 className="mt-2.5 font-display text-[36px] font-medium leading-[1.02] tracking-[-0.032em] text-ink sm:text-[42px]">
            Signals from across the silos.
          </h1>
          <p className="mt-3 max-w-[650px] text-[14px] leading-[1.7] text-muted">
            Every alert is assembled from tokenised metadata — amounts, timestamps and counterparty bank tokens. Open an alert to
            see its rationale, then review, escalate or dismiss it.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="secondary" size="md" onClick={() => setThresholdsOpen(true)}>
            <SlidersHorizontal className="size-4" /> Thresholds
          </Button>
          <Button size="md" onClick={handleSimulate} disabled={remainingSimulated === 0}>
            <Zap className="size-4" />
            {remainingSimulated === 0 ? 'Feed caught up' : 'Simulate live signal'}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <div className="rounded-[22px] border border-line bg-white p-4 shadow-card sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.13em] text-muted">Live alerts</p>
            <span className="flex size-8 items-center justify-center rounded-xl bg-ink/[0.055] text-ink-soft">
              <Siren className="size-4" strokeWidth={2.1} />
            </span>
          </div>
          <p className="mt-3.5 font-display text-[30px] font-semibold leading-none tracking-[-0.03em] text-ink">{liveAlerts.length}</p>
          <p className="mt-2 text-[11.5px] font-medium text-muted">Closed items excluded from bands</p>
        </div>

        {BAND_ORDER.map((band) => (
          <div key={band} className="rounded-[22px] border border-line bg-white p-4 shadow-card sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <p className="flex items-center gap-2 text-[10.5px] font-bold uppercase tracking-[0.13em] text-muted">
                <span className={cn('size-2 rounded-full', RISK_BAND_BAR[band])} />
                {RISK_BAND_META[band].label} · {RISK_BAND_META[band].action}
              </p>
            </div>
            <p className="mt-3.5 font-display text-[30px] font-semibold leading-none tracking-[-0.03em] text-ink">{liveBands[band]}</p>
            <p className="mt-2 font-mono text-[10.5px] font-medium text-muted">
              {band === 'high'
                ? `score ≥ ${thresholds.escalate}`
                : band === 'medium'
                  ? `score ${thresholds.review} – ${thresholds.escalate - 1}`
                  : `score < ${thresholds.review}`}
            </p>
          </div>
        ))}
      </div>

      <section className="overflow-hidden rounded-[24px] border border-line bg-white shadow-card">
        <div className="space-y-3.5 border-b border-line px-4 py-4 sm:px-6">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="hide-scrollbar flex gap-1.5 overflow-x-auto" role="tablist" aria-label="Filter alerts by status">
              {STATUS_TABS.map((tab) => {
                const active = statusFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setStatusFilter(tab.key)}
                    className={cn(
                      'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40',
                      active ? 'bg-forest-900 text-[#f7f2e6]' : 'bg-ink/[0.045] text-ink-soft hover:bg-ink/[0.08]',
                    )}
                  >
                    {tab.label}
                    <span className={cn('tabular text-[10.5px] font-bold', active ? 'text-gold-300' : 'text-faint')}>
                      {statusCounts[tab.key]}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="relative w-full lg:w-[260px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search ID, typology or token"
                aria-label="Search alerts"
                className="h-9 w-full rounded-xl border border-line-strong bg-white pl-9 pr-3 text-[12.5px] font-medium text-ink placeholder:text-ink/35 transition focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/10"
              />
            </div>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[10.5px] font-bold uppercase tracking-[0.12em] text-faint">Risk band</span>
              {BAND_FILTERS.map((item) => {
                const active = bandFilter === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setBandFilter(item.key)}
                    className={cn(
                      'inline-flex h-7 items-center rounded-lg border px-2.5 text-[11.5px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40',
                      active
                        ? 'border-brand-300 bg-brand-50 text-brand-800'
                        : 'border-line bg-white text-muted hover:border-line-strong hover:text-ink',
                    )}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {filtersActive ? (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="rounded-lg px-2 py-1 text-[11.5px] font-bold text-brand-700 transition hover:bg-brand-50"
                >
                  Clear filters
                </button>
              ) : null}
              <label className="flex items-center gap-2 text-[11.5px] font-semibold text-muted">
                Sort
                <Select
                  value={sortKey}
                  onChange={(event) => setSortKey(event.target.value as SortKey)}
                  className="h-8 w-[164px] rounded-lg pl-2.5 pr-8 text-[12px]"
                  aria-label="Sort alerts"
                >
                  <option value="risk">Highest risk first</option>
                  <option value="newest">Newest first</option>
                  <option value="amount">Highest exposure</option>
                </Select>
              </label>
            </div>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-ink/[0.055] text-muted">
              <Search className="size-5" />
            </span>
            <p className="mt-3.5 text-[14px] font-extrabold text-ink">No alerts match these filters</p>
            <p className="mt-1 max-w-[330px] text-[12.5px] leading-relaxed text-muted">
              Try a different status, risk band or search term. New cross-bank signals will appear here as they are matched.
            </p>
            {filtersActive ? (
              <Button variant="secondary" size="sm" className="mt-4" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : null}
          </div>
        ) : (
          <div className="overflow-x-auto scrollbar-thin">
            <table className="w-full min-w-[840px] border-collapse text-left">
              <thead>
                <tr className="bg-paper/35">
                  <th className="px-5 py-3 text-[10px] font-bold uppercase tracking-[0.13em] text-faint sm:px-6">Alert</th>
                  <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.13em] text-faint">Typology & linked banks</th>
                  <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.13em] text-faint">Customer token</th>
                  <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.13em] text-faint">Risk</th>
                  <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.13em] text-faint">Exposure</th>
                  <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.13em] text-faint">Status</th>
                  <th className="w-12 px-4 py-3 sm:px-6" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((alert) => {
                  const band = getRiskBand(alert.riskScore, thresholds);
                  const bandMeta = RISK_BAND_META[band];
                  const statusMeta = ALERT_STATUS_META[alert.status];
                  const inactive = alert.status === 'closed';
                  return (
                    <tr
                      key={alert.id}
                      onClick={() => openAlert(alert.id)}
                      className={cn(
                        'cursor-pointer border-t border-line transition hover:bg-paper/55',
                        selectedId === alert.id && 'bg-brand-50/40',
                        inactive && 'opacity-65',
                      )}
                    >
                      <td className="whitespace-nowrap px-5 py-4 sm:px-6">
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            openAlert(alert.id);
                          }}
                          className="rounded-md text-left font-mono text-[11.5px] font-bold text-ink transition hover:text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
                        >
                          {alert.id}
                        </button>
                        <p className="mt-1 text-[11.5px] text-muted">{timeAgo(alert.detectedAt)}</p>
                      </td>
                      <td className="px-4 py-4">
                        <p className="text-[13px] font-extrabold tracking-[-0.01em] text-ink">{alert.typology}</p>
                        <div className="mt-1.5 flex items-center gap-2 text-[11px] text-muted">
                          <span className="flex -space-x-1.5">
                            {alert.counterpartyBankIds.map((bankId) => (
                              <BankMark
                                key={bankId}
                                bankId={bankId}
                                size="sm"
                                className="size-4 rounded-[5px] text-[9px] shadow-none ring-1 ring-white"
                              />
                            ))}
                          </span>
                          <span>
                            {alert.txnCount} txns · {windowLabel(alert.windowMinutes)}
                          </span>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-4">
                        <code className="rounded-lg bg-ink/[0.055] px-2 py-1 font-mono text-[10.5px] font-semibold text-ink-soft">
                          {alert.customerToken}
                        </code>
                      </td>
                      <td className="whitespace-nowrap px-4 py-4">
                        <div className="flex items-center gap-2.5">
                          <span className="font-display text-[21px] font-semibold leading-none tracking-[-0.02em] text-ink">
                            {alert.riskScore}
                          </span>
                          <Badge tone={RISK_BAND_TONE[band]}>{bandMeta.label}</Badge>
                        </div>
                      </td>
                      <td className="tabular whitespace-nowrap px-4 py-4 text-[12.5px] font-extrabold text-ink">
                        {formatINR(alert.amount)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-4">
                        <Badge tone={statusMeta.tone} dot>
                          {statusMeta.label}
                        </Badge>
                      </td>
                      <td className="px-4 py-4 text-right sm:px-6">
                        <button
                          type="button"
                          aria-label={`Open alert ${alert.id}`}
                          onClick={(event) => {
                            event.stopPropagation();
                            openAlert(alert.id);
                          }}
                          className="inline-flex size-8 items-center justify-center rounded-lg text-faint transition hover:bg-ink/[0.06] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
                        >
                          <ChevronRight className="size-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-paper/35 px-5 py-3.5 text-[11.5px] font-medium text-muted sm:px-6">
          <span>
            Showing <span className="font-bold text-ink-soft">{filtered.length}</span> of {alerts.length} alerts
          </span>
          <span className="hidden sm:inline">
            Thresholds: review ≥ {thresholds.review} · escalate ≥ {thresholds.escalate}
          </span>
        </div>
      </section>

      <ThresholdModal open={thresholdsOpen} onClose={() => setThresholdsOpen(false)} />
      <AlertDetailDrawer alert={selectedAlert} onClose={closeAlert} />
    </div>
  );
}
