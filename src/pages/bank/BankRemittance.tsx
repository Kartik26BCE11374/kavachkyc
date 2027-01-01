import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  Clock,
  Fingerprint,
  Info,
  LockKeyhole,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import type { RemittanceDecision, RemittanceEvaluation, RemittanceInput, RemittanceScreen, Velocity } from '../../types';
import { SAMPLE_VPAS } from '../../data/seed';
import { isValidVpa } from '../../lib/hash';
import {
  REMITTANCE_CORRIDORS,
  REMITTANCE_PURPOSES,
  REMITTANCE_RULES,
  VELOCITY_OPTIONS,
  evaluateRemittance,
  purposeLabel,
  velocityLabel,
} from '../../lib/risk';
import { cn, formatCompactINR, formatDateTime, formatINR, timeAgo, truncateMiddle } from '../../lib/utils';
import { useAppStore } from '../../store/AppStore';
import { useToast } from '../../components/ui/Toast';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Field, Input, Select } from '../../components/ui/Field';
import { Toggle } from '../../components/ui/Toggle';
import { REMITTER_TOKENS, REMITTANCE_DECISION_META } from './bankUtils';

interface SampleScenario {
  label: string;
  vpa: string;
  amount: string;
  corridor: string;
  purpose: string;
  velocity: Velocity;
  newBeneficiary: boolean;
}

// Each sample loads a coherent scenario (handle + metadata) so its outcome is predictable.
const SAMPLES: SampleScenario[] = [
  {
    label: 'Blocked mule',
    vpa: SAMPLE_VPAS.blocked,
    amount: '485000',
    corridor: 'UAE → India',
    purpose: 'P0006',
    velocity: '3-5',
    newBeneficiary: true,
  },
  {
    label: 'Held for review',
    vpa: SAMPLE_VPAS.held,
    amount: '68000',
    corridor: 'UAE → India',
    purpose: 'P0006',
    velocity: '1-2',
    newBeneficiary: false,
  },
  {
    label: 'Clean history',
    vpa: SAMPLE_VPAS.clean,
    amount: '125000',
    corridor: 'Singapore → India',
    purpose: 'P0009',
    velocity: '1-2',
    newBeneficiary: false,
  },
];

const SCREEN_STEPS = [
  { title: 'Hash the VPA locally', body: 'SHA-256 runs in your browser. The raw handle never leaves this tab.' },
  { title: 'Match the Negative UPI Registry', body: 'A blocked hash is declined outright; a held hash triggers a 24-hour review hold.' },
  { title: 'Score metadata & return a decision', body: 'Amount band, velocity, beneficiary history and purpose code are weighted into one explainable score.' },
];

interface DecisionVisual {
  icon: LucideIcon;
  heading: string;
  sub: string;
  soft: string;
  iconWrap: string;
  bar: string;
}

const DECISION_VISUAL: Record<RemittanceDecision, DecisionVisual> = {
  clear: {
    icon: ShieldCheck,
    heading: 'Clear to proceed',
    sub: 'No blocking rule matched. Apply routine metadata-only monitoring.',
    soft: 'bg-brand-50',
    iconWrap: 'bg-brand-700 text-white',
    bar: 'bg-brand-600',
  },
  review: {
    icon: Clock,
    heading: 'Hold for review',
    sub: 'Pause and verify the beneficiary before releasing funds.',
    soft: 'bg-warn-soft',
    iconWrap: 'bg-gold-500 text-forest-950',
    bar: 'bg-gold-500',
  },
  block: {
    icon: Ban,
    heading: 'Block remittance',
    sub: 'Do not process. Return funds through the originating channel.',
    soft: 'bg-danger-soft',
    iconWrap: 'bg-danger text-white',
    bar: 'bg-danger',
  },
};

