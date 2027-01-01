import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  Ban,
  Building2,
  CheckCircle2,
  ChevronRight,
  Clock,
  EyeOff,
  FilePlus2,
  FileText,
  LockKeyhole,
  RefreshCw,
  Scale,
} from 'lucide-react';
import type { RfiDerivedStatus } from '../../types';
import { BANKS, BANK_MAP } from '../../data/banks';
import {
  bankRfiCounts,
  complianceBand,
  effectiveCompliance,
  networkTrend,
  rfiDerivedStatus,
} from '../../lib/risk';
import { cn, dueMeta, formatDate, formatNumber, monthLabels } from '../../lib/utils';
import { useAppStore } from '../../store/AppStore';
import { DonutChart, Sparkline, TrendChart, type DonutSegment } from '../../components/charts/Charts';
import { Badge } from '../../components/ui/Badge';
import { buttonClasses } from '../../components/ui/Button';
import { BankMark } from '../../components/brand/Brand';
import { RFI_PRIORITY_META, RFI_STATUS_META } from '../bank/bankUtils';
import {
  COMPLIANCE_BAND_META,
  RFI_STATUS_COLOR,
  networkCompliance,
  todayLabel,
} from './adminUtils';

const WATCH_LEVEL = 85;
const MONTHS = 6;

