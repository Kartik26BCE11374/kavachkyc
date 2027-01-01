import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type {
  AccessEvent,
  Alert,
  AlertStatus,
  AppState,
  BankId,
  IssueRfiInput,
  RegistryEntry,
  RegistryStatus,
  RemittanceInput,
  RemittanceScreen,
  Rfi,
} from '../types';
import {
  createInitialState,
  getSimulatedAlerts,
  loadInitialState,
  nextRegistryId,
  nextRemittanceId,
  nextRfiId,
  STORAGE_KEY,
} from '../data/seed';
import { BANK_MAP } from '../data/banks';
import { hashVpa, vpaTokenFromHash } from '../lib/hash';
import { evaluateRemittance } from '../lib/risk';

interface AddRegistryResult {
  ok: boolean;
  error?: string;
  entry?: RegistryEntry;
}

interface AppStoreValue {
  state: AppState;
  toggleConsent: (id: string) => void;
  completeRekyc: (bankIds: BankId[]) => void;
  setAlertStatus: (id: string, status: AlertStatus) => void;
  updateThresholds: (review: number, escalate: number) => void;
  injectAlert: () => Alert | null;
  screenRemittance: (input: RemittanceInput) => Promise<RemittanceScreen>;
  addRegistryEntry: (args: {
    vpaHash: string;
    token: string;
    reason: string;
    status: RegistryStatus;
  }) => AddRegistryResult;
  setRegistryStatus: (id: string, status: RegistryStatus) => void;
  issueRfi: (input: IssueRfiInput) => Rfi;
  markRfiPrepared: (id: string) => void;
  submitRfi: (id: string) => void;
  resetDemo: () => void;
}

const AppStoreContext = createContext<AppStoreValue | null>(null);

function eventId(): string {
  const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `EVT-${suffix}`;
}

