import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ChevronRight,
  Clock,
  FileText,
  Send,
  Siren,
  SlidersHorizontal,
  Wallet,
} from 'lucide-react';
import { useAppStore } from '../../store/AppStore';
import { PRIMARY_BANK_ID } from '../../data/banks';
import { TrendChart } from '../../components/charts/Charts';
import { Badge } from '../../components/ui/Badge';
import { buttonClasses } from '../../components/ui/Button';
import { RISK_BAND_META, countBands, getRiskBand, purposeLabel, rfiDerivedStatus } from '../../lib/risk';
import { cn, dueMeta, formatCompactINR, formatINR, timeAgo } from '../../lib/utils';
import type { RiskBand } from '../../types';
import { ThresholdModal } from './ThresholdModal';
import { REMITTANCE_DECISION_META, RISK_BAND_TONE } from './bankUtils';

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function todayLabel(): string {
  return new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: '2-digit', month: 'long' }).format(new Date());
}

function lastWeekdayLabels(count: number): string[] {
  const labels: string[] = [];
  const now = new Date();
  for (let i = count - 1; i >= 0; i -= 1) {
    const date = new Date(now);
    date.setDate(now.getDate() - i);
    labels.push(new Intl.DateTimeFormat('en-IN', { weekday: 'short' }).format(date));
  }
  return labels;
}

const BAND_ORDER: RiskBand[] = ['high', 'medium', 'low'];
const BAND_BAR: Record<RiskBand, string> = {
  high: 'bg-danger',
  medium: 'bg-gold-400',
  low: 'bg-ink/25',
};

const DETECTED_TREND = [12, 17, 14, 21, 18, 25, 23];
const ESCALATED_TREND = [3, 5, 4, 7, 5, 8, 6];

