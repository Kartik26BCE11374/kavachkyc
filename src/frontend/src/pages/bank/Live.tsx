import { useEffect, useRef, useState } from "react";
import { Activity, ArrowDownLeft, ArrowUpRight, Pause, Play, Radio, Terminal, Zap } from "lucide-react";
import { api } from "../../lib/api";
import { useApi } from "../../lib/hooks";
import { useLive, useLiveHandler, type LiveEvent } from "../../lib/auth";
import { dt, inr, severityClass, titleCase } from "../../lib/format";
import { Button, Panel, Spinner, Stat, useToast } from "../../components/ui";

const SCENARIOS = [
  { key: "structuring", label: "Structuring burst", tone: "high" },
  { key: "fan_in", label: "Mule fan-in", tone: "critical" },
  { key: "nur", label: "Registry VPA hit", tone: "critical" },
  { key: "remit", label: "Cross-border", tone: "medium" },
  { key: "velocity", label: "Velocity spike", tone: "medium" },
  { key: "routine", label: "Routine spend", tone: "low" },
];

export function BankLive() {
  const { data: state, reload: reloadState } = useApi<any>("/api/live/state");
  const { data: feed, reload: reloadFeed } = useApi<any>("/api/live/feed?limit=60");
  const { data: customers } = useApi<any>("/api/bank/customers");
  const { connected, events } = useLive();
  const toast = useToast();
  const [rows, setRows] = useState<any[]>([]);
  const [console_, setConsole] = useState<{ at: string; text: string; kind: string }[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [target, setTarget] = useState<string>("");
  const [running, setRunning] = useState(true);
  const seen = useRef(new Set<string>());

  useEffect(() => {
    if (feed?.events) {
      const mapped = feed.events.filter((e: any) => e.kind === "txn.ingested");
      mapped.forEach((m: any) => seen.current.add(m.id));
      setRows((prev) => {
        const known = new Set(prev.map((r) => r.id));
        return [...mapped.filter((m: any) => !known.has(m.id)), ...prev].slice(0, 120);
      });
    }
  }, [feed]);

  useEffect(() => {
    if (state) setRunning(state.running);
  }, [state]);

  useLiveHandler((e) => {
    if (e.type === "txn") {
      setRows((prev) => {
        if (prev.some((r) => r.ref === e.ref)) return prev;
        return [{ id: e.ref, at: e.at, amount: e.amount, channel: e.channel, bank_code: e.bank_code, customer_name: e.customer_name, direction: e.direction, counterparty: e.counterparty, purpose: e.purpose, live: true }, ...prev].slice(0, 120);
      });
      setConsole((prev) => [
        { at: e.at || "", text: `${e.direction} ${inr(e.amount)} · ${e.channel} · ${e.customer_name} → ${e.counterparty}`, kind: "txn" },
        ...prev,
      ].slice(0, 60));
    }
    if (e.type === "alert") {
      setConsole((prev) => [
        { at: e.at || "", text: `ALERT ${e.rule_code} · ${e.severity} · ${e.customer_name} · score ${e.score}`, kind: "alert" },
        ...prev,
      ].slice(0, 60));
    }
    if (e.type === "engine") {
      reloadState(true);
      setConsole((prev) => [
        {
          at: new Date().toISOString().slice(0, 19),
          text: `engine · ${e.bank_code} · created ${e.created ?? 0} · updated ${e.updated ?? 0} · cleared ${e.cleared ?? 0}`,
          kind: "engine",
        },
        ...prev,
      ].slice(0, 60));
    }
  });

  const toggle = async () => {
    setBusy("toggle");
    try {
      await api("/api/live/toggle", { body: { running: !running } });
      setRunning((r) => !r);
      reloadState(true);
    } catch (e: any) {
      toast.push(e.message, "err");
    } finally {
      setBusy(null);
    }
  };

  const inject = async (scenario: string) => {
    setBusy(scenario);
    try {
      const res = await api<any>("/api/live/inject", {
        body: { scenario, customer_id: target ? Number(target) : undefined },
      });
      toast.push(`Injected ${res.ingested} transactions (${scenario})`, "ok");
      reloadFeed(true);
      reloadState(true);
    } catch (e: any) {
      toast.push(e.message, "err");
    } finally {
      setBusy(null);
    }
  };

  if (!state) return <Spinner label="Attaching to ingestion stream…" />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.14em] text-[var(--muted)]">Ingestion pipeline</p>
          <h1 className="mt-1 flex items-center gap-2 text-[24px] font-semibold tracking-tight">
            Live transaction fabric <span className={connected ? "live-dot" : "live-dot opacity-30"} />
          </h1>
          <p className="mt-1 text-[11.5px] text-[var(--muted)]">
            Tokenised transactions arrive continuously; the risk engine re-scores the affected institution
            on every ingest.
          </p>
        </div>
        <Button variant={running ? "default" : "primary"} onClick={toggle} loading={busy === "toggle"}>
          {running ? <Pause size={13} /> : <Play size={13} />}
          {running ? "Pause ingest" : "Resume ingest"}
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Transactions · 15 min" value={state.txns_last_15m} sub={`every ~${state.interval_seconds}s`} live />
        <Stat label="Alerts touched" value={state.alerts_touched_last_15m} sub="scored in last 15 min" tone="high" />
        <Stat label="Stream consumers" value={state.subscribers} sub="SSE subscribers" icon={<Radio size={14} />} />
        <Stat label="Events published" value={state.published} sub={connected ? "stream healthy" : "reconnecting"} tone="accent" icon={<Zap size={14} />} />
      </div>

      <Panel title="Scenario injector" subtitle="Force a pattern to watch detection fire end-to-end">
        <div className="flex flex-wrap items-end gap-2">
          <label className="min-w-[220px] flex-1">
            <span className="label">Target subject</span>
            <select className="select" value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="">Random linked customer</option>
              {(customers?.customers || []).map((c: any) => (
                <option key={c.id} value={c.id}>
                  {c.display_name} · {c.kyc_status}
                </option>
              ))}
            </select>
          </label>
          <div className="flex flex-wrap gap-1.5">
            {SCENARIOS.map((s) => (
              <Button key={s.key} size="sm" loading={busy === s.key} onClick={() => inject(s.key)}>
                <Activity size={11} /> {s.label}
              </Button>
            ))}
          </div>
        </div>
      </Panel>

      <div className="grid gap-5 xl:grid-cols-[1.45fr_1fr]">
        <Panel title="Ingest stream" subtitle="Newest first · masked counterparties" flush>
          <div className="relative max-h-[520px] overflow-y-auto">
            <div className="scan-line" />
            <table className="data">
              <thead className="sticky top-0 z-10 bg-[#0b111a]">
                <tr>
                  <th>Time</th>
                  <th>Subject</th>
                  <th>Dir</th>
                  <th className="text-right">Amount</th>
                  <th>Channel</th>
                  <th>Counterparty</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-[12px] text-[var(--muted)]">
                      Waiting for the first transaction…
                    </td>
                  </tr>
                )}
                {rows.map((r: any) => (
                  <tr key={`${r.id}-${r.ref ?? ""}`} className={r.live ? "flash-row" : ""}>
                    <td className="mono text-[10.5px] text-[var(--muted)]">{dt(r.at)}</td>
                    <td className="text-[11.5px]">{r.customer_name}</td>
                    <td>
                      <span className="flex items-center gap-1 text-[10.5px]">
                        {r.direction === "IN" ? (
                          <ArrowDownLeft size={11} className="text-[#4ade80]" />
                        ) : (
                          <ArrowUpRight size={11} className="text-[#fb923c]" />
                        )}
                        {r.direction}
                      </span>
                    </td>
                    <td className="mono text-right text-[11.5px]">{inr(r.amount)}</td>
                    <td className="text-[10.5px] text-[var(--muted)]">{r.channel}</td>
                    <td className="mono text-[10.5px] text-[var(--muted)]">{r.counterparty}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel title="Detection console" subtitle="Engine and alert events" action={<Terminal size={13} className="text-[var(--muted)]" />}>
          <div className="max-h-[520px] space-y-1 overflow-y-auto font-mono text-[10.5px] leading-relaxed">
            {console_.length === 0 && <p className="text-[var(--muted)]">Listening…</p>}
            {console_.map((c, i) => (
              <div key={i} className="flex gap-2 border-b border-white/5 pb-1">
                <span className="shrink-0 text-[#5d6d84]">{c.at?.slice(11, 19)}</span>
                <span
                  className={
                    c.kind === "alert"
                      ? "text-[#fda4af]"
                      : c.kind === "engine"
                      ? "text-[#7dd3fc]"
                      : "text-[#b6c4d8]"
                  }
                >
                  {c.text}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[var(--line)] pt-2">
            {events.slice(0, 0).map(() => null)}
            <span className="pill pill-muted">SSE · server-sent events</span>
            <span className="pill pill-muted">ticket auth · 120s</span>
            <span className="pill pill-muted">bank-scoped filtering</span>
          </div>
        </Panel>
      </div>
    </div>
  );
}
