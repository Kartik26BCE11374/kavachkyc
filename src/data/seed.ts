import type {
  AccessEvent,
  Alert,
  AppState,
  Consent,
  CustomerProfile,
  LinkedBank,
  RegistryEntry,
  RemittanceScreen,
  Rfi,
  Thresholds,
} from '../types';
import {
  daysFromNow,
  hoursAgo,
  minutesAgo,
  nextSequentialId,
} from '../lib/utils';
import { evaluateRemittance } from '../lib/risk';

export const STATE_VERSION = 1;
export const STORAGE_KEY = 'kavachkyc.demo.state.v1';

const YEAR = new Date().getFullYear();

export const DEFAULT_THRESHOLDS: Thresholds = {
  review: 60,
  escalate: 80,
  updatedAt: daysFromNow(-18, 11, 0),
};

export const SAMPLE_VPAS = {
  blocked: 'agent.kiran@okaxis',
  blockedTwo: 'drop.accounts@ybl',
  held: 'refund.helpdesk@paytm',
  clean: 'vayu.travel@okaxis',
  cleanTwo: 'kavita.nair@okaxis',
};

const HASHES = {
  agentKiran: '45306a89aca325b2546f5a10eb7a1131071aad542a940049870f2b55ad7e29e5',
  dropAccounts: '988e35713d186b84caf3093097ede73fd4dfc4e9691b449823259686554dbbe5',
  refundHelpdesk: 'c17f1285b674eaa32db86aed31f1336911c08990a1d7169de85e454d2f2e8f8d',
  instantLoan: '0ca258e70aec4902e69f43faaa6622bf8c767c947011c5a4be9bc66633ae0116',
  cryptoDesk: '17ef4b3856792819b15c9a25192e25eaf5a106bd0dc09a2709a384a7b73af93a',
  bulkPayouts: '88fc2672e0a745b5785c924ce0eb106207c86a18603d96f8bd9a700b6624609c',
  refundTravel: '10ed058d6da9fb3166d6b157894d34373732dd6057110e0ff10b9e4820b0b6b3',
  goldScheme: 'c1c2b8370aed0f0ab4409a09e3c3f8a96b6df566d18631fcef82c7d3a7453bbf',
  vayuTravel: '8b6ffd7198c5d0b6f411835152705759e9e5de4125595367ae72942086f0e607',
  kavitaNair: '8818f33e722120e2c45217de8f3b0a235713ef6058fdc3415102e0de92afaf7a',
};

function tokenFromHash(hash: string): string {
  return `VPA-${hash.slice(0, 4).toUpperCase()}-${hash.slice(4, 8).toUpperCase()}`;
}

function buildCustomer(): CustomerProfile {
  return {
    name: 'Aarav Mehta',
    firstName: 'Aarav',
    initials: 'AM',
    token: 'CUST-8F3A-2C91',
    maskedPan: '•••••4217F',
    maskedAadhaar: 'XXXX XXXX 8842',
    maskedMobile: '+91 ••••• 48210',
    maskedEmail: 'a•••••@mehtafamily.in',
    vcipOn: daysFromNow(-16, 12, 20),
  };
}

function buildLinkedBanks(): LinkedBank[] {
  return [
    {
      bankId: 'aranya',
      status: 'verified',
      maskedRef: 'ARN-••••-4412',
      lastVerifiedAt: daysFromNow(-16, 12, 24),
      validUntil: daysFromNow(349, 12, 24),
    },
    {
      bankId: 'meridian',
      status: 'verified',
      maskedRef: 'MRD-••••-9087',
      lastVerifiedAt: daysFromNow(-38, 15, 10),
      validUntil: daysFromNow(327, 15, 10),
    },
    {
      bankId: 'sagar',
      status: 'rekyc_due',
      maskedRef: 'SGR-••••-2261',
      lastVerifiedAt: daysFromNow(-352, 11, 45),
      validUntil: daysFromNow(13, 17, 0),
      rekycDueAt: daysFromNow(8, 17, 0),
    },
  ];
}

function buildConsents(): Consent[] {
  return [
    {
      id: 'cross_bank_risk',
      title: 'Cross-bank AML risk signals',
      summary:
        'Allow tokenised transaction signals to be matched across participating banks to spot splitting and layering.',
      purpose: 'Fraud & AML monitoring under PMLA',
      icon: 'radar',
      dataCategories: ['Tokenised amounts', 'Transaction timestamps', 'Counterparty bank tokens', 'Risk band'],
      retention: 'Retained for 7 years as required for AML records',
      recipients: 'KavachKYC blind matching layer · your linked banks',
      active: true,
      nonEssential: false,
      updatedAt: daysFromNow(-21, 9, 30),
      consequence:
        'Cross-bank signals stop updating. Each bank can only see activity inside its own walls, so split transfers become harder to spot.',
    },
    {
      id: 'rekyc_sharing',
      title: 'Re-KYC attestation sharing',
      summary:
        'Share a signed “KYC verified” attestation token with the banks you choose — never your documents.',
      purpose: 'Periodic KYC updation (RBI Master Direction)',
      icon: 'refresh',
      dataCategories: ['KYC status attestation', 'Verification date', 'Tokenised customer reference'],
      retention: 'Valid until your next periodic updation is due',
      recipients: 'Aranya Bank · Meridian Bank · Sagar Commercial Bank',
      active: true,
      nonEssential: false,
      updatedAt: daysFromNow(-9, 18, 12),
      consequence:
        'You will need to submit Re-KYC documents separately to each bank, and completing it once will not refresh other banks.',
    },
    {
      id: 'remittance_screen',
      title: 'Remittance metadata screening',
      summary:
        'Screen beneficiary hashes, amount bands and purpose codes at the moment of an outward remittance.',
      purpose: 'Fraud prevention & remittance monitoring',
      icon: 'send',
      dataCategories: ['Beneficiary VPA hash', 'Amount band', 'Purpose code', 'Corridor'],
      retention: 'Decision logs retained for 5 years',
      recipients: 'Aranya Bank remittance desk · Negative UPI Registry',
      active: true,
      nonEssential: false,
      updatedAt: daysFromNow(-30, 14, 0),
      consequence: 'Outward remittances will not receive real-time beneficiary risk checks.',
    },
    {
      id: 'product_offers',
      title: 'Credit & product offers',
      summary:
        'Optional sharing of tokenised eligibility signals so participating banks can personalise credit offers.',
      purpose: 'Consent-led product marketing',
      icon: 'sparkles',
      dataCategories: ['Eligibility band', 'Product interest'],
      retention: '12 months or until you withdraw',
      recipients: 'Participating banks offering credit products',
      active: false,
      nonEssential: true,
      updatedAt: daysFromNow(-4, 16, 45),
      consequence:
        'No impact on your KYC or banking services. You simply will not receive personalised credit offers.',
    },
  ];
}