export function BankRemittance() {
  const { state, screenRemittance } = useAppStore();
  const { toast } = useToast();
  const thresholds = state.thresholds;

  const [remitterToken, setRemitterToken] = useState(REMITTER_TOKENS[0]);
  const [vpaRaw, setVpaRaw] = useState('');
  const [amount, setAmount] = useState('485000');
  const [corridor, setCorridor] = useState(REMITTANCE_CORRIDORS[1]);
  const [purpose, setPurpose] = useState('P0006');
  const [newBeneficiary, setNewBeneficiary] = useState(true);
  const [velocity, setVelocity] = useState<Velocity>('3-5');
  const [errors, setErrors] = useState<{ vpa?: string; amount?: string; form?: string }>({});
  const [screening, setScreening] = useState(false);
  const [result, setResult] = useState<{ screen: RemittanceScreen; evaluation: RemittanceEvaluation } | null>(null);

  const parsedAmount = Number(amount.replace(/,/g, '').trim());
  const amountHint =
    Number.isFinite(parsedAmount) && parsedAmount > 0 ? `≈ ${formatINR(parsedAmount)}` : 'Enter the outward amount in INR.';

  const screens = useMemo(
    () => [...state.remittances].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [state.remittances],
  );
  const blockCount = screens.filter((screen) => screen.decision === 'block').length;
  const reviewCount = screens.filter((screen) => screen.decision === 'review').length;

  const resetForm = () => {
    setRemitterToken(REMITTER_TOKENS[0]);
    setVpaRaw('');
    setAmount('250000');
    setCorridor(REMITTANCE_CORRIDORS[1]);
    setPurpose('P0006');
    setNewBeneficiary(false);
    setVelocity('1-2');
    setErrors({});
  };

  const applySample = (sample: SampleScenario) => {
    setVpaRaw(sample.vpa);
    setAmount(sample.amount);
    setCorridor(sample.corridor);
    setPurpose(sample.purpose);
    setVelocity(sample.velocity);
    setNewBeneficiary(sample.newBeneficiary);
    setErrors((prev) => ({ ...prev, vpa: undefined, amount: undefined, form: undefined }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (screening) return;

    const nextErrors: { vpa?: string; amount?: string; form?: string } = {};
    const trimmedVpa = vpaRaw.trim();
    if (!trimmedVpa) nextErrors.vpa = 'Enter the beneficiary VPA to screen.';
    else if (!isValidVpa(trimmedVpa)) nextErrors.vpa = 'Use a valid UPI handle, e.g. name@bank.';
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) nextErrors.amount = 'Enter an amount greater than ₹0.';
    else if (parsedAmount > 50_000_000) nextErrors.amount = 'Demo limit: screen amounts up to ₹5,00,00,000.';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setScreening(true);
    try {
      const input: RemittanceInput = {
        remitterToken,
        vpaRaw: trimmedVpa,
        amount: parsedAmount,
        corridor,
        purpose,
        newBeneficiary,
        velocity,
      };
      // Small pause so the hash-and-match step reads clearly in the demo.
      await new Promise((resolve) => window.setTimeout(resolve, 850));
      const screen = await screenRemittance(input);
      const evaluation = evaluateRemittance(input, screen.beneficiaryHash, state.registry, state.thresholds);
      setResult({ screen, evaluation });
      // Raw VPA is deliberately dropped from the form once it has been hashed.
      setVpaRaw('');
      const tone: 'success' | 'warn' | 'error' =
        screen.decision === 'clear' ? 'success' : screen.decision === 'review' ? 'warn' : 'error';
      toast({
        title:
          screen.decision === 'clear'
            ? 'Remittance cleared'
            : screen.decision === 'review'
              ? 'Remittance held for review'
              : 'Remittance blocked',
        description: `${screen.id} · ${screen.beneficiaryToken} · score ${screen.score}. Raw VPA hashed and discarded.`,
        tone,
      });
    } catch {
      setErrors({ form: 'Screening could not complete in this browser. Check the beneficiary handle and try again.' });
    } finally {
      setScreening(false);
    }
  };

  const visual = result ? DECISION_VISUAL[result.screen.decision] : null;
  const registryMatch = result?.evaluation.registryMatch;
  const maxWeight = result ? Math.max(...result.evaluation.factors.map((factor) => factor.weight), 1) : 1;
  const rawTotal = result ? result.evaluation.factors.reduce((sum, factor) => sum + factor.weight, 0) : 0;

  return (
    <div className="page-enter space-y-6">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-[760px]">
          <p className="text-[10.5px] font-extrabold uppercase tracking-[0.17em] text-brand-700">
            Principal Officer desk · Remittance screening
          </p>
          <h1 className="mt-2.5 font-display text-[36px] font-medium leading-[1.02] tracking-[-0.032em] text-ink sm:text-[42px]">
            Screen the metadata, not the identity.
          </h1>
          <p className="mt-3 max-w-[660px] text-[14px] leading-[1.7] text-muted">
            Paste a beneficiary VPA and KavachKYC hashes it locally, checks it against the Negative UPI Registry, and scores the
            remittance before funds leave. The raw handle is never stored.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-2 rounded-full border border-line bg-white px-3 py-1.5 text-[11.5px] font-bold text-ink-soft shadow-[0_1px_2px_rgba(15,33,28,0.04)]">
            <span className="size-1.5 rounded-full bg-brand-500" />
            {screens.length} screened today
          </span>
          <Badge tone="danger" dot>
            {blockCount} blocked
          </Badge>
          <Badge tone="warning" dot>
            {reviewCount} held
          </Badge>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.04fr_0.96fr]">
        <form
          onSubmit={handleSubmit}
          noValidate
          className="rounded-[24px] border border-line bg-white p-5 shadow-card sm:p-6"
          aria-label="Screen a remittance"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-extrabold tracking-[-0.015em] text-ink">Remittance metadata</h2>
              <p className="mt-0.5 text-[12px] text-muted">Hashed in your browser before any rule runs.</p>
            </div>
            <button
              type="button"
              onClick={resetForm}
              disabled={screening}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[11.5px] font-bold text-muted transition hover:bg-paper hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 disabled:opacity-50"
            >
              <RotateCcw className="size-3.5" /> Reset form
            </button>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <Field label="Remitter token" htmlFor="remitterToken" hint="Tokenised customer reference — no name is attached.">
              <Select
                id="remitterToken"
                value={remitterToken}
                onChange={(event) => setRemitterToken(event.target.value)}
                disabled={screening}
              >
                {REMITTER_TOKENS.map((token) => (
                  <option key={token} value={token}>
                    {token}
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Amount (INR)" htmlFor="amount" error={errors.amount} hint={amountHint}>
              <Input
                id="amount"
                inputMode="numeric"
                autoComplete="off"
                value={amount}
                onChange={(event) => {
                  setAmount(event.target.value);
                  setErrors((prev) => ({ ...prev, amount: undefined, form: undefined }));
                }}
                disabled={screening}
                placeholder="e.g. 485000"
                aria-invalid={Boolean(errors.amount)}
              />
            </Field>
          </div>

          <div className="mt-4">
            <Field
              label="Beneficiary VPA"
              htmlFor="vpaRaw"
              error={errors.vpa}
              hint="SHA-256 hashed locally · the raw handle is discarded once screened."
            >
              <div className="relative">
                <Fingerprint className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-faint" />
                <Input
                  id="vpaRaw"
                  value={vpaRaw}
                  onChange={(event) => {
                    setVpaRaw(event.target.value);
                    setErrors((prev) => ({ ...prev, vpa: undefined, form: undefined }));
                  }}
                  disabled={screening}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="beneficiary@bank"
                  aria-invalid={Boolean(errors.vpa)}
                  className="pl-10 font-mono text-[13px]"
                />
              </div>
            </Field>
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[10.5px] font-bold uppercase tracking-[0.12em] text-faint">Try a sample</span>
              {SAMPLES.map((sample) => (
                <button
                  key={sample.label}
                  type="button"
                  onClick={() => applySample(sample)}
                  disabled={screening}
                  title={`Loads the handle and matching metadata · ${sample.vpa}`}
                  className="inline-flex h-7 items-center rounded-full border border-line bg-paper/50 px-2.5 text-[11px] font-bold text-ink-soft transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 disabled:opacity-50"
                >
                  {sample.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Field label="Corridor" htmlFor="corridor">
              <Select id="corridor" value={corridor} onChange={(event) => setCorridor(event.target.value)} disabled={screening}>
                {REMITTANCE_CORRIDORS.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Purpose code" htmlFor="purpose">
              <Select id="purpose" value={purpose} onChange={(event) => setPurpose(event.target.value)} disabled={screening}>
                {REMITTANCE_PURPOSES.map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.code} · {item.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="mt-4">
            <p className="mb-1.5 text-[12.5px] font-semibold text-ink-soft">Remitter velocity today</p>
            <div className="grid gap-2 sm:grid-cols-3" role="group" aria-label="Remitter velocity today">
              {VELOCITY_OPTIONS.map((option) => {
                const active = velocity === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={active}
                    disabled={screening}
                    onClick={() => setVelocity(option.value)}
                    className={cn(
                      'flex h-11 items-center gap-2 rounded-xl border px-3 text-left text-[12px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 disabled:opacity-60',
                      active
                        ? 'border-brand-400 bg-brand-50 text-brand-800 shadow-[0_0_0_3px_rgba(33,134,115,0.08)]'
                        : 'border-line bg-white text-muted hover:border-line-strong hover:text-ink',
                    )}
                  >
                    <span
                      className={cn(
                        'size-1.5 shrink-0 rounded-full',
                        active ? 'bg-brand-600' : 'bg-ink/20',
                      )}
                    />
                    <span className="truncate">{option.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-line bg-paper/40 px-4 py-3">
            <div>
              <p className="text-[12.5px] font-bold text-ink">First-time beneficiary</p>
              <p className="mt-0.5 text-[11.5px] text-muted">No prior cleared remittance to this beneficiary token.</p>
            </div>
            <Toggle
              checked={newBeneficiary}
              onChange={() => setNewBeneficiary((value) => !value)}
              label="First-time beneficiary"
              disabled={screening}
            />
          </div>

          {errors.form ? (
            <p
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-xl border border-danger/20 bg-danger-soft px-3.5 py-2.5 text-[12px] font-medium leading-relaxed text-danger"
            >
              <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {errors.form}
            </p>
          ) : null}

          <Button type="submit" size="lg" loading={screening} className="mt-5 w-full">
            {screening ? 'Hashing & screening…' : 'Screen remittance'}
            {!screening ? <ArrowRight className="size-4" /> : null}
          </Button>
          <p className="mt-2.5 flex items-center justify-center gap-1.5 text-center text-[11px] font-medium text-faint">
            <LockKeyhole className="size-3" /> Screening runs locally · no raw handle is transmitted or stored
          </p>
        </form>

        <section
          className="flex h-full flex-col overflow-hidden rounded-[24px] border border-line bg-white shadow-card"
          aria-live="polite"
        >
          {result && visual && (() => {
            const Icon = visual.icon;
            const meta = REMITTANCE_DECISION_META[result.screen.decision];
            const reviewPct = Math.min(100, Math.max(0, thresholds.review));
            const escalatePct = Math.min(100, Math.max(0, thresholds.escalate));
            return (
              <>
                <div className={cn('relative overflow-hidden px-5 py-5 sm:px-6', visual.soft)}>
                  <div className="pointer-events-none absolute -right-8 -top-12 size-36 rounded-full bg-white/50 blur-2xl" />
                  <div className="relative flex items-center gap-4">
                    <span className={cn('flex size-12 shrink-0 items-center justify-center rounded-2xl shadow-[0_12px_24px_-14px_rgba(6,23,19,0.7)]', visual.iconWrap)}>
                      <Icon className="size-[22px]" strokeWidth={2.1} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-ink/45">Screening decision</p>
                      <h2 className="mt-0.5 font-display text-[27px] font-semibold leading-tight tracking-[-0.025em] text-ink">
                        {meta.label}
                      </h2>
                      <p className="mt-0.5 text-[12px] leading-snug text-ink-soft/80">{visual.sub}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-[9.5px] font-bold uppercase tracking-[0.13em] text-ink/40">Risk score</p>
                      <p className="font-display text-[42px] font-semibold leading-none tracking-[-0.035em] text-ink">
                        {result.screen.score}
                      </p>
                      <p className="mt-0.5 font-mono text-[10px] font-semibold text-ink/45">out of 100</p>
                    </div>
                  </div>
                </div>

                <div className="flex-1 space-y-5 p-5 sm:p-6">
                  <div>
                    <div className="relative h-2 rounded-full bg-ink/[0.07]">
                      <div
                        className={cn('h-full rounded-full transition-all duration-700', visual.bar)}
                        style={{ width: `${Math.max(result.screen.score, 3)}%` }}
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
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[10.5px] font-semibold text-faint">
                      <span className="font-mono text-ink-soft">{result.screen.id}</span>
                      <span>
                        Review ≥ {thresholds.review} · Escalate ≥ {thresholds.escalate}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-line bg-paper/40 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="flex items-center gap-2 text-[12.5px] font-extrabold text-ink">
                        <Fingerprint className="size-4 text-brand-700" />
                        {result.screen.beneficiaryToken}
                      </p>
                      <Badge tone="neutral">Beneficiary token</Badge>
                    </div>
                    <dl className="mt-3.5 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-line/80 pt-3.5">
                      <div>
                        <dt className="text-[10px] font-bold uppercase tracking-[0.13em] text-faint">SHA-256 hash</dt>
                        <dd className="mt-1 truncate font-mono text-[11.5px] font-semibold text-ink-soft" title={result.screen.beneficiaryHash}>
                          {truncateMiddle(result.screen.beneficiaryHash, 18, 12)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[10px] font-bold uppercase tracking-[0.13em] text-faint">Amount</dt>
                        <dd className="mt-1 text-[12.5px] font-bold text-ink-soft">{formatINR(result.screen.amount)}</dd>
                      </div>
                      <div>
                        <dt className="text-[10px] font-bold uppercase tracking-[0.13em] text-faint">Corridor</dt>
                        <dd className="mt-1 text-[12.5px] font-bold text-ink-soft">{result.screen.corridor}</dd>
                      </div>
                      <div>
                        <dt className="text-[10px] font-bold uppercase tracking-[0.13em] text-faint">Purpose</dt>
                        <dd className="mt-1 text-[12.5px] font-bold text-ink-soft">{purposeLabel(result.screen.purpose)}</dd>
                      </div>
                      <div className="col-span-2">
                        <dt className="text-[10px] font-bold uppercase tracking-[0.13em] text-faint">Remitter velocity</dt>
                        <dd className="mt-1 text-[12.5px] font-bold text-ink-soft">{velocityLabel(result.screen.velocity)}</dd>
                      </div>
                    </dl>
                  </div>

                  {registryMatch ? (
                    <div className="rounded-2xl border border-danger/20 bg-danger-soft/70 p-4">
                      <div className="flex items-start gap-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white text-danger">
                          <Ban className="size-4" strokeWidth={2.2} />
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-[12.5px] font-extrabold text-ink">Negative UPI Registry match</p>
                            <Badge tone={registryMatch.status === 'blocked' ? 'danger' : 'warning'} dot>
                              {registryMatch.status === 'blocked' ? 'Blocked handle' : 'Held handle'}
                            </Badge>
                          </div>
                          <p className="mt-1 text-[12px] leading-relaxed text-ink-soft">{registryMatch.reason}</p>
                          <p className="mt-1.5 font-mono text-[10.5px] font-semibold text-muted">{registryMatch.token}</p>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start gap-2.5 rounded-2xl border border-line bg-white px-4 py-3 text-[12px] leading-relaxed text-muted">
                      <Info className="mt-0.5 size-4 shrink-0 text-brand-700" />
                      <p>
                        <span className="font-bold text-ink-soft">No Negative UPI Registry match.</span> This beneficiary hash is not
                        on the held or blocked list.
                      </p>
                    </div>
                  )}

                  <div>
                    <div className="flex items-end justify-between gap-3">
                      <div>
                        <h3 className="text-[13px] font-extrabold tracking-[-0.01em] text-ink">Why this decision</h3>
                        <p className="mt-0.5 text-[11.5px] text-muted">Additive rule weights that build the score.</p>
                      </div>
                      <span className="shrink-0 rounded-lg bg-ink/[0.055] px-2 py-1 font-mono text-[10.5px] font-semibold text-ink-soft">
                        raw {rawTotal} → {result.screen.score}
                      </span>
                    </div>
                    <div className="mt-3.5 space-y-3.5">
                      {result.evaluation.factors.map((factor) => (
                        <div key={factor.label}>
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="text-[12.5px] font-bold text-ink">{factor.label}</p>
                              <p className="mt-0.5 text-[11.5px] leading-snug text-muted">{factor.detail}</p>
                            </div>
                            <span className="shrink-0 font-mono text-[12px] font-bold text-ink-soft">+{factor.weight}</span>
                          </div>
                          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-ink/[0.06]">
                            <div
                              className={cn('h-full rounded-full', factorBarFor(result.screen.decision))}
                              style={{ width: `${(factor.weight / maxWeight) * 100}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5 rounded-2xl border border-line bg-paper/50 px-4 py-3 text-[11.5px] leading-relaxed text-muted">
                    <LockKeyhole className="mt-0.5 size-4 shrink-0 text-brand-700" />
                    <p>
                      The raw beneficiary VPA was hashed in your browser and discarded. Only this SHA-256 hash and derived token
                      are retained for the audit trail.
                    </p>
                  </div>
                </div>
              </>
            );
          })()}

          {!result ? (
            <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
              <span className="relative flex size-16 items-center justify-center rounded-[22px] bg-forest-900 text-gold-300 shadow-[0_18px_34px_-18px_rgba(6,23,19,0.8)]">
                <Fingerprint className="size-7" strokeWidth={1.8} />
              </span>
              <h2 className="mt-4 font-display text-[26px] font-medium leading-tight tracking-[-0.025em] text-ink">
                Awaiting a remittance
              </h2>
              <p className="mt-2 max-w-[340px] text-[13px] leading-[1.7] text-muted">
                Enter a beneficiary handle and the remittance metadata on the left. KavachKYC hashes it locally, checks the
                registry and applies the current risk rules.
              </p>

              <div className="mt-7 w-full max-w-[380px] space-y-3 text-left">
                {SCREEN_STEPS.map((step, index) => (
                  <div key={step.title} className="flex items-start gap-3 rounded-2xl border border-line bg-paper/35 px-3.5 py-3">
                    <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-white font-mono text-[10.5px] font-bold text-brand-700 shadow-soft">
                      {index + 1}
                    </span>
                    <div>
                      <p className="text-[12.5px] font-bold text-ink">{step.title}</p>
                      <p className="mt-0.5 text-[11.5px] leading-[1.55] text-muted">{step.body}</p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-6 inline-flex items-center gap-2 rounded-full border border-line bg-paper/50 px-3.5 py-1.5 text-[11px] font-semibold text-muted">
                <Sparkles className="size-3.5 text-gold-600" />
                Current thresholds · review ≥ {thresholds.review} · escalate ≥ {thresholds.escalate}
              </div>
            </div>
          ) : null}
        </section>
      </div>

      <section className="overflow-hidden rounded-[24px] border border-line bg-white shadow-card">
          <div className="flex flex-col gap-2 border-b border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div>
              <h2 className="text-[15px] font-extrabold tracking-[-0.015em] text-ink">Recent screening decisions</h2>
              <p className="mt-0.5 text-[12px] text-muted">Beneficiary tokens and hashes only — no raw handles in this log.</p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 text-[11.5px] font-semibold text-muted">
              <Clock className="size-3.5" /> Newest first
            </span>
          </div>

          <div className="overflow-x-auto scrollbar-thin">
            <table className="w-full min-w-[760px] border-collapse text-left">
              <thead>
                <tr className="bg-paper/35">
                  <th className="px-5 py-3 text-[10px] font-bold uppercase tracking-[0.13em] text-faint sm:px-6">Screening</th>
                  <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.13em] text-faint">Beneficiary token</th>
                  <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.13em] text-faint">Corridor & purpose</th>
                  <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.13em] text-faint">Amount</th>
                  <th className="px-4 py-3 text-[10px] font-bold uppercase tracking-[0.13em] text-faint">Score</th>
                  <th className="px-5 py-3 text-[10px] font-bold uppercase tracking-[0.13em] text-faint sm:px-6">Decision</th>
                </tr>
              </thead>
              <tbody>
                {screens.map((screen) => {
                  const meta = REMITTANCE_DECISION_META[screen.decision];
                  return (
                    <tr key={screen.id} className="border-t border-line">
                      <td className="whitespace-nowrap px-5 py-4 sm:px-6">
                        <p className="font-mono text-[11.5px] font-bold text-ink">{screen.id}</p>
                        <p className="mt-1 text-[11px] text-muted" title={formatDateTime(screen.createdAt)}>
                          {timeAgo(screen.createdAt)}
                        </p>
                      </td>
                      <td className="px-4 py-4">
                        <code className="rounded-lg bg-ink/[0.055] px-2 py-1 font-mono text-[10.5px] font-semibold text-ink-soft">
                          {screen.beneficiaryToken}
                        </code>
                        <p className="mt-1.5 max-w-[180px] truncate font-mono text-[10px] text-faint" title={screen.beneficiaryHash}>
                          {truncateMiddle(screen.beneficiaryHash, 12, 8)}
                        </p>
                      </td>
                      <td className="px-4 py-4">
                        <p className="text-[12.5px] font-bold text-ink">{screen.corridor}</p>
                        <p className="mt-0.5 text-[11.5px] text-muted">{purposeLabel(screen.purpose)}</p>
                      </td>
                      <td className="tabular whitespace-nowrap px-4 py-4">
                        <p className="text-[12.5px] font-extrabold text-ink">{formatINR(screen.amount)}</p>
                        <p className="mt-0.5 text-[11px] text-muted">{formatCompactINR(screen.amount)}</p>
                      </td>
                      <td className="px-4 py-4">
                        <span className="font-display text-[21px] font-semibold leading-none tracking-[-0.02em] text-ink">
                          {screen.score}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 sm:px-6">
                        <Badge tone={meta.tone} dot>
                          {meta.label}
                        </Badge>
                        {screen.flags.length > 0 ? (
                          <p className="mt-1.5 max-w-[190px] truncate text-[11px] text-muted" title={screen.flags.join(' · ')}>
                            {screen.flags[0]}
                            {screen.flags.length > 1 ? ` +${screen.flags.length - 1}` : ''}
                          </p>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-[24px] border border-line bg-white p-5 shadow-card sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[15px] font-extrabold tracking-[-0.015em] text-ink">What the screen weighs</h2>
              <Badge tone="neutral">Rule set v1 · demo</Badge>
            </div>
            <ul className="mt-4 space-y-3">
              {REMITTANCE_RULES.map((rule) => (
                <li key={rule} className="flex items-start gap-2.5 text-[12.5px] leading-[1.6] text-muted">
                  <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-brand-500" />
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
            <div className="mt-4 rounded-2xl border border-line bg-paper/45 px-4 py-3 text-[12px] leading-relaxed text-muted">
              Thresholds follow the Principal Officer’s dynamic settings:{' '}
              <span className="font-semibold text-ink-soft">
                review ≥ {thresholds.review} · block ≥ {thresholds.escalate}
              </span>
              . A blocked registry handle is always declined regardless of score.
            </div>
            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-[12px] font-bold">
              <Link to="/bank/alerts" className="inline-flex items-center gap-1.5 text-brand-700 transition hover:text-brand-800">
                Tune thresholds <ArrowRight className="size-3.5" />
              </Link>
              <Link to="/bank/registry" className="inline-flex items-center gap-1.5 text-brand-700 transition hover:text-brand-800">
                Manage Negative UPI Registry <ArrowRight className="size-3.5" />
              </Link>
            </div>
          </section>

          <section className="relative flex flex-col overflow-hidden rounded-[24px] bg-forest-900 p-5 text-[#f7f2e6] shadow-card sm:p-6">
            <div className="pointer-events-none absolute inset-0 bg-blueprint opacity-25" />
            <div className="relative flex items-start gap-3.5">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-gold-400/15 text-gold-300">
                <LockKeyhole className="size-[18px]" strokeWidth={2.1} />
              </span>
              <div>
                <h2 className="font-display text-[22px] font-medium leading-tight tracking-[-0.02em] text-[#fbf7ec]">
                  Hash in. Decision out. Nothing raw kept.
                </h2>
                <p className="mt-2 text-[12.5px] leading-[1.7] text-white/55">
                  The beneficiary VPA is normalised and hashed with SHA-256 inside this browser session. Screening records hold
                  only the hash, its derived token, amount band, purpose code and the rule outcome.
                </p>
              </div>
            </div>
            <div className="relative mt-auto flex flex-wrap gap-2 pt-5">
              {['No raw VPA stored', 'No customer name', 'No account number'].map((item) => (
                <span
                  key={item}
                  className="inline-flex items-center rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[10.5px] font-bold text-white/60"
                >
                  {item}
                </span>
              ))}
            </div>
          </section>
      </div>
    </div>
  );
}

function factorBarFor(decision: RemittanceDecision): string {
  if (decision === 'clear') return 'bg-brand-600';
  if (decision === 'review') return 'bg-gold-500';
  return 'bg-danger';
}
