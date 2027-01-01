import { useEffect, useMemo, useState } from "react";
import { Activity, CheckCircle2, Filter, Pause, Play, RefreshCw, Search, ShieldAlert, XCircle } from "lucide-react";
import { useApi } from "../lib/hooks";
import { dt, rel, titleCase } from "../lib/format";
import { Button, Empty, Panel, Spinner, Tabs } from "../components/ui";

function detailText(e: any): string {
  if (!e.detail) return "—";
  try {
    const d = JSON.parse(e.detail);
    if (e.kind === "txn.ingested")
      return `${d.direction} ₹${Math.round(d.amount).toLocaleString("en-IN")} · ${d.channel} · ${d.customer_name} → ${d.counterparty} · ${d.ref}`;
    if (e.kind === "alert.raised")
      return `${d.rule_code} · ${d.severity} · score ${d.score} · ${d.customer_name}`;
    return Object.entries(d)
      .map(([k, v]) => `${k}=${typeof v === "object" ? JSON.stringify(v) : v}`)
      .join("   ");
  } catch {
    return e.detail;
  }
}

const SOURCE_PILL: Record<string, string> = {
  audit: "pill pill-accent",
  security: "pill pill-medium",
  ingest: "pill pill-info",
};

export function LogsPage() {
  const [source, setSource] = useState("all");
  const [q, setQ] = useState("");
  const [live, setLive] = useState(true);
  const { data, loading, reload } = useApi<any>(`/api/logs?limit=250&source=${source}`, [source]);
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    if (!live) return;
    const id = window.setInterval(() => reload(true), 5000);
    return () => window.clearInterval(id);
  }, [live, reload]);

  const entries = useMemo(() => {
    const list = data?.entries || [];
    if (!q) return list;
    const needle = q.toLowerCase();
    return list.filter((e: any) =>
      [e.kind, e.actor, e.entity, e.detail, e.source].some((v) => String(v || "").toLowerCase().includes(needle))
    );
  }, [data, q]);

  if (loading && !data) return <Spinner label="Reading the audit chain…" />;
  if (!data) return null;

  const chain = data.chain;
  const traffic = data.traffic;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.14em] text-[var(--muted)]">Observability</p>
          <h1 className="mt-1 text-[24px] font-semibold tracking-tight">Logs, audit & security events</h1>
          <p className="mt-1 max-w-2xl text-[11.5px] leading-relaxed text-[var(--muted)]">
            Three streams in one place: the hash-chained audit trail, security events (auth, denials,
            rate limits) and the ingestion/detection pipeline.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className={`flex items-center gap-2 rounded-xl border px-3 py-2 ${chain.valid ? "border-[rgba(74,222,128,0.3)] bg-[rgba(74,222,128,0.06)]" : "border-[rgba(251,113,133,0.4)] bg-[rgba(251,113,133,0.08)]"}`}>
            {chain.valid ? <CheckCircle2 size={15} className="text-[#4ade80]" /> : <XCircle size={15} className="text-[#fda4af]" />}
            <div className="leading-tight">
              <div className="text-[11px] font-semibold">{chain.valid ? "Chain verified" : "Chain broken"}</div>
              <div className="mono text-[9.5px] text-[var(--muted)]">{chain.entries} entries</div>
            </div>
          </div>
          <Button variant={live ? "default" : "primary"} onClick={() => setLive((v) => !v)}>
            {live ? <Pause size={12} /> : <Play size={12} />} {live ? "Live tail" : "Paused"}
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Tabs
          tabs={[
            { key: "all", label: "Everything", count: entries.length },
            { key: "audit", label: "Audit", count: data.counts.audit },
            { key: "security", label: "Security", count: data.counts.security },
            { key: "ingest", label: "Ingest", count: data.counts.ingest },
          ]}
          value={source}
          onChange={setSource}
        />
        <div className="relative ml-auto">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
          <input className="input w-[240px] pl-8" placeholder="Filter by actor, action, detail…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Button size="sm" onClick={() => reload()}>
          <RefreshCw size={11} /> Refresh
        </Button>
      </div>

      <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel title="Event stream" subtitle={live ? "Auto-refreshing every 5s" : "Paused"} flush className="min-w-0">
          <div className="max-h-[620px] overflow-y-auto">
            {entries.length === 0 && <Empty title="No events match" hint="Try another source or clear the filter." />}
            <div className="divide-y divide-[var(--line)]">
              {entries.map((e: any) => (
                <div key={e.key} className="row-hover cursor-pointer px-4 py-2.5" onClick={() => setExpanded(expanded === e.key ? null : e.key)}>
                  <div className="flex items-start gap-2.5">
                    <span className="mono mt-0.5 w-[86px] shrink-0 text-[10px] text-[var(--muted)]">{dt(e.at)}</span>
                    <span className={SOURCE_PILL[e.source] || "pill pill-muted"}>{e.source}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11.5px] font-medium">{e.kind}</span>
                        {e.severity !== "info" && (
                          <span className={`pill ${e.severity === "high" || e.severity === "critical" ? "pill-critical" : "pill-medium"}`}>
                            {e.severity}
                          </span>
                        )}
                        <span className="mono text-[10px] text-[var(--muted)]">{e.actor}</span>
                        <span className="text-[10px] text-[#5d6d84]">{e.entity}</span>
                      </div>
                      <div className={`mt-0.5 break-words text-[10px] text-[var(--muted)] ${expanded === e.key ? "" : "truncate"}`}>
                        {detailText(e)}
                      </div>
                      {expanded === e.key && e.hash && (
                        <div className="mono mt-1 space-y-0.5 rounded bg-black/30 p-1.5 text-[9px] text-[#7dd3fc]">
                          <div>hash: {e.hash}</div>
                          <div className="text-[#5d6d84]">prev: {e.prev_hash}</div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Panel>

        <div className="min-w-0 space-y-4">
          <Panel title="Chain integrity" subtitle="Each row commits to the hash of the one before it">
            <div className="space-y-2 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="text-[var(--muted)]">Status</span>
                <span className={chain.valid ? "text-[#86efac]" : "text-[#fda4af]"}>{chain.valid ? "verified" : `broken at #${chain.first_broken_id}`}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--muted)]">Entries</span>
                <span className="mono">{chain.entries}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--muted)]">Algorithm</span>
                <span className="mono">SHA-256 chained</span>
              </div>
              <div className="rounded-lg bg-white/[0.03] p-2 text-[10px] leading-relaxed text-[var(--muted)]">
                Editing or deleting any historical row breaks verification for every later row — which is
                exactly what a regulator wants to see.
              </div>
            </div>
          </Panel>

          {traffic && (
            <Panel title="HTTP traffic" subtitle="Live request monitor" flush>
              <div className="grid grid-cols-3 divide-x divide-[var(--line)] border-b border-[var(--line)]">
                {[
                  ["Requests", traffic.requests],
                  ["Blocked", traffic.blocked],
                  ["Errors", traffic.errors],
                ].map(([l, v]) => (
                  <div key={l as string} className="px-3 py-2 text-center">
                    <div className="mono text-[15px] font-semibold">{v as number}</div>
                    <div className="text-[9.5px] uppercase tracking-wider text-[var(--muted)]">{l}</div>
                  </div>
                ))}
              </div>
              <div className="max-h-[260px] overflow-y-auto">
                {traffic.recent.map((r: any, i: number) => (
                  <div key={i} className="flex items-center gap-2 border-b border-white/5 px-3 py-1.5 text-[10px]">
                    <span className={`mono w-9 shrink-0 ${r.status >= 400 ? "text-[#fda4af]" : "text-[#86efac]"}`}>{r.status}</span>
                    <span className="w-9 shrink-0 text-[var(--muted)]">{r.method}</span>
                    <span className="mono min-w-0 flex-1 truncate text-[#b6c4d8]">{r.path}</span>
                    <span className="mono shrink-0 text-[var(--muted)]">{r.ms}ms</span>
                  </div>
                ))}
              </div>
            </Panel>
          )}

          <Panel title="Security signals" subtitle="Derived from the event stream">
            <div className="space-y-2 text-[11px]">
              {[
                ["Failed sign-ins", entries.filter((e: any) => e.kind === "auth.failure").length, <ShieldAlert size={11} key="a" />],
                ["Denied authorisations", entries.filter((e: any) => e.kind === "authz.denied").length, <Filter size={11} key="b" />],
                ["Rate-limit blocks", entries.filter((e: any) => e.kind?.startsWith("rate_limit")).length, <XCircle size={11} key="c" />],
                ["Ingest events", entries.filter((e: any) => e.source === "ingest").length, <Activity size={11} key="d" />],
              ].map(([label, count, icon]: any) => (
                <div key={label} className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-[var(--muted)]">{icon} {label}</span>
                  <span className="mono">{count}</span>
                </div>
              ))}
              <div className="pt-1 text-[9.5px] text-[var(--muted)]">Last refresh {rel(new Date().toISOString())} · {titleCase(source)} view</div>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