function buildAlerts(): Alert[] {
  return [
    {
      id: `AL-${YEAR}-0912`,
      bankId: 'aranya',
      customerToken: 'CUST-8F3A-2C91',
      typology: 'Structuring (Smurfing)',
      riskScore: 86,
      amount: 486_000,
      txnCount: 11,
      windowMinutes: 70,
      counterpartyBankIds: ['meridian', 'sagar'],
      detectedAt: minutesAgo(14),
      status: 'open',
      reason:
        'Eleven credits just below the ₹50,000 reporting threshold landed from 9 distinct counterparty tokens across Meridian Bank and Sagar Commercial Bank — all within 70 minutes, after 41 days of account dormancy. No single bank could see the full pattern; the blind layer matched tokenised amounts and timestamps only.',
      factors: [
        { label: 'Structuring below threshold', weight: 32, detail: '9 of 11 credits sit between ₹42,000 and ₹49,500.' },
        { label: 'Cross-bank velocity', weight: 26, detail: '11 credits from 2 banks inside 70 minutes.' },
        { label: 'Counterparty risk', weight: 18, detail: '2 source tokens were previously linked to mule flags.' },
        { label: 'Dormant-then-active', weight: 10, detail: 'Account token inactive for 41 days before this burst.' },
      ],
      trail: [
        { offset: 'T−64m', direction: 'credit', amount: 48_500, bankId: 'meridian', channel: 'UPI' },
        { offset: 'T−51m', direction: 'credit', amount: 49_000, bankId: 'sagar', channel: 'UPI' },
        { offset: 'T−37m', direction: 'credit', amount: 47_500, bankId: 'meridian', channel: 'IMPS' },
        { offset: 'T−22m', direction: 'credit', amount: 49_500, bankId: 'sagar', channel: 'UPI' },
        { offset: 'T−06m', direction: 'credit', amount: 48_000, bankId: 'meridian', channel: 'UPI' },
      ],
    },
    {
      id: `AL-${YEAR}-0911`,
      bankId: 'aranya',
      customerToken: 'CUST-2B7D-4A18',
      typology: 'Rapid Layering',
      riskScore: 91,
      amount: 1_875_000,
      txnCount: 9,
      windowMinutes: 24,
      counterpartyBankIds: ['meridian', 'northstar'],
      detectedAt: minutesAgo(38),
      status: 'open',
      reason:
        '₹18.75 lakh moved through 9 hops across two bank tokens in 24 minutes, with 94% of each inflow leaving within six minutes. One counterparty token appears in two prior suspicious transaction reports.',
      factors: [
        { label: 'Pass-through velocity', weight: 36, detail: '9 hops across 2 bank tokens in 24 minutes.' },
        { label: 'In-out amount symmetry', weight: 24, detail: '94% of inflow exited within 6 minutes.' },
        { label: 'Mule-linked counterparty', weight: 21, detail: 'One counterparty token appears in 2 prior STRs.' },
        { label: 'New device token', weight: 10, detail: 'First-time device fingerprint on 3 transfers.' },
      ],
      trail: [
        { offset: 'T−24m', direction: 'credit', amount: 490_000, bankId: 'meridian', channel: 'IMPS' },
        { offset: 'T−19m', direction: 'debit', amount: 485_000, bankId: 'northstar', channel: 'UPI' },
        { offset: 'T−12m', direction: 'credit', amount: 495_000, bankId: 'meridian', channel: 'RTGS' },
        { offset: 'T−07m', direction: 'debit', amount: 492_000, bankId: 'northstar', channel: 'UPI' },
        { offset: 'T−01m', direction: 'debit', amount: 398_000, bankId: 'meridian', channel: 'IMPS' },
      ],
    },
    {
      id: `AL-${YEAR}-0910`,
      bankId: 'aranya',
      customerToken: 'CUST-9C4E-7F02',
      typology: 'Mule Account Activity',
      riskScore: 79,
      amount: 320_000,
      txnCount: 6,
      windowMinutes: 180,
      counterpartyBankIds: ['sagar'],
      detectedAt: hoursAgo(2),
      status: 'reviewing',
      reason:
        'Inflows trace to two beneficiary tokens already on the Negative UPI Registry, and 83% is withdrawn within 11 minutes. The account token is only 22 days old and fans out to five distinct beneficiary tokens in one session.',
      factors: [
        { label: 'Flagged beneficiary token', weight: 34, detail: 'Inflows traced to 2 tokens on the Negative UPI Registry.' },
        { label: 'Immediate cash-out', weight: 26, detail: '83% withdrawn within 11 minutes of receipt.' },
        { label: 'Low account vintage', weight: 12, detail: 'Account token active for only 22 days.' },
        { label: 'High fan-out', weight: 7, detail: '5 distinct beneficiary tokens in one session.' },
      ],
      trail: [
        { offset: 'T−70m', direction: 'credit', amount: 65_000, bankId: 'sagar', channel: 'UPI' },
        { offset: 'T−61m', direction: 'debit', amount: 60_000, bankId: 'sagar', channel: 'UPI' },
        { offset: 'T−44m', direction: 'credit', amount: 55_000, bankId: 'sagar', channel: 'UPI' },
        { offset: 'T−36m', direction: 'debit', amount: 50_000, bankId: 'sagar', channel: 'ATM' },
        { offset: 'T−12m', direction: 'debit', amount: 48_000, bankId: 'sagar', channel: 'UPI' },
      ],
    },
    {
      id: `AL-${YEAR}-0909`,
      bankId: 'aranya',
      customerToken: 'CUST-5A10-9D33',
      typology: 'Structuring (Smurfing)',
      riskScore: 72,
      amount: 291_000,
      txnCount: 8,
      windowMinutes: 95,
      counterpartyBankIds: ['northstar'],
      detectedAt: hoursAgo(5),
      status: 'open',
      reason:
        'Eight credits, six of them under ₹25,000 from a single bank token, arrived in repeated dust tranches inside 95 minutes. The pattern stayed under each bank’s local monitoring threshold.',
      factors: [
        { label: 'Below-threshold credits', weight: 28, detail: '8 credits between ₹20,000 and ₹49,000.' },
        { label: 'Repeat dust credits', weight: 22, detail: '6 credits under ₹25,000 from the same bank token.' },
        { label: 'Cross-bank velocity', weight: 14, detail: 'Credits clustered inside 95 minutes.' },
        { label: 'Round amounts', weight: 8, detail: '5 credits end in ,000 or ,500.' },
      ],
      trail: [
        { offset: 'T−90m', direction: 'credit', amount: 24_000, bankId: 'northstar', channel: 'UPI' },
        { offset: 'T−74m', direction: 'credit', amount: 24_500, bankId: 'northstar', channel: 'UPI' },
        { offset: 'T−52m', direction: 'credit', amount: 49_000, bankId: 'northstar', channel: 'IMPS' },
        { offset: 'T−31m', direction: 'credit', amount: 23_500, bankId: 'northstar', channel: 'UPI' },
        { offset: 'T−08m', direction: 'credit', amount: 48_000, bankId: 'northstar', channel: 'UPI' },
      ],
    },
    {
      id: `AL-${YEAR}-0908`,
      bankId: 'aranya',
      customerToken: 'CUST-C3F8-1B77',
      typology: 'Remittance Corridor Anomaly',
      riskScore: 84,
      amount: 960_000,
      txnCount: 3,
      windowMinutes: 1440,
      counterpartyBankIds: ['meridian'],
      detectedAt: hoursAgo(9),
      status: 'escalated',
      reason:
        'Three outward remittances above ₹3 lakh were tagged as education, but the beneficiary token resolves to a trading entity. The same beneficiary hash was used four times in nine days.',
      factors: [
        { label: 'Purpose-code mismatch', weight: 30, detail: 'Education code routed to a trading beneficiary token.' },
        { label: 'High-value outward flow', weight: 24, detail: '3 transfers above ₹3 lakh in 24 hours.' },
        { label: 'Repeat beneficiary token', weight: 18, detail: 'Beneficiary hash used 4 times in 9 days.' },
        { label: 'Corridor × purpose rule weight', weight: 12, detail: 'Elevated demo weight for this metadata combination.' },
      ],
      trail: [
        { offset: 'T−22h', direction: 'debit', amount: 310_000, bankId: 'meridian', channel: 'Remittance' },
        { offset: 'T−15h', direction: 'debit', amount: 325_000, bankId: 'meridian', channel: 'Remittance' },
        { offset: 'T−09h', direction: 'debit', amount: 325_000, bankId: 'meridian', channel: 'Remittance' },
      ],
    },
    {
      id: `AL-${YEAR}-0907`,
      bankId: 'aranya',
      customerToken: 'CUST-E8A2-6C41',
      typology: 'Round-Tripping',
      riskScore: 68,
      amount: 740_000,
      txnCount: 5,
      windowMinutes: 420,
      counterpartyBankIds: ['sagar', 'meridian'],
      detectedAt: hoursAgo(27),
      status: 'open',
      reason:
        '₹7.4 lakh returned to its originating token through two intermediary bank tokens in the same day. Three matched in-out pairs settled within 18 minutes of each other.',
      factors: [
        { label: 'Circular fund flow', weight: 27, detail: 'Funds returned to originating token via 2 banks.' },
        { label: 'Same-day in-out pairs', weight: 21, detail: '3 matched pairs within 18 minutes.' },
        { label: 'Shared device token', weight: 12, detail: 'Same device fingerprint observed across 2 banks.' },
        { label: 'Structured amounts', weight: 8, detail: 'Amounts split to stay under PAN reporting.' },
      ],
      trail: [
        { offset: 'T−06h', direction: 'debit', amount: 148_000, bankId: 'sagar', channel: 'IMPS' },
        { offset: 'T−05h', direction: 'credit', amount: 146_500, bankId: 'meridian', channel: 'IMPS' },
        { offset: 'T−03h', direction: 'debit', amount: 147_000, bankId: 'meridian', channel: 'UPI' },
        { offset: 'T−02h', direction: 'credit', amount: 149_000, bankId: 'sagar', channel: 'UPI' },
        { offset: 'T−01h', direction: 'credit', amount: 149_500, bankId: 'sagar', channel: 'IMPS' },
      ],
    },
    {
      id: `AL-${YEAR}-0906`,
      bankId: 'aranya',
      customerToken: 'CUST-1F9B-3E20',
      typology: 'Velocity Spike',
      riskScore: 61,
      amount: 158_000,
      txnCount: 14,
      windowMinutes: 45,
      counterpartyBankIds: ['northstar'],
      detectedAt: hoursAgo(31),
      status: 'closed',
      reason:
        'Fourteen small debits fanned out to nine beneficiary tokens in 45 minutes, mostly between 01:10 and 02:05. Reviewed by the Principal Officer and matched to a verified salary-disbursal batch — closed as a false positive.',
      factors: [
        { label: 'Transaction velocity', weight: 22, detail: '14 debits in 45 minutes.' },
        { label: 'Small-ticket fan-out', weight: 19, detail: '9 unique beneficiary tokens.' },
        { label: 'Night-time activity', weight: 12, detail: '82% of transfers between 01:10 and 02:05.' },
        { label: 'New device token', weight: 8, detail: 'Unrecognised device on 4 transfers.' },
      ],
      trail: [
        { offset: 'T−44m', direction: 'debit', amount: 12_000, bankId: 'northstar', channel: 'UPI' },
        { offset: 'T−31m', direction: 'debit', amount: 11_500, bankId: 'northstar', channel: 'UPI' },
        { offset: 'T−19m', direction: 'debit', amount: 12_500, bankId: 'northstar', channel: 'IMPS' },
        { offset: 'T−04m', direction: 'debit', amount: 10_500, bankId: 'northstar', channel: 'UPI' },
      ],
    },
    {
      id: `AL-${YEAR}-0905`,
      bankId: 'aranya',
      customerToken: 'CUST-7D22-A8C6',
      typology: 'Dormant Account Revival',
      riskScore: 74,
      amount: 415_000,
      txnCount: 4,
      windowMinutes: 60,
      counterpartyBankIds: ['sagar'],
      detectedAt: hoursAgo(50),
      status: 'reviewing',
      reason:
        'After 194 days without activity, the account token received four credits above ₹95,000 within 40 minutes and swept the balance out in nine minutes. All four credits landed between 00:40 and 01:20.',
      factors: [
        { label: 'Dormant-then-active', weight: 28, detail: 'No activity for 194 days before 4 high-value credits.' },
        { label: 'High-value credits', weight: 20, detail: 'Each credit above ₹95,000.' },
        { label: 'Immediate outward sweep', weight: 16, detail: 'Funds swept out within 9 minutes.' },
        { label: 'Night-time activity', weight: 10, detail: 'All 4 credits between 00:40 and 01:20.' },
      ],
      trail: [
        { offset: 'T−58m', direction: 'credit', amount: 98_000, bankId: 'sagar', channel: 'IMPS' },
        { offset: 'T−46m', direction: 'credit', amount: 104_000, bankId: 'sagar', channel: 'IMPS' },
        { offset: 'T−34m', direction: 'credit', amount: 107_000, bankId: 'sagar', channel: 'RTGS' },
        { offset: 'T−11m', direction: 'debit', amount: 305_000, bankId: 'sagar', channel: 'IMPS' },
      ],
    },
    {
      id: `AL-${YEAR}-0904`,
      bankId: 'aranya',
      customerToken: 'CUST-4E6C-D2A9',
      typology: 'Structuring (Smurfing)',
      riskScore: 65,
      amount: 184_000,
      txnCount: 5,
      windowMinutes: 120,
      counterpartyBankIds: ['meridian'],
      detectedAt: hoursAgo(54),
      status: 'open',
      reason:
        'Five credits between ₹32,000 and ₹39,000 arrived inside two hours from three reused source tokens. Four amounts ended in round thousands.',
      factors: [
        { label: 'Below-threshold credits', weight: 25, detail: '5 credits between ₹32,000 and ₹39,000.' },
        { label: 'Repeated counterparty tokens', weight: 18, detail: '3 source tokens reused across the burst.' },
        { label: 'Cross-bank velocity', weight: 14, detail: 'Credits clustered inside 2 hours.' },
        { label: 'Round amounts', weight: 8, detail: '4 of 5 amounts end in 000.' },
      ],
      trail: [
        { offset: 'T−116m', direction: 'credit', amount: 35_000, bankId: 'meridian', channel: 'UPI' },
        { offset: 'T−88m', direction: 'credit', amount: 37_000, bankId: 'meridian', channel: 'UPI' },
        { offset: 'T−60m', direction: 'credit', amount: 38_000, bankId: 'meridian', channel: 'IMPS' },
        { offset: 'T−37m', direction: 'credit', amount: 36_000, bankId: 'meridian', channel: 'UPI' },
        { offset: 'T−09m', direction: 'credit', amount: 38_000, bankId: 'meridian', channel: 'UPI' },
      ],
    },
    {
      id: `AL-${YEAR}-0903`,
      bankId: 'aranya',
      customerToken: 'CUST-6B31-5F80',
      typology: 'Unusual Cash Pattern',
      riskScore: 54,
      amount: 92_000,
      txnCount: 3,
      windowMinutes: 240,
      counterpartyBankIds: ['sagar'],
      detectedAt: hoursAgo(75),
      status: 'open',
      reason:
        'Three cash deposits just under ₹35,000 were made at three different branches in a single day from a salary-only account token. Currently below the review threshold — monitoring.',
      factors: [
        { label: 'Cash-intensive credits', weight: 20, detail: '3 cash deposits just under ₹35,000.' },
        { label: 'Branch spread', weight: 16, detail: 'Deposits at 3 different branches in one day.' },
        { label: 'Low account activity', weight: 10, detail: 'Salary-only account token until this week.' },
        { label: 'Round amounts', weight: 8, detail: '₹32,000 / ₹30,000 / ₹30,000.' },
      ],
      trail: [
        { offset: 'T−230m', direction: 'credit', amount: 32_000, bankId: 'sagar', channel: 'Cash' },
        { offset: 'T−120m', direction: 'credit', amount: 30_000, bankId: 'sagar', channel: 'Cash' },
        { offset: 'T−08m', direction: 'credit', amount: 30_000, bankId: 'sagar', channel: 'Cash' },
      ],
    },
    {
      id: `AL-${YEAR}-0902`,
      bankId: 'aranya',
      customerToken: 'CUST-A3D9-2E15',
      typology: 'Velocity Spike',
      riskScore: 48,
      amount: 64_000,
      txnCount: 5,
      windowMinutes: 30,
      counterpartyBankIds: ['meridian'],
      detectedAt: hoursAgo(98),
      status: 'closed',
      reason:
        'Five small transfers went out within 30 minutes to four beneficiary tokens from a new device token. Closed after the customer verified the transfers through step-up authentication.',
      factors: [
        { label: 'Transaction velocity', weight: 18, detail: '5 transfers in 30 minutes.' },
        { label: 'Small-ticket fan-out', weight: 14, detail: '4 unique beneficiary tokens.' },
        { label: 'Night-time activity', weight: 10, detail: 'Transfers between 02:00 and 02:30.' },
        { label: 'New device token', weight: 6, detail: 'Device token first seen today.' },
      ],
      trail: [
        { offset: 'T−29m', direction: 'debit', amount: 12_500, bankId: 'meridian', channel: 'UPI' },
        { offset: 'T−21m', direction: 'debit', amount: 13_000, bankId: 'meridian', channel: 'UPI' },
        { offset: 'T−13m', direction: 'debit', amount: 12_000, bankId: 'meridian', channel: 'UPI' },
        { offset: 'T−02m', direction: 'debit', amount: 14_000, bankId: 'meridian', channel: 'UPI' },
      ],
    },
  ];
}

