import { useMemo, useState } from 'react';
import { Download, Landmark, Scale, ShieldCheck, UserRound } from 'lucide-react';
import { useAppStore } from '../../store/AppStore';
import { useToast } from '../../components/ui/Toast';
import { Badge, type BadgeTone } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { downloadJson } from '../../lib/download';
import { cn, formatDate, formatTime, timeAgo } from '../../lib/utils';
import type { AccessCategory, ActorType } from '../../types';

type FilterKey = 'all' | ActorType;

const FILTERS: Array<{ key: FilterKey; label: string }> = [
  { key: 'all', label: 'All activity' },
  { key: 'bank', label: 'Bank access' },
  { key: 'customer', label: 'Your actions' },
  { key: 'fiu', label: 'FIU-IND oversight' },
];

const CATEGORY_META: Record<AccessCategory, { label: string; tone: BadgeTone }> = {
  access: { label: 'Data access', tone: 'info' },
  consent: { label: 'Consent', tone: 'gold' },
  rekyc: { label: 'Re-KYC', tone: 'success' },
};

const ACTOR_STYLES: Record<ActorType, { icon: typeof Landmark; wrap: string; label: string }> = {
  bank: { icon: Landmark, wrap: 'bg-[#EAF0FA] text-info', label: 'Bank' },
  customer: { icon: UserRound, wrap: 'bg-brand-50 text-brand-700', label: 'You' },
  fiu: { icon: Scale, wrap: 'bg-gold-100 text-gold-600', label: 'Oversight' },
};

