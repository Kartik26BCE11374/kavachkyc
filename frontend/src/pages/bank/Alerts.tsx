import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  Ban,
  Bot,
  CheckCircle2,
  FileText,
  Lock,
  Search,
  ShieldAlert,
  Sparkles,
  Undo2,
} from "lucide-react";
import { api } from "../../lib/api";
import { useApi } from "../../lib/hooks";
import { useLiveHandler } from "../../lib/auth";
import { dt, inr, rel, severityClass, statusClass, titleCase, truncate } from "../../lib/format";
import { Button, CopyButton, Empty, Modal, Panel, Progress, Spinner, Tabs, useToast } from "../../components/ui";

const STATUS_TABS = [
  { key: "all", label: "All" },
  { key: "open", label: "Open" },
  { key: "under_review", label: "In review" },
  { key: "held", label: "Held" },
  { key: "blocked", label: "Blocked" },
  { key: "cleared", label: "Cleared" },
];

export function BankAlerts() {
  const { data, loading, reload } = useApi<any>("/api/bank/alerts");
  const [params, setParams] = useSearchParams();
  const [status, setStatus] = useState("all");
  const [severity, setSeverity] = useState("all");
  const [q, setQ] = useState("");
  const [focus, setFocus] = useState<number | null>(params.get("focus") ? Number(params.get("focus")) : null);
  const toast = useToast();

  useLiveHandler((e) => {
    if (e.type === "alert" || e.type === "engine") reload(true);
  });

  useEffect(() => {
    const f = params.get("focus");
    if (f) setFocus(Number(f));
  }, [params]);

  const alerts = data?.alerts || [];
  const filtered = useMemo(
    () =>
      alerts.filter((a: any) => {
        if (status !== "all" && a.status !== status) return false;
        if (severity !== "all" && a.severity !== severity) return false;
        if (q) {
          const needle = q.toLowerCase();
          if (
            !a.customer_name?.toLowerCase().includes(needle) &&
            !a.rule_code?.toLowerCase().includes(needle) &&
            !a.title?.toLowerCase().includes(needle)
          )
            return false;
        }
        return true;
      }),
    [alerts, status, severity, q]
  );

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: alerts.length };
    alerts.forEach((a: any) => (map[a.status] = (map[a.status] || 0) + 1));
    return map;
  }, [alerts]);

  const close = () => {
    setFocus(null);
    params.delete("focus");
    setParams(params, { replace: true });
  };

  if (loading && !data) return <Spinner label="Loading alerts…" />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.14em] text-[var(--muted)]">AML operations</p>
          <h1 className="mt-1 text-[24px] font-semibold tracking-tight">Alert queue</h1>
          <p className="mt-1 text-[11.5px] text-[var(--muted)]">
            Evidence is tokenised; counterparties are masked. Actions are hash-chained to the audit log.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
            <input
              className="input w-[210px] pl-8"
              placeholder="Search subject, rule…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <select className="select w-[140px]" value={severity} onChange={(e) => setSeverity(e.target.value)}>
            <option value="all">All severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </div>
      </div>

      <Tabs tabs={STATUS_TABS.map((t) => ({ ...t, count: counts[t.key] }))} value={status} onChange={setStatus} />

      <Panel flush>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Subject</th>
                <th>Pattern</th>
                <th>Severity</th>
                <th className="text-right">Score</th>
                <th>Status</th>
                <th>Detected</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7}>
                    <Empty title="No alerts match this filter" hint="Try clearing the severity filter or the search box." />
                  </td>
                </tr>
              )}
              {filtered.map((a: any) => (
                <tr key={a.id} className="row-hover">
                  <td>
                    <div className="flex items-center gap-2">
                      <span className="grid h-7 w-7 place-items-center rounded-full bg-white/5 text-[9.5px] font-bold">
                        {a.customer_name?.slice(0, 2).toUpperCase()}
                      </span>
                      <div className="leading-tight">
                        <div className="text-[12px] font-medium">{a.customer_name}</div>
                        <div className="mono text-[9.5px] text-[var(--muted)]">{truncate(a.customer_token, 18)}</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div className="text-[11.5px]">{a.title}</div>
                    <div className="mono text-[9.5px] text-[var(--muted)]">{a.rule_code}</div>
                  </td>
                  <td>
                    <span className={severityClass(a.severity)}>{a.severity}</span>
                  </td>
                  <td className="mono text-right text-[12.5px] font-semibold">{a.score}</td>
                  <td>
                    <span className={statusClass(a.status)}>{titleCase(a.status)}</span>
                  </td>
                  <td className="text-[10.5px] text-[var(--muted)]">{rel(a.created_at)}</td>
                  <td className="text-right">
                    <Button size="sm" onClick={() => setFocus(a.id)}>
                      Review
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <AlertDetail id={focus} onClose={close} onChanged={() => reload(true)} notify={toast.push} />
    </div>
  );
}

function AlertDetail({
  id,
  onClose,
  onChanged,
  notify,
}: {
  id: number | null;
  onClose: () => void;
  onChanged: () => void;
  notify: (m: string, t?: "ok" | "err" | "info") => void;
}) {
  const { data, reload } = useApi<any>(id ? `/api/bank/alerts/${id}` : null, [id]);
  const { data: ai } = useApi<any>(id ? `/api/ai/alert/${id}` : null, [id]);
  const [busy, setBusy] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [mode, setMode] = useState<"hold" | "block" | "dismiss" | null>(null);

  useEffect(() => {
    setReason("");
    setMode(null);
  }, [id]);

  if (!id) return null;

  const act = async (action: string, extra: Record<string, unknown> = {}) => {
    setBusy(action);
    try {
      await api(`/api/bank/alerts/${id}/${action}`, { body: extra });
      notify(`${titleCase(action)} recorded`, "ok");
      reload(true);
      onChanged();
      setMode(null);
      setReason("");
    } catch (e: any) {
      notify(e.message, "err");
    } finally {
      setBusy(null);
    }
  };

  const createRfi = async () => {
    if (!data) return;
    setBusy("rfi");
    try {
      const res = await api<any>("/api/bank/rfis", {
        body: { customer_id: data.customer_id, requested_items: [], due_days: 7 },
      });
      notify(`RFI ${res.ref} generated`, "ok");
    } catch (e: any) {
      notify(e.message, "err");
    } finally {
      setBusy(null);
    }
  };

  const a = data;
  return (
    <Modal open={!!id} onClose={onClose} title={a ? `Case ${a.rule_code} · ${a.customer_name}` : "Loading case…"} width="max-w-5xl">
      {!a ? (
        <Spinner />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className={severityClass(a.severity)}>{a.severity}</span>
            <span className={statusClass(a.status)}>{titleCase(a.status)}</span>
            <span className="pill pill-muted">score {a.score}</span>
            <span className="pill pill-muted">thresholds v{a.threshold_version}</span>
            <span className="mono pill pill-muted">{truncate(a.customer_token, 20)}</span>
            <span className="pill pill-muted">PAN {a.pan_masked}</span>
            <CopyButton text={a.customer_token} label="token" />
          </div>

          <p className="text-[12.5px] leading-relaxed text-[#c9d6e8]">{a.narrative}</p>

          <div className="grid gap-4 lg:grid-cols-[1.25fr_1fr]">
            <div className="space-y-3">
              <div className="panel-flat overflow-hidden">
                <div className="border-b border-[var(--line)] px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                  Evidence · tokenised extract
                </div>
                <div className="table-wrap">
                  <table className="data">
                    <thead>
                      <tr>
                        <th>When</th>
                        <th>Bank</th>
                        <th>Dir</th>
                        <th className="text-right">Amount</th>
                        <th>Channel</th>
                        <th>Counterparty</th>
                      </tr>
                    </thead>
                    <tbody>
                      {a.evidence.map((e: any, i: number) => (
                        <tr key={i}>
                          <td className="mono text-[10.5px] text-[var(--muted)]">{dt(e.ts)}</td>
                          <td>
                            <span className="rounded bg-white/5 px-1.5 py-0.5 text-[9.5px]">{e.bank}</span>
                          </td>
                          <td className="text-[11px]">{e.direction}</td>
                          <td className="mono text-right text-[11.5px]">{inr(e.amount)}</td>
                          <td className="text-[10.5px] text-[var(--muted)]">{e.channel}</td>
                          <td className="mono text-[10.5px] text-[var(--muted)]">{e.counterparty}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {a.metrics && Object.keys(a.metrics).length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(a.metrics).map(([k, v]) => (
                    <span key={k} className="pill pill-muted">
                      {k.replace(/_/g, " ")}: <b className="mono ml-1">{Array.isArray(v) ? v.join("–") : String(v)}</b>
                    </span>
                  ))}
                </div>
              )}

              {a.registry_hits?.length > 0 && (
                <div className="rounded-lg border border-[rgba(251,113,133,0.3)] bg-[rgba(251,113,133,0.07)] p-2.5">
                  <div className="mb-1 flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#fda4af]">
                    <ShieldAlert size={11} /> Negative UPI registry hits
                  </div>
                  {a.registry_hits.map((h: any, i: number) => (
                    <div key={i} className="text-[11px] text-[#fecdd3]">
                      {h.vpa_masked} · {h.category} · {h.status} · source {h.source}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-3">
              <div className="panel-flat p-3">
                <div className="mb-1.5 flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                  <Bot size={11} /> AI case summary
                </div>
                {!ai ? (
                  <p className="text-[11.5px] text-[var(--muted)]">Scoring…</p>
                ) : (
                  <>
                    <p className="text-[11.5px] leading-relaxed text-[#c9d6e8]">{ai.summary}</p>
                    <div className="mt-2 flex items-center gap-2 text-[10px] text-[var(--muted)]">
                      <span className="pill pill-muted">AI {ai.ai_score}</span>
                      <span className="pill pill-muted">composite {ai.composite}</span>
                      <span className="pill pill-muted">confidence {ai.confidence}</span>
                    </div>
                    <div className="mt-2.5 space-y-1.5">
                      {ai.factors.slice(0, 4).map((f: any) => (
                        <div key={f.feature}>
                          <div className="flex justify-between text-[10px] text-[var(--muted)]">
                            <span>{f.label}</span>
                            <span className="mono">{f.z > 0 ? "+" : ""}{f.z}σ</span>
                          </div>
                          <Progress value={Math.min(100, Math.abs(f.z) * 22)} tone={f.z > 0 ? "var(--high)" : "var(--low)"} />
                        </div>
                      ))}
                    </div>
                    <ul className="mt-2.5 space-y-1">
                      {ai.actions.slice(0, 3).map((x: string, i: number) => (
                        <li key={i} className="flex gap-1.5 text-[10.5px] text-[var(--muted)]">
                          <Sparkles size={9} className="mt-1 shrink-0" /> {x}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>

              <div className="panel-flat p-3">
                <div className="mb-2 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--muted)]">Officer actions</div>
                <div className="grid grid-cols-2 gap-1.5">
                  <Button size="sm" loading={busy === "status"} onClick={() => act("status", { status: "under_review", note: "Acknowledged" })}>
                    <CheckCircle2 size={11} /> Acknowledge
                  </Button>
                  <Button size="sm" onClick={() => act("status", { status: "escalated", note: "Escalated to Principal Officer" })}>
                    <AlertTriangle size={11} /> Escalate
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => setMode("hold")}>
                    <Lock size={11} /> Hold
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => setMode("block")}>
                    <Ban size={11} /> Block
                  </Button>
                  <Button size="sm" onClick={() => act("action", { action: "release", reason: "Released after review of evidence" })}>
                    <Undo2 size={11} /> Release
                  </Button>
                  <Button size="sm" onClick={createRfi} loading={busy === "rfi"}>
                    <FileText size={11} /> RFI 12A
                  </Button>
                </div>
                {mode && (
                  <div className="mt-2 space-y-1.5 rounded-lg border border-[var(--line)] p-2">
                    <div className="text-[10.5px] text-[var(--muted)]">
                      {mode === "dismiss" ? "Reason for dismissal (audited)" : `Reason for ${mode} (audited)`}
                    </div>
                    <textarea className="input" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
                    <div className="flex gap-1.5">
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={reason.length < 6}
                        loading={busy === mode}
                        onClick={() =>
                          mode === "dismiss"
                            ? act("status", { status: "dismissed", note: reason })
                            : act("action", { action: mode, reason })
                        }
                      >
                        Confirm
                      </Button>
                      <Button size="sm" onClick={() => setMode(null)}>Cancel</Button>
                    </div>
                  </div>
                )}
                <button
                  onClick={() => setMode("dismiss")}
                  className="mt-2 text-[10.5px] text-[var(--muted)] underline decoration-dotted hover:text-[var(--text)]"
                >
                  Dismiss as false positive
                </button>
              </div>

              <div className="panel-flat p-3">
                <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--muted)]">Case history</div>
                <div className="max-h-[130px] space-y-1.5 overflow-y-auto">
                  {a.history.length === 0 && <p className="text-[10.5px] text-[var(--muted)]">No actions yet.</p>}
                  {a.history.map((h: any, i: number) => (
                    <div key={i} className="text-[10.5px] text-[var(--muted)]">
                      <span className="text-[#c9d6e8]">{h.action}</span> · {h.actor} · {rel(h.at)}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