export function getSimulatedAlerts(): Alert[] {
  return [
    {
      id: `AL-${YEAR}-0913`,
      bankId: 'aranya',
      customerToken: 'CUST-D4F1-8A26',
      typology: 'Rapid Layering',
      riskScore: 82,
      amount: 680_000,
      txnCount: 6,
      windowMinutes: 36,
      counterpartyBankIds: ['meridian', 'sagar'],
      detectedAt: new Date().toISOString(),
      status: 'open',
      reason:
        '₹6.8 lakh moved through six hops across two bank tokens in 36 minutes. Each hop retained less than 3% of the previous credit, a classic layering signature.',
      factors: [
        { label: 'Pass-through velocity', weight: 32, detail: '6 hops across 2 bank tokens in 36 minutes.' },
        { label: 'Cross-bank counterparties', weight: 22, detail: 'Inflows from 3 credits across 2 banks.' },
        { label: 'Mule-linked counterparty', weight: 16, detail: 'One source token appears in a prior STR.' },
        { label: 'New device token', weight: 12, detail: 'First-time device fingerprint on 2 transfers.' },
      ],
      trail: [
        { offset: 'T−34m', direction: 'credit', amount: 340_000, bankId: 'meridian', channel: 'IMPS' },
        { offset: 'T−26m', direction: 'debit', amount: 337_000, bankId: 'sagar', channel: 'UPI' },
        { offset: 'T−14m', direction: 'credit', amount: 340_000, bankId: 'sagar', channel: 'RTGS' },
        { offset: 'T−03m', direction: 'debit', amount: 335_000, bankId: 'meridian', channel: 'IMPS' },
      ],
    },
    {
      id: `AL-${YEAR}-0914`,
      bankId: 'aranya',
      customerToken: 'CUST-0A7C-4E93',
      typology: 'Structuring (Smurfing)',
      riskScore: 66,
      amount: 172_000,
      txnCount: 5,
      windowMinutes: 110,
      counterpartyBankIds: ['northstar'],
      detectedAt: new Date().toISOString(),
      status: 'open',
      reason:
        'Five credits between ₹30,000 and ₹38,000 arrived from three reused source tokens inside two hours. The cluster sits below the local reporting threshold.',
      factors: [
        { label: 'Below-threshold credits', weight: 26, detail: '5 credits between ₹30,000 and ₹38,000.' },
        { label: 'Repeated counterparty tokens', weight: 18, detail: '3 source tokens reused across the burst.' },
        { label: 'Cross-bank velocity', weight: 14, detail: 'Credits clustered inside 110 minutes.' },
        { label: 'Round amounts', weight: 8, detail: '4 of 5 amounts end in 000.' },
      ],
      trail: [
        { offset: 'T−104m', direction: 'credit', amount: 34_000, bankId: 'northstar', channel: 'UPI' },
        { offset: 'T−81m', direction: 'credit', amount: 38_000, bankId: 'northstar', channel: 'IMPS' },
        { offset: 'T−55m', direction: 'credit', amount: 35_000, bankId: 'northstar', channel: 'UPI' },
        { offset: 'T−19m', direction: 'credit', amount: 30_000, bankId: 'northstar', channel: 'UPI' },
      ],
    },
    {
      id: `AL-${YEAR}-0915`,
      bankId: 'aranya',
      customerToken: 'CUST-F2B5-7D18',
      typology: 'Unusual Cash Pattern',
      riskScore: 58,
      amount: 88_000,
      txnCount: 3,
      windowMinutes: 200,
      counterpartyBankIds: ['meridian'],
      detectedAt: new Date().toISOString(),
      status: 'open',
      reason:
        'Three cash deposits just below ₹30,000 were made at separate branches in one afternoon. The signal sits below the review threshold and will be monitored.',
      factors: [
        { label: 'Cash-intensive credits', weight: 20, detail: '3 deposits just under ₹30,000.' },
        { label: 'Branch spread', weight: 16, detail: 'Deposits at 3 different branches.' },
        { label: 'Low account activity', weight: 12, detail: 'No cash activity in the previous 12 months.' },
        { label: 'Round amounts', weight: 10, detail: '₹28,000 / ₹30,000 / ₹30,000.' },
      ],
      trail: [
        { offset: 'T−190m', direction: 'credit', amount: 28_000, bankId: 'meridian', channel: 'Cash' },
        { offset: 'T−95m', direction: 'credit', amount: 30_000, bankId: 'meridian', channel: 'Cash' },
        { offset: 'T−05m', direction: 'credit', amount: 30_000, bankId: 'meridian', channel: 'Cash' },
      ],
    },
  ];
}

