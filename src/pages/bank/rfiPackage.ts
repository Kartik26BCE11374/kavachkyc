import type { AppState, Rfi } from '../../types';
import { BANK_MAP } from '../../data/banks';
import { getRiskBand } from '../../lib/risk';

/**
 * Assembles a tokenised Section 12A response package from records the bank already holds.
 * Only tokens, hashes, amounts and timestamps are included — never raw customer identifiers.
 */
export function buildRfiPackage(state: AppState, rfi: Rfi, generatedAt?: string) {
  const bank = BANK_MAP[rfi.bankId];
  const alert = rfi.alertId ? (state.alerts.find((item) => item.id === rfi.alertId) ?? null) : null;
  const remittances = state.remittances
    .filter((screen) => screen.remitterToken === rfi.caseToken)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const registryMatches = Array.from(
    new Map(
      remittances
        .filter((screen) => screen.registryStatus)
        .map(
          (screen) =>
            [
              screen.beneficiaryToken,
              {
                beneficiary_token: screen.beneficiaryToken,
                registry_status: screen.registryStatus === 'blocked' ? 'BLOCKED' : 'HELD',
                screening_decision: screen.decision.toUpperCase(),
                screening_id: screen.id,
              },
            ] as const,
        ),
    ).values(),
  );

  const preparedAt = rfi.packagePreparedAt ?? generatedAt ?? new Date().toISOString();

  return {
    package_type: 'FIU_IND_SECTION_12A_RESPONSE',
    package_version: '1.0',
    generated_at: preparedAt,
    response_status: rfi.status === 'submitted' ? 'SUBMITTED' : rfi.packagePreparedAt ? 'PREPARED' : 'DRAFT',
    rfi: {
      id: rfi.id,
      section: rfi.section,
      subject: rfi.subject,
      case_token: rfi.caseToken,
      linked_alert_id: rfi.alertId ?? null,
      priority: rfi.priority.toUpperCase(),
      issued_by: rfi.issuedBy,
      issued_at: rfi.issuedAt,
      due_at: rfi.dueAt,
      request_summary: rfi.summary,
      submitted_at: rfi.submittedAt ?? null,
    },
    responding_entity: {
      bank_id: bank.id,
      bank_name: bank.name,
      desk: 'Principal Officer Desk',
      principal_officer: 'Meera Iyer',
      institution_note: 'Fictional bank used in the KavachKYC concept demo',
    },
    case_summary: alert
      ? {
          customer_token: alert.customerToken,
          linked_alert_id: alert.id,
          typology: alert.typology,
          risk_score: alert.riskScore,
          risk_band_at_package_time: getRiskBand(alert.riskScore, state.thresholds).toUpperCase(),
          exposure_inr: alert.amount,
          transaction_count: alert.txnCount,
          detection_window_minutes: alert.windowMinutes,
          counterparty_bank_tokens: alert.counterpartyBankIds.map((id) => ({
            bank_id: id,
            bank_name: BANK_MAP[id].name,
          })),
          alert_status_at_package_time: alert.status.toUpperCase(),
        }
      : {
          customer_token: rfi.caseToken,
          linked_alert_id: null,
          note: 'No linked alert is attached to this request. Respond using the tokenised records held by the bank.',
        },
    principal_officer_rationale: {
      summary: alert
        ? alert.reason
        : 'No alert narrative is linked to this request in the demo dataset.',
      signal_factors: alert
        ? alert.factors.map((factor) => ({
            signal: factor.label,
            weight: factor.weight,
            basis: factor.detail,
          }))
        : [],
    },
    tokenised_transaction_trail: alert
      ? alert.trail.map((txn) => ({
          offset: txn.offset,
          direction: txn.direction.toUpperCase(),
          amount_inr: txn.amount,
          channel: txn.channel,
          bank_token: txn.bankId,
          bank_name: BANK_MAP[txn.bankId].name,
        }))
      : [],
    linked_remittance_screens: remittances.map((screen) => ({
      screening_id: screen.id,
      screened_at: screen.createdAt,
      beneficiary_token: screen.beneficiaryToken,
      beneficiary_hash: screen.beneficiaryHash,
      amount_inr: screen.amount,
      corridor: screen.corridor,
      purpose_code: screen.purpose,
      risk_score: screen.score,
      decision: screen.decision.toUpperCase(),
      registry_status: screen.registryStatus ? screen.registryStatus.toUpperCase() : null,
    })),
    negative_registry_matches: registryMatches,
    data_minimisation: {
      raw_pii_included: false,
      raw_vpa_included: false,
      identifiers_included: [
        'customer token',
        'counterparty bank tokens',
        'tokenised transaction trail (amounts, channels, offsets)',
        'SHA-256 beneficiary hashes and derived tokens',
      ],
      excluded: ['name', 'PAN', 'Aadhaar', 'mobile number', 'email', 'account numbers', 'documents', 'raw VPA handles'],
    },
  };
}

export type RfiPackage = ReturnType<typeof buildRfiPackage>;
