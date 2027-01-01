import { useEffect, useMemo, useState } from 'react';
import { RotateCcw, SlidersHorizontal } from 'lucide-react';
import { useAppStore } from '../../store/AppStore';
import { useToast } from '../../components/ui/Toast';
import { Modal, OverlayClose } from '../../components/ui/Overlay';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { DEFAULT_THRESHOLDS } from '../../data/seed';
import { countBands, getRiskBand, RISK_BAND_META } from '../../lib/risk';
import { cn, formatTime } from '../../lib/utils';
import type { RiskBand } from '../../types';
import { RISK_BAND_TONE } from './bankUtils';

const BAND_ORDER: RiskBand[] = ['high', 'medium', 'low'];
const BAND_BAR_COLORS: Record<RiskBand, string> = {
  high: 'bg-danger',
  medium: 'bg-gold-400',
  low: 'bg-ink/25',
};

interface ThresholdModalProps {
  open: boolean;
  onClose: () => void;
}

export function ThresholdModal({ open, onClose }: ThresholdModalProps) {
  const { state, updateThresholds } = useAppStore();
  const { toast } = useToast();
  const [review, setReview] = useState(state.thresholds.review);
  const [escalate, setEscalate] = useState(state.thresholds.escalate);

  useEffect(() => {
    if (open) {
      setReview(state.thresholds.review);
      setEscalate(state.thresholds.escalate);
    }
    // Only reset local slider values when the modal opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const liveAlerts = useMemo(() => state.alerts.filter((alert) => alert.status !== 'closed'), [state.alerts]);
  const currentCounts = useMemo(() => countBands(liveAlerts, state.thresholds), [liveAlerts, state.thresholds]);
  const nextThresholds = useMemo(() => ({ review, escalate, updatedAt: state.thresholds.updatedAt }), [review, escalate, state.thresholds.updatedAt]);
  const nextCounts = useMemo(() => countBands(liveAlerts, nextThresholds), [liveAlerts, nextThresholds]);

  const changed = review !== state.thresholds.review || escalate !== state.thresholds.escalate;
  const movements = liveAlerts
    .map((alert) => ({ alert, from: getRiskBand(alert.riskScore, state.thresholds), to: getRiskBand(alert.riskScore, nextThresholds) }))
    .filter((item) => item.from !== item.to);

  const handleReview = (value: number) => {
    const next = Math.max(30, Math.min(75, value));
    setReview(next);
    if (escalate < next + 5) setEscalate(Math.min(95, next + 5));
  };

  const handleEscalate = (value: number) => {
    const next = Math.max(review + 5, Math.min(95, value));
    setEscalate(next);
  };

  const apply = () => {
    updateThresholds(review, escalate);
    toast({
      title: 'Dynamic thresholds updated',
      description: `Review starts at ${review} and escalation at ${escalate}. ${liveAlerts.length} live alerts reclassified instantly.`,
      tone: 'success',
    });
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} size="lg" ariaLabel="Adjust dynamic risk thresholds">
      <div className="p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-forest-900 text-gold-200">
              <SlidersHorizontal className="size-5" strokeWidth={2.1} />
            </span>
            <div>
              <h2 className="font-display text-[27px] font-semibold leading-tight tracking-[-0.03em] text-ink">Dynamic risk thresholds</h2>
              <p className="mt-1 max-w-[480px] text-[13px] leading-relaxed text-muted">
                Raise or lower the score bands that decide whether a live alert is monitored, reviewed or escalated. Changes apply
                to the alert stream and remittance screening immediately.
              </p>
            </div>
          </div>
          <OverlayClose onClick={onClose} />
        </div>

        <div className="mt-6 space-y-4">
          <div className="rounded-2xl border border-line bg-white p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[13px] font-extrabold text-ink">Review threshold</p>
                <p className="mt-0.5 text-[12px] text-muted">Scores at or above this enter the review queue.</p>
              </div>
              <span className="rounded-xl bg-warn-soft px-3 py-1.5 font-mono text-[14px] font-bold text-warn">≥ {review}</span>
            </div>
            <input
              type="range"
              min={30}
              max={75}
              step={1}
              value={review}
              onChange={(event) => handleReview(Number(event.target.value))}
              className="mt-4 w-full cursor-pointer accent-[#0e6f5e]"
              aria-label="Review threshold"
            />
            <div className="mt-1 flex justify-between text-[10.5px] font-semibold text-faint">
              <span>30 · more sensitive</span>
              <span>75 · fewer reviews</span>
            </div>
          </div>

          <div className="rounded-2xl border border-line bg-white p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[13px] font-extrabold text-ink">Escalation threshold</p>
                <p className="mt-0.5 text-[12px] text-muted">Scores at or above this are marked High and recommended for FIU-IND escalation.</p>
              </div>
              <span className="rounded-xl bg-danger-soft px-3 py-1.5 font-mono text-[14px] font-bold text-danger">≥ {escalate}</span>
            </div>
            <input
              type="range"
              min={review + 5}
              max={95}
              step={1}
              value={escalate}
              onChange={(event) => handleEscalate(Number(event.target.value))}
              className="mt-4 w-full cursor-pointer accent-[#b94737]"
              aria-label="Escalation threshold"
            />
            <div className="mt-1 flex justify-between text-[10.5px] font-semibold text-faint">
              <span>{review + 5} · must stay above review</span>
              <span>95 · only extreme scores escalate</span>
            </div>
          </div>
        </div>

        <div className="mt-5 rounded-2xl border border-line bg-white p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[12.5px] font-extrabold text-ink">Impact preview · {liveAlerts.length} live alerts</p>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted">
              <span className="size-1.5 rounded-full bg-brand-500" /> Last set at {formatTime(state.thresholds.updatedAt)}
            </span>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {BAND_ORDER.map((band) => {
              const delta = nextCounts[band] - currentCounts[band];
              return (
                <div key={band} className="rounded-xl border border-line bg-paper/40 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone={RISK_BAND_TONE[band]} dot>
                      {RISK_BAND_META[band].label} · {RISK_BAND_META[band].action}
                    </Badge>
                    {delta !== 0 ? (
                      <span
                        className={cn(
                          'tabular rounded-full px-2 py-0.5 text-[10.5px] font-bold',
                          delta > 0 ? 'bg-danger-soft text-danger' : 'bg-brand-50 text-brand-700',
                        )}
                      >
                        {delta > 0 ? '+' : ''}
                        {delta}
                      </span>
                    ) : (
                      <span className="text-[10.5px] font-semibold text-faint">no change</span>
                    )}
                  </div>
                  <p className="mt-3 font-display text-[28px] font-semibold leading-none tracking-[-0.025em] text-ink">
                    {nextCounts[band]}
                    <span className="ml-1.5 text-[13px] font-sans font-semibold text-faint">was {currentCounts[band]}</span>
                  </p>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-ink/[0.07]">
                    <div
                      className={cn('h-full rounded-full transition-all duration-300', BAND_BAR_COLORS[band])}
                      style={{ width: `${liveAlerts.length ? (nextCounts[band] / liveAlerts.length) * 100 : 0}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-4 rounded-xl bg-paper/50 px-3.5 py-3 text-[12px] leading-relaxed text-muted">
            {!changed ? (
              'Move a slider to preview how live alerts would be reclassified. Nothing changes until you apply.'
            ) : movements.length === 0 ? (
              'Scores do not cross a band under this setting — counts stay the same, though the policy record is updated.'
            ) : (
              <>
                <span className="font-bold text-ink-soft">
                  {movements.length} alert{movements.length === 1 ? '' : 's'} would move band:
                </span>{' '}
                {movements
                  .slice(0, 4)
                  .map((item) => `${item.alert.typology} (${item.alert.riskScore}) → ${RISK_BAND_META[item.to].label}`)
                  .join(' · ')}
                {movements.length > 4 ? ` · +${movements.length - 4} more` : ''}
              </>
            )}
          </div>
        </div>

        <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <Button
            variant="ghost"
            onClick={() => {
              setReview(DEFAULT_THRESHOLDS.review);
              setEscalate(DEFAULT_THRESHOLDS.escalate);
            }}
          >
            <RotateCcw className="size-4" /> Reset to {DEFAULT_THRESHOLDS.review} / {DEFAULT_THRESHOLDS.escalate}
          </Button>
          <div className="flex items-center justify-end gap-2.5">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={apply} disabled={!changed}>
              Apply thresholds
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