function buildRegistry(): RegistryEntry[] {
  return [
    {
      id: 'REG-0018',
      vpaHash: HASHES.agentKiran,
      token: tokenFromHash(HASHES.agentKiran),
      reason: 'Mule account — cyber fraud proceeds',
      reports: 7,
      status: 'blocked',
      firstSeenAt: daysFromNow(-40, 9, 0),
      lastActivityAt: hoursAgo(2),
      reportedBy: 'Aranya · Meridian · +5',
      updatedAt: daysFromNow(-3, 12, 0),
    },
    {
      id: 'REG-0017',
      vpaHash: HASHES.dropAccounts,
      token: tokenFromHash(HASHES.dropAccounts),
      reason: 'Money-muling network — 12 linked complaints',
      reports: 12,
      status: 'blocked',
      firstSeenAt: daysFromNow(-65, 10, 0),
      lastActivityAt: daysFromNow(-1, 14, 20),
      reportedBy: 'Meridian · Sagar · +10',
      updatedAt: daysFromNow(-5, 16, 0),
    },
    {
      id: 'REG-0016',
      vpaHash: HASHES.refundHelpdesk,
      token: tokenFromHash(HASHES.refundHelpdesk),
      reason: 'Fake refund desk — impersonation',
      reports: 3,
      status: 'held',
      firstSeenAt: daysFromNow(-9, 11, 0),
      lastActivityAt: hoursAgo(6),
      reportedBy: 'Sagar Commercial Bank',
      updatedAt: daysFromNow(-1, 10, 0),
    },
    {
      id: 'REG-0015',
      vpaHash: HASHES.instantLoan,
      token: tokenFromHash(HASHES.instantLoan),
      reason: 'Predatory lending — coercive collections',
      reports: 4,
      status: 'held',
      firstSeenAt: daysFromNow(-12, 13, 0),
      lastActivityAt: daysFromNow(-2, 12, 15),
      reportedBy: 'Meridian · Northstar · +2',
      updatedAt: daysFromNow(-2, 12, 30),
    },
    {
      id: 'REG-0014',
      vpaHash: HASHES.cryptoDesk,
      token: tokenFromHash(HASHES.cryptoDesk),
      reason: 'Crypto P2P layering — rapid pass-through',
      reports: 9,
      status: 'blocked',
      firstSeenAt: daysFromNow(-28, 15, 0),
      lastActivityAt: hoursAgo(5),
      reportedBy: 'Aranya · Northstar · +7',
      updatedAt: daysFromNow(-4, 9, 0),
    },
    {
      id: 'REG-0013',
      vpaHash: HASHES.bulkPayouts,
      token: tokenFromHash(HASHES.bulkPayouts),
      reason: 'Suspicious bulk payout collections',
      reports: 2,
      status: 'held',
      firstSeenAt: daysFromNow(-4, 10, 30),
      lastActivityAt: hoursAgo(20),
      reportedBy: 'Aranya Bank',
      updatedAt: daysFromNow(-1, 15, 0),
    },
    {
      id: 'REG-0012',
      vpaHash: HASHES.refundTravel,
      token: tokenFromHash(HASHES.refundTravel),
      reason: 'Travel merchant — high chargeback ratio',
      reports: 5,
      status: 'held',
      firstSeenAt: daysFromNow(-18, 12, 0),
      lastActivityAt: daysFromNow(-3, 17, 10),
      reportedBy: 'Sagar · Meridian · +3',
      updatedAt: daysFromNow(-3, 17, 30),
    },
    {
      id: 'REG-0011',
      vpaHash: HASHES.goldScheme,
      token: tokenFromHash(HASHES.goldScheme),
      reason: 'Investment scam — guaranteed-return scheme',
      reports: 9,
      status: 'blocked',
      firstSeenAt: daysFromNow(-33, 11, 0),
      lastActivityAt: daysFromNow(-4, 13, 45),
      reportedBy: 'Aranya · Sagar · +7',
      updatedAt: daysFromNow(-6, 10, 0),
    },
  ];
}

