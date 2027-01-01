import type {
  Alert,
  Bank,
  RemittanceEvaluation,
  RemittanceFactor,
  RemittanceInput,
  RegistryEntry,
  RegistryMatch,
  Rfi,
  RfiDerivedStatus,
  RiskBand,
  Thresholds,
} from '../types';

export const RISK_BAND_META: Record<RiskBand, { label: string; action: string; description: string }> = {
  low: { label: 'Low', action: 'Monitor', description: 'Below the review threshold. Keep watching.' },
  medium: { label: 'Medium', action: 'Review', description: 'At or above review threshold, below escalation.' },
  high: { label: 'High', action: 'Escalate', description: 'At or above escalation threshold. Act now.' },
};

export function getRiskBand(score: number, thresholds: Thresholds): RiskBand {
  if (score >= thresholds.escalate) return 'high';
  if (score >= thresholds.review) return 'medium';
  return 'low';
}

export function countBands(alerts: Alert[], thresholds: Thresholds): Record<RiskBand, number> {
  return alerts.reduce<Record<RiskBand, number>>(
    (acc, alert) => {
      acc[getRiskBand(alert.riskScore, thresholds)] += 1;
      return acc;
    },
    { low: 0, medium: 0, high: 0 },
  );
}

export const REMITTANCE_PURPOSES = [
  { code: 'P0006', label: 'Family maintenance' },
  { code: 'P0009', label: 'Education' },
  { code: 'P0012', label: 'Medical treatment' },
  { code: 'P0015', label: 'Travel' },
  { code: 'P0001', label: 'Salary' },
  { code: 'P9999', label: 'Other services' },
];

export const REMITTANCE_CORRIDORS = [
  'Domestic — India',
  'UAE → India',
  'Singapore → India',
  'UK → India',
  'USA → India',
  'Hong Kong → India',
];

export const VELOCITY_OPTIONS: Array<{ value: RemittanceInput['velocity']; label: string }> = [
  { value: '1-2', label: '1–2 transfers today' },
  { value: '3-5', label: '3–5 transfers today' },
  { value: '6+', label: '6 or more transfers today' },
];

export function purposeLabel(code: string): string {
  const item = REMITTANCE_PURPOSES.find((purpose) => purpose.code === code);
  return item ? `${item.code} · ${item.label}` : code;
}

export function velocityLabel(value: RemittanceInput['velocity']): string {
  return VELOCITY_OPTIONS.find((item) => item.value === value)?.label ?? value;
}

export const REMITTANCE_RULES = [
  'Negative UPI Registry match: +55 (held) or +80 (blocked)',
  'Amount ≥ ₹5,00,000: +22 · ₹4,50,000–₹4,99,999: +12',
  'Remitter velocity: 3–5 transfers/day +10 · 6+ transfers/day +20',
  'First-time beneficiary token: +10',
  'Purpose code P9999 (other services): +8',
];

