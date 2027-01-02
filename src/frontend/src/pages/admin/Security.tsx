import { AlertTriangle, CheckCircle2, Lock, ShieldCheck, XCircle } from "lucide-react";
import { useApi } from "../../lib/hooks";
import { BandStat, Panel, ScoreRing, Spinner, StatBand } from "../../components/ui";

const STATUS_STYLE = {
  pass: { pill: "pill pill-low", icon: <CheckCircle2 size={12} className="text-[#4ade80]" /> },
  warn: { pill: "pill pill-medium", icon: <AlertTriangle size={12} className="text-[#fcd34d]" /> },
  fail: { pill: "pill pill-critical", icon: <XCircle size={12} className="text-[#fda4af]" /> },
} as const;

export function AdminSecurity() {
  const { data, loading } = useApi<any>("/api/security/posture");

  if (loading && !data) return <Spinner label="Running posture checks…" />;
  if (!data) return null;

  const passed = data.checks.filter((c: any) => c.status === "pass").length;
  const warned = data.checks.filter((c: any) => c.status === "warn").length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Assurance</p>
          <h1 className="display mt-2 flex flex-wrap items-center gap-2.5 text-[25px] font-semibold leading-none tracking-tight sm:text-[30px]">
            <ShieldCheck size={20} className="text-[var(--accent)]" /> Security posture
          </h1>
          <p className="mt-1 max-w-2xl text-[11.5px] leading-relaxed text-[var(--muted)]">
            Live self-assessment, recomputed on every request. Every control below is enforced by code,
            not by policy text.
          </p>
        </div>
        <div className="flex items-center gap-4 rounded-xl border border-[var(--line)] bg-white/[0.03] px-4 py-3">
          <ScoreRing value={data.score} size={62} label="posture" />
          <div className="text-[11px] leading-relaxed">
            <div><span className="text-[#86efac]">{passed} passing</span></div>
            <div className="text-[var(--muted)]">{warned} advisory</div>
            <div className="text-[var(--muted)]">{data.checks.length} controls</div>
          </div>
        </div>
      </div>

      <StatBand>
        <BandStat label="Customers protected" value={data.customers} sub="tokenised identities" />
        <BandStat label="Sealed vaults" value={data.vaults} sub="per-bank encrypted blobs" tone="accent" icon={<Lock size={13} />} />
        <BandStat
          label="Audit entries"
          value={data.chain.entries}
          sub={data.chain.valid ? "chain verified" : "CHAIN BROKEN"}
          tone={data.chain.valid ? "low" : "critical"}
        />
        <BandStat
          label="Security events"
          value={data.security_events}
          sub={`${data.counters.blocked} blocks · ${data.counters.requests} requests`}
        />
      </StatBand>

      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <Panel title="Controls" subtitle="Evaluated against the running system">
          <div className="space-y-2">
            {data.checks.map((c: any) => {
              const style = STATUS_STYLE[c.status as keyof typeof STATUS_STYLE] || STATUS_STYLE.warn;
              return (
                <div key={c.id} className="panel-flat flex items-start gap-3 p-3">
                  <span className="mt-0.5">{style.icon}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[12px] font-semibold">{c.title}</span>
                      <span className={style.pill}>{c.status}</span>
                    </div>
                    <p className="mt-0.5 text-[10.5px] leading-relaxed text-[var(--muted)]">{c.detail}</p>
                    <div className="mt-1 text-[9.5px] uppercase tracking-wider text-[#5d6d84]">{c.control}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </Panel>

        <div className="space-y-4">
          <Panel title="Transport headers" subtitle="Applied to every response">
            <div className="flex flex-wrap gap-1.5">
              {data.headers.map((h: string) => (
                <span key={h} className="mono rounded bg-white/5 px-1.5 py-0.5 text-[9.5px] text-[#b6c4d8]">
                  {h}
                </span>
              ))}
            </div>
            <p className="mt-2 text-[10px] leading-relaxed text-[var(--muted)]">
              CSP blocks inline script execution, HSTS forces TLS, and <span className="mono">no-store</span>{" "}
              keeps case data out of browser caches.
            </p>
          </Panel>

          <Panel title="Traffic" subtitle="Since process start">
            <div className="space-y-1.5 text-[11px]">
              {[
                ["Requests served", data.counters.requests],
                ["Blocked (rate limit)", data.counters.blocked],
                ["Server errors", data.counters.errors],
                ["Uptime (s)", data.counters.uptime_seconds],
              ].map(([k, v]) => (
                <div key={k as string} className="flex justify-between">
                  <span className="text-[var(--muted)]">{k}</span>
                  <span className="mono">{v as number}</span>
                </div>
              ))}
            </div>
          </Panel>

          <Panel title="Known gaps" subtitle="Honest disclosure beats a perfect score">
            <ul className="space-y-1.5 text-[10.5px] leading-relaxed text-[var(--muted)]">
              <li>• Demo platform key defaults are compiled in; production must inject them via env/HSM.</li>
              <li>• SQLite is single-node; production needs Postgres with row-level security.</li>
              <li>• Sessions are stateless HMAC tokens — add refresh rotation and a revocation list at scale.</li>
              <li>• SSE tickets live 120s; production should bind them to device fingerprint.</li>
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}
