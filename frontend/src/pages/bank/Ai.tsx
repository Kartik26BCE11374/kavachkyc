import { useState } from "react";
import { Bot, BrainCircuit, CornerDownLeft, Cpu, Sparkles, TrendingUp } from "lucide-react";
import { api } from "../../lib/api";
import { useApi } from "../../lib/hooks";
import { rel, severityClass } from "../../lib/format";
import { Button, Panel, Progress, Spinner, Stat, useToast } from "../../components/ui";

const PROMPTS = [
  "Who are the riskiest customers right now?",
  "What are our thresholds?",
  "How is our privacy posture?",
  "Draft an RFI for the highest-risk case",
];

export function BankAi() {
  const { data, loading } = useApi<any>("/api/ai/scores");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  if (loading && !data) return <Spinner label="Training isolation forest on tokenised features…" />;
  if (!data) return null;

  const { model, scores } = data;
  const maxImp = Math.max(...model.importance.map((i: any) => i.share), 1);

  const ask = async (text: string) => {
    const q = text.trim();
    if (!q) return;
    setBusy(true);
    try {
      setAnswer(await api<any>("/api/ai/chat", { body: { message: q } }));
      setQuestion("");
    } catch (e: any) {
      toast.push(e.message, "err");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-[11px] uppercase tracking-[0.14em] text-[var(--muted)]">Machine learning</p>
        <h1 className="mt-1 flex items-center gap-2 text-[24px] font-semibold tracking-tight">
          AI risk analyst <BrainCircuit size={20} className="text-[var(--accent)]" />
        </h1>
        <p className="mt-1 max-w-3xl text-[11.5px] leading-relaxed text-[var(--muted)]">
          An unsupervised isolation forest runs on tokenised behaviour features and is blended with the
          rule score. It catches behaviour that looks unlike the cohort even when no rule fires — and it
          never sees raw customer data.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Model" value={model.version.split("-")[1]?.toUpperCase() || "IFOREST"} sub={`${model.trees} trees · ${model.features.length} features`} icon={<Cpu size={14} />} />
        <Stat label="Subjects scored" value={model.subjects} sub={`trained ${rel(model.trained_at)}`} />
        <Stat label="High / critical" value={scores.filter((s: any) => s.band === "high" || s.band === "critical").length} sub="blended band" tone="high" icon={<TrendingUp size={14} />} />
        <Stat label="Blend" value="55/45" sub="rule score : anomaly percentile" tone="accent" />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.45fr_1fr]">
        <Panel title="Risk ranking" subtitle="Rule evidence blended with unsupervised anomaly percentile" flush>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Subject</th>
                  <th className="text-right">AI</th>
                  <th className="text-right">Rule</th>
                  <th>Composite</th>
                  <th>Band</th>
                  <th>Dominant drivers</th>
                </tr>
              </thead>
              <tbody>
                {scores.map((s: any) => (
                  <tr key={s.customer_id} className="row-hover">
                    <td>
                      <div className="text-[11.5px] font-medium">{s.name}</div>
                      <div className="mono text-[9px] text-[var(--muted)]">{s.token.slice(0, 16)}…</div>
                    </td>
                    <td className="mono text-right text-[11px]">{s.ai_score}</td>
                    <td className="mono text-right text-[11px]">{s.rule_score}</td>
                    <td className="w-[150px]">
                      <div className="flex items-center gap-2">
                        <div className="flex-1">
                          <Progress
                            value={s.composite}
                            tone={s.composite >= 80 ? "var(--critical)" : s.composite >= 65 ? "var(--high)" : s.composite >= 45 ? "var(--medium)" : "var(--low)"}
                          />
                        </div>
                        <span className="mono w-8 text-right text-[10.5px]">{Math.round(s.composite)}</span>
                      </div>
                    </td>
                    <td><span className={severityClass(s.band)}>{s.band}</span></td>
                    <td>
                      <div className="flex flex-wrap gap-1">
                        {s.top_factors.map((f: any) => (
                          <span key={f.feature} className="rounded bg-white/5 px-1.5 py-0.5 text-[9px] text-[var(--muted)]" title={`${f.value} vs median ${f.population_median}`}>
                            {f.label} {f.z > 0 ? "+" : ""}{f.z}σ
                          </span>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <div className="space-y-4">
          <Panel title="Feature importance" subtitle="Permutation impact on anomaly score">
            <div className="space-y-2">
              {model.importance.map((f: any) => (
                <div key={f.feature}>
                  <div className="mb-0.5 flex justify-between text-[10.5px]">
                    <span className="text-[#c9d6e8]">{f.label}</span>
                    <span className="mono text-[var(--muted)]">{f.share}%</span>
                  </div>
                  <Progress value={(f.share / maxImp) * 100} tone="var(--accent)" />
                </div>
              ))}
            </div>
          </Panel>

          <Panel title="Model card" subtitle="Transparency for the auditor">
            <div className="space-y-1.5 text-[10.5px] text-[var(--muted)]">
              <div className="flex justify-between"><span>Algorithm</span><span className="mono text-[var(--text)]">Isolation Forest</span></div>
              <div className="flex justify-between"><span>Estimators</span><span className="mono text-[var(--text)]">{model.trees}</span></div>
              <div className="flex justify-between"><span>Sample size</span><span className="mono text-[var(--text)]">min(256, n)</span></div>
              <div className="flex justify-between"><span>Calibration</span><span className="mono text-[var(--text)]">cohort percentile</span></div>
              <div className="flex justify-between"><span>Data used</span><span className="mono text-[var(--text)]">tokenised only</span></div>
              <div className="flex justify-between"><span>Blend</span><span className="mono text-[var(--text)]">{model.blend}</span></div>
              <div className="flex justify-between"><span>Retrained</span><span className="mono text-[var(--text)]">{rel(model.trained_at)}</span></div>
            </div>
            <p className="mt-2 rounded-lg bg-white/[0.03] p-2 text-[10px] leading-relaxed text-[var(--muted)]">
              Unsupervised scores are relative to the cohort. The AI never raises an alert by itself — it
              re-ranks human review and explains which features drove the ranking.
            </p>
          </Panel>
        </div>
      </div>

      <Panel title="Ask the analyst" subtitle="Grounded in the live ledger — every figure is queried, not generated">
        <div className="flex flex-wrap gap-1.5">
          {PROMPTS.map((p) => (
            <button
              key={p}
              onClick={() => ask(p)}
              className="rounded-full border border-[var(--line)] px-2.5 py-1 text-[10.5px] text-[var(--muted)] transition hover:border-[var(--accent-line)] hover:text-[var(--accent)]"
            >
              {p}
            </button>
          ))}
        </div>
        <div className="mt-2.5 flex items-end gap-2">
          <input
            className="input"
            placeholder="e.g. explain Rahul Verma"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && ask(question)}
          />
          <Button variant="primary" loading={busy} onClick={() => ask(question)}>
            <CornerDownLeft size={13} /> Ask
          </Button>
        </div>

        {answer && (
          <div className="fade-up mt-3 rounded-xl border border-[var(--line)] bg-white/[0.02] p-3">
            <div className="mb-1 flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-[var(--accent)]">
              <Bot size={10} /> {answer.intent.replace("_", " ")} · {answer.llm}
            </div>
            <p className="text-[12px] leading-relaxed">{answer.answer}</p>
            <ul className="mt-2 space-y-1">
              {answer.bullets.map((b: string, i: number) => (
                <li key={i} className="flex gap-2 text-[11px] leading-relaxed text-[#c9d6e8]">
                  <Sparkles size={9} className="mt-1 shrink-0 text-[var(--accent)]" />
                  <span className="mono">{b}</span>
                </li>
              ))}
            </ul>
            <div className="mt-2 border-t border-[var(--line)] pt-1.5 text-[9.5px] text-[var(--muted)]">
              sources: {answer.sources.join(" · ")}
            </div>
          </div>
        )}
      </Panel>
    </div>
  );
}