export function CustomerLedger() {
  const { state } = useAppStore();
  const { toast } = useToast();
  const [filter, setFilter] = useState<FilterKey>('all');

  const sorted = useMemo(
    () => [...state.accessLedger].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()),
    [state.accessLedger],
  );

  const counts = useMemo(
    () => ({
      all: sorted.length,
      bank: sorted.filter((event) => event.actorType === 'bank').length,
      customer: sorted.filter((event) => event.actorType === 'customer').length,
      fiu: sorted.filter((event) => event.actorType === 'fiu').length,
    }),
    [sorted],
  );

  const visible = filter === 'all' ? sorted : sorted.filter((event) => event.actorType === filter);

  const exportLedger = () => {
    const generatedAt = new Date().toISOString();
    const payload = {
      ledger_type: 'CUSTOMER_ACCESS_LEDGER',
      customer_token: state.customer.token,
      exported_at: generatedAt,
      privacy_note:
        'This ledger contains tokenised access records. Raw identifiers and raw transaction histories are never stored here.',
      entries: sorted.map((event) => ({
        event_id: event.id,
        occurred_at: event.at,
        actor: event.actor,
        actor_type: event.actorType,
        action: event.action,
        detail: event.detail,
        data_scope: event.dataScope,
        purpose: event.purpose,
        category: event.category,
      })),
    };
    const stamp = generatedAt.slice(0, 10);
    downloadJson(`kavachkyc-access-ledger-${stamp}.json`, payload);
    toast({
      title: 'Access ledger exported',
      description: `${sorted.length} entries exported as JSON. Only your token and masked context are included.`,
      tone: 'success',
    });
  };

  return (
    <div className="page-enter space-y-6">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-[760px]">
          <p className="text-[10.5px] font-extrabold uppercase tracking-[0.17em] text-brand-700">
            Customer portal · Access ledger
          </p>
          <h1 className="mt-2.5 font-display text-[36px] font-medium leading-[1.02] tracking-[-0.032em] text-ink sm:text-[42px]">
            Every access leaves a trace.
          </h1>
          <p className="mt-3 max-w-[640px] text-[14px] leading-[1.7] text-muted">
            A transparent record of when your token was used, what data was read, and why. Raw identifiers never appear in any
            access event.
          </p>
        </div>
        <Button variant="secondary" size="md" onClick={exportLedger}>
          <Download className="size-4" /> Export ledger
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[22px] border border-line bg-line shadow-card lg:grid-cols-4">
        {[
          { label: 'Total entries', value: counts.all, icon: ShieldCheck, tint: 'bg-brand-50 text-brand-700' },
          { label: 'Bank reads', value: counts.bank, icon: Landmark, tint: 'bg-[#EAF0FA] text-info' },
          { label: 'Your actions', value: counts.customer, icon: UserRound, tint: 'bg-gold-100 text-gold-600' },
          { label: 'FIU-IND oversight reads', value: counts.fiu, icon: Scale, tint: 'bg-[#EFECF8] text-[#51438D]' },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.label} className="flex items-center gap-3.5 bg-white px-4 py-4 sm:px-5">
              <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-xl', stat.tint)}>
                <Icon className="size-[17px]" strokeWidth={2.1} />
              </span>
              <div>
                <p className="font-display text-[26px] font-semibold leading-none tracking-[-0.025em] text-ink">{stat.value}</p>
                <p className="mt-1.5 text-[11.5px] font-semibold text-muted">{stat.label}</p>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex items-start gap-2.5 rounded-2xl border border-gold-300/60 bg-gold-50 px-4 py-3.5 text-[12.5px] leading-relaxed text-ink-soft">
        <Scale className="mt-0.5 size-4 shrink-0 text-gold-600" />
        <p>
          <span className="font-bold">Oversight is aggregate-only.</span> FIU-IND can read network compliance scores and counts, never
          your individual KYC record. Any oversight-related entry below is logged for transparency.
        </p>
      </div>

      <section className="overflow-hidden rounded-[24px] border border-line bg-white shadow-card">
        <div className="flex flex-col gap-3 border-b border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <h2 className="text-[15px] font-extrabold tracking-[-0.015em] text-ink">Access timeline</h2>
            <p className="mt-0.5 text-[12px] text-muted">Newest first · times shown in your local timezone</p>
          </div>
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter access ledger">
            {FILTERS.map((item) => {
              const active = filter === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(item.key)}
                  className={cn(
                    'inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[12px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40',
                    active ? 'bg-forest-900 text-[#f7f2e6]' : 'bg-ink/[0.045] text-ink-soft hover:bg-ink/[0.08]',
                  )}
                >
                  {item.label}
                  <span className={cn('tabular text-[10.5px] font-bold', active ? 'text-gold-300' : 'text-faint')}>
                    {counts[item.key]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {visible.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-[13.5px] font-bold text-ink">No entries for this filter yet.</p>
            <p className="mt-1 text-[12.5px] text-muted">Try another category or check back after your next action.</p>
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {visible.map((event) => {
              const actorMeta = ACTOR_STYLES[event.actorType];
              const ActorIcon = actorMeta.icon;
              const category = CATEGORY_META[event.category];
              return (
                <li key={event.id} className="grid gap-3 px-5 py-5 sm:grid-cols-[118px_1fr] sm:gap-5 sm:px-6">
                  <div className="flex items-center gap-2 sm:flex-col sm:items-start sm:gap-0.5 sm:pt-0.5">
                    <p className="text-[12.5px] font-extrabold text-ink">{formatDate(event.at)}</p>
                    <p className="text-[11.5px] font-semibold text-muted sm:font-medium">
                      {formatTime(event.at)} · {timeAgo(event.at)}
                    </p>
                  </div>

                  <div className="flex items-start gap-3.5">
                    <span className={cn('mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl', actorMeta.wrap)}>
                      <ActorIcon className="size-[17px]" strokeWidth={2.1} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                        <h3 className="text-[13.5px] font-extrabold leading-snug tracking-[-0.01em] text-ink">{event.action}</h3>
                        <Badge tone={category.tone}>{category.label}</Badge>
                      </div>
                      <p className="mt-1.5 max-w-[760px] text-[12.5px] leading-[1.65] text-muted">{event.detail}</p>
                      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11.5px]">
                        <span className="font-bold text-ink-soft">{event.actor}</span>
                        <span className="inline-flex items-center gap-1.5 text-muted">
                          <span className="text-[10px] font-bold uppercase tracking-[0.11em] text-faint">Data scope</span>
                          {event.dataScope}
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-muted">
                          <span className="text-[10px] font-bold uppercase tracking-[0.11em] text-faint">Purpose</span>
                          {event.purpose}
                        </span>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