function buildRemittances(): RemittanceScreen[] {
  const params: Array<{
    id: string;
    createdAt: string;
    vpaHash: string;
    amount: number;
    corridor: string;
    purpose: string;
    newBeneficiary: boolean;
    velocity: RemittanceScreen['velocity'];
  }> = [
    {
      id: `RM-${YEAR}-0145`,
      createdAt: minutesAgo(14),
      vpaHash: HASHES.agentKiran,
      amount: 485_000,
      corridor: 'UAE → India',
      purpose: 'P0006',
      newBeneficiary: true,
      velocity: '3-5',
    },
    {
      id: `RM-${YEAR}-0144`,
      createdAt: minutesAgo(38),
      vpaHash: HASHES.vayuTravel,
      amount: 125_000,
      corridor: 'Singapore → India',
      purpose: 'P0009',
      newBeneficiary: false,
      velocity: '1-2',
    },
    {
      id: `RM-${YEAR}-0143`,
      createdAt: hoursAgo(3),
      vpaHash: HASHES.kavitaNair,
      amount: 520_000,
      corridor: 'UAE → India',
      purpose: 'P0006',
      newBeneficiary: true,
      velocity: '6+',
    },
    {
      id: `RM-${YEAR}-0142`,
      createdAt: hoursAgo(6),
      vpaHash: HASHES.refundHelpdesk,
      amount: 492_000,
      corridor: 'Domestic — India',
      purpose: 'P9999',
      newBeneficiary: false,
      velocity: '1-2',
    },
    {
      id: `RM-${YEAR}-0141`,
      createdAt: hoursAgo(9),
      vpaHash: HASHES.dropAccounts,
      amount: 640_000,
      corridor: 'UAE → India',
      purpose: 'P9999',
      newBeneficiary: true,
      velocity: '3-5',
    },
  ];

  const registry = buildRegistry();
  return params.map((item) => {
    const evaluation = evaluateRemittance(
      {
        amount: item.amount,
        purpose: item.purpose,
        newBeneficiary: item.newBeneficiary,
        velocity: item.velocity,
      },
      item.vpaHash,
      registry,
      { ...DEFAULT_THRESHOLDS, updatedAt: item.createdAt },
    );
    return {
      id: item.id,
      createdAt: item.createdAt,
      remitterToken: 'CUST-8F3A-2C91',
      beneficiaryHash: item.vpaHash,
      beneficiaryToken: tokenFromHash(item.vpaHash),
      amount: item.amount,
      corridor: item.corridor,
      purpose: item.purpose,
      newBeneficiary: item.newBeneficiary,
      velocity: item.velocity,
      score: evaluation.score,
      decision: evaluation.decision,
      flags: evaluation.factors.map((factor) => factor.label),
      registryStatus: evaluation.registryMatch?.status,
    };
  });
}

