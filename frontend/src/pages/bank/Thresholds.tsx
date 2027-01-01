import { useEffect, useState } from "react";
import { RotateCcw, Save, Sliders, Sparkles } from "lucide-react";
import { api } from "../../lib/api";
import { useApi } from "../../lib/hooks";
import { rel } from "../../lib/format";
import { Button, Field, Panel, Spinner, Toggle, useToast } from "../../components/ui";

const FIELDS: { key: string; label: string; hint: string; step?: number; suffix?: string }[] = [
  { key: "structuring_threshold", label: "Reporting threshold", hint: "Cash/UPI reporting line the band is measured against", suffix: "₹" },
  { key: "structuring_min_count", label: "Structuring · min transfers", hint: "Count inside the band before an alert fires" },
  { key: "structuring_min_total", label: "Structuring · min value", hint: "Aggregate value inside the band", suffix: "₹" },
  { key: "structuring_window_hours", label: "Structuring · window", hint: "Rolling window for the cluster", suffix: "h" },
  { key: "velocity_max_count", label: "Velocity · debits cap", hint: "Debits tolerated per window before alerting" },
  { key: "velocity_window_hours", label: "Velocity · window", hint: "Rolling window for velocity", suffix: "h" },
  { key: "fan_in_min_counterparties", label: "Fan-in · counterparties", hint: "Distinct senders that constitute mule fan-in" },
  { key: "fan_in_min_total", label: "Fan-in · min value", hint: "Aggregate inbound value", suffix: "₹" },
  { key: "fan_in_window_days", label: "Fan-in · window", hint: "Days over which fan-in is measured", suffix: "d" },
  { key: "round_amount_min_count", label: "Round amounts · count", hint: "Identical round-value debits before alerting" },
  { key: "lrs_threshold", label: "LRS declaration line", hint: "Outward remittance declaration threshold", suffix: "₹" },
];

