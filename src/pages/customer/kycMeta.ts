import type { BadgeTone } from '../../components/ui/Badge';
import type { KycStatus } from '../../types';

export const KYC_STATUS_META: Record<KycStatus, { label: string; tone: BadgeTone }> = {
  verified: { label: 'Verified', tone: 'success' },
  rekyc_due: { label: 'Re-KYC due', tone: 'warning' },
  under_review: { label: 'Under review', tone: 'info' },
};
