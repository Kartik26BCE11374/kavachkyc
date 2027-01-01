import type { Bank, BankId } from '../types';

export const BANKS: Bank[] = [
  {
    id: 'aranya',
    name: 'Aranya Bank',
    shortName: 'Aranya',
    mark: 'A',
    code: 'ARN',
    type: 'Private Sector Bank',
    hq: 'Pune, Maharashtra',
    color: '#0E7565',
    tint: '#E3F2EE',
    baseCompliance: 92,
    trend: [84, 86, 88, 87, 90, 92],
    kycRefreshRate: 94,
    avgTurnaroundDays: 3.4,
    flaggedVpaCount: 486,
    onboarded: 'Mar 2024',
    auditNote: 'Blind matching live · HMAC-SHA256 tokens',
  },
  {
    id: 'meridian',
    name: 'Meridian Bank',
    shortName: 'Meridian',
    mark: 'M',
    code: 'MRD',
    type: 'Universal Bank',
    hq: 'Mumbai, Maharashtra',
    color: '#234E8E',
    tint: '#E8EEF9',
    baseCompliance: 88,
    trend: [80, 82, 83, 85, 86, 88],
    kycRefreshRate: 91,
    avgTurnaroundDays: 4.1,
    flaggedVpaCount: 392,
    onboarded: 'Jan 2024',
    auditNote: 'Blind matching live · HMAC-SHA256 tokens',
  },
  {
    id: 'sagar',
    name: 'Sagar Commercial Bank',
    shortName: 'Sagar',
    mark: 'S',
    code: 'SGR',
    type: 'Commercial Bank',
    hq: 'Kochi, Kerala',
    color: '#B0651F',
    tint: '#FBF0E4',
    baseCompliance: 82,
    trend: [76, 78, 77, 80, 81, 82],
    kycRefreshRate: 83,
    avgTurnaroundDays: 6.2,
    flaggedVpaCount: 218,
    onboarded: 'Aug 2024',
    auditNote: 'Blind matching live · attestation node in remediation',
  },
  {
    id: 'northstar',
    name: 'Northstar Small Finance Bank',
    shortName: 'Northstar',
    mark: 'N',
    code: 'NSF',
    type: 'Small Finance Bank',
    hq: 'Jaipur, Rajasthan',
    color: '#5B4B9A',
    tint: '#EFECF8',
    baseCompliance: 86,
    trend: [82, 83, 85, 84, 86, 86],
    kycRefreshRate: 89,
    avgTurnaroundDays: 4.6,
    flaggedVpaCount: 112,
    onboarded: 'Feb 2025',
    auditNote: 'Blind matching live · HMAC-SHA256 tokens',
  },
];

export const BANK_MAP: Record<BankId, Bank> = BANKS.reduce(
  (acc, bank) => {
    acc[bank.id] = bank;
    return acc;
  },
  {} as Record<BankId, Bank>,
);

export const PRIMARY_BANK_ID: BankId = 'aranya';

export function getBank(id: BankId): Bank {
  return BANK_MAP[id];
}

export const BANK_CASE_TOKENS: Record<BankId, string[]> = {
  aranya: [],
  meridian: ['CUST-3D71-8B20', 'CUST-9A04-51CE', 'CUST-B2F6-7E10', 'CUST-58C9-1A44'],
  sagar: ['CUST-6C1D-90A3', 'CUST-04F8-7D62', 'CUST-F1A7-6C39'],
  northstar: ['CUST-A81E-339F', 'CUST-77BF-2D41', 'CUST-D0E4-8B12'],
};
