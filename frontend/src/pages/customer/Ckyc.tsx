import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Building2,
  Check,
  Download,
  FileText,
  Fingerprint,
  Home,
  Loader2,
  ScanFace,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import clsx from "clsx";
import { api, download, type ApiError } from "../../lib/api";
import { useApi } from "../../lib/hooks";
import { dt, rel, titleCase } from "../../lib/format";
import { FaceCapture } from "../../components/FaceCapture";
import { Panel, Spinner, useToast } from "../../components/ui";

const STATES = [
  "Andhra Pradesh", "Assam", "Bihar", "Chhattisgarh", "Delhi", "Goa", "Gujarat", "Haryana",
  "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra",
  "Odisha", "Punjab", "Rajasthan", "Tamil Nadu", "Telangana", "Uttar Pradesh", "Uttarakhand",
  "West Bengal",
];

const STEPS = [
  { key: "personal", label: "Personal", icon: <UserRound size={14} /> },
  { key: "address", label: "Address", icon: <Home size={14} /> },
  { key: "documents", label: "Documents", icon: <FileText size={14} /> },
  { key: "face", label: "Face check", icon: <ScanFace size={14} /> },
  { key: "review", label: "Review", icon: <BadgeCheck size={14} /> },
] as const;

const emptyPersonal = {
  full_name: "",
  dob: "",
  gender: "F",
  father_name: "",
  mother_name: "",
  marital_status: "single",
  occupation: "salaried",
  income_band: "10-25L",
  pep: false,
  tax_residency: "IN",
};

const emptyAddress = {
  line1: "",
  line2: "",
  city: "",
  state: "Karnataka",
  pin: "",
  proof_type: "aadhaar",
  same_as_permanent: true,
};

