import { useState } from "react";
import {
  ArrowRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  Fingerprint,
  KeyRound,
  Landmark,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wallet,
} from "lucide-react";
import { api } from "../../lib/api";
import { useApi } from "../../lib/hooks";
import { useAuth } from "../../lib/auth";
import { inr, kycClass, titleCase, dateOnly, truncate } from "../../lib/format";
import { Button, Field, Modal, Panel, Progress, Spinner, Stat, useToast } from "../../components/ui";
import { LiveTicker } from "../../components/LiveTicker";

export function CustomerOverview() {
  const { user } = useAuth();
  const { data, loading, reload } = useApi<any>("/api/customer/overview");
  const [rekycBank, setRekycBank] = useState<string | null>(null);
  const [form, setForm] = useState({ address: "", mobile: "", occupation: "Salaried" });
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  if (loading && !data) return <Spinner label="Decrypting your vault view…" />;
  if (!data) return null;

  const { profile, links, summary, privacy_ledger, tx_stats } = data;
  const tickerRows = (data.live_txns || []).map((t: any, i: number) => ({
    key: `${t.ref}-${i}`,
    direction: t.direction,
    amount: t.amount,
    channel: t.channel,
    bank_code: t.bank_code,
    customer_name: profile.display_name,
    counterparty: t.counterparty_vpa_masked,
    at: t.ts,
  }));

  const submitRekyc = async () => {
    if (!rekycBank) return;
    setBusy(true);
    try {
      const res = await api<any>("/api/customer/rekyc", {
        body: { bank_code: rekycBank, ...form },
      });
      toast.push(res.message, "ok");
      setRekycBank(null);
      setForm({ address: "", mobile: "", occupation: "Salaried" });
      reload(true);
    } catch (e: any) {
      toast.push(e.message, "err");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.14em] text-[var(--muted)]">Data principal console</p>
          <h1 className="mt-1 text-[24px] font-semibold tracking-tight">
            Namaste, {profile.display_name.split(" ")[0]}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-[11.5px] text-[var(--muted)]">
            <span className="mono rounded bg-white/5 px-1.5 py-0.5 text-[10.5px]">{truncate(profile.token, 22)}</span>
            <span>{profile.pan_masked}</span>
            <span>·</span>
            <span>{profile.mobile_masked}</span>
            <span>·</span>
            <span>{profile.city}</span>
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-[var(--line)] bg-white/[0.03] px-3 py-2">
          <ShieldCheck size={15} className="text-[#4ade80]" />
          <div className="leading-tight">
            <div className="text-[11px] font-semibold">Privacy mode: sealed</div>
            <div className="text-[10px] text-[var(--muted)]">0 raw fields held centrally</div>
          </div>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Banks linked" value={summary.banks_linked} sub="One token, many institutions" icon={<Building2 size={14} />} />
        <Stat label="KYC verified" value={summary.verified} sub="Live with all linked banks" tone="low" icon={<CheckCircle2 size={14} />} />
        <Stat
          label="Needs your action"
          value={summary.action_needed}
          sub={summary.action_needed ? "Re-KYC due on some accounts" : "Nothing pending"}
          tone={summary.action_needed ? "medium" : "low"}
          icon={<CalendarClock size={14} />}
        />
        <Stat label="Consents active" value={summary.consents_active} sub="You control each purpose" icon={<KeyRound size={14} />} />
      </div>

      <LiveTicker initial={tickerRows} />

      <div className="grid gap-5 xl:grid-cols-[1.55fr_1fr]">
        <Panel title="Your KYC across banks" subtitle="Masked view — full attributes stay inside each bank's vault">
          {links.length === 0 && (
            <div className="rounded-xl border border-dashed border-[var(--line-strong)] bg-white/[0.02] px-5 py-8 text-center">
              <div className="mx-auto grid h-10 w-10 place-items-center rounded-xl border border-[var(--line)] bg-white/[0.04] text-[var(--muted)]">
                <Landmark size={16} />
              </div>
              <div className="mt-3 text-[13px] font-semibold">No bank has linked your token yet</div>
              <p className="mx-auto mt-1 max-w-[420px] text-[11.5px] leading-relaxed text-[var(--muted)]">
                Give your token <span className="mono text-[var(--text)]">{profile.token}</span> to a participating bank
                when you open or refresh an account. The bank sends only the masked KYC view back here — your
                documents never leave its vault.
              </p>
            </div>
          )}
          <div className="space-y-3">
            {links.map((l: any) => {
              const pct = l.days_to_expiry === null ? 0 : Math.max(0, Math.min(100, (l.days_to_expiry / 365) * 100));
              const urgent = l.kyc_status !== "verified";
              return (
                <div key={l.bank_code} className="panel-flat p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="grid h-10 w-10 place-items-center rounded-xl border border-[var(--line)] bg-white/[0.04] text-[11px] font-bold">
                        {l.bank_code.slice(0, 2)}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-[13px] font-semibold">{l.bank_name}</span>
                          <span className={kycClass(l.kyc_status)}>{titleCase(l.kyc_status)}</span>
                        </div>
                        <div className="mono mt-1 text-[11px] text-[var(--muted)]">
                          {l.account_masked} · {l.bank_kind}
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1">
                          {l.verified_fields.map((f: string) => (
                            <span key={f} className="rounded bg-white/5 px-1.5 py-0.5 text-[9.5px] text-[var(--muted)]">
                              {f}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] uppercase tracking-wider text-[var(--muted)]">Valid till</div>
                      <div className="mono text-[12px]">{dateOnly(l.kyc_expiry)}</div>
                      {l.days_to_expiry !== null && (
                        <div className={`mt-1 text-[10.5px] ${l.days_to_expiry < 30 ? "text-[#fbbf24]" : "text-[var(--muted)]"}`}>
                          {l.days_to_expiry >= 0 ? `${l.days_to_expiry} days left` : `${Math.abs(l.days_to_expiry)} days overdue`}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="mt-3">
                    <Progress value={pct} tone={urgent ? "var(--medium)" : "var(--low)"} />
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-1 text-[10.5px] text-[var(--muted)]">
                      <Lock size={10} /> Vault blob sealed · last reviewed {dateOnly(l.last_reviewed_at)}
                    </span>
                    <Button
                      size="sm"
                      variant={urgent ? "primary" : "default"}
                      onClick={() => {
                        setRekycBank(l.bank_code);
                        setForm({ address: "", mobile: "", occupation: "Salaried" });
                      }}
                    >
                      <RefreshCw size={11} /> {urgent ? "Complete Re-KYC" : "Update details"}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </Panel>

        <div className="space-y-5">
          <Panel title="Privacy ledger" subtitle="What the platform actually holds about you">
            <div className="space-y-3 text-[12px]">
              <Row icon={<Fingerprint size={13} />} label="Tokenised attributes" value={`${summary.tokenised_attributes} identifiers`} />
              <Row icon={<Lock size={13} />} label="Encrypted vault blobs" value={`${privacy_ledger.vault_blobs} sealed`} />
              <Row icon={<ShieldCheck size={13} />} label="Raw fields centrally" value="0" tone="low" />
              <Row
                icon={<Sparkles size={13} />}
                label="Cross-bank correlation"
                value={privacy_ledger.cross_bank_correlation ? "Active (consented)" : "Off"}
                tone={privacy_ledger.cross_bank_correlation ? "low" : "medium"}
              />
              <Row icon={<CalendarClock size={13} />} label="Retention window" value={`${privacy_ledger.retention_years} years`} />
              <div className="rounded-lg border border-[var(--line)] bg-white/[0.02] p-2.5 text-[10.5px] leading-relaxed text-[var(--muted)]">
                {privacy_ledger.encryption}. Even a full dump of the platform database reveals tokens and
                amounts — never your PAN, address or account number.
              </div>
            </div>
          </Panel>

          <Panel title="Your activity footprint" subtitle="Tokenised metadata held about you">
            <div className="space-y-2.5">
              {tx_stats.length === 0 && <p className="text-[12px] text-[var(--muted)]">No activity yet.</p>}
              {tx_stats.map((s: any) => (
                <div key={s.bank_code} className="flex items-center justify-between text-[12px]">
                  <span className="flex items-center gap-2">
                    <Wallet size={12} className="text-[var(--muted)]" />
                    {s.bank_code}
                  </span>
                  <span className="mono text-[var(--muted)]">
                    {s.n} txns · {inr(s.total)}
                  </span>
                </div>
              ))}
            </div>
            <a
              href="/app/customer/activity"
              className="mt-3 inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--accent)]"
            >
              Open full activity <ArrowRight size={11} />
            </a>
          </Panel>
        </div>
      </div>

      <Modal open={!!rekycBank} onClose={() => setRekycBank(null)} title={`Re-KYC · ${rekycBank ?? ""}`}>
        <p className="mb-4 text-[12px] leading-relaxed text-[var(--muted)]">
          These fields are encrypted with the bank's own key and written straight into their vault.
          The platform never receives the plaintext — it only flips your status to “in review”.
        </p>
        <div className="space-y-3">
          <Field label="Current address">
            <input className="input" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Flat, street, city, PIN" />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Mobile">
              <input className="input" maxLength={10} value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value.replace(/\D/g, "") })} placeholder="10-digit number" />
            </Field>
            <Field label="Occupation">
              <select className="select" value={form.occupation} onChange={(e) => setForm({ ...form, occupation: e.target.value })}>
                {["Salaried", "Self-employed", "Professional", "Business", "Retired"].map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <Button onClick={() => setRekycBank(null)}>Cancel</Button>
            <Button variant="primary" loading={busy} disabled={form.address.length < 4 || form.mobile.length !== 10} onClick={submitRekyc}>
              Submit to {rekycBank}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function Row({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: string; tone?: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-[var(--line)] pb-2 last:border-0 last:pb-0">
      <span className="flex items-center gap-2 text-[var(--muted)]">
        {icon} {label}
      </span>
      <span
        className="mono text-[11.5px] font-medium"
        style={{ color: tone === "low" ? "var(--low)" : tone === "medium" ? "var(--medium)" : "var(--text)" }}
      >
        {value}
      </span>
    </div>
  );
}
