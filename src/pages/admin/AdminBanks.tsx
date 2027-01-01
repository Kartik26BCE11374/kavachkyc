import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowUpRight,
  FilePlus2,
  FileText,
  Info,
  LockKeyhole,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { Bank, BankId } from '../../types';
import { BANKS } from '../../data/banks';
import {
  bankRfiCounts,
  complianceBand,
  effectiveCompliance,
  rfiDerivedStatus,
  rfiOverduePenalty,
} from '../../lib/risk';
import { cn, dueMeta, formatDate, formatNumber, monthLabels } from '../../lib/utils';
import { useAppStore } from '../../store/AppStore';
import { Sparkline, TrendChart } from '../../components/charts/Charts';
import { Badge } from '../../components/ui/Badge';
import { Button, buttonClasses } from '../../components/ui/Button';
import { Drawer } from '../../components/ui/Overlay';
import { BankMark } from '../../components/brand/Brand';
import { RFI_STATUS_META } from '../bank/bankUtils';
import { COMPLIANCE_BAND_META, networkCompliance, todayLabel } from './adminUtils';

function BankOversightDrawer({ bank, onClose }: { bank: Bank | null; onClose: () => void }) {
  const { state } = useAppStore();

  if (!bank) {
    return (
      <Drawer open={false} onClose={onClose} ariaLabel="Bank oversight file">
        {null}
      </Drawer>
    );
  }

  const effective = effectiveCompliance(bank, state.rfis);
  const band = complianceBand(effective);
  const bandMeta = COMPLIANCE_BAND_META[band];

  const bankRfis = state.rfis.filter((rfi) => rfi.bankId === bank.id);
  const openRfis = bankRfis.filter((rfi) => rfi.status !== 'submitted');
  const overdueCount = openRfis.filter((rfi) => rfiDerivedStatus(rfi) === 'overdue').length;
  const dueSoonCount = openRfis.filter(
    (rfi) => rfiDerivedStatus(rfi) !== 'overdue' && dueMeta(rfi.dueAt).dueSoon,
  ).length;
  const overduePts = overdueCount * 2;
  const watchPts = dueSoonCount * 1;
  const penalty = openRfis.reduce((sum, rfi) => sum + rfiOverduePenalty(rfi), 0);
  const submittedCount = bankRfis.length - openRfis.length;

  const rankedRfis = [...bankRfis].sort((a, b) => {
    const aRank = a.status === 'submitted' ? 1 : 0;
    const bRank = b.status === 'submitted' ? 1 : 0;
    if (aRank !== bRank) return aRank - bRank;
    if (aRank === 0) return new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime();
    return new Date(b.submittedAt ?? b.issuedAt).getTime() - new Date(a.submittedAt ?? a.issuedAt).getTime();
  });

  const pathValues = [...bank.trend.slice(0, -1), effective];

  return (
    <Drawer open onClose={onClose} ariaLabel={`${bank.name} oversight file`}>
      <div className="relative overflow-hidden bg-forest-900 px-6 pb-6 pt-6 text-[#f7f2e6]">
        <div className="pointer-events-none absolute inset-0 bg-blueprint opacity-25" />
        <div className="pointer-events-none absolute -right-16 -top-24 size-60 rounded-full bg-gold-400/10 blur-3xl" />

        <div className="relative flex items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3.5">
            <BankMark bankId={bank.id} size="lg" />
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-gold-300/80">
                Oversight file · aggregate view
              </p>
              <h2 className="mt-1 font-display text-[25px] font-semibold leading-[1.1] tracking-[-0.025em] text-[#fbf7ec]">
                {bank.name}
              </h2>
              <p className="mt-1 text-[12px] text-white/50">
                {bank.type} · {bank.hq}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close oversight file"
            className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.06] text-white/70 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-300/60"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="relative mt-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-white/40">Effective compliance score</p>
            <div className="mt-1 flex items-baseline gap-2.5">
              <span className="font-display text-[54px] font-semibold leading-none tracking-[-0.04em] text-[#fbf7ec]">
                {effective}
              </span>
              <span className="text-[13px] font-semibold text-white/40">/ 100</span>
            </div>
          </div>
          <div className="pb-1 text-right">
            <Badge tone={bandMeta.tone} dot>
              {bandMeta.label}
            </Badge>
            <p className="mt-2 text-[11.5px] font-semibold text-white/50">
              {penalty > 0
                ? `Base ${bank.baseCompliance} · −${penalty.toFixed(1)} pts from open RFIs`
                : `Base ${bank.baseCompliance} · no open RFI drag`}
            </p>
          </div>
        </div>

        <div className="relative mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.05] px-3.5 py-2.5">
          <div className="flex items-center gap-3">
            <Sparkline values={pathValues} color="#e6c472" width={112} height={34} />
            <div>
              <p className="text-[9.5px] font-bold uppercase tracking-[0.13em] text-white/40">6-month path</p>
              <p className="mt-0.5 text-[11.5px] font-semibold text-white/70">
                {bank.trend[0]} → {effective} today
              </p>
            </div>
          </div>
          <span className="rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[10.5px] font-bold text-white/60">
            Onboarded {bank.onboarded}
          </span>
        </div>
      </div>

      <div className="flex-1 space-y-6 px-6 py-6">
        <section className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-line bg-white p-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.13em] text-faint">KYC refresh rate</p>
            <p className="mt-2 font-display text-[26px] font-semibold leading-none tracking-[-0.025em] text-ink">
              {bank.kycRefreshRate}%
            </p>
            <p className="mt-1.5 text-[11.5px] text-muted">Periodic KYC current</p>
          </div>
          <div className="rounded-2xl border border-line bg-white p-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.13em] text-faint">Avg. Re-KYC turnaround</p>
            <p className="mt-2 font-display text-[26px] font-semibold leading-none tracking-[-0.025em] text-ink">
              {bank.avgTurnaroundDays} <span className="text-[14px] font-semibold tracking-normal text-muted">days</span>
            </p>
            <p className="mt-1.5 text-[11.5px] text-muted">Attestation to completion</p>
          </div>
          <div className="rounded-2xl border border-line bg-white p-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.13em] text-faint">Flagged VPA tokens</p>
            <p className="mt-2 font-display text-[26px] font-semibold leading-none tracking-[-0.025em] text-ink">
              {formatNumber(bank.flaggedVpaCount)}
            </p>
            <p className="mt-1.5 text-[11.5px] text-muted">Last 90 days · aggregate count</p>
          </div>
          <div className="rounded-2xl border border-line bg-white p-4">
            <p className="text-[10px] font-bold uppercase tracking-[0.13em] text-faint">Section 12A RFIs</p>
            <p className="mt-2 font-display text-[26px] font-semibold leading-none tracking-[-0.025em] text-ink">
              {openRfis.length}{' '}
              <span className="text-[13px] font-semibold tracking-normal text-muted">open · {bankRfis.length} total</span>
            </p>
            <p className="mt-1.5 text-[11.5px] text-muted">
              {submittedCount} submitted to FIU-IND
            </p>
          </div>
        </section>

        <section>
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-[13.5px] font-extrabold tracking-[-0.01em] text-ink">Compliance build-up</h3>
            <Badge tone="outline">Score model · demo</Badge>
          </div>
          <dl className="mt-3 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white text-[12.5px]">
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <dt className="font-semibold text-ink-soft">Base compliance score</dt>
              <dd className="tabular font-mono text-[12px] font-bold text-ink">{bank.baseCompliance.toFixed(1)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <dt className="text-muted">
                Overdue RFIs <span className="text-faint">({overdueCount} × 2.0 pts)</span>
              </dt>
              <dd className={cn('tabular font-mono text-[12px] font-bold', overduePts > 0 ? 'text-danger' : 'text-muted')}>
                {overduePts > 0 ? `−${overduePts.toFixed(1)}` : '0.0'}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <dt className="text-muted">
                Due within 3 days <span className="text-faint">({dueSoonCount} × 1.0 pt)</span>
              </dt>
              <dd className={cn('tabular font-mono text-[12px] font-bold', watchPts > 0 ? 'text-warn' : 'text-muted')}>
                {watchPts > 0 ? `−${watchPts.toFixed(1)}` : '0.0'}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 bg-paper/55 px-4 py-3">
              <dt className="font-extrabold text-ink">Effective compliance score</dt>
              <dd className="tabular font-mono text-[12.5px] font-extrabold text-ink">{effective.toFixed(1)}</dd>
            </div>
          </dl>
          <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
            The model recalculates instantly whenever this bank submits a response or a deadline passes.
          </p>
        </section>

        <section>
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-[13.5px] font-extrabold tracking-[-0.01em] text-ink">Section 12A requests</h3>
            <span className="text-[11.5px] font-semibold text-muted">{bankRfis.length} on record</span>
          </div>

          {rankedRfis.length === 0 ? (
            <div className="mt-3 rounded-2xl border border-dashed border-line bg-paper/40 px-4 py-6 text-center">
              <p className="text-[12.5px] font-bold text-ink-soft">No RFIs issued to {bank.shortName} yet</p>
              <p className="mt-1 text-[11.5px] text-muted">Issue a Section 12A request and it will appear here immediately.</p>
            </div>
          ) : (
            <div className="mt-3 space-y-2.5">
              {rankedRfis.map((rfi) => {
                const derived = rfiDerivedStatus(rfi);
                const statusMeta = RFI_STATUS_META[derived];
                const due = dueMeta(rfi.dueAt);
                return (
                  <Link
                    key={rfi.id}
                    to={`/admin/rfis?rfi=${rfi.id}`}
                    className="group flex items-start gap-3 rounded-2xl border border-line bg-white px-4 py-3 transition hover:border-brand-300 hover:bg-brand-50/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
                  >
                    <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl bg-ink/[0.055] text-ink-soft">
                      <FileText className="size-4" strokeWidth={2.1} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] font-bold text-ink-soft">{rfi.id}</span>
                        <Badge tone={statusMeta.tone} dot pulse={derived === 'overdue'}>
                          {statusMeta.label}
                        </Badge>
                      </span>
                      <span className="mt-1 block text-[12.5px] font-bold leading-snug text-ink transition group-hover:text-brand-800">
                        {rfi.subject}
                      </span>
                      <span
                        className={cn(
                          'mt-1 block text-[11.5px]',
                          derived === 'overdue' ? 'font-semibold text-danger' : 'text-muted',
                        )}
                      >
                        {derived === 'submitted'
                          ? `Submitted ${formatDate(rfi.submittedAt ?? rfi.issuedAt)}`
                          : `${due.label} · due ${formatDate(rfi.dueAt)}`}
                      </span>
                    </span>
                    <ArrowUpRight className="mt-1 size-4 shrink-0 text-faint transition group-hover:text-brand-700" />
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        <div className="rounded-2xl border border-line bg-paper/50 p-4 text-[12px] leading-relaxed text-muted">
          <p className="flex items-start gap-2.5">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand-700" />
            <span>
              <span className="font-bold text-ink-soft">Audit note.</span> {bank.auditNote}. FIU-IND reads aggregate indicators
              and RFI metadata only — customer-level records stay inside {bank.shortName}&rsquo;s vault and the blind layer.
            </span>
          </p>
        </div>
      </div>

      <div className="sticky bottom-0 z-10 mt-auto flex flex-col gap-2.5 border-t border-line bg-[#fcfbf8]/95 px-6 py-4 backdrop-blur sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-center gap-1.5 text-[11.5px] font-medium text-muted">
          <LockKeyhole className="size-3.5 text-brand-700" /> Aggregate file · zero PII
        </p>
        <div className="flex items-center justify-end gap-2.5">
          <Button variant="secondary" size="md" onClick={onClose}>
            Close
          </Button>
          <Link to={`/admin/rfis?issue=${bank.id}`} className={buttonClasses('primary', 'md')}>
            <FilePlus2 className="size-4" /> Issue Section 12A RFI
          </Link>
        </div>
      </div>
    </Drawer>
  );
}

export function AdminBanks() {
  const { state } = useAppStore();
  const [searchParams, setSearchParams] = useSearchParams();

  const selectedParam = searchParams.get('bank');
  const selectedBank = selectedParam ? (BANKS.find((bank) => bank.id === selectedParam) ?? null) : null;

  const openBank = (bankId: BankId) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('bank', bankId);
      return next;
    });
  };

  const closeBank = () => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('bank');
        return next;
      },
      { replace: true },
    );
  };

  const network = useMemo(() => networkCompliance(state.rfis), [state.rfis]);
  const labels = useMemo(() => monthLabels(6), []);
  const series = useMemo(
    () =>
      network.scores.map(({ bank, score }) => ({
        name: bank.shortName,
        color: bank.color,
        values: [...bank.trend.slice(0, -1), score],
      })),
    [network],
  );

  return (
    <div className="page-enter space-y-6">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-[790px]">
          <p className="text-[10.5px] font-extrabold uppercase tracking-[0.17em] text-brand-700">
            FIU-IND oversight · Participating banks · {todayLabel()}
          </p>
          <h1 className="mt-2.5 font-display text-[36px] font-medium leading-[1.02] tracking-[-0.032em] text-ink sm:text-[42px]">
            Four banks. One shared blind layer.
          </h1>
          <p className="mt-3 max-w-[700px] text-[14px] leading-[1.7] text-muted">
            Each institution keeps its own KYC vault and raw records. KavachKYC gives the oversight cell a common, aggregate view
            of compliance, refresh coverage and Section 12A responsiveness across the network.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="teal" dot>
            {BANKS.length} participating banks
          </Badge>
          <Badge tone="outline">Aggregate data only</Badge>
        </div>
      </div>

      <section className="rounded-[24px] border border-line bg-white p-5 shadow-card sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <h2 className="text-[15px] font-extrabold tracking-[-0.015em] text-ink">Compliance trajectory by bank</h2>
            <p className="mt-0.5 text-[12px] text-muted">
              Six-month path · the latest point reflects each bank&rsquo;s effective score today, after open RFI adjustments
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {network.scores.map(({ bank, score }) => (
              <span key={bank.id} className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-muted">
                <span className="size-2 rounded-full" style={{ backgroundColor: bank.color }} />
                {bank.shortName}
                <span className="tabular font-mono text-[11px] font-bold text-ink">{score}</span>
              </span>
            ))}
          </div>
        </div>
        <div className="mt-5">
          <TrendChart
            labels={labels}
            series={series}
            yMin={70}
            height={280}
            ariaLabel="Six-month compliance trajectory for each participating bank"
          />
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        {network.scores.map(({ bank, score }) => {
          const band = complianceBand(score);
          const bandMeta = COMPLIANCE_BAND_META[band];
          const counts = bankRfiCounts(state.rfis, bank.id);
          const openForBank = state.rfis.filter((rfi) => rfi.bankId === bank.id && rfi.status !== 'submitted');
          const penalty = openForBank.reduce((sum, rfi) => sum + rfiOverduePenalty(rfi), 0);
          const pathValues = [...bank.trend.slice(0, -1), score];
          const isOpen = selectedBank?.id === bank.id;

          return (
            <article
              key={bank.id}
              className={cn(
                'flex flex-col rounded-[24px] border bg-white p-5 shadow-card transition sm:p-6',
                isOpen ? 'border-brand-400 ring-4 ring-brand-500/10' : 'border-line',
              )}
            >
              <div className="flex items-start gap-3.5">
                <BankMark bankId={bank.id} size="lg" />
                <div className="min-w-0">
                  <h2 className="font-display text-[23px] font-semibold leading-[1.1] tracking-[-0.022em] text-ink">
                    {bank.name}
                  </h2>
                  <p className="mt-1 text-[12px] text-muted">{bank.type}</p>
                  <p className="mt-0.5 text-[12px] text-muted">
                    {bank.hq} · Onboarded {bank.onboarded}
                  </p>
                </div>
              </div>

              <div className="mt-5 flex items-end justify-between gap-4 rounded-2xl border border-line bg-paper/40 p-4">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-[0.13em] text-muted">Effective compliance</p>
                  <div className="mt-1.5 flex items-baseline gap-2">
                    <span className="font-display text-[42px] font-semibold leading-none tracking-[-0.035em] text-ink">
                      {score}
                    </span>
                    <span className="text-[12px] font-semibold text-muted">/ 100</span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                    <Badge tone={bandMeta.tone} dot>
                      {bandMeta.label}
                    </Badge>
                    {penalty > 0 ? (
                      <span className="text-[11px] font-bold text-danger">
                        −{penalty.toFixed(1)} pts from open RFIs
                      </span>
                    ) : (
                      <span className="text-[11px] font-semibold text-muted">No open RFI drag</span>
                    )}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <Sparkline values={pathValues} color={bandMeta.hex} width={112} height={42} />
                  <p className="mt-1 text-[10.5px] font-semibold text-faint">6-month path</p>
                </div>
              </div>

              <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3.5">
                <div>
                  <dt className="text-[10px] font-bold uppercase tracking-[0.12em] text-faint">KYC refresh</dt>
                  <dd className="tabular mt-1 text-[14px] font-extrabold text-ink">{bank.kycRefreshRate}%</dd>
                </div>
                <div>
                  <dt className="text-[10px] font-bold uppercase tracking-[0.12em] text-faint">Avg. Re-KYC turnaround</dt>
                  <dd className="tabular mt-1 text-[14px] font-extrabold text-ink">{bank.avgTurnaroundDays} days</dd>
                </div>
                <div>
                  <dt className="text-[10px] font-bold uppercase tracking-[0.12em] text-faint">Flagged VPA tokens</dt>
                  <dd className="tabular mt-1 text-[14px] font-extrabold text-ink">{formatNumber(bank.flaggedVpaCount)}</dd>
                </div>
                <div>
                  <dt className="text-[10px] font-bold uppercase tracking-[0.12em] text-faint">Open Section 12A RFIs</dt>
                  <dd className="tabular mt-1 text-[14px] font-extrabold text-ink">
                    {counts.open}
                    <span className="text-[11.5px] font-semibold text-muted"> of {counts.total}</span>
                    {counts.overdue > 0 ? (
                      <span className="ml-2 text-[11px] font-bold text-danger">{counts.overdue} overdue</span>
                    ) : null}
                  </dd>
                </div>
              </dl>

              <div className="mt-5 flex flex-wrap items-center gap-2.5 border-t border-line pt-4">
                <button type="button" onClick={() => openBank(bank.id)} className={buttonClasses('dark', 'md')}>
                  Open oversight file <ArrowUpRight className="size-4" />
                </button>
                <Link to={`/admin/rfis?issue=${bank.id}`} className={buttonClasses('secondary', 'md')}>
                  <FilePlus2 className="size-4" /> Issue RFI
                </Link>
              </div>
            </article>
          );
        })}
      </div>

      <p className="flex items-start gap-2.5 rounded-2xl border border-line bg-white/70 px-4 py-3.5 text-[12px] leading-relaxed text-muted shadow-card">
        <Info className="mt-0.5 size-4 shrink-0 text-brand-700" />
        <span>
          <span className="font-bold text-ink-soft">What oversight can see:</span> compliance scores, refresh coverage,
          aggregate flagged-token counts and RFI timelines. Customer identities, raw VPAs, KYC documents and transaction-level
          records remain outside this portal.
        </span>
      </p>

      <BankOversightDrawer bank={selectedBank} onClose={closeBank} />
    </div>
  );
}