export function AdminOverview() {
  const { state } = useAppStore();

  const network = useMemo(() => networkCompliance(state.rfis), [state.rfis]);
  const labels = useMemo(() => monthLabels(MONTHS), []);

  const rfiSummary = useMemo(() => {
    const counts: Record<RfiDerivedStatus, number> = { issued: 0, in_progress: 0, overdue: 0, submitted: 0 };
    let dueSoon = 0;
    for (const rfi of state.rfis) {
      const derived = rfiDerivedStatus(rfi);
      counts[derived] += 1;
      if (derived !== 'submitted' && derived !== 'overdue' && dueMeta(rfi.dueAt).dueSoon) dueSoon += 1;
    }
    const open = counts.issued + counts.in_progress + counts.overdue;
    return { ...counts, open, dueSoon };
  }, [state.rfis]);

  const watchlist = useMemo(
    () =>
      [...state.rfis]
        .filter((rfi) => rfi.status !== 'submitted')
        .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime())
        .slice(0, 5),
    [state.rfis],
  );

  const flaggedTotal = useMemo(() => BANKS.reduce((sum, bank) => sum + bank.flaggedVpaCount, 0), []);
  const flaggedRanked = useMemo(() => [...BANKS].sort((a, b) => b.flaggedVpaCount - a.flaggedVpaCount), []);
  const avgKycRefresh = useMemo(() => BANKS.reduce((sum, bank) => sum + bank.kycRefreshRate, 0) / BANKS.length, []);
  const avgTurnaround = useMemo(() => BANKS.reduce((sum, bank) => sum + bank.avgTurnaroundDays, 0) / BANKS.length, []);
  const registryBlocked = state.registry.filter((entry) => entry.status === 'blocked').length;
  const registryHeld = state.registry.length - registryBlocked;

  // The latest point on the network line is today's effective average, so RFI penalties and uplifts show up live.
  const trendValues = useMemo(() => {
    const base = networkTrend(BANKS);
    if (base.length === 0) return base;
    return [...base.slice(0, -1), network.average];
  }, [network]);
  const trendChange = Math.round((trendValues[trendValues.length - 1] - trendValues[0]) * 10) / 10;
  const benchmarkValues = useMemo(() => trendValues.map(() => WATCH_LEVEL), [trendValues]);

  const totalRfis = state.rfis.length;
  const donutSegments: DonutSegment[] = [
    { label: RFI_STATUS_META.overdue.label, value: rfiSummary.overdue, color: RFI_STATUS_COLOR.overdue },
    { label: RFI_STATUS_META.issued.label, value: rfiSummary.issued, color: RFI_STATUS_COLOR.issued },
    { label: RFI_STATUS_META.in_progress.label, value: rfiSummary.in_progress, color: RFI_STATUS_COLOR.in_progress },
    { label: RFI_STATUS_META.submitted.label, value: rfiSummary.submitted, color: RFI_STATUS_COLOR.submitted },
  ];

  return (
    <div className="page-enter space-y-6">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-[780px]">
          <p className="text-[10.5px] font-extrabold uppercase tracking-[0.17em] text-brand-700">
            FIU-IND oversight · demo workspace · {todayLabel()}
          </p>
          <h1 className="mt-2.5 font-display text-[36px] font-medium leading-[1.02] tracking-[-0.032em] text-ink sm:text-[44px]">
            Supervise the system, not the citizen.
          </h1>
          <p className="mt-3 max-w-[690px] text-[14px] leading-[1.7] text-muted">
            A macro view of {BANKS.length} participating banks on the KavachKYC blind layer — effective compliance scores, open
            Section 12A requests and flagged VPA counts, all in aggregate.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link to="/admin/banks" className={buttonClasses('secondary', 'md')}>
            <Building2 className="size-4" /> Participating banks
          </Link>
          <Link to="/admin/rfis?issue=1" className={buttonClasses('primary', 'md')}>
            <FilePlus2 className="size-4" /> Issue RFI
          </Link>
        </div>
      </div>

      <div className="relative overflow-hidden rounded-[24px] border border-brand-200/70 bg-brand-50/70 px-5 py-4 sm:px-6">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-forest-900 text-gold-200">
              <LockKeyhole className="size-[18px]" strokeWidth={2.1} />
            </span>
            <div>
              <p className="text-[13px] font-extrabold tracking-[-0.01em] text-ink">Aggregate-only oversight</p>
              <p className="mt-0.5 max-w-[720px] text-[12.5px] leading-[1.6] text-ink-soft/80">
                This workspace reads counts, compliance scores and RFI timelines from the blind layer. Customer records, raw
                VPAs and KYC documents never enter it.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2 pl-[52px] lg:pl-0">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-white/70 px-2.5 py-1 text-[10.5px] font-bold text-brand-800">
              <EyeOff className="size-3" /> No raw PII
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-white/70 px-2.5 py-1 text-[10.5px] font-bold text-brand-800">
              Tokens &amp; counts only
            </span>
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-[22px] border border-line bg-white p-5 shadow-card">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted">Network compliance</p>
            <span className="flex size-9 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
              <Scale className="size-[18px]" strokeWidth={2.1} />
            </span>
          </div>
          <div className="mt-4 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
            <p className="font-display text-[34px] font-semibold leading-none tracking-[-0.03em] text-ink">
              {network.average.toFixed(1)}
            </p>
            <span
              className={cn(
                'rounded-full px-2 py-0.5 text-[10.5px] font-bold',
                network.drag < -0.05 ? 'bg-danger-soft text-danger' : 'bg-brand-50 text-brand-700',
              )}
            >
              {network.drag < -0.05 ? `−${Math.abs(network.drag).toFixed(1)} pts` : 'No RFI drag'}
            </span>
          </div>
          <p className="mt-2.5 text-[12px] font-medium text-muted">
            Average effective score · base {network.baseAverage.toFixed(1)} before open RFI penalties
          </p>
        </div>

        <div className="rounded-[22px] border border-line bg-white p-5 shadow-card">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted">Open Section 12A RFIs</p>
            <span className="flex size-9 items-center justify-center rounded-xl bg-info-soft text-info">
              <FileText className="size-[18px]" strokeWidth={2.1} />
            </span>
          </div>
          <p className="mt-4 font-display text-[34px] font-semibold leading-none tracking-[-0.03em] text-ink">
            {rfiSummary.open}
          </p>
          <p className="mt-2.5 text-[12px] font-medium text-muted">
            {rfiSummary.open === 0 ? (
              'All requests answered'
            ) : (
              <>
                {rfiSummary.overdue > 0 ? (
                  <span className="font-bold text-danger">{rfiSummary.overdue} overdue</span>
                ) : (
                  <span className="font-bold text-brand-700">None overdue</span>
                )}{' '}
                · {rfiSummary.dueSoon} due within 3 days
              </>
            )}
          </p>
        </div>

        <div className="rounded-[22px] border border-line bg-white p-5 shadow-card">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted">Flagged VPA tokens</p>
            <span className="flex size-9 items-center justify-center rounded-xl bg-danger-soft text-danger">
              <Ban className="size-[18px]" strokeWidth={2.1} />
            </span>
          </div>
          <p className="mt-4 font-display text-[34px] font-semibold leading-none tracking-[-0.03em] text-ink">
            {formatNumber(flaggedTotal)}
          </p>
          <p className="mt-2.5 text-[12px] font-medium text-muted">
            Reported across {BANKS.length} banks · registry holds {formatNumber(state.registry.length)} hashed tokens
          </p>
        </div>

        <div className="rounded-[22px] border border-line bg-white p-5 shadow-card">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted">KYC refresh coverage</p>
            <span className="flex size-9 items-center justify-center rounded-xl bg-gold-100 text-gold-600">
              <RefreshCw className="size-[18px]" strokeWidth={2.1} />
            </span>
          </div>
          <p className="mt-4 font-display text-[34px] font-semibold leading-none tracking-[-0.03em] text-ink">
            {avgKycRefresh.toFixed(1)}%
          </p>
          <p className="mt-2.5 text-[12px] font-medium text-muted">
            Average across banks · Re-KYC turnaround averages {avgTurnaround.toFixed(1)} days
          </p>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.55fr_1fr]">
        <section className="flex flex-col rounded-[24px] border border-line bg-white p-5 shadow-card sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="text-[15px] font-extrabold tracking-[-0.015em] text-ink">Network compliance trajectory</h2>
              <p className="mt-0.5 text-[12px] text-muted">Last {MONTHS} months · average of participating banks</p>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-[11.5px] font-semibold text-muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-brand-700" /> Network average
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-4 rounded-full bg-gold-500" /> Watch level · {WATCH_LEVEL}
              </span>
            </div>
          </div>

          <div className="mt-5 flex-1">
            <TrendChart
              labels={labels}
              yMin={70}
              height={264}
              ariaLabel="Average compliance score of participating banks over the last six months"
              series={[
                { name: 'Network average', color: '#0b5a4d', values: trendValues, fill: true },
                { name: 'Oversight watch level', color: '#c98d2e', values: benchmarkValues, dashed: true },
              ]}
            />
          </div>

          <div className="mt-5 grid gap-4 border-t border-line pt-4 sm:grid-cols-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.13em] text-faint">6-month movement</p>
              <p className="mt-1 text-[15px] font-extrabold text-ink">
                {trendChange >= 0 ? '+' : '−'}
                {Math.abs(trendChange).toFixed(1)} pts
              </p>
              <p className="mt-0.5 text-[11.5px] text-muted">
                {trendValues[0].toFixed(1)} in {labels[0]} → {trendValues[trendValues.length - 1].toFixed(1)} in{' '}
                {labels[labels.length - 1]}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.13em] text-faint">Against watch level</p>
              <p className="mt-1 text-[15px] font-extrabold text-ink">
                {network.average >= WATCH_LEVEL
                  ? `+${(network.average - WATCH_LEVEL).toFixed(1)} pts clear`
                  : `${(WATCH_LEVEL - network.average).toFixed(1)} pts below`}
              </p>
              <p className="mt-0.5 text-[11.5px] text-muted">Effective network score today</p>
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.13em] text-faint">Open RFI drag</p>
              <p className="mt-1 text-[15px] font-extrabold text-ink">
                {network.drag < -0.05 ? `−${Math.abs(network.drag).toFixed(1)} pts` : '0.0 pts'}
              </p>
              <p className="mt-0.5 text-[11.5px] text-muted">Overdue RFIs and 3-day watch flags</p>
            </div>
          </div>
        </section>

        <section className="flex flex-col rounded-[24px] border border-line bg-white p-5 shadow-card sm:p-6">
          <div>
            <h2 className="text-[15px] font-extrabold tracking-[-0.015em] text-ink">RFI status mix</h2>
            <p className="mt-0.5 text-[12px] text-muted">All Section 12A requests in the register</p>
          </div>

          <div className="flex flex-1 flex-col items-center justify-center gap-5 py-5">
            <DonutChart
              segments={donutSegments}
              centerValue={String(totalRfis)}
              centerLabel="Total RFIs"
              size={168}
              ariaLabel={`RFI status mix across ${totalRfis} requests`}
            />
            <ul className="w-full space-y-2.5">
              {donutSegments.map((segment) => (
                <li key={segment.label} className="flex items-center gap-2.5 text-[12.5px]">
                  <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: segment.color }} />
                  <span className="font-semibold text-ink-soft">{segment.label}</span>
                  <span className="ml-auto font-mono text-[11.5px] font-bold text-ink">{segment.value}</span>
                  <span className="w-9 text-right text-[11px] font-semibold text-faint">
                    {totalRfis > 0 ? Math.round((segment.value / totalRfis) * 100) : 0}%
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-col gap-2.5 border-t border-line pt-4">
            <p className="text-[11.5px] leading-relaxed text-muted">
              Overdue requests deduct 2.0 points from a bank&rsquo;s compliance score. Requests due within 3 days carry a 1.0-point
              watch flag until submitted.
            </p>
            <Link
              to="/admin/rfis"
              className="inline-flex items-center gap-1.5 text-[12px] font-bold text-brand-700 transition hover:text-brand-800"
            >
              Open the RFI register <ArrowRight className="size-3.5" />
            </Link>
          </div>
        </section>
      </div>

      <section className="overflow-hidden rounded-[24px] border border-line bg-white shadow-card">
          <div className="flex flex-col gap-2 border-b border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div>
              <h2 className="text-[15px] font-extrabold tracking-[-0.015em] text-ink">Bank scorecard</h2>
              <p className="mt-0.5 text-[12px] text-muted">
                Effective compliance, refresh coverage, flagged-token counts and open requests by bank
              </p>
            </div>
            <Link
              to="/admin/banks"
              className="inline-flex shrink-0 items-center gap-1.5 text-[12px] font-bold text-brand-700 transition hover:text-brand-800"
            >
              Oversight files <ArrowRight className="size-3.5" />
            </Link>
          </div>

          <div className="overflow-x-auto scrollbar-thin">
            <table className="w-full min-w-[860px] border-collapse text-left">
              <thead>
                <tr className="bg-paper/35">
                  <th className="px-5 py-3 text-[10px] font-bold uppercase tracking-[0.13em] text-faint sm:px-6">Bank</th>
                  <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.13em] text-faint">Compliance</th>
                  <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.13em] text-faint">6-month path</th>
                  <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.13em] text-faint">KYC refresh</th>
                  <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.13em] text-faint">Flagged VPAs</th>
                  <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.13em] text-faint">Open RFIs</th>
                  <th className="px-5 py-3 sm:px-6" />
                </tr>
              </thead>
              <tbody>
                {network.scores.map(({ bank, score }) => {
                  const band = complianceBand(score);
                  const bandMeta = COMPLIANCE_BAND_META[band];
                  const counts = bankRfiCounts(state.rfis, bank.id);
                  const effective = effectiveCompliance(bank, state.rfis);
                  return (
                    <tr key={bank.id} className="border-t border-line transition hover:bg-paper/40">
                      <td className="px-5 py-4 sm:px-6">
                        <Link
                          to={`/admin/banks?bank=${bank.id}`}
                          className="group flex items-center gap-3 focus-visible:outline-none"
                        >
                          <BankMark bankId={bank.id} size="sm" />
                          <span className="min-w-0">
                            <span className="block text-[13px] font-extrabold leading-snug text-ink transition group-hover:text-brand-700">
                              {bank.name}
                            </span>
                            <span className="mt-0.5 block text-[11.5px] text-muted">
                              {bank.type} · {bank.hq.split(',')[0]}
                            </span>
                          </span>
                        </Link>
                      </td>
                      <td className="whitespace-nowrap px-4 py-4">
                        <div className="flex items-center gap-2.5">
                          <span className="font-display text-[24px] font-semibold leading-none tracking-[-0.025em] text-ink">
                            {effective}
                          </span>
                          <Badge tone={bandMeta.tone} dot>
                            {bandMeta.label}
                          </Badge>
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <Sparkline values={bank.trend} color={bank.color} width={96} height={30} />
                      </td>
                      <td className="tabular whitespace-nowrap px-4 py-4 text-[12.5px] font-bold text-ink-soft">
                        {bank.kycRefreshRate}%
                      </td>
                      <td className="tabular whitespace-nowrap px-4 py-4 text-[12.5px] font-bold text-ink-soft">
                        {formatNumber(bank.flaggedVpaCount)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-4">
                        {counts.open > 0 ? (
                          <>
                            <span className="text-[12.5px] font-bold text-ink">
                              {counts.open} open
                            </span>
                            {counts.overdue > 0 ? (
                              <span className="mt-0.5 block text-[11px] font-bold text-danger">
                                {counts.overdue} overdue
                              </span>
                            ) : (
                              <span className="mt-0.5 block text-[11px] text-muted">{counts.submitted} submitted</span>
                            )}
                          </>
                        ) : (
                          <span className="text-[12px] font-semibold text-brand-700">All answered</span>
                        )}
                      </td>
                      <td className="px-5 py-4 text-right sm:px-6">
                        <Link
                          to={`/admin/banks?bank=${bank.id}`}
                          aria-label={`Open oversight file for ${bank.name}`}
                          className="inline-flex size-8 items-center justify-center rounded-xl text-muted transition hover:bg-brand-50 hover:text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
                        >
                          <ArrowUpRight className="size-4" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
      </section>

      <section className="rounded-[24px] border border-line bg-white p-5 shadow-card sm:p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-[15px] font-extrabold tracking-[-0.015em] text-ink">Flagged VPA tokens by bank</h2>
            <p className="mt-0.5 text-[12px] text-muted">Last 90 days · aggregate counts, never handles</p>
          </div>
          <Badge tone="neutral">{formatNumber(flaggedTotal)} total</Badge>
        </div>

        <div className="mt-5 grid gap-x-8 gap-y-5 sm:grid-cols-2 xl:grid-cols-4">
          {flaggedRanked.map((bank) => (
            <div key={bank.id}>
              <div className="flex items-start justify-between gap-3">
                <span className="flex min-w-0 items-center gap-2.5">
                  <BankMark bankId={bank.id} size="sm" />
                  <span className="min-w-0">
                    <span className="block truncate text-[12.5px] font-bold text-ink">{bank.shortName}</span>
                    <span className="block truncate text-[10.5px] text-muted">{bank.type}</span>
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="tabular block text-[15px] font-extrabold leading-none text-ink">
                    {formatNumber(bank.flaggedVpaCount)}
                  </span>
                  <span className="mt-1 block text-[10px] font-semibold text-faint">
                    {Math.round((bank.flaggedVpaCount / flaggedTotal) * 100)}% of total
                  </span>
                </span>
              </div>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-ink/[0.06]">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${Math.max(4, (bank.flaggedVpaCount / flaggedTotal) * 100)}%`,
                    backgroundColor: bank.color,
                  }}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 rounded-2xl border border-line bg-paper/45 px-4 py-3 text-[11.5px] font-medium text-muted">
          <span>
            Shared Negative UPI Registry ·{' '}
            <span className="font-bold text-ink-soft">{state.registry.length} hashed tokens</span>
          </span>
          <span>
            <span className="font-bold text-danger">{registryBlocked} blocked</span> · {registryHeld} held
          </span>
        </div>
      </section>

      <section className="rounded-[24px] border border-line bg-white p-5 shadow-card sm:p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-[15px] font-extrabold tracking-[-0.015em] text-ink">RFI watchlist</h2>
            <p className="mt-0.5 text-[12px] text-muted">
              Open requests across all banks, ordered by response deadline — updates the moment a bank submits
            </p>
          </div>
          <Link
            to="/admin/rfis"
            className="inline-flex shrink-0 items-center gap-1.5 text-[12px] font-bold text-brand-700 transition hover:text-brand-800"
          >
            Open RFI register <ArrowRight className="size-3.5" />
          </Link>
        </div>

        {watchlist.length === 0 ? (
          <div className="mt-5 flex flex-col items-center justify-center rounded-2xl border border-dashed border-line py-10 text-center">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
              <CheckCircle2 className="size-5" />
            </span>
            <p className="mt-3.5 text-[14px] font-extrabold text-ink">Every Section 12A request has been answered</p>
            <p className="mt-1 max-w-[380px] text-[12.5px] leading-relaxed text-muted">
              The register is clear. Issue a new RFI whenever oversight needs a tokenised chronology from a bank.
            </p>
          </div>
        ) : (
          <div className="mt-5 space-y-2.5">
            {watchlist.map((rfi) => {
              const derived = rfiDerivedStatus(rfi);
              const statusMeta = RFI_STATUS_META[derived];
              const priorityMeta = RFI_PRIORITY_META[rfi.priority];
              const due = dueMeta(rfi.dueAt);
              const bank = BANK_MAP[rfi.bankId];
              return (
                <Link
                  key={rfi.id}
                  to={`/admin/rfis?rfi=${rfi.id}`}
                  className="group flex flex-col gap-3 rounded-2xl border border-line bg-white px-4 py-3.5 transition hover:border-brand-300 hover:bg-brand-50/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-bold text-ink-soft">{rfi.id}</span>
                      <Badge tone={priorityMeta.tone} dot={rfi.priority === 'high'}>
                        {priorityMeta.label}
                      </Badge>
                      <Badge tone={statusMeta.tone} dot pulse={derived === 'overdue'}>
                        {statusMeta.label}
                      </Badge>
                    </div>
                    <p className="mt-1.5 truncate text-[13px] font-bold text-ink transition group-hover:text-brand-800">
                      {rfi.subject}
                    </p>
                    <p className="mt-1 font-mono text-[10.5px] font-semibold text-faint">{rfi.caseToken}</p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2.5 sm:w-[190px]">
                    <BankMark bankId={rfi.bankId} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-[12px] font-bold text-ink">{bank.shortName}</p>
                      <p className="truncate text-[10.5px] text-muted">{bank.type}</p>
                    </div>
                  </div>

                  <div className="shrink-0 sm:w-[146px] sm:text-right">
                    <p
                      className={cn(
                        'text-[12px] font-bold',
                        due.overdue ? 'text-danger' : due.dueSoon ? 'text-warn' : 'text-ink-soft',
                      )}
                    >
                      {due.label}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted sm:justify-end">
                      <Clock className="size-3" /> Due {formatDate(rfi.dueAt)}
                    </p>
                  </div>
                  <ChevronRight className="hidden size-4 shrink-0 text-faint transition group-hover:translate-x-0.5 group-hover:text-brand-700 sm:block" />
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <p className="flex items-start justify-center gap-2 px-4 text-center text-[11.5px] leading-relaxed text-faint">
        <LockKeyhole className="mt-0.5 size-3.5 shrink-0" />
        FIU-IND oversight view (concept demo) — aggregate indicators and RFI metadata only. No customer-level query is possible
        from this portal, and all institutions shown are fictional.
      </p>
    </div>
  );
}
