import { useState } from "react";
import {
  Ban,
  Check,
  Clock,
  Globe,
  Loader2,
  Lock,
  Network,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { api, type ApiError } from "../../lib/api";
import { useApi } from "../../lib/hooks";
import { rel, titleCase } from "../../lib/format";
import { Empty, Panel, Spinner, Stat, useToast } from "../../components/ui";

const scopeLabel = (portal: string) => (portal === "all" ? "bank + FIU-IND" : portal === "bank" ? "the bank portal" : "the FIU-IND portal");

export function AdminAccess() {
  const { data, loading, reload } = useApi<any>("/api/admin/access");
  const toast = useToast();
  const [form, setForm] = useState({ cidr: "", portal: "all", label: "" });
  const [busy, setBusy] = useState<string | null>(null);

  if (loading && !data) return <Spinner label="Reading the perimeter…" />;
  if (!data) return null;

  const pending = data.requests.filter((r: any) => r.status === "pending");
  const decided = data.requests.filter((r: any) => r.status !== "pending");
  const active = data.entries.filter((e: any) => e.active);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy("add");
    try {
      await api("/api/admin/access/allowlist", { body: form });
      toast.push(`${form.cidr} can now open ${scopeLabel(form.portal)}`, "ok");
      setForm({ cidr: "", portal: "all", label: "" });
      await reload(true);
    } catch (err) {
      toast.push(`Could not allow: ${(err as ApiError).message}`, "err");
    } finally {
      setBusy(null);
    }
  };

  const revoke = async (id: number, cidr: string) => {
    setBusy(`revoke-${id}`);
    try {
      await api(`/api/admin/access/allowlist/${id}/revoke`, { method: "POST" });
      toast.push(`${cidr} is out of the perimeter`, "ok");
      await reload(true);
    } catch (err) {
      toast.push(`Could not revoke: ${(err as ApiError).message}`, "err");
    } finally {
      setBusy(null);
    }
  };

  const decide = async (id: number, action: "approve" | "deny", who: string) => {
    setBusy(`${action}-${id}`);
    try {
      await api(`/api/admin/access/requests/${id}/${action}`, {
        body: { note: action === "approve" ? "Approved from the FIU-IND console" : "Declined by FIU-IND" },
      });
      toast.push(
        action === "approve" ? `${who} can sign in now` : `${who} stays outside the perimeter`,
        action === "approve" ? "ok" : "info"
      );
      await reload(true);
    } catch (err) {
      toast.push(`Could not decide: ${(err as ApiError).message}`, "err");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.14em] text-[var(--muted)]">Perimeter</p>
          <h1 className="mt-1 text-[24px] font-semibold tracking-tight">Access control</h1>
          <p className="mt-1 max-w-2xl text-[11.5px] leading-relaxed text-[var(--muted)]">
            The bank and FIU-IND portals only answer approved addresses. Anyone else can raise a request here;
            approval puts their address on the list immediately.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-[var(--line)] bg-white/[0.03] px-3 py-2">
          <Globe size={14} className="text-[var(--accent)]" />
          <div className="leading-tight">
            <div className="text-[10px] uppercase tracking-wider text-[var(--muted)]">You are calling from</div>
            <div className="mono text-[12px]">{data.ip}</div>
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Allow-listed" value={active.length} sub="addresses or blocks" icon={<ShieldCheck size={14} />} />
        <Stat
          label="Pending requests"
          value={pending.length}
          sub={pending.length ? "waiting on you" : "nothing waiting"}
          tone={pending.length ? "high" : "low"}
          icon={<Clock size={14} />}
        />
        <Stat label="Decided" value={decided.length} sub="approved or denied" icon={<Lock size={14} />} />
      </div>

      <Panel
        title="Access requests"
        subtitle="Anyone outside the perimeter can ask; only FIU-IND can grant"
        action={
          <button className="btn btn-sm" onClick={() => reload(true)}>
            Refresh
          </button>
        }
        flush
      >
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Requester</th>
                <th>Address</th>
                <th>Portal</th>
                <th>Reason</th>
                <th>Status</th>
                <th className="text-right">Decision</th>
              </tr>
            </thead>
            <tbody>
              {data.requests.length === 0 && (
                <tr>
                  <td colSpan={6}>
                    <Empty title="No requests yet" hint="Blocked visitors can request access from the sign-in screen." />
                  </td>
                </tr>
              )}
              {data.requests.map((r: any) => (
                <tr key={r.id} className="row-hover">
                  <td>
                    <div className="text-[12px] font-medium">{r.name}</div>
                    <div className="mono text-[10px] text-[var(--muted)]">{r.email}</div>
                  </td>
                  <td className="mono text-[11px]">{r.ip}</td>
                  <td className="text-[11px]">{r.bank_code || titleCase(r.portal)}</td>
                  <td className="max-w-[220px] text-[10.5px] text-[var(--muted)]">{r.reason || "—"}</td>
                  <td>
                    <span
                      className={
                        r.status === "pending"
                          ? "pill"
                          : r.status === "approved"
                            ? "pill pill-low"
                            : "pill pill-critical"
                      }
                    >
                      {titleCase(r.status)}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center justify-end gap-1.5">
                      {r.status === "pending" ? (
                        <>
                          <button
                            className="btn btn-sm btn-primary"
                            disabled={busy === `approve-${r.id}`}
                            onClick={() => decide(r.id, "approve", r.name)}
                          >
                            {busy === `approve-${r.id}` ? <Loader2 size={12} className="spin" /> : <Check size={12} />}
                            Approve
                          </button>
                          <button
                            className="btn btn-sm btn-danger"
                            disabled={busy === `deny-${r.id}`}
                            onClick={() => decide(r.id, "deny", r.name)}
                          >
                            <X size={12} /> Deny
                          </button>
                        </>
                      ) : (
                        <span className="text-[10.5px] text-[var(--muted)]">
                          {r.decided_by || "—"} · {rel(r.decided_at)}
                        </span>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <Panel title="Allow list" subtitle="Exact addresses or CIDR blocks" flush>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Address</th>
                  <th>Scope</th>
                  <th>Label</th>
                  <th>Added by</th>
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {data.entries.map((e: any) => (
                  <tr key={e.id} className={e.active ? "row-hover" : "opacity-50"}>
                    <td className="mono text-[11.5px]">{e.cidr}</td>
                    <td className="text-[11px]">{e.portal === "all" ? "bank + FIU" : e.portal}</td>
                    <td className="text-[10.5px] text-[var(--muted)]">{e.label || "—"}</td>
                    <td className="mono text-[10px] text-[var(--muted)]">{e.added_by}</td>
                    <td className="text-right">
                      {e.active ? (
                        <button
                          className="btn btn-sm btn-danger"
                          disabled={busy === `revoke-${e.id}`}
                          onClick={() => revoke(e.id, e.cidr)}
                        >
                          <Trash2 size={12} /> Revoke
                        </button>
                      ) : (
                        <span className="pill">revoked</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel title="Allow an address" subtitle="Granted immediately, audited permanently">
          <form onSubmit={add} className="space-y-2.5">
            <label className="block">
              <span className="label">Address or CIDR</span>
              <input
                className="input mono"
                placeholder="203.0.113.7 or 10.0.0.0/24"
                value={form.cidr}
                onChange={(e) => setForm({ ...form, cidr: e.target.value })}
                required
              />
            </label>
            <label className="block">
              <span className="label">Portal scope</span>
              <select
                className="select"
                value={form.portal}
                onChange={(e) => setForm({ ...form, portal: e.target.value })}
              >
                <option value="all">Bank + FIU-IND</option>
                <option value="bank">Bank only</option>
                <option value="admin">FIU-IND only</option>
              </select>
            </label>
            <label className="block">
              <span className="label">Label</span>
              <input
                className="input"
                placeholder="HDFC AML desk — Mumbai"
                value={form.label}
                onChange={(e) => setForm({ ...form, label: e.target.value })}
              />
            </label>
            <button className="btn btn-primary w-full py-2" disabled={busy === "add"}>
              {busy === "add" ? <Loader2 size={14} className="spin" /> : <Plus size={14} />} Allow address
            </button>
          </form>

          <div className="mt-4 space-y-2 border-t border-[var(--line)] pt-3 text-[10.5px] leading-relaxed text-[var(--muted)]">
            <p className="flex items-start gap-1.5">
              <Network size={12} className="mt-0.5 shrink-0 text-[var(--accent)]" />
              The client address is read from the last proxy hop, so a spoofed forwarding header cannot walk
              through the list.
            </p>
            <p className="flex items-start gap-1.5">
              <ShieldAlert size={12} className="mt-0.5 shrink-0 text-[var(--medium)]" />
              Revoking takes effect on the next request — live sessions are cut off mid-flight.
            </p>
            <p className="flex items-start gap-1.5">
              <Ban size={12} className="mt-0.5 shrink-0 text-[var(--critical)]" />
              Every block, approval and revoke lands in the security log with the address attached.
            </p>
          </div>
        </Panel>
      </div>
    </div>
  );
}
