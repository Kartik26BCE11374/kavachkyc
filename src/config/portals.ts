import {
  Ban,
  Building2,
  ClipboardList,
  FileText,
  History,
  Landmark,
  LayoutDashboard,
  Scale,
  Send,
  ShieldCheck,
  Siren,
  SlidersHorizontal,
  type LucideIcon,
} from 'lucide-react';
import type { PortalPersona } from '../types';

export type PortalKey = 'customer' | 'bank' | 'admin';

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  badgeKey?: 'alerts' | 'rfis';
  end?: boolean;
}

export interface PortalConfig {
  key: PortalKey;
  label: string;
  shortLabel: string;
  tagline: string;
  description: string;
  route: string;
  icon: LucideIcon;
  persona: PortalPersona;
  nav: NavItem[];
}

export const PORTALS: Record<PortalKey, PortalConfig> = {
  customer: {
    key: 'customer',
    label: 'Customer Portal',
    shortLabel: 'Customer',
    tagline: 'Your KYC, your consent',
    description: 'See every linked bank, refresh KYC once, and control exactly what is shared.',
    route: '/customer',
    icon: ShieldCheck,
    persona: {
      portal: 'customer',
      name: 'Aarav Mehta',
      role: 'Verified customer · 3 linked banks',
      organisation: 'Personal KYC vault',
      initials: 'AM',
    },
    nav: [
      { label: 'Overview', to: '/customer', icon: LayoutDashboard, end: true },
      { label: 'My KYC', to: '/customer/kyc', icon: ShieldCheck },
      { label: 'Consent centre', to: '/customer/consent', icon: SlidersHorizontal },
      { label: 'Access ledger', to: '/customer/ledger', icon: History },
    ],
  },
  bank: {
    key: 'bank',
    label: 'Principal Officer Desk',
    shortLabel: 'Bank officer',
    tagline: 'Aranya Bank · Principal Officer',
    description: 'Work tokenised AML alerts, screen remittances, and answer FIU-IND RFIs.',
    route: '/bank',
    icon: Landmark,
    persona: {
      portal: 'bank',
      name: 'Meera Iyer',
      role: 'Principal Officer',
      organisation: 'Aranya Bank',
      initials: 'MI',
    },
    nav: [
      { label: 'Overview', to: '/bank', icon: LayoutDashboard, end: true },
      { label: 'AML alerts', to: '/bank/alerts', icon: Siren, badgeKey: 'alerts' },
      { label: 'Remittance screen', to: '/bank/remittance', icon: Send },
      { label: 'Negative UPI Registry', to: '/bank/registry', icon: Ban },
      { label: 'FIU-IND RFIs', to: '/bank/rfis', icon: FileText, badgeKey: 'rfis' },
    ],
  },
  admin: {
    key: 'admin',
    label: 'FIU-IND Oversight',
    shortLabel: 'FIU-IND oversight',
    tagline: 'Aggregate supervision · zero PII',
    description: 'Track compliance scores, flagged VPA counts, and RFI timeliness across banks.',
    route: '/admin',
    icon: Scale,
    persona: {
      portal: 'admin',
      name: 'Ananya Rao',
      role: 'Oversight Officer — Compliance Analytics',
      organisation: 'FIU-IND Oversight Cell (demo)',
      initials: 'AR',
    },
    nav: [
      { label: 'Macro overview', to: '/admin', icon: LayoutDashboard, end: true },
      { label: 'Participating banks', to: '/admin/banks', icon: Building2 },
      { label: 'RFI register', to: '/admin/rfis', icon: ClipboardList, badgeKey: 'rfis' },
    ],
  },
};

export const PORTAL_LIST: PortalConfig[] = [PORTALS.customer, PORTALS.bank, PORTALS.admin];

export function portalFromPath(pathname: string): PortalKey | null {
  if (pathname === '/customer' || pathname.startsWith('/customer/')) return 'customer';
  if (pathname === '/bank' || pathname.startsWith('/bank/')) return 'bank';
  if (pathname === '/admin' || pathname.startsWith('/admin/')) return 'admin';
  return null;
}
