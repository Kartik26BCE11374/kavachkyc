import type { BadgeTone } from '../../components/ui/Badge';
import type {
  AlertStatus,
  RegistryStatus,
  RemittanceDecision,
  RfiDerivedStatus,
  RfiPriority,
  RiskBand,
} from '../../types';

export const ALERT_STATUS_META: Record<AlertStatus, { label: string; tone: BadgeTone }> = {
  open: { label: 'Open', tone: 'warning' },
  reviewing: { label: 'Reviewing', tone: 'info' },
  escalated: { label: 'Escalated', tone: 'danger' },
  closed: { label: 'Closed', tone: 'neutral' },
};

export const RISK_BAND_TONE: Record<RiskBand, BadgeTone> = {
  high: 'danger',
  medium: 'warning',
  low: 'neutral',
};

export const RISK_BAND_BAR: Record<RiskBand, string> = {
  high: 'bg-danger',
  medium: 'bg-gold-400',
  low: 'bg-ink/20',
};

export const RFI_PRIORITY_META: Record<RfiPriority, { label: string; tone: BadgeTone }> = {
  high: { label: 'High', tone: 'danger' },
  medium: { label: 'Medium', tone: 'warning' },
  low: { label: 'Low', tone: 'neutral' },
};

export const RFI_STATUS_META: Record<RfiDerivedStatus, { label: string; tone: BadgeTone }> = {
  issued: { label: 'Issued', tone: 'gold' },
  in_progress: { label: 'In progress', tone: 'info' },
  overdue: { label: 'Overdue', tone: 'danger' },
  submitted: { label: 'Submitted', tone: 'success' },
};

export const REMITTANCE_DECISION_META: Record<
  RemittanceDecision,
  { label: string; shortLabel: string; tone: BadgeTone; accent: string; soft: string }
> = {
  clear: {
    label: 'Clear to proceed',
    shortLabel: 'Clear',
    tone: 'success',
    accent: 'text-brand-700',
    soft: 'bg-brand-50',
  },
  review: {
    label: 'Hold for review',
    shortLabel: 'Review',
    tone: 'warning',
    accent: 'text-warn',
    soft: 'bg-warn-soft',
  },
  block: {
    label: 'Block remittance',
    shortLabel: 'Block',
    tone: 'danger',
    accent: 'text-danger',
    soft: 'bg-danger-soft',
  },
};

export const REGISTRY_STATUS_META: Record<RegistryStatus, { label: string; tone: BadgeTone }> = {
  blocked: { label: 'Blocked', tone: 'danger' },
  held: { label: 'Held · 24h review', tone: 'warning' },
};

export const REMITTER_TOKENS = [
  'CUST-8F3A-2C91',
  'CUST-2B7D-4A18',
  'CUST-9C4E-7F02',
  'CUST-5A10-9D33',
  'CUST-C3F8-1B77',
  'CUST-E8A2-6C41',
];