export function AppStoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(() => loadInitialState());
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Persistence is best-effort for the demo; the store still works in memory.
    }
  }, [state]);

  const toggleConsent = useCallback((id: string) => {
    setState((prev) => {
      const consent = prev.consents.find((item) => item.id === id);
      if (!consent) return prev;
      const now = new Date().toISOString();
      const nextActive = !consent.active;
      const event: AccessEvent = {
        id: eventId(),
        at: now,
        actor: 'You',
        actorType: 'customer',
        action: `${nextActive ? 'Consent granted' : 'Consent withdrawn'} — ${consent.title}`,
        detail: nextActive
          ? `${consent.summary} Valid for ${consent.retention.toLowerCase()}.`
          : `Sharing paused for ${consent.purpose}. Existing records are retained only as required by law.`,
        dataScope: consent.dataCategories.join(' · '),
        purpose: 'Consent management',
        category: 'consent',
        visibleToCustomer: true,
      };
      return {
        ...prev,
        consents: prev.consents.map((item) =>
          item.id === id ? { ...item, active: nextActive, updatedAt: now } : item,
        ),
        accessLedger: [event, ...prev.accessLedger],
      };
    });
  }, []);

  const completeRekyc = useCallback((bankIds: BankId[]) => {
    setState((prev) => {
      const pending = prev.linkedBanks
        .filter((link) => bankIds.includes(link.bankId) && link.status !== 'verified')
        .map((link) => link.bankId);
      if (pending.length === 0) return prev;
      const now = new Date();
      const nowIso = now.toISOString();
      const validUntil = new Date(now.getTime() + 365 * 86_400_000).toISOString();
      const bankNames = pending.map((bankId) => BANK_MAP[bankId].name);
      const event: AccessEvent = {
        id: eventId(),
        at: nowIso,
        actor: 'You',
        actorType: 'customer',
        action: `Re-KYC completed once — shared with ${bankNames.length} bank${bankNames.length === 1 ? '' : 's'}`,
        detail: `A signed KYC_VERIFIED attestation token was shared with ${bankNames.join(', ')}. No documents were copied or transferred.`,
        dataScope: 'KYC_VERIFIED attestation token',
        purpose: 'Periodic KYC updation',
        category: 'rekyc',
        visibleToCustomer: true,
      };
      return {
        ...prev,
        linkedBanks: prev.linkedBanks.map((link) =>
          pending.includes(link.bankId)
            ? {
                ...link,
                status: 'verified',
                lastVerifiedAt: nowIso,
                validUntil,
                rekycDueAt: undefined,
              }
            : link,
        ),
        accessLedger: [event, ...prev.accessLedger],
      };
    });
  }, []);

  const setAlertStatus = useCallback((id: string, status: AlertStatus) => {
    setState((prev) => ({
      ...prev,
      alerts: prev.alerts.map((alert) => (alert.id === id ? { ...alert, status } : alert)),
    }));
  }, []);

  const updateThresholds = useCallback((review: number, escalate: number) => {
    setState((prev) => {
      const safeReview = Math.max(20, Math.min(80, Math.round(review)));
      const safeEscalate = Math.max(safeReview + 5, Math.min(95, Math.round(escalate)));
      return {
        ...prev,
        thresholds: {
          review: safeReview,
          escalate: safeEscalate,
          updatedAt: new Date().toISOString(),
        },
      };
    });
  }, []);

  const injectAlert = useCallback((): Alert | null => {
    const current = stateRef.current;
    const next = getSimulatedAlerts().find(
      (candidate) => !current.alerts.some((alert) => alert.id === candidate.id),
    );
    if (!next) return null;
    setState((prev) => ({ ...prev, alerts: [next, ...prev.alerts] }));
    return next;
  }, []);

  const screenRemittance = useCallback(async (input: RemittanceInput): Promise<RemittanceScreen> => {
    const vpaHash = await hashVpa(input.vpaRaw);
    const token = vpaTokenFromHash(vpaHash);
    const current = stateRef.current;
    const evaluation = evaluateRemittance(input, vpaHash, current.registry, current.thresholds);
    const created: RemittanceScreen = {
      id: nextRemittanceId(current.remittances),
      createdAt: new Date().toISOString(),
      remitterToken: input.remitterToken,
      beneficiaryHash: vpaHash,
      beneficiaryToken: token,
      amount: input.amount,
      corridor: input.corridor,
      purpose: input.purpose,
      newBeneficiary: input.newBeneficiary,
      velocity: input.velocity,
      score: evaluation.score,
      decision: evaluation.decision,
      flags: evaluation.factors.map((factor) => factor.label),
      registryStatus: evaluation.registryMatch?.status,
    };
    setState((prev) => ({ ...prev, remittances: [created, ...prev.remittances] }));
    return created;
  }, []);

  const addRegistryEntry = useCallback(
    (args: { vpaHash: string; token: string; reason: string; status: RegistryStatus }): AddRegistryResult => {
      const current = stateRef.current;
      const existing = current.registry.find((entry) => entry.vpaHash === args.vpaHash);
      if (existing) {
        return {
          ok: false,
          error: `This beneficiary hash is already on the registry as ${existing.token} (${existing.status}).`,
        };
      }
      const now = new Date().toISOString();
      const entry: RegistryEntry = {
        id: nextRegistryId(current.registry),
        vpaHash: args.vpaHash,
        token: args.token,
        reason: args.reason,
        reports: 1,
        status: args.status,
        firstSeenAt: now,
        lastActivityAt: now,
        reportedBy: 'Aranya Bank',
        updatedAt: now,
      };
      setState((prev) => ({ ...prev, registry: [entry, ...prev.registry] }));
      return { ok: true, entry };
    },
    [],
  );

  const setRegistryStatus = useCallback((id: string, status: RegistryStatus) => {
    setState((prev) => ({
      ...prev,
      registry: prev.registry.map((entry) =>
        entry.id === id ? { ...entry, status, updatedAt: new Date().toISOString() } : entry,
      ),
    }));
  }, []);

  const issueRfi = useCallback((input: IssueRfiInput): Rfi => {
    const current = stateRef.current;
    const created: Rfi = {
      id: nextRfiId(current.rfis),
      bankId: input.bankId,
      subject: input.subject.trim(),
      section: '12A',
      caseToken: input.caseToken,
      alertId: input.alertId,
      summary: input.summary.trim(),
      issuedAt: new Date().toISOString(),
      dueAt: input.dueAt,
      priority: input.priority,
      status: 'issued',
      issuedBy: 'FIU-IND Oversight Cell',
    };
    setState((prev) => ({ ...prev, rfis: [created, ...prev.rfis] }));
    return created;
  }, []);

  const markRfiPrepared = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      rfis: prev.rfis.map((rfi) => {
        if (rfi.id !== id || rfi.status === 'submitted') return rfi;
        return {
          ...rfi,
          status: rfi.status === 'issued' ? 'in_progress' : rfi.status,
          packagePreparedAt: rfi.packagePreparedAt ?? new Date().toISOString(),
        };
      }),
    }));
  }, []);

  const submitRfi = useCallback((id: string) => {
    setState((prev) => {
      const now = new Date().toISOString();
      return {
        ...prev,
        rfis: prev.rfis.map((rfi) =>
          rfi.id === id && rfi.status !== 'submitted'
            ? { ...rfi, status: 'submitted', submittedAt: now, packagePreparedAt: rfi.packagePreparedAt ?? now }
            : rfi,
        ),
      };
    });
  }, []);

  const resetDemo = useCallback(() => {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    setState(createInitialState());
  }, []);

  const value = useMemo<AppStoreValue>(
    () => ({
      state,
      toggleConsent,
      completeRekyc,
      setAlertStatus,
      updateThresholds,
      injectAlert,
      screenRemittance,
      addRegistryEntry,
      setRegistryStatus,
      issueRfi,
      markRfiPrepared,
      submitRfi,
      resetDemo,
    }),
    [
      state,
      toggleConsent,
      completeRekyc,
      setAlertStatus,
      updateThresholds,
      injectAlert,
      screenRemittance,
      addRegistryEntry,
      setRegistryStatus,
      issueRfi,
      markRfiPrepared,
      submitRfi,
      resetDemo,
    ],
  );

  return <AppStoreContext.Provider value={value}>{children}</AppStoreContext.Provider>;
}

export function useAppStore(): AppStoreValue {
  const ctx = useContext(AppStoreContext);
  if (!ctx) throw new Error('useAppStore must be used inside AppStoreProvider');
  return ctx;
}
