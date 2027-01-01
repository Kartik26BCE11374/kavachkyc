import type { BadgeTone } from '../../components/ui/Badge';
import type { Alert, Bank, BankId, Rfi, RfiDerivedStatus } from '../../types';
import { BANKS, BANK_CASE_TOKENS } from '../../data/banks';
import { effectiveCompliance } from '../../lib/risk';

export type ComplianceBand = 'good' | 'watch' | 'risk';

export const COMPLIANCE_BAND_META: Record<
  ComplianceBand,
  { label: string; tone: BadgeTone; hex: string; bar: string; text: string }
> = {
  good: { label: 'Strong', tone: 'success', hex: '#0e6f5e', bar: 'bg-brand-600', text: 'text-brand-700' },
  watch: { label: 'Watch', tone: 'warning', hex: '#c98d2e', bar: 'bg-gold-500', text: 'text-warn' },
  risk: { label: 'Needs attention', tone: 'danger', hex: '#b94737', bar: 'bg-danger', text: 'text-danger' },
};

export const RFI_STATUS_COLOR: Record<RfiDerivedStatus, string> = {
  submitted: '#0e6f5e',
  in_progress: '#2b4f8f',
  issued: '#dca94a',
  overdue: '#b94737',
};

export function todayLabel(): string {
  return new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: '2-digit', month: 'long' }).format(new Date());
}

export interface NetworkCompliance {
  scores: Array<{ bank: Bank; score: number }>;
  average: number;
  baseAverage: number;
  drag: number;
}

/** Aggregate-only network compliance — average of each bank's effective score (base minus open RFI penalties). */
export function networkCompliance(rfis: Rfi[], now: number = Date.now()): NetworkCompliance {
  const scores = BANKS.map((bank) => ({ bank, score: effectiveCompliance(bank, rfis, now) }));
  const average = scores.reduce((sum, item) => sum + item.score, 0) / Math.max(scores.length, 1);
  const baseAverage = BANKS.reduce((sum, bank) => sum + bank.baseCompliance, 0) / Math.max(BANKS.length, 1);
  return {
    scores,
    average: Math.round(average * 10) / 10,
    baseAverage: Math.round(baseAverage * 10) / 10,
    drag: average - baseAverage,
  };
}

export interface CaseTokenOption {
  token: string;
  label: string;
  alertId?: string;
}

/**
 * Case-token choices for an RFI: Aranya's live alerts first, then tokens already on file at
 * other banks. Only tokens travel — never a customer name.
 */
export function caseTokenOptions(bankId: BankId, alerts: Alert[]): CaseTokenOption[] {
  const bankAlerts = alerts
    .filter((alert) => alert.bankId === bankId)
    .sort((a, b) => {
      const aClosed = a.status === 'closed' ? 1 : 0;
      const bClosed = b.status === 'closed' ? 1 : 0;
      if (aClosed !== bClosed) return aClosed - bClosed;
      return b.riskScore - a.riskScore;
    });

  const seen = new Set<string>();
  const fromAlerts: CaseTokenOption[] = [];
  for (const alert of bankAlerts) {
    if (seen.has(alert.customerToken)) continue;
    seen.add(alert.customerToken);
    fromAlerts.push({
      token: alert.customerToken,
      label: `${alert.id} · ${alert.typology}`,
      alertId: alert.id,
    });
  }

  const extras: CaseTokenOption[] = BANK_CASE_TOKENS[bankId]
    .filter((token) => !seen.has(token))
    .map((token) => ({ token, label: 'Token on file · no linked alert' }));

  return [...fromAlerts, ...extras];
}

export function rfiSubmittedLate(rfi: Rfi): boolean {
  if (!rfi.submittedAt) return false;
  return new Date(rfi.submittedAt).getTime() > new Date(rfi.dueAt).getTime();
}
