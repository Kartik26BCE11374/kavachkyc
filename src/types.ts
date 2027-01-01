export type BankId = 'aranya' | 'meridian' | 'sagar' | 'northstar';

export interface Bank {
  id: BankId;
  name: string;
  shortName: string;
  mark: string;
  code: string;
  type: string;
  hq: string;
  color: string;
  tint: string;
  baseCompliance: number;
  trend: number[];
  kycRefreshRate: number;
  avgTurnaroundDays: number;
  flaggedVpaCount: number;
  onboarded: string;
  auditNote: string;
}

export type KycStatus = 'verified' | 'rekyc_due' | 'under_review';

export interface LinkedBank {
  bankId: BankId;
  status: KycStatus;
  maskedRef: string;
  lastVerifiedAt: string;
  validUntil: string;
  rekycDueAt?: string;
}

export interface CustomerProfile {
  name: string;
  firstName: string;
  initials: string;
  token: string;
  maskedPan: string;
  maskedAadhaar: string;
  maskedMobile: string;
  maskedEmail: string;
  vcipOn: string;
}

export type ConsentIcon = 'radar' | 'refresh' | 'send' | 'sparkles';

export interface Consent {
  id: string;
  title: string;
  summary: string;
  purpose: string;
  icon: ConsentIcon;
  dataCategories: string[];
  retention: string;
  recipients: string;
  active: boolean;
  nonEssential: boolean;
  updatedAt: string;
  consequence: string;
}

export type AlertStatus = 'open' | 'reviewing' | 'escalated' | 'closed';
export type RiskBand = 'low' | 'medium' | 'high';

export interface AlertFactor {
  label: string;
  weight: number;
  detail: string;
}

export interface AlertTxn {
  offset: string;
  direction: 'credit' | 'debit';
  amount: number;
  bankId: BankId;
  channel: string;
}

export interface Alert {
  id: string;
  bankId: BankId;
  customerToken: string;
  typology: string;
  riskScore: number;
  amount: number;
  txnCount: number;
  windowMinutes: number;
  counterpartyBankIds: BankId[];
  detectedAt: string;
  status: AlertStatus;
  reason: string;
  factors: AlertFactor[];
  trail: AlertTxn[];
}

export interface Thresholds {
  review: number;
  escalate: number;
  updatedAt: string;
}

export type RegistryStatus = 'held' | 'blocked';

export interface RegistryEntry {
  id: string;
  vpaHash: string;
  token: string;
  reason: string;
  reports: number;
  status: RegistryStatus;
  firstSeenAt: string;
  lastActivityAt: string;
  reportedBy: string;
  updatedAt: string;
}

export type RemittanceDecision = 'clear' | 'review' | 'block';
export type Velocity = '1-2' | '3-5' | '6+';

export interface RemittanceInput {
  remitterToken: string;
  vpaRaw: string;
  amount: number;
  corridor: string;
  purpose: string;
  newBeneficiary: boolean;
  velocity: Velocity;
}

export interface RemittanceFactor {
  label: string;
  weight: number;
  detail: string;
}

export interface RegistryMatch {
  status: RegistryStatus;
  token: string;
  reason: string;
}

export interface RemittanceEvaluation {
  score: number;
  decision: RemittanceDecision;
  factors: RemittanceFactor[];
  registryMatch?: RegistryMatch;
}

export interface RemittanceScreen {
  id: string;
  createdAt: string;
  remitterToken: string;
  beneficiaryHash: string;
  beneficiaryToken: string;
  amount: number;
  corridor: string;
  purpose: string;
  newBeneficiary: boolean;
  velocity: Velocity;
  score: number;
  decision: RemittanceDecision;
  flags: string[];
  registryStatus?: RegistryStatus;
}

export type RfiPriority = 'high' | 'medium' | 'low';
export type RfiStatus = 'issued' | 'in_progress' | 'submitted';
export type RfiDerivedStatus = 'issued' | 'in_progress' | 'overdue' | 'submitted';

export interface Rfi {
  id: string;
  bankId: BankId;
  subject: string;
  section: string;
  caseToken: string;
  alertId?: string;
  summary: string;
  issuedAt: string;
  dueAt: string;
  priority: RfiPriority;
  status: RfiStatus;
  submittedAt?: string;
  packagePreparedAt?: string;
  issuedBy: string;
}

export interface IssueRfiInput {
  bankId: BankId;
  subject: string;
  caseToken: string;
  alertId?: string;
  summary: string;
  priority: RfiPriority;
  dueAt: string;
}

export type ActorType = 'bank' | 'customer' | 'fiu';
export type AccessCategory = 'access' | 'consent' | 'rekyc';

export interface AccessEvent {
  id: string;
  at: string;
  actor: string;
  actorType: ActorType;
  action: string;
  detail: string;
  dataScope: string;
  purpose: string;
  category: AccessCategory;
  visibleToCustomer: boolean;
}

export interface AppState {
  version: number;
  customer: CustomerProfile;
  linkedBanks: LinkedBank[];
  consents: Consent[];
  alerts: Alert[];
  thresholds: Thresholds;
  registry: RegistryEntry[];
  remittances: RemittanceScreen[];
  rfis: Rfi[];
  accessLedger: AccessEvent[];
}

export interface PortalPersona {
  portal: 'customer' | 'bank' | 'admin';
  name: string;
  role: string;
  organisation: string;
  initials: string;
}
