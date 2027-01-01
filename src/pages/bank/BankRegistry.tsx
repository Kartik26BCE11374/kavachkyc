import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Clock,
  Fingerprint,
  Info,
  LoaderCircle,
  LockKeyhole,
  Plus,
  Search,
  ShieldAlert,
  Users,
} from 'lucide-react';
import type { RegistryStatus } from '../../types';
import { hashVpa, isValidVpa, vpaTokenFromHash } from '../../lib/hash';
import { cn, formatDate, formatDateTime, formatNumber, timeAgo, truncateMiddle } from '../../lib/utils';
import { useAppStore } from '../../store/AppStore';
import { useToast } from '../../components/ui/Toast';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Field, Input } from '../../components/ui/Field';
import { Modal, OverlayClose } from '../../components/ui/Overlay';
import { REGISTRY_STATUS_META } from './bankUtils';

type StatusFilter = 'all' | RegistryStatus;

const STATUS_FILTERS: Array<{ key: StatusFilter; label: string }> = [
  { key: 'all', label: 'All tokens' },
  { key: 'blocked', label: 'Blocked' },
  { key: 'held', label: 'Held for review' },
];

const REASON_PRESETS = [
  'Mule account — cyber fraud proceeds',
  'Money-muling network — linked complaints',
  'Fake refund desk — impersonation',
  'Predatory lending — coercive collections',
  'Investment scam — guaranteed-return scheme',
  'Crypto P2P layering — rapid pass-through',
];

function RegisterVpaModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, addRegistryEntry } = useAppStore();
  const { toast } = useToast();

  const [vpaRaw, setVpaRaw] = useState('');
  const [reason, setReason] = useState('');
  const [status, setStatus] = useState<RegistryStatus>('held');
  const [errors, setErrors] = useState<{ vpa?: string; reason?: string; form?: string }>({});
  const [preview, setPreview] = useState<{ hash: string; token: string } | null>(null);
  const [hashing, setHashing] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setVpaRaw('');
    setReason('');
    setStatus('held');
    setErrors({});
    setPreview(null);
    setHashing(false);
    setSubmitting(false);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const trimmed = vpaRaw.trim();
    if (!isValidVpa(trimmed)) {
      setPreview(null);
      setHashing(false);
      return;
    }
    let cancelled = false;
    setHashing(true);
    const timer = window.setTimeout(() => {
      hashVpa(trimmed)
        .then((hash) => {
          if (cancelled) return;
          setPreview({ hash, token: vpaTokenFromHash(hash) });
          setHashing(false);
        })
        .catch(() => {
          if (cancelled) return;
          setPreview(null);
          setHashing(false);
        });
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [vpaRaw, open]);

  const duplicate = useMemo(
    () => (preview ? state.registry.find((entry) => entry.vpaHash === preview.hash) : undefined),
    [preview, state.registry],
  );

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    const nextErrors: { vpa?: string; reason?: string; form?: string } = {};
    const trimmedVpa = vpaRaw.trim();
    if (!trimmedVpa) nextErrors.vpa = 'Enter the beneficiary VPA to register.';
    else if (!isValidVpa(trimmedVpa)) nextErrors.vpa = 'Use a valid UPI handle, e.g. name@bank.';
    const trimmedReason = reason.trim();
    if (trimmedReason.length < 4) nextErrors.reason = 'Add a short reason for the registry entry.';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      const hash = await hashVpa(trimmedVpa);
      const token = vpaTokenFromHash(hash);
      const outcome = addRegistryEntry({ vpaHash: hash, token, reason: trimmedReason, status });
      if (!outcome.ok) {
        setErrors({ vpa: outcome.error ?? 'This token could not be added to the registry.' });
        return;
      }
      toast({
        title: status === 'blocked' ? 'Token added as Blocked' : 'Token added as Held',
        description: `${token} · ${trimmedReason}. The raw VPA was hashed and not stored.`,
        tone: status === 'blocked' ? 'warn' : 'info',
      });
      onClose();
    } catch {
      setErrors({ form: 'Hashing failed in this browser. Try a different handle.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} size="lg" ariaLabel="Register a beneficiary token">
      <div className="p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-forest-900 text-gold-200">
              <ShieldAlert className="size-5" strokeWidth={2.1} />
            </span>
            <div>
              <h2 className="font-display text-[27px] font-semibold leading-tight tracking-[-0.03em] text-ink">
                Register a beneficiary token
              </h2>
              <p className="mt-1 max-w-[470px] text-[13px] leading-relaxed text-muted">
                Hash a VPA and publish it to the network registry. Raw handles are hashed in your browser and never leave this
                form.
              </p>
            </div>
          </div>
          <OverlayClose onClick={onClose} />
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
          <Field
            label="Beneficiary VPA"
            htmlFor="register-vpa"
            error={errors.vpa}
            hint="Hashed with SHA-256 · the raw handle is never written to the registry."
          >
            <div className="relative">
              <Fingerprint className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-faint" />
              <Input
                id="register-vpa"
                value={vpaRaw}
                onChange={(event) => {
                  setVpaRaw(event.target.value);
                  setErrors((prev) => ({ ...prev, vpa: undefined, form: undefined }));
                }}
                disabled={submitting}
                autoComplete="off"
                spellCheck={false}
                placeholder="beneficiary@bank"
                aria-invalid={Boolean(errors.vpa)}
                className="pl-10 font-mono text-[13px]"
              />
            </div>
          </Field>

          <div className="rounded-2xl border border-line bg-paper/45 p-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-faint">Live hash preview</p>
              {preview && !hashing ? (
                <span className="rounded-full bg-white px-2.5 py-1 font-mono text-[10px] font-bold text-ink-soft shadow-[0_1px_2px_rgba(15,33,28,0.05)]">
                  {preview.token}
                </span>
              ) : null}
            </div>

            {hashing ? (
              <p className="mt-3 flex items-center gap-2 text-[12.5px] font-semibold text-muted">
                <LoaderCircle className="size-4 animate-spin text-brand-700" /> Computing SHA-256 in your browser…
              </p>
            ) : preview ? (
              <div className="mt-3">
                <p className="break-all font-mono text-[11.5px] font-medium leading-relaxed text-ink-soft">{preview.hash}</p>
                {duplicate ? (
                  <p className="mt-3 flex items-start gap-2 rounded-xl border border-danger/20 bg-danger-soft px-3 py-2.5 text-[12px] font-medium leading-relaxed text-danger">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                    Already on the registry as {duplicate.token} ({duplicate.status === 'blocked' ? 'blocked' : 'held'}). Change
                    its status below in the table instead.
                  </p>
                ) : (
                  <p className="mt-3 flex items-start gap-2 rounded-xl border border-brand-200/70 bg-brand-50 px-3 py-2.5 text-[12px] font-medium leading-relaxed text-brand-800">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                    New token — this hash is not on the registry yet. The raw VPA will be discarded.
                  </p>
                )}
              </div>
            ) : (
              <p className="mt-3 flex items-center gap-2 text-[12px] font-medium text-muted">
                <LockKeyhole className="size-3.5 shrink-0 text-faint" /> Enter a valid UPI handle to preview its SHA-256 hash and
                registry token.
              </p>
            )}
          </div>

          <Field
            label="Reason"
            htmlFor="register-reason"
            error={errors.reason}
            hint="Visible to officers on the registry and in remittance screening. Pick a preset or write your own."
          >
            <Input
              id="register-reason"
              list="registry-reason-presets"
              value={reason}
              onChange={(event) => {
                setReason(event.target.value);
                setErrors((prev) => ({ ...prev, reason: undefined, form: undefined }));
              }}
              disabled={submitting}
              autoComplete="off"
              placeholder="e.g. Mule account — cyber fraud proceeds"
              aria-invalid={Boolean(errors.reason)}
            />
            <datalist id="registry-reason-presets">
              {REASON_PRESETS.map((preset) => (
                <option key={preset} value={preset} />
              ))}
            </datalist>
          </Field>

          <div>
            <p className="mb-1.5 text-[12.5px] font-semibold text-ink-soft">Initial registry status</p>
            <div className="grid gap-2.5 sm:grid-cols-2" role="group" aria-label="Initial registry status">
              {(
                [
                  {
                    value: 'held' as const,
                    icon: Clock,
                    title: 'Hold · 24h review',
                    body: 'Screening adds +55 and holds any transfer for officer review.',
                    active: 'border-gold-400 bg-warn-soft/70 shadow-[0_0_0_3px_rgba(220,169,74,0.14)]',
                    iconActive: 'bg-gold-500 text-forest-950',
                  },
                  {
                    value: 'blocked' as const,
                    icon: Ban,
                    title: 'Blocked',
                    body: 'Screening adds +80 and auto-declines any transfer to this hash.',
                    active: 'border-danger/50 bg-danger-soft/70 shadow-[0_0_0_3px_rgba(185,71,55,0.1)]',
                    iconActive: 'bg-danger text-white',
                  },
                ] as const
              ).map((option) => {
                const Icon = option.icon;
                const active = status === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={active}
                    disabled={submitting}
                    onClick={() => setStatus(option.value)}
                    className={cn(
                      'rounded-2xl border p-3.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 disabled:opacity-60',
                      active ? option.active : 'border-line bg-white hover:border-line-strong',
                    )}
                  >
                    <span className="flex items-center gap-2.5">
                      <span
                        className={cn(
                          'flex size-8 shrink-0 items-center justify-center rounded-xl',
                          active ? option.iconActive : 'bg-ink/[0.055] text-muted',
                        )}
                      >
                        <Icon className="size-4" strokeWidth={2.2} />
                      </span>
                      <span className="text-[13px] font-extrabold text-ink">{option.title}</span>
                    </span>
                    <span className="mt-2 block text-[11.5px] leading-[1.55] text-muted">{option.body}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {errors.form ? (
            <p
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-danger/20 bg-danger-soft px-3.5 py-2.5 text-[12px] font-medium leading-relaxed text-danger"
            >
              <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {errors.form}
            </p>
          ) : null}

          <div className="flex flex-col-reverse gap-2.5 pt-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-start gap-2 text-[11.5px] leading-snug text-muted sm:max-w-[330px]">
              <LockKeyhole className="mt-0.5 size-3.5 shrink-0 text-brand-700" />
              Only the SHA-256 hash and derived token are stored on the registry.
            </p>
            <div className="flex shrink-0 items-center justify-end gap-2.5">
              <Button variant="secondary" onClick={onClose} disabled={submitting}>
                Cancel
              </Button>
              <Button type="submit" loading={submitting}>
                <Plus className="size-4" /> Add to registry
              </Button>
            </div>
          </div>
        </form>
      </div>
    </Modal>
  );
}

export function BankRegistry() {
  const { state, setRegistryStatus } = useAppStore();
  const { toast } = useToast();

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [registerOpen, setRegisterOpen] = useState(false);

  const stats = useMemo(
    () => ({
      total: state.registry.length,
      blocked: state.registry.filter((entry) => entry.status === 'blocked').length,
      held: state.registry.filter((entry) => entry.status === 'held').length,
      reports: state.registry.reduce((sum, entry) => sum + entry.reports, 0),
    }),
    [state.registry],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...state.registry]
      .filter((entry) => statusFilter === 'all' || entry.status === statusFilter)
      .filter((entry) => !q || `${entry.id} ${entry.token} ${entry.reason} ${entry.reportedBy}`.toLowerCase().includes(q))
      .sort((a, b) => new Date(b.lastActivityAt).getTime() - new Date(a.lastActivityAt).getTime());
  }, [state.registry, statusFilter, query]);

  const filtersActive = statusFilter !== 'all' || query.trim() !== '';

  const clearFilters = () => {
    setStatusFilter('all');
    setQuery('');
  };

  const handleStatusChange = (id: string, next: RegistryStatus) => {
    const entry = state.registry.find((item) => item.id === id);
    if (!entry || entry.status === next) return;
    setRegistryStatus(id, next);
    if (next === 'blocked') {
      toast({
        title: 'Token blocked across the network',
        description: `${entry.token} will be auto-declined at remittance screening (registry weight +80).`,
        tone: 'warn',
      });
    } else {
      toast({
        title: 'Token moved to a 24-hour hold',
        description: `${entry.token} now triggers a review hold at remittance screening (registry weight +55).`,
        tone: 'info',
      });
    }
  };

  return (
    <div className="page-enter space-y-6">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-[760px]">
          <p className="text-[10.5px] font-extrabold uppercase tracking-[0.17em] text-brand-700">
            Principal Officer desk · Negative UPI Registry
          </p>
          <h1 className="mt-2.5 font-display text-[36px] font-medium leading-[1.02] tracking-[-0.032em] text-ink sm:text-[42px]">
            Fraud stops at the first hop.
          </h1>
          <p className="mt-3 max-w-[680px] text-[14px] leading-[1.7] text-muted">
            A shared, privacy-preserving list of beneficiary tokens reported for fraud. Every remittance screen checks it in
            real time — officers can move a token between a 24-hour <span className="font-semibold text-ink-soft">Hold</span> and
            a hard <span className="font-semibold text-ink-soft">Block</span>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button size="md" onClick={() => setRegisterOpen(true)}>
            <Plus className="size-4" /> Register VPA
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-[22px] border border-line bg-white p-5 shadow-card">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted">Registry tokens</p>
            <span className="flex size-9 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
              <Fingerprint className="size-[18px]" strokeWidth={2.1} />
            </span>
          </div>
          <p className="mt-4 font-display text-[34px] font-semibold leading-none tracking-[-0.03em] text-ink">{stats.total}</p>
          <p className="mt-2.5 text-[12px] font-medium text-muted">SHA-256 hashes only · zero raw handles stored</p>
        </div>

        <div className="rounded-[22px] border border-line bg-white p-5 shadow-card">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted">Blocked</p>
            <span className="flex size-9 items-center justify-center rounded-xl bg-danger-soft text-danger">
              <Ban className="size-[18px]" strokeWidth={2.1} />
            </span>
          </div>
          <p className="mt-4 font-display text-[34px] font-semibold leading-none tracking-[-0.03em] text-ink">{stats.blocked}</p>
          <p className="mt-2.5 text-[12px] font-medium text-muted">
            <span className="font-bold text-danger">Auto-declined</span> at remittance screening
          </p>
        </div>

        <div className="rounded-[22px] border border-line bg-white p-5 shadow-card">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted">Held for review</p>
            <span className="flex size-9 items-center justify-center rounded-xl bg-warn-soft text-warn">
              <Clock className="size-[18px]" strokeWidth={2.1} />
            </span>
          </div>
          <p className="mt-4 font-display text-[34px] font-semibold leading-none tracking-[-0.03em] text-ink">{stats.held}</p>
          <p className="mt-2.5 text-[12px] font-medium text-muted">24-hour hold while the beneficiary is verified</p>
        </div>

        <div className="rounded-[22px] border border-line bg-white p-5 shadow-card">
          <div className="flex items-center justify-between gap-3">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-muted">Linked complaints</p>
            <span className="flex size-9 items-center justify-center rounded-xl bg-gold-100 text-gold-600">
              <Users className="size-[18px]" strokeWidth={2.1} />
            </span>
          </div>
          <p className="mt-4 font-display text-[34px] font-semibold leading-none tracking-[-0.03em] text-ink">
            {formatNumber(stats.reports)}
          </p>
          <p className="mt-2.5 text-[12px] font-medium text-muted">Reported by banks across the network</p>
        </div>
      </div>

      <div className="flex items-start gap-2.5 rounded-2xl border border-gold-300/60 bg-gold-50 px-4 py-3.5 text-[12.5px] leading-relaxed text-ink-soft">
        <Info className="mt-0.5 size-4 shrink-0 text-gold-600" />
        <p>
          <span className="font-bold">Hash-only by design.</span> When a VPA is registered, SHA-256 runs in the browser and only
          the resulting hash and derived token are stored. Remittance screening hashes the incoming handle and compares hashes
          — the raw VPA never lands anywhere.
        </p>
      </div>

      <section className="overflow-hidden rounded-[24px] border border-line bg-white shadow-card">
        <div className="flex flex-col gap-3.5 border-b border-line px-4 py-4 sm:px-6">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex gap-1.5 overflow-x-auto hide-scrollbar" role="tablist" aria-label="Filter registry by status">
              {STATUS_FILTERS.map((tab) => {
                const active = statusFilter === tab.key;
                const count = tab.key === 'all' ? stats.total : stats[tab.key];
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
                    <span className={cn('tabular text-[10.5px] font-bold', active ? 'text-gold-300' : 'text-faint')}>{count}</span>
                  </button>
                );
              })}
            </div>

            <div className="relative w-full lg:w-[290px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search token, reason or ID"
                aria-label="Search registry"
                className="h-9 w-full rounded-xl border border-line-strong bg-white pl-9 pr-3 text-[12.5px] font-medium text-ink placeholder:text-ink/35 transition focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/10"
              />
            </div>
          </div>
          {filtersActive ? (
            <div className="flex items-center justify-between gap-3 text-[11.5px] text-muted">
              <span>
                Showing <span className="font-bold text-ink-soft">{filtered.length}</span> of {state.registry.length} registry
                tokens
              </span>
              <button
                type="button"
                onClick={clearFilters}
                className="rounded-lg px-2 py-1 font-bold text-brand-700 transition hover:bg-brand-50"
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
            <p className="mt-3.5 text-[14px] font-extrabold text-ink">No registry tokens match these filters</p>
            <p className="mt-1 max-w-[330px] text-[12.5px] leading-relaxed text-muted">
              Try a different status or search term — or register a new beneficiary VPA to the Negative UPI Registry.
            </p>
            {filtersActive ? (
              <Button variant="secondary" size="sm" className="mt-4" onClick={clearFilters}>
                Clear filters
              </Button>
            ) : null}
          </div>
        ) : (
          <div className="overflow-x-auto scrollbar-thin">
            <table className="w-full min-w-[980px] border-collapse text-left">
              <thead>
                <tr className="bg-paper/35">
                  <th className="px-5 py-3 text-[10px] font-bold uppercase tracking-[0.13em] text-faint sm:px-6">
                    Token &amp; hash
                  </th>
                  <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.13em] text-faint">Reason</th>
                  <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.13em] text-faint">Reported by</th>
                  <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.13em] text-faint">Last activity</th>
                  <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.13em] text-faint">Status</th>
                  <th className="px-5 py-3 text-right text-[10px] font-bold uppercase tracking-[0.13em] text-faint sm:px-6">
                    Hold / Block
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((entry) => {
                  const meta = REGISTRY_STATUS_META[entry.status];
                  return (
                    <tr key={entry.id} className="border-t border-line transition hover:bg-paper/40">
                      <td className="whitespace-nowrap px-5 py-4 sm:px-6">
                        <div className="flex items-center gap-3">
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-ink/[0.055] text-ink-soft">
                            <Fingerprint className="size-4" strokeWidth={2.1} />
                          </span>
                          <div>
                            <p className="font-mono text-[12px] font-bold text-ink">{entry.token}</p>
                            <p className="mt-1 font-mono text-[10px] text-faint" title={entry.vpaHash}>
                              {truncateMiddle(entry.vpaHash, 14, 10)}
                            </p>
                            <p className="mt-0.5 font-mono text-[9.5px] font-semibold uppercase tracking-[0.08em] text-faint">
                              {entry.id}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="max-w-[260px] px-4 py-4">
                        <p className="text-[12.5px] font-bold leading-snug text-ink">{entry.reason}</p>
                        <p className="mt-1.5 text-[11.5px] text-muted">
                          <span className="font-bold text-ink-soft">{entry.reports}</span> report{entry.reports === 1 ? '' : 's'} ·
                          first seen {formatDate(entry.firstSeenAt)}
                        </p>
                      </td>
                      <td className="px-4 py-4">
                        <p className="max-w-[170px] text-[12px] font-semibold leading-snug text-ink-soft">{entry.reportedBy}</p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-4">
                        <p className="text-[12px] font-semibold text-ink-soft">{timeAgo(entry.lastActivityAt)}</p>
                        <p className="mt-0.5 text-[10.5px] text-faint" title={`Status updated ${formatDateTime(entry.updatedAt)}`}>
                          Updated {formatDate(entry.updatedAt)}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-4">
                        <Badge tone={meta.tone} dot>
                          {meta.label}
                        </Badge>
                      </td>
                      <td className="px-5 py-4 text-right sm:px-6">
                        <div
                          className="inline-flex items-center rounded-xl border border-line bg-paper/50 p-0.5"
                          role="group"
                          aria-label={`Status controls for ${entry.token}`}
                        >
                          <button
                            type="button"
                            aria-pressed={entry.status === 'held'}
                            onClick={() => handleStatusChange(entry.id, 'held')}
                            className={cn(
                              'inline-flex h-8 items-center gap-1.5 rounded-[10px] px-3 text-[11.5px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40',
                              entry.status === 'held'
                                ? 'bg-white text-warn shadow-[0_1px_3px_rgba(15,33,28,0.12)] ring-1 ring-gold-300/70'
                                : 'text-muted hover:text-ink',
                            )}
                          >
                            <Clock className="size-3.5" /> Hold
                          </button>
                          <button
                            type="button"
                            aria-pressed={entry.status === 'blocked'}
                            onClick={() => handleStatusChange(entry.id, 'blocked')}
                            className={cn(
                              'inline-flex h-8 items-center gap-1.5 rounded-[10px] px-3 text-[11.5px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40',
                              entry.status === 'blocked'
                                ? 'bg-danger text-white shadow-[0_6px_14px_-8px_rgba(185,71,55,0.9)]'
                                : 'text-muted hover:text-ink',
                            )}
                          >
                            <Ban className="size-3.5" /> Block
                          </button>
                        </div>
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
            Registry changes apply to the next remittance screen instantly.
          </span>
          <span className="hidden sm:inline">Weights · Held +55 · Blocked +80</span>
        </div>
      </section>

      <RegisterVpaModal open={registerOpen} onClose={() => setRegisterOpen(false)} />
    </div>
  );
}