export function BankOverview() {
  const { state } = useAppStore();
  const [thresholdsOpen, setThresholdsOpen] = useState(false);

  const alerts = state.alerts.filter((alert) => alert.bankId === PRIMARY_BANK_ID);
  const thresholds = state.thresholds;
  const liveAlerts = useMemo(() => alerts.filter((alert) => alert.status !== 'closed'), [alerts]);
  const queueAlerts = useMemo(
    () =>
      [...alerts]
        .filter((alert) => alert.status === 'open' || alert.status === 'reviewing')
        .sort((a, b) => b.riskScore - a.riskScore),
    [alerts],
  );
  const bandCounts = useMemo(() => countBands(liveAlerts, thresholds), [liveAlerts, thresholds]);

  const openAlerts = alerts.filter((alert) => alert.status === 'open' || alert.status === 'reviewing');
  const highPriority = openAlerts.filter((alert) => getRiskBand(alert.riskScore, thresholds) === 'high');
  const reviewingCount = openAlerts.filter((alert) => alert.status === 'reviewing').length;
  const exposure = openAlerts.reduce((sum, alert) => sum + alert.amount, 0);

  const bankRfis = state.rfis.filter((rfi) => rfi.bankId === PRIMARY_BANK_ID);
  const openRfis = bankRfis.filter((rfi) => rfi.status !== 'submitted');
  const overdueRfis = openRfis.filter((rfi) => rfiDerivedStatus(rfi) === 'overdue');
  const inProgressRfis = openRfis.filter((rfi) => rfi.status === 'in_progress').length;
  const upcomingRfis = [...openRfis]
    .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime())
    .slice(0, 2);

  const screens = state.remittances;
  const blocks = screens.filter((screen) => screen.decision === 'block').length;
  const reviews = screens.filter((screen) => screen.decision === 'review').length;
  const latestScreens = [...screens].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 3);

  const labels = useMemo(() => lastWeekdayLabels(7), []);
  const priorityAlert = queueAlerts[0];

  return (
    <div className="page-enter space-y-6">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-[760px]">
          <p className="text-[10.5px] font-extrabold uppercase tracking-[0.17em] text-brand-700">
            Principal Officer desk · {todayLabel()}
          </p>
          <h1 className="mt-2.5 font-display text-[36px] font-medium leading-[1.02] tracking-[-0.032em] text-ink sm:text-[44px]">
            {greeting()}, Meera.
          </h1>
          <p className="mt-3 max-w-[650px] text-[14px] leading-[1.7] text-muted">
            {openAlerts.length > 0 ? (
              <>
                The blind layer matched <span className="font-semibold text-ink-soft">{openAlerts.length} open alerts</span> for Aranya
                Bank, {highPriority.length} of them high priority. Everything below is tokenised — no raw customer record is in view.
              </>
            ) : (
              <>No open alerts right now. The blind layer is still watching every tokenised signal for Aranya Bank.</>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link to="/bank/remittance" className={buttonClasses('secondary', 'md')}>
            <Send className="size-4" /> Screen remittance
          </Link>
          <Link to="/bank/alerts" className={buttonClasses('primary', 'md')}>
            <Siren className="size-4" /> Open alert stream
          </Link>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-[22px] border border-line bg-white p-5 shadow-card">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted">Active alerts</p>
            <span className="flex size-9 items-center justify-center rounded-xl bg-danger-soft text-danger">
              <Siren className="size-[18px]" strokeWidth={2.1} />
            </span>
          </div>
          <p className="mt-4 font-display text-[34px] font-semibold leading-none tracking-[-0.03em] text-ink">{openAlerts.length}</p>
          <p className="mt-2.5 text-[12px] font-medium text-muted">
            <span className="font-bold text-danger">{highPriority.length} high priority</span> · {reviewingCount} in review
          </p>
        </div>

        <div className="rounded-[22px] border border-line bg-white p-5 shadow-card">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted">Exposure in open alerts</p>
            <span className="flex size-9 items-center justify-center rounded-xl bg-gold-100 text-gold-600">
              <Wallet className="size-[18px]" strokeWidth={2.1} />
            </span>
          </div>
          <p className="mt-4 font-display text-[34px] font-semibold leading-none tracking-[-0.03em] text-ink">
            {formatCompactINR(exposure)}
          </p>
          <p className="mt-2.5 text-[12px] font-medium text-muted">Across {openAlerts.length} tokenised alerts in the queue</p>
        </div>

        <div className="rounded-[22px] border border-line bg-white p-5 shadow-card">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted">Open FIU-IND RFIs</p>
            <span className="flex size-9 items-center justify-center rounded-xl bg-info-soft text-info">
              <FileText className="size-[18px]" strokeWidth={2.1} />
            </span>
          </div>
          <p className="mt-4 font-display text-[34px] font-semibold leading-none tracking-[-0.03em] text-ink">{openRfis.length}</p>
          <p className="mt-2.5 text-[12px] font-medium text-muted">
            {openRfis.length === 0 ? (
              'All RFIs answered — desk is clear'
            ) : overdueRfis.length > 0 ? (
              <>
                <span className="font-bold text-danger">{overdueRfis.length} overdue</span> · {inProgressRfis} in progress
              </>
            ) : (
              <>{openRfis.length - inProgressRfis} issued · {inProgressRfis} in progress</>
            )}
          </p>
        </div>

        <div className="rounded-[22px] border border-line bg-white p-5 shadow-card">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted">Remittances screened</p>
            <span className="flex size-9 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
              <Send className="size-[18px]" strokeWidth={2.1} />
            </span>
          </div>
          <p className="mt-4 font-display text-[34px] font-semibold leading-none tracking-[-0.03em] text-ink">{screens.length}</p>
          <p className="mt-2.5 text-[12px] font-medium text-muted">
            <span className="font-bold text-danger">{blocks} blocks</span> · {reviews} holds for review
          </p>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.55fr_1fr]">
        <section className="rounded-[24px] border border-line bg-white p-5 shadow-card sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="text-[15px] font-extrabold tracking-[-0.015em] text-ink">Alert detection vs escalation</h2>
              <p className="mt-0.5 text-[12px] text-muted">Last 7 days · tokenised signals matched across banks for Aranya</p>
            </div>
            <div className="flex items-center gap-4 text-[11.5px] font-semibold text-muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-brand-600" /> Detected
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-gold-500" /> Escalated
              </span>
            </div>
          </div>
          <div className="mt-4">
            <TrendChart
              labels={labels}
              ariaLabel="Alerts detected and escalated over the last seven days"
              series={[
                { name: 'Detected', color: '#0e6f5e', values: DETECTED_TREND, fill: true },
                { name: 'Escalated', color: '#c98d2e', values: ESCALATED_TREND },
              ]}
            />
          </div>
          <div className="mt-3 grid gap-3 border-t border-line pt-4 sm:grid-cols-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.13em] text-faint">Detected this week</p>
              <p className="mt-1 text-[13px] font-extrabold text-ink">
                {DETECTED_TREND.reduce((sum, value) => sum + value, 0)} <span className="font-medium text-muted">signals</span>
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.13em] text-faint">Escalated this week</p>
              <p className="mt-1 text-[13px] font-extrabold text-ink">
                {ESCALATED_TREND.reduce((sum, value) => sum + value, 0)} <span className="font-medium text-muted">to FIU-IND</span>
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.13em] text-faint">Median time to alert</p>
              <p className="mt-1 text-[13px] font-extrabold text-ink">
                42 <span className="font-medium text-muted">seconds</span>
              </p>
            </div>
          </div>
        </section>

        <section className="flex h-full flex-col rounded-[24px] border border-line bg-white p-5 shadow-card sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-extrabold tracking-[-0.015em] text-ink">Live risk bands</h2>
              <p className="mt-0.5 text-[12px] text-muted">
                Dynamic thresholds on {liveAlerts.length} live alert{liveAlerts.length === 1 ? '' : 's'}.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setThresholdsOpen(true)}
              className={buttonClasses('secondary', 'sm')}
            >
              <SlidersHorizontal className="size-3.5" /> Adjust
            </button>
          </div>

          <div className="mt-5 flex h-2.5 overflow-hidden rounded-full bg-ink/[0.06]">
            {BAND_ORDER.map((band) => {
              const value = bandCounts[band];
              if (liveAlerts.length === 0 || value === 0) return null;
              return (
                <div
                  key={band}
                  className={cn('h-full transition-all duration-300', BAND_BAR[band])}
                  style={{ width: `${(value / liveAlerts.length) * 100}%` }}
                  title={`${RISK_BAND_META[band].label}: ${value}`}
                />
              );
            })}
          </div>

          <div className="mt-4 space-y-2.5">
            {BAND_ORDER.map((band) => (
              <div key={band} className="flex items-center justify-between gap-3 rounded-xl border border-line/90 px-3.5 py-2.5">
                <div className="flex items-center gap-2.5">
                  <span className={cn('size-2.5 shrink-0 rounded-full', BAND_BAR[band])} />
                  <div>
                    <p className="text-[12.5px] font-extrabold text-ink">
                      {RISK_BAND_META[band].label} <span className="font-medium text-muted">· {RISK_BAND_META[band].action}</span>
                    </p>
                    <p className="mt-0.5 font-mono text-[10.5px] text-muted">
                      {band === 'high'
                        ? `score ≥ ${thresholds.escalate}`
                        : band === 'medium'
                          ? `${thresholds.review} – ${thresholds.escalate - 1}`
                          : `score < ${thresholds.review}`}
                    </p>
                  </div>
                </div>
                <span className="font-display text-[24px] font-semibold leading-none text-ink">{bandCounts[band]}</span>
              </div>
            ))}
          </div>

          <div className="mt-auto flex items-center gap-1.5 pt-5 text-[11px] font-semibold text-faint">
            <Clock className="size-3.5" /> Thresholds last tuned {timeAgo(thresholds.updatedAt)} by Principal Officer
          </div>
        </section>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.55fr_1fr]">
        <section className="flex h-full flex-col overflow-hidden rounded-[24px] border border-line bg-white shadow-card">
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
            <div>
              <h2 className="text-[15px] font-extrabold tracking-[-0.015em] text-ink">Priority alert queue</h2>
              <p className="mt-0.5 text-[12px] text-muted">Open and in-review alerts, ranked by risk score.</p>
            </div>
            <Link
              to="/bank/alerts"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg text-[12px] font-bold text-brand-700 transition hover:text-brand-800"
            >
              Full stream <ArrowRight className="size-3.5" />
            </Link>
          </div>

          {queueAlerts.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center px-6 py-14 text-center">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
                <Siren className="size-5" />
              </span>
              <p className="mt-3 text-[14px] font-extrabold text-ink">Queue clear</p>
              <p className="mt-1 max-w-[300px] text-[12.5px] leading-relaxed text-muted">
                No open alerts for Aranya Bank. New tokenised matches will appear here in real time.
              </p>
            </div>
          ) : (
            <div className="flex flex-1 flex-col divide-y divide-line">
              {queueAlerts.slice(0, 5).map((alert) => {
                const band = getRiskBand(alert.riskScore, thresholds);
                return (
                  <Link
                    key={alert.id}
                    to={`/bank/alerts?alert=${alert.id}`}
                    className="group flex flex-1 items-center gap-3.5 px-5 py-3.5 transition hover:bg-paper/55 sm:px-6"
                  >
                    <span
                      className={cn(
                        'flex size-11 shrink-0 items-center justify-center rounded-2xl font-display text-[19px] font-semibold leading-none',
                        band === 'high' && 'bg-danger-soft text-danger',
                        band === 'medium' && 'bg-warn-soft text-warn',
                        band === 'low' && 'bg-ink/[0.055] text-ink-soft',
                      )}
                    >
                      {alert.riskScore}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-[13px] font-extrabold tracking-[-0.01em] text-ink">{alert.typology}</p>
                        <Badge tone={RISK_BAND_TONE[band]}>{RISK_BAND_META[band].label}</Badge>
                        {alert.status === 'reviewing' ? <Badge tone="info">Reviewing</Badge> : null}
                      </div>
                      <p className="mt-0.5 truncate font-mono text-[11px] text-muted">
                        {alert.customerToken} · {alert.id}
                      </p>
                    </div>
                    <div className="hidden shrink-0 text-right sm:block">
                      <p className="tabular text-[12.5px] font-extrabold text-ink">{formatINR(alert.amount)}</p>
                      <p className="mt-0.5 text-[11px] text-muted">{timeAgo(alert.detectedAt)}</p>
                    </div>
                    <ChevronRight className="size-4 shrink-0 text-faint transition group-hover:translate-x-0.5 group-hover:text-brand-700" />
                  </Link>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-paper/40 px-5 py-3.5 text-[11.5px] text-muted sm:px-6">
            <span>
              Showing <span className="font-bold text-ink-soft">{Math.min(queueAlerts.length, 5)}</span> of {queueAlerts.length} alerts in queue
            </span>
            {priorityAlert ? (
              <span className="font-semibold">
                Highest: <span className="font-mono text-[11px] text-ink-soft">{priorityAlert.id}</span> · score {priorityAlert.riskScore}
              </span>
            ) : null}
          </div>
        </section>

        <div className="flex h-full flex-col gap-6">
          <section className="overflow-hidden rounded-[24px] border border-line bg-white shadow-card">
            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
              <div>
                <h2 className="text-[15px] font-extrabold tracking-[-0.015em] text-ink">Remittance pulse</h2>
                <p className="mt-0.5 text-[12px] text-muted">Latest blind screening decisions.</p>
              </div>
              <Link
                to="/bank/remittance"
                className="inline-flex shrink-0 items-center gap-1 rounded-lg text-[12px] font-bold text-brand-700 transition hover:text-brand-800"
              >
                Open screen <ChevronRight className="size-3.5" />
              </Link>
            </div>
            <div className="divide-y divide-line">
              {latestScreens.map((screen) => {
                const meta = REMITTANCE_DECISION_META[screen.decision];
                return (
                  <div key={screen.id} className="flex items-start justify-between gap-3 px-5 py-3.5">
                    <div className="min-w-0">
                      <p className="truncate font-mono text-[11.5px] font-semibold text-ink">{screen.beneficiaryToken}</p>
                      <p className="mt-1 truncate text-[12px] font-medium text-muted">
                        {formatINR(screen.amount)} · {purposeLabel(screen.purpose).split(' · ')[1] ?? screen.purpose}
                      </p>
                      <p className="mt-0.5 text-[11px] text-faint">
                        {screen.corridor} · {timeAgo(screen.createdAt)}
                      </p>
                    </div>
                    <Badge tone={meta.tone} dot>
                      {meta.shortLabel}
                    </Badge>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="flex flex-1 flex-col overflow-hidden rounded-[24px] border border-line bg-white shadow-card">
            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
              <div>
                <h2 className="text-[15px] font-extrabold tracking-[-0.015em] text-ink">FIU-IND RFI deadlines</h2>
                <p className="mt-0.5 text-[12px] text-muted">Section 12A requests awaiting Aranya Bank.</p>
              </div>
              <Link
                to="/bank/rfis"
                className="inline-flex shrink-0 items-center gap-1 rounded-lg text-[12px] font-bold text-brand-700 transition hover:text-brand-800"
              >
                RFI desk <ChevronRight className="size-3.5" />
              </Link>
            </div>
            {upcomingRfis.length === 0 ? (
              <div className="flex flex-1 items-center px-5 py-5 text-[12.5px] text-muted">
                No open RFIs. Every request has been answered.
              </div>
            ) : (
              <div className="flex flex-1 flex-col divide-y divide-line">
                {upcomingRfis.map((rfi) => {
                  const due = dueMeta(rfi.dueAt);
                  return (
                    <Link key={rfi.id} to="/bank/rfis" className="group block flex-1 px-5 py-3.5 transition hover:bg-paper/55">
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-mono text-[10.5px] font-semibold text-muted">
                          {rfi.id} · Section {rfi.section}
                        </span>
                        <Badge tone={due.overdue ? 'danger' : due.dueSoon ? 'warning' : 'outline'}>{due.label}</Badge>
                      </div>
                      <p className="mt-1.5 line-clamp-1 text-[12.5px] font-bold text-ink transition group-hover:text-brand-800">
                        {rfi.subject}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted">
                        Priority: <span className="font-semibold capitalize text-ink-soft">{rfi.priority}</span> · case{' '}
                        <span className="font-mono">{rfi.caseToken}</span>
                      </p>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>

      <ThresholdModal open={thresholdsOpen} onClose={() => setThresholdsOpen(false)} />
    </div>
  );
}