export function CustomerCkyc() {
  const { data, loading, reload } = useApi<any>("/api/ckyc");
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [personal, setPersonal] = useState<any>(emptyPersonal);
  const [address, setAddress] = useState<any>(emptyAddress);
  const [docs, setDocs] = useState({ pan: "", aadhaar_last4: "", address_proof_ref: "", consent_ckyc: false, consent_aadhaar: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!data) return;
    if (data.personal) setPersonal((p: any) => ({ ...p, ...data.personal }));
    if (data.address) setAddress((a: any) => ({ ...a, ...data.address }));
  }, [data]);

  const status = data?.status || "draft";
  const locked = status === "in_review" || status === "verified";

  const done = useMemo(() => {
    const steps = data?.steps || {};
    return { ...steps, review: status !== "draft" };
  }, [data, status]);

  const firstOpen = useMemo(() => {
    const idx = STEPS.findIndex((s) => !done[s.key]);
    return idx === -1 ? STEPS.length - 1 : idx;
  }, [done]);

  useEffect(() => {
    if (data && status === "draft") setStep(firstOpen);
  }, [data, status, firstOpen]);

  // registry acknowledgement lands a few seconds after submission
  useEffect(() => {
    if (status !== "in_review") return;
    const id = window.setInterval(() => reload(true), 3000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  if (loading && !data) return <Spinner label="Reading your CKYC record…" />;
  if (!data) return null;

  const saveStep = async (key: string, payload: any) => {
    setBusy(true);
    setError(null);
    try {
      await api("/api/ckyc/step", { body: { step: key, data: payload } });
      await reload(true);
      setStep((s) => Math.min(s + 1, STEPS.length - 1));
      toast.push(`${titleCase(key)} details stored in the CKYC vault`, "ok");
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setBusy(false);
    }
  };

  const runFace = async (template: string, motion: number) => {
    setError(null);
    await api("/api/ckyc/face", { body: { template, motion } });
    await reload(true);
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
    toast.push("Face verified — liveness and template matched", "ok");
  };

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await api("/api/ckyc/submit", { method: "POST" });
      await reload(true);
      toast.push("Submitted to CERSAI — your CKYC number is being issued", "ok");
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setBusy(false);
    }
  };

  const completed = STEPS.filter((s) => done[s.key]).length;
  const pct = Math.round((completed / STEPS.length) * 100);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.14em] text-[var(--muted)]">Central KYC</p>
          <h1 className="mt-1 text-[24px] font-semibold tracking-tight">CKYC record</h1>
          <p className="mt-1 max-w-2xl text-[11.5px] leading-relaxed text-[var(--muted)]">
            Do KYC once. CERSAI issues a 14-digit number, and every bank you hold can read it instead of
            running its own process again.
          </p>
        </div>
        <div className="rounded-xl border border-[var(--line)] bg-white/[0.03] px-3 py-2 text-right">
          <div className="text-[10px] uppercase tracking-wider text-[var(--muted)]">Status</div>
          <div
            className={clsx(
              "mono text-[12px]",
              status === "verified" ? "text-[var(--low)]" : status === "in_review" ? "text-[var(--medium)]" : "text-[var(--accent)]"
            )}
          >
            {status === "in_review" ? "with CERSAI" : titleCase(status)}
          </div>
          {data.ckyc_number && (
            <div className="mono mt-0.5 text-[10.5px] text-[var(--muted)]">{data.ckyc_number}</div>
          )}
        </div>
      </div>

      {/* progress */}
      <div className="panel p-4">
        <div className="flex flex-wrap items-center gap-2">
          {STEPS.map((s, i) => {
            const isDone = !!done[s.key];
            const isActive = i === step && !locked;
            return (
              <button
                key={s.key}
                onClick={() => !locked && setStep(i)}
                disabled={locked || (i > firstOpen && !isDone)}
                className={clsx(
                  "flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] transition",
                  isActive
                    ? "border-[var(--accent-line)] bg-[var(--accent-soft)] text-[var(--accent)]"
                    : isDone
                      ? "border-[var(--line)] bg-white/[0.04] text-[var(--text)]"
                      : "border-[var(--line)] text-[var(--muted)]",
                  "disabled:opacity-60"
                )}
              >
                {isDone ? <Check size={13} className="text-[var(--low)]" /> : s.icon}
                {s.label}
              </button>
            );
          })}
          <div className="ml-auto flex items-center gap-2">
            <div className="h-1.5 w-28 overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${pct}%` }} />
            </div>
            <span className="mono text-[10.5px] text-[var(--muted)]">{pct}%</span>
          </div>
        </div>
      </div>

      {status === "verified" && (
        <div className="panel border-[rgba(74,222,128,0.35)] bg-[rgba(74,222,128,0.07)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="grid h-9 w-9 place-items-center rounded-lg bg-[rgba(74,222,128,0.15)] text-[var(--low)]">
                <BadgeCheck size={18} />
              </div>
              <div>
                <div className="text-[13px] font-semibold text-[var(--low)]">CKYC issued · {data.ckyc_number}</div>
                <div className="text-[11px] text-[var(--muted)]">
                  Verified {rel(data.verified_at)} · reusable at {data.banks?.length || 0} linked bank(s). No bank
                  will ask you for these documents again.
                </div>
              </div>
            </div>
            <button
              className="btn btn-sm"
              onClick={() => download("/api/ckyc/certificate", `ckyc-${data.ckyc_number}.json`)}
            >
              <Download size={13} /> Download extract
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-[rgba(251,113,133,0.35)] bg-[rgba(251,113,133,0.1)] px-3 py-2 text-[11.5px] text-[#fda4af]">
          {error}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[1.55fr_1fr]">
        <Panel
          title={STEPS[step].label}
          subtitle={
            locked
              ? "Locked — the record is with the registry"
              : `Step ${step + 1} of ${STEPS.length} · saved to the sealed CKYC vault`
          }
        >
          {step === 0 && (
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                saveStep("personal", personal);
              }}
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block sm:col-span-2">
                  <span className="label">Full name (as on PAN)</span>
                  <input className="input" value={personal.full_name} onChange={(e) => setPersonal({ ...personal, full_name: e.target.value })} required />
                </label>
                <label className="block">
                  <span className="label">Date of birth</span>
                  <input className="input" type="date" value={personal.dob} onChange={(e) => setPersonal({ ...personal, dob: e.target.value })} required />
                </label>
                <label className="block">
                  <span className="label">Gender</span>
                  <select className="select" value={personal.gender} onChange={(e) => setPersonal({ ...personal, gender: e.target.value })}>
                    <option value="F">Female</option>
                    <option value="M">Male</option>
                    <option value="O">Other</option>
                  </select>
                </label>
                <label className="block">
                  <span className="label">Father's name</span>
                  <input className="input" value={personal.father_name} onChange={(e) => setPersonal({ ...personal, father_name: e.target.value })} required />
                </label>
                <label className="block">
                  <span className="label">Mother's name</span>
                  <input className="input" value={personal.mother_name} onChange={(e) => setPersonal({ ...personal, mother_name: e.target.value })} />
                </label>
                <label className="block">
                  <span className="label">Marital status</span>
                  <select className="select" value={personal.marital_status} onChange={(e) => setPersonal({ ...personal, marital_status: e.target.value })}>
                    {["single", "married", "divorced", "widowed"].map((v) => (
                      <option key={v} value={v}>{titleCase(v)}</option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="label">Occupation</span>
                  <select className="select" value={personal.occupation} onChange={(e) => setPersonal({ ...personal, occupation: e.target.value })}>
                    {["salaried", "self_employed", "business", "professional", "retired", "student", "homemaker", "other"].map((v) => (
                      <option key={v} value={v}>{titleCase(v)}</option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="label">Annual income</span>
                  <select className="select" value={personal.income_band} onChange={(e) => setPersonal({ ...personal, income_band: e.target.value })}>
                    {["<5L", "5-10L", "10-25L", "25-50L", "50L-1C", ">1C"].map((v) => (
                      <option key={v} value={v}>₹{v}</option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="label">Tax residency</span>
                  <select className="select" value={personal.tax_residency} onChange={(e) => setPersonal({ ...personal, tax_residency: e.target.value })}>
                    <option value="IN">India</option>
                    <option value="OTHER">Outside India</option>
                  </select>
                </label>
              </div>
              <label className="flex items-start gap-2 text-[11.5px] text-[var(--muted)]">
                <input type="checkbox" className="mt-0.5" checked={personal.pep} onChange={(e) => setPersonal({ ...personal, pep: e.target.checked })} />
                I am a politically exposed person, or related to one
              </label>
              <button className="btn btn-primary" disabled={busy || locked}>
                {busy ? <Loader2 size={14} className="spin" /> : <ArrowRight size={14} />} Save and continue
              </button>
            </form>
          )}

          {step === 1 && (
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                saveStep("address", address);
              }}
            >
              <label className="block">
                <span className="label">Address line 1</span>
                <input className="input" value={address.line1} onChange={(e) => setAddress({ ...address, line1: e.target.value })} required />
              </label>
              <label className="block">
                <span className="label">Address line 2</span>
                <input className="input" value={address.line2} onChange={(e) => setAddress({ ...address, line2: e.target.value })} />
              </label>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="block">
                  <span className="label">City</span>
                  <input className="input" value={address.city} onChange={(e) => setAddress({ ...address, city: e.target.value })} required />
                </label>
                <label className="block">
                  <span className="label">State</span>
                  <select className="select" value={address.state} onChange={(e) => setAddress({ ...address, state: e.target.value })}>
                    {STATES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="label">PIN</span>
                  <input className="input mono" value={address.pin} maxLength={6} onChange={(e) => setAddress({ ...address, pin: e.target.value.replace(/\D/g, "") })} required />
                </label>
              </div>
              <label className="block">
                <span className="label">Address proof</span>
                <select className="select" value={address.proof_type} onChange={(e) => setAddress({ ...address, proof_type: e.target.value })}>
                  {["aadhaar", "passport", "driving_licence", "voter_id", "utility_bill", "bank_statement", "rent_agreement"].map((v) => (
                    <option key={v} value={v}>{titleCase(v)}</option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-2 text-[11.5px] text-[var(--muted)]">
                <input type="checkbox" checked={address.same_as_permanent} onChange={(e) => setAddress({ ...address, same_as_permanent: e.target.checked })} />
                Permanent address is the same
              </label>
              <button className="btn btn-primary" disabled={busy || locked}>
                {busy ? <Loader2 size={14} className="spin" /> : <ArrowRight size={14} />} Save and continue
              </button>
            </form>
          )}

          {step === 2 && (
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                saveStep("documents", docs);
              }}
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="label">PAN</span>
                  <input
                    className="input mono uppercase"
                    placeholder="ABCDE1234F"
                    maxLength={10}
                    value={docs.pan}
                    onChange={(e) => setDocs({ ...docs, pan: e.target.value.toUpperCase() })}
                    required
                  />
                </label>
                <label className="block">
                  <span className="label">Aadhaar · last 4 digits</span>
                  <input
                    className="input mono"
                    placeholder="4821"
                    maxLength={4}
                    value={docs.aadhaar_last4}
                    onChange={(e) => setDocs({ ...docs, aadhaar_last4: e.target.value.replace(/\D/g, "") })}
                    required
                  />
                </label>
              </div>
              <label className="block">
                <span className="label">Address proof reference</span>
                <input className="input mono" placeholder="BESCOM-2026-11" value={docs.address_proof_ref} onChange={(e) => setDocs({ ...docs, address_proof_ref: e.target.value })} />
              </label>
              <div className="space-y-2 rounded-lg border border-[var(--line)] bg-white/[0.02] p-3">
                <label className="flex items-start gap-2 text-[11.5px] leading-relaxed text-[var(--muted)]">
                  <input type="checkbox" className="mt-0.5" checked={docs.consent_ckyc} onChange={(e) => setDocs({ ...docs, consent_ckyc: e.target.checked })} required />
                  I consent to my KYC record being shared with CERSAI and read by banks I hold accounts with.
                </label>
                <label className="flex items-start gap-2 text-[11.5px] leading-relaxed text-[var(--muted)]">
                  <input type="checkbox" className="mt-0.5" checked={docs.consent_aadhaar} onChange={(e) => setDocs({ ...docs, consent_aadhaar: e.target.checked })} />
                  I consent to Aadhaar-based verification of the last four digits.
                </label>
              </div>
              <p className="text-[10.5px] text-[var(--muted)]">
                The PAN is tokenised on arrival — this platform stores the token and a mask, never the number.
              </p>
              <button className="btn btn-primary" disabled={busy || locked}>
                {busy ? <Loader2 size={14} className="spin" /> : <ArrowRight size={14} />} Save and continue
              </button>
            </form>
          )}

          {step === 3 && (
            <div className="space-y-3">
              {done.face ? (
                <div className="rounded-lg border border-[rgba(74,222,128,0.35)] bg-[rgba(74,222,128,0.08)] p-3 text-[12px] text-[var(--low)]">
                  Face verified · similarity {Math.round((data.face_score || 0) * 100)}% · liveness{" "}
                  {data.face?.liveness ?? "—"}
                </div>
              ) : (
                <FaceCapture mode={data.face?.mode === "match" ? "verify" : "enrol"} seed={data.personal?.full_name || "ckyc"} onCapture={runFace} />
              )}
              <p className="text-[10.5px] leading-relaxed text-[var(--muted)]">
                In-person verification is mandatory for CKYC. The check runs on this device: only a 64-bit
                template hash is compared, and the liveness score is stored with the record.
              </p>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-3">
              <div className="grid gap-2 sm:grid-cols-2">
                {[
                  ["Name", data.personal?.full_name],
                  ["Date of birth", data.personal?.dob],
                  ["Father's name", data.personal?.father_name],
                  ["Occupation", titleCase(data.personal?.occupation || "")],
                  ["Address", [data.address?.line1, data.address?.city, data.address?.pin].filter(Boolean).join(", ")],
                  ["Address proof", titleCase(data.address?.proof_type || "")],
                  ["PAN", data.documents?.pan_masked],
                  ["Aadhaar", data.documents?.aadhaar_masked],
                  ["Face", done.face ? `verified · ${Math.round((data.face_score || 0) * 100)}%` : "pending"],
                  ["PEP", data.personal?.pep ? "Yes" : "No"],
                ].map(([k, v]) => (
                  <div key={k as string} className="panel-flat px-3 py-2">
                    <div className="text-[10px] uppercase tracking-wider text-[var(--muted)]">{k}</div>
                    <div className="text-[12px]">{v || "—"}</div>
                  </div>
                ))}
              </div>
              {status === "draft" ? (
                <button className="btn btn-primary" onClick={submit} disabled={busy}>
                  {busy ? <Loader2 size={14} className="spin" /> : <ShieldCheck size={14} />} Submit to CERSAI
                </button>
              ) : (
                <div className="rounded-lg border border-[var(--line)] bg-white/[0.02] p-3 text-[11.5px] text-[var(--muted)]">
                  {status === "in_review" ? (
                    <span className="flex items-center gap-2 text-[var(--medium)]">
                      <Loader2 size={13} className="spin" /> Submitted {rel(data.submitted_at)} — waiting for the
                      registry acknowledgement.
                    </span>
                  ) : (
                    <span className="flex items-center gap-2 text-[var(--low)]">
                      <Check size={13} /> Verified {dt(data.verified_at)} · CKYC {data.ckyc_number}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {step > 0 && !locked && (
            <button className="btn btn-sm mt-3" onClick={() => setStep(step - 1)}>
              <ArrowLeft size={12} /> Back
            </button>
          )}
        </Panel>

        <div className="space-y-4">
          <Panel title="How CKYC works" subtitle="One record, every bank">
            <ol className="space-y-3">
              {[
                ["You complete the record once", "Personal details, address, documents and an in-person face check."],
                ["The institution verifies", "Your bank attests the details and uploads to CERSAI."],
                ["CERSAI issues a number", "A 14-digit CKYC identifier, starting 4001 for individuals."],
                ["Every bank reads it", "No repeat KYC, no re-uploading documents, no Re-KYC queue."],
              ].map(([title, text], i) => (
                <li key={title} className="flex gap-2.5">
                  <span className="mono mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border border-[var(--accent-line)] bg-[var(--accent-soft)] text-[10px] text-[var(--accent)]">
                    {i + 1}
                  </span>
                  <div>
                    <div className="text-[12px] font-medium">{title}</div>
                    <div className="text-[10.5px] leading-relaxed text-[var(--muted)]">{text}</div>
                  </div>
                </li>
              ))}
            </ol>
          </Panel>

          <Panel title="Your linked banks" subtitle="What each one can see">
            <div className="space-y-2">
              {(data.banks || []).map((b: any) => (
                <div key={b.code} className="flex items-center justify-between rounded-lg border border-[var(--line)] bg-white/[0.02] px-2.5 py-2">
                  <div className="flex items-center gap-2">
                    <Building2 size={13} className="text-[var(--muted)]" />
                    <div>
                      <div className="text-[11.5px]">{b.name}</div>
                      <div className="mono text-[9.5px] text-[var(--muted)]">
                        {status === "verified" ? data.ckyc_number : "no CKYC yet"}
                      </div>
                    </div>
                  </div>
                  <span className={clsx("pill", b.kyc_status === "verified" ? "pill-low" : "pill-medium")}>
                    {titleCase(b.kyc_status)}
                  </span>
                </div>
              ))}
            </div>
          </Panel>

          <div className="panel p-3.5">
            <div className="flex items-start gap-2 text-[10.5px] leading-relaxed text-[var(--muted)]">
              <Fingerprint size={13} className="mt-0.5 shrink-0 text-[var(--accent)]" />
              Your CKYC body is sealed in the platform's CKYC vault. Banks receive the number and status — the
              details stay encrypted, and the face template never leaves this device.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