function buildRfis(): Rfi[] {
  const rfis: Rfi[] = [
    {
      id: `RFI-${YEAR}-0143`,
      bankId: 'aranya',
      subject: 'High-value remittance cluster — purpose-code mismatch',
      section: '12A',
      caseToken: 'CUST-C3F8-1B77',
      alertId: `AL-${YEAR}-0908`,
      summary:
        'Remittance metadata, purpose-code justification and linked risk assessment for three outward remittances routed through Meridian Bank.',
      issuedAt: daysFromNow(-1, 9, 40),
      dueAt: daysFromNow(9, 17, 0),
      priority: 'medium',
      status: 'issued',
      issuedBy: 'FIU-IND Oversight Cell',
    },
    {
      id: `RFI-${YEAR}-0142`,
      bankId: 'sagar',
      subject: 'Cash-intensive deposit spike',
      section: '12A',
      caseToken: 'CUST-6C1D-90A3',
      summary:
        'Chronology of cash deposits across branches, staff-verified source of funds notes and branch-level risk assessment.',
      issuedAt: daysFromNow(-3, 11, 20),
      dueAt: daysFromNow(2, 17, 0),
      priority: 'high',
      status: 'issued',
      issuedBy: 'FIU-IND Oversight Cell',
    },
    {
      id: `RFI-${YEAR}-0146`,
      bankId: 'northstar',
      subject: 'KYC refresh gap — three linked tokens',
      section: '12A',
      caseToken: 'CUST-77BF-2D41',
      summary:
        'Attestation status and refresh timelines for three linked customer tokens; no raw KYC identifiers requested.',
      issuedAt: daysFromNow(-2, 15, 5),
      dueAt: daysFromNow(6, 17, 0),
      priority: 'medium',
      status: 'in_progress',
      issuedBy: 'FIU-IND Oversight Cell',
    },
    {
      id: `RFI-${YEAR}-0140`,
      bankId: 'meridian',
      subject: 'Layered transfers through four beneficiary tokens',
      section: '12A',
      caseToken: 'CUST-9A04-51CE',
      summary:
        'Tokenised fund-flow graph, device-token linkage and risk rationale for four beneficiary tokens receiving layered transfers.',
      issuedAt: daysFromNow(-5, 10, 0),
      dueAt: daysFromNow(6, 17, 0),
      priority: 'high',
      status: 'in_progress',
      issuedBy: 'FIU-IND Oversight Cell',
    },
    {
      id: `RFI-${YEAR}-0141`,
      bankId: 'aranya',
      subject: 'Beneficiary linkage across three counterparty banks',
      section: '12A',
      caseToken: 'CUST-8F3A-2C91',
      alertId: `AL-${YEAR}-0912`,
      summary:
        'Provide the tokenised chronology of the structured credits, the counterparty-bank linkage graph, and the Principal Officer’s risk rationale for the linked alert. No raw KYC identifiers are sought.',
      issuedAt: daysFromNow(-6, 10, 15),
      dueAt: daysFromNow(4, 17, 0),
      priority: 'high',
      status: 'in_progress',
      packagePreparedAt: hoursAgo(7),
      issuedBy: 'FIU-IND Oversight Cell',
    },
    {
      id: `RFI-${YEAR}-0139`,
      bankId: 'meridian',
      subject: 'Mule-linked counterparty exposure',
      section: '12A',
      caseToken: 'CUST-3D71-8B20',
      summary:
        'Tokenised exposure summary, screening decisions and account-level controls applied for a mule-linked counterparty.',
      issuedAt: daysFromNow(-18, 12, 0),
      dueAt: daysFromNow(-5, 17, 0),
      priority: 'medium',
      status: 'submitted',
      submittedAt: daysFromNow(-7, 14, 25),
      packagePreparedAt: daysFromNow(-7, 12, 10),
      issuedBy: 'FIU-IND Oversight Cell',
    },
    {
      id: `RFI-${YEAR}-0138`,
      bankId: 'aranya',
      subject: 'Structuring pattern — repeated dust credits',
      section: '12A',
      caseToken: 'CUST-5A10-9D33',
      alertId: `AL-${YEAR}-0909`,
      summary:
        'Chronology of tokenised credits, device-token linkage and beneficial-owner risk assessment for a repeated below-threshold structuring pattern.',
      issuedAt: daysFromNow(-14, 11, 0),
      dueAt: daysFromNow(-2, 17, 0),
      priority: 'high',
      status: 'issued',
      issuedBy: 'FIU-IND Oversight Cell',
    },
    {
      id: `RFI-${YEAR}-0145`,
      bankId: 'northstar',
      subject: 'Small-ticket UPI fan-out clarification',
      section: '12A',
      caseToken: 'CUST-A81E-339F',
      summary:
        'Clarification on small-ticket UPI fan-out, beneficiary-token concentration and step-up authentication evidence.',
      issuedAt: daysFromNow(-20, 9, 30),
      dueAt: daysFromNow(-6, 17, 0),
      priority: 'low',
      status: 'submitted',
      submittedAt: daysFromNow(-10, 16, 5),
      packagePreparedAt: daysFromNow(-10, 15, 0),
      issuedBy: 'FIU-IND Oversight Cell',
    },
    {
      id: `RFI-${YEAR}-0144`,
      bankId: 'sagar',
      subject: 'Round-tripping via linked current accounts',
      section: '12A',
      caseToken: 'CUST-04F8-7D62',
      summary:
        'Fund-flow graph for circular transfers across linked current accounts, with tokenised counterparty references and screening history.',
      issuedAt: daysFromNow(-12, 14, 0),
      dueAt: daysFromNow(-4, 17, 0),
      priority: 'medium',
      status: 'issued',
      issuedBy: 'FIU-IND Oversight Cell',
    },
  ];
  return rfis.sort((a, b) => new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime());
}

