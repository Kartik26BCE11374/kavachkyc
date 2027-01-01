import { BrainCircuit, Lightbulb, Sparkles } from "lucide-react";
import { useApi } from "../../lib/hooks";
import { rel, severityClass } from "../../lib/format";
import { Panel, Progress, Spinner, Stat } from "../../components/ui";

export function AdminAi() {
  const { data, loading } = useApi<any>("/api/ai/macro");

  if (loading && !data) return <Spinner label="Aggregating model telemetry…" />;
  if (!data) return null;

  const { model, banks, top_subjects, patterns, insights } = data;

  return (
    <div className="space-y-5">
      <div>
        <p className="text-[11px] uppercase tracking-[0.14em] text-[var(--muted)]">Machine learning · oversight</p>
        <h1 className="mt-1 flex items-center gap-2 text-[24px] font-semibold tracking-tight">
          Consortium intelligence <BrainCircuit size={20} className="text-[var(--accent)]" />
        </h1>
        <p className="mt-1 max-w-3xl text-[11.5px] leading-relaxed text-[var(--muted)]">
          Model-level and institution-level signals only. No subject identity reaches this view — the AI
          surfaces where risk is concentrating, not who is involved.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Model" value={model.version.split("-")[1]?.toUpperCase() || "IFOREST"} sub={`${model.trees} trees`} icon={<BrainCircuit size={14} />} />
        <Stat label="Subjects scored" value={model.subjects} sub={`trained ${rel(model.trained_at)}`} />
        <Stat label="Highest composite" value={Math.round(top_subjects[0]?.composite ?? 0)} sub="tokenised subject" tone="critical" />
        <Stat label="Institutions drifting" value={banks.filter((b: any) => b.high_risk > 0).length} sub="with high-risk subjects" tone="high" />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.2fr_1fr]">
        <Panel title="Systemic insights" subtitle="Generated from live aggregates">
          <div className="space-y-2.5">
            {insights.map((i: string, idx: number) => (
              <div key={idx} className="flex gap-2 rounded-lg border border-[var(--line)] bg-white/[0.02] p-2.5">
                <Lightbulb size={13} className="mt-0.5 shrink-0 text-[#fcd34d]" />
                <p className="text-[11.5px] leading-relaxed text-[#c9d6e8]">{i}</p>
              </div>
            ))}
          </div>

          <div className="mt-4">
            <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--muted)]">Typology concentration</div>
            <div className="space-y-1.5">
              {patterns.slice(0, 6).map((p: any) => {
                const max = Math.max(...patterns.map((x: any) => x.n), 1);
                return (
                  <div key={p.title}>
                    <div className="flex justify-between text-[10.5px]">
                      <span className="truncate pr-2 text-[#c9d6e8]">{p.title}</span>
                      <span className="mono text-[var(--muted)]">{p.n}</span>
                    </div>
                    <Progress value={(p.n / max) * 100} tone="var(--accent)" />
                  </div>
                );
              })}
            </div>
          </div>
        </Panel>

        <div className="space-y-4">
          <Panel title="Institution anomaly profile" subtitle="Average AI percentile per bank" flush>
            <div className="divide-y divide-[var(--line)]">
              {banks.map((b: any) => (
                <div key={b.code} className="flex items-center gap-3 px-4 py-2.5">
                  <span className="w-14 text-[11.5px] font-medium">{b.code}</span>
                  <div className="flex-1">
                    <Progress value={b.avg_ai} tone={b.avg_ai >= 65 ? "var(--high)" : "var(--accent)"} />
                  </div>
                  <span className="mono w-9 text-right text-[10.5px] text-[var(--muted)]">{b.avg_ai}</span>
                  <span className="pill pill-muted">{b.high_risk} high</span>
                </div>
              ))}
            </div>
          </Panel>

          <Panel title="Top blended risk" subtitle="Tokenised subjects">
            <div className="space-y-2">
              {top_subjects.map((s: any) => (
                <div key={s.customer_id} className="flex items-center gap-2">
                  <span className="mono text-[9.5px] text-[var(--muted)]">{s.token.slice(0, 12)}…</span>
                  <div className="flex-1">
                    <Progress value={s.composite} tone={s.composite >= 80 ? "var(--critical)" : "var(--high)"} />
                  </div>
                  <span className={severityClass(s.band)}>{s.band}</span>
                </div>
              ))}
            </div>
            <div className="mt-2 flex items-center gap-1.5 text-[9.5px] text-[var(--muted)]">
              <Sparkles size={9} /> Names are deliberately absent in this portal.
            </div>
          </Panel>
        </div>
      </div>

      <Panel title="Model card" subtitle="Published to the consortium for auditability">
        <div className="grid gap-3 text-[11px] sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Algorithm", "Isolation Forest"],
            ["Estimators", String(model.trees)],
            ["Features", `${model.features.length} tokenised behaviour features`],
            ["Calibration", "cohort percentile"],
            ["Blend", model.blend],
            ["Training data", "tokenised metadata only"],
            ["PII inputs", "0"],
            ["Trained", rel(model.trained_at)],
          ].map(([k, v]) => (
            <div key={k} className="rounded-lg border border-[var(--line)] bg-white/[0.02] px-2.5 py-2">
              <div className="text-[9.5px] uppercase tracking-wider text-[var(--muted)]">{k}</div>
              <div className="mt-0.5 text-[11px]">{v}</div>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
