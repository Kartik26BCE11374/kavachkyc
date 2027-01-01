import { ListChecks, Network, ShieldAlert } from "lucide-react";
import { useApi } from "../../lib/hooks";
import { rel, statusClass, titleCase } from "../../lib/format";
import { Empty, Panel, Spinner, Stat } from "../../components/ui";

export function AdminRegistry() {
  const { data, loading } = useApi<any>("/api/admin/nur");

  if (loading && !data) return <Spinner label="Loading registry…" />;
  if (!data) return null;

  const active = data.entries.filter((e: any) => e.status === "active");
  const multiBank = active.filter((e: any) => e.banks_exposed > 1);

  return (
    <div className="space-y-5">
      <div>
        <p className="text-[11px] uppercase tracking-[0.14em] text-[var(--muted)]">Oversight</p>
        <h1 className="mt-1 text-[24px] font-semibold tracking-tight">Negative UPI registry oversight</h1>
        <p className="mt-1 max-w-2xl text-[11.5px] leading-relaxed text-[var(--muted)]">
          Aggregate view of flagged VPAs. Masked labels only — the regulator sees the risk, not the person.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Active entries" value={active.length} sub={`${data.entries.length} total`} tone="critical" icon={<ShieldAlert size={14} />} />
        <Stat label="Cross-bank exposure" value={multiBank.length} sub="flagged VPAs touching 2+ banks" tone="high" icon={<Network size={14} />} />
        <Stat label="Categories" value={new Set(data.entries.map((e: any) => e.category)).size} sub="typologies represented" icon={<ListChecks size={14} />} />
      </div>

      <Panel title="Registry entries" subtitle="Who reported what, and how far it spreads" flush>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>VPA (masked)</th>
                <th>Category</th>
                <th>Reported by</th>
                <th>Status</th>
                <th className="text-right">Banks exposed</th>
                <th>Added</th>
              </tr>
            </thead>
            <tbody>
              {data.entries.length === 0 && <tr><td colSpan={6}><Empty title="Registry empty" /></td></tr>}
              {data.entries.map((e: any, i: number) => (
                <tr key={i} className="row-hover">
                  <td className="mono text-[11px]">{e.vpa_masked}</td>
                  <td className="text-[11.5px]">{e.category}</td>
                  <td className="text-[10.5px] text-[var(--muted)]">{e.source || "—"}</td>
                  <td><span className={statusClass(e.status === "active" ? "open" : e.status === "blocked" ? "blocked" : "cleared")}>{titleCase(e.status)}</span></td>
                  <td className="mono text-right text-[11.5px]">{e.banks_exposed}</td>
                  <td className="text-[10.5px] text-[var(--muted)]">{rel(e.added_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