function buildLedger(alerts: Alert[]): AccessEvent[] {
  const firstAlert = alerts[0];
  return [
    {
      id: 'EVT-1001',
      at: hoursAgo(2),
      actor: 'Aranya Bank',
      actorType: 'bank',
      action: 'Cross-bank risk signal matched',
      detail: `Combined 7 tokenised signals across Meridian Bank and Sagar Commercial Bank for alert ${firstAlert.id}. Raw transaction history stayed inside each source vault.`,
      dataScope: 'Token · amount band · timestamps',
      purpose: 'AML monitoring',
      category: 'access',
      visibleToCustomer: true,
    },
    {
      id: 'EVT-1002',
      at: hoursAgo(26),
      actor: 'Sagar Commercial Bank',
      actorType: 'bank',
      action: 'KYC validity check',
      detail: 'Checked the KYC_VERIFIED attestation status for periodic updation. No documents were accessed.',
      dataScope: 'KYC status only',
      purpose: 'Periodic KYC review',
      category: 'access',
      visibleToCustomer: true,
    },
    {
      id: 'EVT-1003',
      at: daysFromNow(-3, 15, 40),
      actor: 'FIU-IND Oversight',
      actorType: 'fiu',
      action: 'Aggregate compliance metric read',
      detail: 'Your record was not accessed. Only aggregated KYC refresh rates were counted in the oversight view.',
      dataScope: 'Aggregate only',
      purpose: 'Statutory oversight',
      category: 'access',
      visibleToCustomer: true,
    },
    {
      id: 'EVT-1004',
      at: daysFromNow(-6, 11, 5),
      actor: 'Meridian Bank',
      actorType: 'bank',
      action: 'Re-KYC attestation verified',
      detail: 'Accepted a signed KYC_VERIFIED attestation token originating from Aranya Bank. Zero documents were copied.',
      dataScope: 'Attestation token only',
      purpose: 'Re-KYC',
      category: 'access',
      visibleToCustomer: true,
    },
    {
      id: 'EVT-1005',
      at: daysFromNow(-9, 18, 12),
      actor: 'You',
      actorType: 'customer',
      action: 'Consent renewed — Re-KYC attestation sharing',
      detail: 'Authorised sharing of your KYC verification status with linked banks for 12 months.',
      dataScope: 'Attestation token',
      purpose: 'Consent management',
      category: 'consent',
      visibleToCustomer: true,
    },
    {
      id: 'EVT-1006',
      at: daysFromNow(-21, 9, 30),
      actor: 'You',
      actorType: 'customer',
      action: 'Consent renewed — Cross-bank risk signals',
      detail: 'Authorised tokenised risk-signal matching across participating banks.',
      dataScope: 'Token · amount band · timestamps',
      purpose: 'Consent management',
      category: 'consent',
      visibleToCustomer: true,
    },
  ];
}

