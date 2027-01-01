import { BellRing, FileWarning } from "lucide-react";
import { api } from "../../lib/api";
import { useApi } from "../../lib/hooks";
import { dateOnly, rel, statusClass, titleCase, truncate } from "../../lib/format";
import { Button, Empty, Panel, Spinner, Stat, useToast } from "../../components/ui";

export function AdminRfi() {
  const { data, loading, reload } = useApi<any>("/api/admin/rfis");
  const toast = useToast();

  if (loading && !data) return <Spinner label="Loading RFI register…" />;
  if (!data) return null;

  const open = data.rfis.filter((r: any) => r.status === "open").length;
  const overdue = data.rfis.filter((r: any) => r.status === "overdue").length;
  const submitted = data.rfis.filter((r: any) => r.status === "submitted").length;

  const remind = async (id: number) => {
    try {
      const res = await api<any>(`/api/admin/rfis/${id}/remind`, { body: { note: "Automated oversight nudge" } });
      toast.push(res.message, "ok");
      reload(true);
    } catch (e: any) {
      toast.push(e.message, "err");
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-[11px] uppercase tracking-[0.14em] text-[var(--muted)]">Oversight</p>
        <h1 className="mt-1 text-[24px] font-semibold tracking-tight">Section 12A RFI ageing</h1>
        <p className="mt-1 max-w-2xl text-[11.5px] leading-relaxed text-[var(--muted)]">
          Requests are tracked against the reporting entity. Subjects appear as tokens only — the
          regulator can enforce without ever seeing an identity.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Open" value={open} sub="awaiting response" tone="accent" icon={<FileWarning size={14} />} />
        <Stat label="Overdue" value={overdue} sub="past due date" tone="critical" />
        <Stat label="Submitted" value={submitted} sub="closed this cycle" tone="low" />
      </div>

      <Panel flush>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Reference</th>
                <th>Institution</th>
                <th>Subject token</th>
                <th>Status</th>
                <th>Received</th>
                <th>Due</th>
                <th>Requested items</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {data.rfis.length === 0 && (
                <tr><td colSpan={8}><Empty title="No RFIs in the register" /></td></tr>
              )}
              {data.rfis.map((r: any) => (
                <tr key={r.id} className="row-hover">
                  <td className="mono text-[10.5px]">{r.ref}</td>
                  <td className="text-[11.5px]">{r.bank_code}</td>
                  <td className="mono text-[10px] text-[var(--muted)]">{truncate(r.customer_token, 18)}</td>
                  <td><span className={statusClass(r.status)}>{titleCase(r.status)}</span></td>
                  <td className="text-[10.5px] text-[var(--muted)]">{dateOnly(r.created_at)}</td>
                  <td>
                    <div className="text-[10.5px]">{dateOnly(r.due_at)}</div>
                    <div className={`text-[9.5px] ${r.days_to_due < 0 ? "text-[#fda4af]" : r.days_to_due <= 3 ? "text-[#fcd34d]" : "text-[var(--muted)]"}`}>
                      {r.days_to_due < 0 ? `${Math.abs(r.days_to_due)}d overdue` : `${r.days_to_due}d left`}
                    </div>
                  </td>
                  <td className="max-w-[240px] text-[10px] text-[var(--muted)]">{r.requested_items.join(" · ")}</td>
                  <td className="text-right">
                    <Button size="sm" onClick={() => remind(r.id)} disabled={r.status === "submitted"}>
                      <BellRing size={10} /> Remind
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel title="SLA note" subtitle="How the ageing clock works">
        <p className="text-[11px] leading-relaxed text-[var(--muted)]">
          Due dates are set by the requesting authority when the RFI is raised. An institution that misses
          its date is surfaced here and in its compliance score (RFI responsiveness, 25% weight). Reminders
          are written to the hash-chained audit log, so escalation history is defensible.
        </p>
      </Panel>
    </div>
  );
}