export function BankThresholds() {
  const { data, loading, reload } = useApi<any>("/api/bank/thresholds");
  const [draft, setDraft] = useState<any>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [engine, setEngine] = useState<any>(null);
  const toast = useToast();

  useEffect(() => {
    if (data) setDraft({ ...data.thresholds });
  }, [data]);

  if (loading && !data) return <Spinner label="Loading threshold configuration…" />;
  if (!data || !draft) return null;

  const dirty = Object.keys(draft).some((k) => draft[k] !== data.thresholds[k]);

  const set = (key: string, value: any) => setDraft((d: any) => ({ ...d, [key]: value }));

  const save = async () => {
    setBusy(true);
    try {
      const changes: Record<string, any> = {};
      Object.keys(draft).forEach((k) => {
        if (draft[k] !== data.thresholds[k]) changes[k] = draft[k];
      });
      const res = await api<any>("/api/bank/thresholds", { method: "PUT", body: { thresholds: changes, note } });
      setEngine(res.engine);
      toast.push(`Saved · config v${res.version}. Engine re-scored: +${res.engine.created} new, ${res.engine.updated} updated, ${res.engine.cleared} cleared.`, "ok");
      setNote("");
      reload(true);
    } catch (e: any) {
      toast.push(e.message, "err");
    } finally {
      setBusy(false);
    }
  };

  const preset = async (name: string) => {
    setBusy(true);
    try {
      const res = await api<any>("/api/bank/thresholds/preset", { body: { preset: name } });
      setEngine(res.engine);
      toast.push(`${name} profile applied · config v${res.version}`, "ok");
      reload(true);
    } catch (e: any) {
      toast.push(e.message, "err");
    } finally {
      setBusy(false);
    }
  };

  const bandLow = Math.round((draft.structuring_band_low ?? 0.9) * 100);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.14em] text-[var(--muted)]">Engine configuration</p>
          <h1 className="mt-1 flex items-center gap-2 text-[24px] font-semibold tracking-tight">
            Dynamic risk thresholds <span className="pill pill-accent">v{data.version}</span>
          </h1>
          <p className="mt-1 text-[11.5px] text-[var(--muted)]">
            Saving re-runs detection immediately. Every version is stored with the officer, time and diff.
          </p>
        </div>
        <div className="flex gap-1.5">
          {Object.keys(data.presets).map((p) => (
            <Button key={p} size="sm" onClick={() => preset(p)} disabled={busy}>
              {p}
            </Button>
          ))}
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <Panel title="Detection parameters" subtitle="Tune the band, velocity and fan-in tolerances">
          <div className="space-y-4">
            <div className="rounded-xl border border-[var(--line)] bg-white/[0.02] p-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-[11.5px] font-semibold">Sub-threshold band width</div>
                  <div className="text-[10.5px] text-[var(--muted)]">
                    Debits between {bandLow}% and 100% of ₹{Number(draft.structuring_threshold).toLocaleString("en-IN")} count as structuring
                  </div>
                </div>
                <span className="mono text-[12px] text-[var(--accent)]">{bandLow}%</span>
              </div>
              <input
                type="range"
                min={80}
                max={99}
                value={bandLow}
                onChange={(e) => set("structuring_band_low", Number(e.target.value) / 100)}
                className="mt-2 w-full accent-[var(--accent)]"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {FIELDS.map((f) => (
                <Field key={f.key} label={`${f.label}${f.suffix ? ` (${f.suffix})` : ""}`} hint={f.hint}>
                  <input
                    className="input mono"
                    type="number"
                    value={draft[f.key]}
                    onChange={(e) => set(f.key, Number(e.target.value))}
                  />
                </Field>
              ))}
            </div>

            <div className="rounded-xl border border-[var(--line)] bg-white/[0.02] p-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-[11.5px] font-semibold">Alert score floor</div>
                  <div className="text-[10.5px] text-[var(--muted)]">
                    Rules below this score are suppressed. Currently {draft.min_alert_score}.
                  </div>
                </div>
                <div className="w-[180px]">
                  <input
                    type="range"
                    min={20}
                    max={70}
                    value={draft.min_alert_score}
                    onChange={(e) => set("min_alert_score", Number(e.target.value))}
                    className="w-full accent-[var(--accent)]"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-[var(--line)] bg-white/[0.02] p-3">
              <div>
                <div className="text-[11.5px] font-semibold">Cross-bank correlation</div>
                <div className="text-[10.5px] text-[var(--muted)]">
                  Layer analysis across institutions. Still gated per customer by DPDP consent.
                </div>
              </div>
              <Toggle on={!!draft.cross_bank_enabled} onChange={(v) => set("cross_bank_enabled", v)} />
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-[var(--line)] pt-3">
              <input
                className="input flex-1"
                placeholder="Change note (stored with the version)"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <Button variant="ghost" onClick={() => setDraft({ ...data.thresholds })} disabled={!dirty}>
                <RotateCcw size={12} /> Reset
              </Button>
              <Button variant="primary" loading={busy} disabled={!dirty} onClick={save}>
                <Save size={12} /> Save & re-score
              </Button>
            </div>
          </div>
        </Panel>

        <div className="space-y-4">
          {engine && (
            <Panel title="Last engine run" subtitle="Incremental re-score after config change">
              <div className="grid grid-cols-2 gap-2 text-[11.5px]">
                {[
                  ["Created", engine.created],
                  ["Updated", engine.updated],
                  ["Cleared", engine.cleared],
                  ["Consent-suppressed", engine.suppressed],
                ].map(([k, v]) => (
                  <div key={k as string} className="rounded-lg bg-white/[0.03] px-2.5 py-2">
                    <div className="text-[10px] uppercase tracking-wider text-[var(--muted)]">{k}</div>
                    <div className="mono text-[16px] font-semibold">{v as number}</div>
                  </div>
                ))}
              </div>
            </Panel>
          )}

          <Panel title="Version history" subtitle="Who changed what, and when" flush>
            <div className="max-h-[330px] overflow-y-auto divide-y divide-[var(--line)]">
              {data.history.length === 0 && (
                <p className="px-4 py-6 text-[11.5px] text-[var(--muted)]">
                  No manual changes yet — the seeded baseline is v{data.version}.
                </p>
              )}
              {data.history.map((h: any, i: number) => (
                <div key={i} className="px-4 py-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11.5px] font-medium">{h.note || "Threshold update"}</span>
                    <span className="text-[10px] text-[var(--muted)]">{rel(h.at)}</span>
                  </div>
                  <div className="mt-0.5 text-[10px] text-[var(--muted)]">
                    {h.actor} · {Object.keys(JSON.parse(h.payload || "{}")).join(", ") || "no diff"}
                  </div>
                </div>
              ))}
            </div>
          </Panel>

          <Panel title="Why versioning matters" subtitle="Regulator-defensible detection">
            <ul className="space-y-1.5 text-[10.5px] leading-relaxed text-[var(--muted)]">
              <li className="flex gap-1.5"><Sparkles size={10} className="mt-0.5 shrink-0" /> Every alert records the threshold version that produced it.</li>
              <li className="flex gap-1.5"><Sliders size={10} className="mt-0.5 shrink-0" /> Tightening a threshold surfaces cases that were previously below the floor.</li>
              <li className="flex gap-1.5"><Sparkles size={10} className="mt-0.5 shrink-0" /> Relaxing it clears stale alerts automatically, with the reason logged.</li>
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}