export function createInitialState(): AppState {
  const alerts = buildAlerts();
  return {
    version: STATE_VERSION,
    customer: buildCustomer(),
    linkedBanks: buildLinkedBanks(),
    consents: buildConsents(),
    alerts,
    thresholds: { ...DEFAULT_THRESHOLDS },
    registry: buildRegistry(),
    remittances: buildRemittances(),
    rfis: buildRfis(),
    accessLedger: buildLedger(alerts),
  };
}

export function loadInitialState(): AppState {
  if (typeof window === 'undefined') return createInitialState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as AppState;
    if (!parsed || parsed.version !== STATE_VERSION) return createInitialState();
    if (!parsed.customer || !Array.isArray(parsed.alerts) || !parsed.thresholds) return createInitialState();
    return parsed;
  } catch {
    return createInitialState();
  }
}

export function nextRfiId(rfis: Rfi[]): string {
  return nextSequentialId(`RFI-${YEAR}-`, rfis.map((rfi) => rfi.id), 4);
}

export function nextRegistryId(entries: RegistryEntry[]): string {
  return nextSequentialId('REG-', entries.map((entry) => entry.id), 4);
}

export function nextRemittanceId(screens: RemittanceScreen[]): string {
  return nextSequentialId(`RM-${YEAR}-`, screens.map((screen) => screen.id), 4);
}