export function evaluateRemittance(
  input: Pick<RemittanceInput, 'amount' | 'purpose' | 'newBeneficiary' | 'velocity'>,
  vpaHash: string,
  registry: RegistryEntry[],
  thresholds: Thresholds,
): RemittanceEvaluation {
  const factors: RemittanceFactor[] = [];
  const entry = registry.find((item) => item.vpaHash === vpaHash);

  let registryMatch: RegistryMatch | undefined;
  if (entry) {
    registryMatch = { status: entry.status, token: entry.token, reason: entry.reason };
    factors.push({
      label: entry.status === 'blocked' ? 'Negative Registry — blocked handle' : 'Negative Registry — held handle',
      weight: entry.status === 'blocked' ? 80 : 55,
      detail: `${entry.token} · ${entry.reason}`,
    });
  }

  let amountWeight = 0;
  if (input.amount >= 500_000) {
    amountWeight = 22;
    factors.push({
      label: 'High-value remittance',
      weight: amountWeight,
      detail: 'Amount is ₹5,00,000 or above.',
    });
  } else if (input.amount >= 450_000) {
    amountWeight = 12;
    factors.push({
      label: 'Near-threshold amount',
      weight: amountWeight,
      detail: 'Amount sits just below the ₹5,00,000 review band.',
    });
  }

  if (input.velocity === '6+') {
    factors.push({
      label: 'High remitter velocity',
      weight: 20,
      detail: '6 or more transfers linked to this remitter token today.',
    });
  } else if (input.velocity === '3-5') {
    factors.push({
      label: 'Elevated remitter velocity',
      weight: 10,
      detail: '3–5 transfers linked to this remitter token today.',
    });
  }

  if (input.newBeneficiary) {
    factors.push({
      label: 'First-time beneficiary token',
      weight: 10,
      detail: 'No prior cleared remittance to this beneficiary hash.',
    });
  }

  if (input.purpose === 'P9999') {
    factors.push({
      label: 'Unspecified-purpose code',
      weight: 8,
      detail: 'Purpose code P9999 (other services) carries limited transaction context.',
    });
  }

  let score = 8;
  factors.push({
    label: 'Baseline metadata check',
    weight: 8,
    detail: 'Tokenised remitter and corridor metadata screened.',
  });
  for (const factor of factors) {
    if (factor.label !== 'Baseline metadata check') score += factor.weight;
  }
  score = Math.min(100, score);

  let decision: RemittanceEvaluation['decision'] = 'clear';
  if (entry?.status === 'blocked') {
    decision = 'block';
  } else if (score >= thresholds.escalate) {
    decision = 'block';
  } else if (entry?.status === 'held' || score >= thresholds.review) {
    decision = 'review';
  }

  // Keep the strongest factors first, baseline last.
  const ordered = factors
    .filter((factor) => factor.label !== 'Baseline metadata check')
    .sort((a, b) => b.weight - a.weight)
    .concat(factors.filter((factor) => factor.label === 'Baseline metadata check'));

  return { score, decision, factors: ordered, registryMatch };
}

export function rfiDerivedStatus(rfi: Rfi, now: number = Date.now()): RfiDerivedStatus {
  if (rfi.status === 'submitted') return 'submitted';
  if (new Date(rfi.dueAt).getTime() < now) return 'overdue';
  return rfi.status;
}

export function rfiOverduePenalty(rfi: Rfi, now: number = Date.now()): number {
  if (rfi.status === 'submitted') return 0;
  const due = new Date(rfi.dueAt).getTime();
  if (Number.isNaN(due)) return 0;
  if (due < now) return 2;
  const threeDays = 3 * 86_400_000;
  if (due - now <= threeDays) return 1;
  return 0;
}

export function effectiveCompliance(bank: Bank, rfis: Rfi[], now: number = Date.now()): number {
  const penalty = rfis
    .filter((rfi) => rfi.bankId === bank.id)
    .reduce((sum, rfi) => sum + rfiOverduePenalty(rfi, now), 0);
  return Math.max(0, Math.min(100, Math.round((bank.baseCompliance - penalty) * 10) / 10));
}

export function bankRfiCounts(rfis: Rfi[], bankId: Bank['id'], now: number = Date.now()) {
  const relevant = rfis.filter((rfi) => rfi.bankId === bankId);
  const open = relevant.filter((rfi) => rfi.status !== 'submitted');
  const overdue = open.filter((rfi) => rfi.status !== 'submitted' && new Date(rfi.dueAt).getTime() < now);
  return {
    total: relevant.length,
    open: open.length,
    overdue: overdue.length,
    submitted: relevant.filter((rfi) => rfi.status === 'submitted').length,
    inProgress: open.filter((rfi) => rfi.status === 'in_progress').length,
  };
}

export function networkTrend(banks: Bank[]): number[] {
  if (banks.length === 0) return [];
  const length = banks[0].trend.length;
  return Array.from({ length }, (_, index) => {
    const sum = banks.reduce((acc, bank) => acc + (bank.trend[index] ?? 0), 0);
    return Math.round((sum / banks.length) * 10) / 10;
  });
}

export function complianceBand(score: number): 'good' | 'watch' | 'risk' {
  if (score >= 85) return 'good';
  if (score >= 80) return 'watch';
  return 'risk';
}
