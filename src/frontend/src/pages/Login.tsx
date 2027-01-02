import { Suspense, lazy, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Fingerprint,
  Landmark,
  Loader2,
  Lock,
  ScanFace,
  ShieldAlert,
  ShieldCheck,
  Send,
  UserPlus,
  UserRound,
  Zap,
} from "lucide-react";
import { useAuth, type FaceChallenge, type Role, type User } from "../lib/auth";
import { api, type ApiError } from "../lib/api";
import { FaceCapture } from "../components/FaceCapture";
import { Scene } from "../components/Scene";
import { Counter, useTilt } from "../lib/motion";
import clsx from "clsx";

const NetworkField = lazy(() => import("../components/viz/NetworkField"));

const PORTALS: { key: Role; label: string; short: string; icon: React.ReactNode; blurb: string; home: string }[] = [
  {
    key: "customer",
    label: "Customer",
    short: "Customer",
    icon: <UserRound size={16} />,
    blurb: "Masked KYC status across every bank you hold, plus granular DPDP consent.",
    home: "/app/customer",
  },
  {
    key: "bank",
    label: "Bank / Principal Officer",
    short: "Bank",
    icon: <Building2 size={16} />,
    blurb: "Live AML alerts, dynamic thresholds, registry controls and Section 12A packages.",
    home: "/app/bank",
  },
  {
    key: "admin",
    label: "FIU-IND Oversight",
    short: "FIU-IND",
    icon: <Landmark size={16} />,
    blurb: "Consortium compliance scores and RFI ageing — without a single byte of PII.",
    home: "/app/admin",
  },
];

const PILLARS = [
  {
    icon: <Fingerprint size={15} />,
    title: "Tokenised by default",
    text: "PAN, VPA and account numbers exist only as HMAC-SHA256 tokens on the platform.",
  },
  {
    icon: <Lock size={15} />,
    title: "Bank-held vaults",
    text: "Raw KYC is sealed with a per-bank key. The platform can store it, never read it.",
  },
  {
    icon: <Zap size={15} />,
    title: "Cross-bank correlation",
    text: "Split transfers surface because tokens join — not because raw data is shared.",
  },
];

const TRUST = ["DPDP Act 2023", "PMLA", "FIU-IND 12A", "CERSAI / CKYC", "RBI KYC MD"];

function PortalTile({
  active,
  icon,
  label,
  onClick,
}: {
  active: boolean;
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  const tilt = useTilt<HTMLButtonElement>(7);
  return (
    <button
      ref={tilt.ref}
      onPointerMove={tilt.onPointerMove}
      onPointerLeave={tilt.onPointerLeave}
      onClick={onClick}
      className={clsx(
        "group relative flex flex-col items-center gap-1.5 overflow-hidden rounded-2xl border px-2 py-3 transition-[transform,border-color,background,box-shadow] duration-500",
        active
          ? "border-[var(--accent-line)] bg-[var(--accent-soft)] shadow-[0_18px_40px_-24px_var(--accent-glow)]"
          : "border-[var(--line)] bg-white/[0.015] hover:border-[var(--line-2)]"
      )}
      style={{ transitionTimingFunction: "var(--ease-spring)" }}
      aria-pressed={active}
    >
      <span
        className={clsx(
          "absolute inset-x-3 -top-px h-px transition-opacity duration-500",
          active ? "opacity-100" : "opacity-0 group-hover:opacity-60"
        )}
        style={{ background: "linear-gradient(90deg, transparent, var(--accent), transparent)" }}
      />
      <span
        className={clsx(
          "transition-colors",
          active ? "text-[var(--accent)]" : "text-[var(--muted)] group-hover:text-[var(--text)]"
        )}
      >
        {icon}
      </span>
      <span className={clsx("text-[11px] font-semibold", active ? "text-[var(--text)]" : "text-[var(--muted)]")}>
        {label}
      </span>
    </button>
  );
}

export function Login() {
  const { login, completeFace, user } = useAuth();
  const navigate = useNavigate();
  // Demo build only: the password is shown on screen and documented in the README, and
  // the API no longer hands it out. A real deployment ships with demo mode off.
  const DEMO_PASSWORD = "demo1234";

  const [portal, setPortal] = useState<Role>("customer");
  const [email, setEmail] = useState("priya.sharma@example.com");
  const [password, setPassword] = useState(DEMO_PASSWORD);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [demo, setDemo] = useState<any>(null);
  const [face, setFace] = useState<FaceChallenge | null>(null);
  const [blocked, setBlocked] = useState<{ ip: string; portal: string; pending?: boolean } | null>(null);
  const [reqForm, setReqForm] = useState({ name: "", email: "", bank_code: "", reason: "" });
  const [reqState, setReqState] = useState<"idle" | "sending" | "sent" | "approved">("idle");
  const [reqError, setReqError] = useState<string | null>(null);
  const [mode, setMode] = useState<"signin" | "register">("signin");
  const [reg, setReg] = useState({ name: "", email: "", mobile: "", city: "", pan: "", password: "", confirm: "" });
  const [regError, setRegError] = useState<string | null>(null);
  const [regBusy, setRegBusy] = useState(false);

  useEffect(() => {
    api("/api/auth/demo-accounts").then(setDemo).catch(() => {});
  }, []);

  useEffect(() => {
    if (user)
      navigate(user.role === "customer" ? "/app/customer" : user.role === "bank" ? "/app/bank" : "/app/admin", {
        replace: true,
      });
  }, [user, navigate]);

  const pick = (p: Role) => {
    setPortal(p);
    setError(null);
    const first = p === "customer" ? demo?.customer?.[0] : p === "bank" ? demo?.bank?.[0] : demo?.admin?.[0];
    if (first) setEmail(first.email);
  };

  const home = (u: User) => (u.role === "customer" ? "/app/customer" : u.role === "bank" ? "/app/bank" : "/app/admin");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setBlocked(null);
    try {
      const res = await login(portal, email, password);
      if (res.kind === "face") {
        setFace(res.challenge);
        return;
      }
      navigate(home(res.user), { replace: true });
    } catch (err) {
      const e = err as ApiError;
      if (e.code === "ip_blocked" && e.payload) {
        setBlocked({ ip: e.payload.ip, portal: e.payload.portal || portal, pending: e.payload.pending });
        setReqForm((f) => ({ ...f, email: f.email || email }));
      } else {
        setError(e.message || "Sign-in failed");
      }
    } finally {
      setBusy(false);
    }
  };

  const runFace = async (template: string, motion: number) => {
    if (!face) return;
    try {
      const u = await completeFace(face, template, motion);
      navigate(home(u), { replace: true });
    } catch (err) {
      const e = err as ApiError;
      const left = typeof e.payload?.attempts_left === "number" ? e.payload.attempts_left : null;
      setError(
        e.code === "face_failed" && left !== null
          ? `Face did not match. ${left} attempt${left === 1 ? "" : "s"} left before a 5-minute lockout.`
          : e.message || "Face verification failed"
      );
      throw err;
    }
  };

  const submitRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError(null);
    if (reg.password !== reg.confirm) {
      setRegError("The two passwords do not match");
      return;
    }
    setRegBusy(true);
    try {
      const res = await api<{ challenge: string; face: FaceChallenge["face"]; user: User; ip: string }>(
        "/api/auth/register",
        {
          body: {
            name: reg.name,
            email: reg.email,
            password: reg.password,
            mobile: reg.mobile,
            city: reg.city || null,
            pan: reg.pan,
          },
        }
      );
      setFace({ stage: "face", challenge: res.challenge, face: res.face, user: res.user, ip: res.ip || "" });
      setError(null);
    } catch (err) {
      setRegError((err as ApiError).message || "Could not create the account");
    } finally {
      setRegBusy(false);
    }
  };

  const sendRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setReqState("sending");
    setReqError(null);
    try {
      await api("/api/access/requests", {
        body: {
          portal: blocked?.portal || portal,
          name: reqForm.name,
          email: reqForm.email,
          bank_code: reqForm.bank_code || null,
          reason: reqForm.reason || null,
        },
      });
      setReqState("sent");
      setBlocked((b) => (b ? { ...b, pending: true } : b));
    } catch (err) {
      setReqState("idle");
      setReqError((err as ApiError).message || "Could not send the request");
    }
  };

  const checkApproval = async () => {
    try {
      const res = await api<{ portals: Record<string, { allowed: boolean }> }>("/api/access/status");
      const target = blocked?.portal || portal;
      if (res.portals?.[target]?.allowed) {
        setReqState("approved");
        setBlocked(null);
      }
    } catch {
      /* keep waiting */
    }
  };

  useEffect(() => {
    if (!blocked?.pending) return;
    const id = window.setInterval(checkApproval, 8000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocked?.pending, blocked?.portal]);

  const accounts: { name: string; email: string }[] =
    portal === "customer" ? demo?.customer || [] : portal === "bank" ? demo?.bank || [] : demo?.admin || [];

  const activePortal = PORTALS.find((p) => p.key === portal)!;

  return (
    <div data-portal={portal} className="relative min-h-screen overflow-x-clip">
      <Scene />

      <div className="pointer-events-none absolute inset-0 z-0">
        <Suspense fallback={null}>
          <NetworkField className="absolute inset-0 h-full w-full" nodes={64} packets={30} opacity={0.85} />
        </Suspense>
        <div className="absolute inset-0 bg-gradient-to-b from-[rgba(4,6,10,0.35)] via-[rgba(4,6,10,0.55)] to-[rgba(4,6,10,0.92)]" />
      </div>

      <div className="relative z-10 mx-auto grid min-h-screen w-full max-w-[1580px] items-center gap-10 px-5 py-9 sm:px-8 lg:grid-cols-[1.06fr_0.94fr] lg:gap-14 lg:py-12">
        {/* narrative side */}
        <div className="relative order-2 lg:order-1">
          <div className="flex items-center gap-3">
            <div className="relative grid h-11 w-11 place-items-center rounded-2xl border border-[var(--accent-line)] bg-[var(--accent-soft)] shadow-[0_0_40px_-10px_var(--accent-glow)]">
              <span className="ring-pulse absolute inset-0 rounded-2xl border border-[var(--accent-line)]" />
              <ShieldCheck size={20} style={{ color: "var(--accent)" }} />
            </div>
            <div className="leading-tight">
              <div className="display text-[16px] font-bold tracking-tight">KavachKYC</div>
              <div className="text-[9.5px] uppercase tracking-[0.24em] text-[var(--faint)]">Blind KYC fabric · RegTech</div>
            </div>
            <div className="ml-auto hidden items-center gap-1.5 rounded-full border border-[var(--line)] bg-white/[0.025] px-2.5 py-1 text-[10px] text-[var(--muted)] sm:flex">
              <span className="live-dot" /> Consortium online
            </div>
          </div>

          <h1 className="display mt-8 max-w-[15ch] text-[33px] font-bold leading-[1.03] tracking-[-0.04em] sm:mt-9 sm:text-[46px] lg:mt-12 lg:text-[60px]">
            <span className="text-gradient">Banks stay blind.</span>
            <br />
            <span className="text-[var(--text)]">Laundering doesn't hide.</span>
          </h1>

          <p className="mt-5 max-w-lg text-[13.5px] leading-relaxed text-[var(--text-2)] sm:text-[14.5px]">
            Three isolated portals over one tokenised fabric. Customers see their masked KYC and own their consent.
            Banks see live cross-bank risk on metadata alone. FIU-IND sees the consortium — never a customer.
          </p>

          <div className="mt-8 hidden space-y-3 sm:block">
            {PILLARS.map((p) => (
              <div
                key={p.title}
                className="group flex gap-3 rounded-2xl border border-transparent px-1 py-1 transition-colors duration-300 hover:border-[var(--line)] hover:bg-white/[0.018] sm:px-2"
              >
                <div
                  className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-[var(--line)] bg-white/[0.03] transition-colors duration-300 group-hover:border-[var(--accent-line)]"
                  style={{ color: "var(--accent)" }}
                >
                  {p.icon}
                </div>
                <div className="min-w-0">
                  <div className="text-[12.5px] font-semibold">{p.title}</div>
                  <div className="text-[11.5px] leading-relaxed text-[var(--muted)]">{p.text}</div>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-7 grid max-w-lg grid-cols-3 gap-3 sm:mt-9">
            {[
              { v: 4, l: "banks connected" },
              { v: 12, l: "tokenised subjects" },
              { v: 0, l: "raw fields central" },
            ].map((s) => (
              <div key={s.l} className="rounded-2xl border border-[var(--line)] bg-white/[0.02] px-3 py-3 backdrop-blur-sm">
                <div className="mono text-[22px] font-semibold leading-none" style={{ color: "var(--accent)" }}>
                  <Counter value={s.v} />
                </div>
                <div className="mt-1.5 text-[9px] uppercase tracking-[0.12em] text-[var(--faint)]">{s.l}</div>
              </div>
            ))}
          </div>

          <div className="mt-7 flex flex-wrap items-center gap-x-4 gap-y-2">
            {TRUST.map((t) => (
              <span key={t} className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.1em] text-[var(--faint)]">
                <CheckCircle2 size={10} style={{ color: "var(--accent)" }} /> {t}
              </span>
            ))}
          </div>
        </div>

        {/* auth card */}
        <div className="order-1 lg:order-2">
          <div className="mb-4 flex items-center gap-2.5 lg:hidden">
            <div className="grid h-9 w-9 place-items-center rounded-xl border border-[var(--accent-line)] bg-[var(--accent-soft)]">
              <ShieldCheck size={17} style={{ color: "var(--accent)" }} />
            </div>
            <div className="leading-tight">
              <div className="display text-[14px] font-bold tracking-tight">KavachKYC</div>
              <div className="text-[8.5px] uppercase tracking-[0.2em] text-[var(--faint)]">Blind KYC fabric</div>
            </div>
            <span className="ml-auto flex items-center gap-1.5 rounded-full border border-[var(--line)] px-2 py-1 text-[9px] text-[var(--muted)]">
              <span className="live-dot" /> live
            </span>
          </div>
          <div
            className="panel relative mx-auto w-full max-w-[452px] overflow-hidden !rounded-[26px] p-5 sm:p-6"
            style={{ boxShadow: "0 60px 140px -70px #000, 0 0 0 1px rgba(255,255,255,0.04)" }}
          >
            <div
              className="pointer-events-none absolute -right-16 -top-24 h-56 w-56 rounded-full opacity-40 blur-3xl"
              style={{ background: "var(--accent-glow)" }}
            />

            <div className="relative">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="display text-[19px] font-semibold leading-tight tracking-tight">
                    {mode === "register" ? "Create your account" : "Sign in to your portal"}
                  </h2>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--muted)]">
                    {mode === "register"
                      ? "Register once, enrol your face, then see your masked KYC across every bank you link."
                      : "Each portal is a separate trust boundary with its own role guard."}
                  </p>
                </div>
                <div className="hidden h-9 items-center gap-1.5 rounded-full border border-[var(--line)] px-2.5 text-[9.5px] uppercase tracking-[0.1em] text-[var(--faint)] sm:flex">
                  <Lock size={10} /> TLS
                </div>
              </div>

              <div className="mt-5 grid grid-cols-3 gap-2">
                {PORTALS.map((p) => (
                  <PortalTile key={p.key} active={portal === p.key} icon={p.icon} label={p.short} onClick={() => pick(p.key)} />
                ))}
              </div>
              <p className="mt-2.5 min-h-[34px] text-[11px] leading-relaxed text-[var(--muted)]">{activePortal.blurb}</p>

              {face ? (
                <div className="mt-3 rounded-2xl border border-[var(--line-2)] bg-white/[0.02] p-3.5">
                  <div className="mb-3 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold">{face.face.enrolled ? "Verify it is you" : "Enrol your face"}</div>
                      <div className="mono truncate text-[10.5px] text-[var(--muted)]">
                        {face.user.email} ·{" "}
                        {face.face.enrolled ? "template on file" : mode === "register" ? "new account · enrolment" : "first sign-in"}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="shrink-0 rounded-lg px-1.5 py-1 text-[10.5px] text-[var(--muted)] transition hover:bg-white/5 hover:text-[var(--text)]"
                      onClick={() => {
                        setFace(null);
                        setError(null);
                        if (mode === "register") {
                          setMode("signin");
                          setReg({ name: "", email: "", mobile: "", city: "", pan: "", password: "", confirm: "" });
                        }
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                  <FaceCapture
                    mode={face.face.enrolled ? "verify" : "enrol"}
                    seed={face.user.email}
                    onCapture={runFace}
                    busy={busy}
                    error={error}
                  />
                </div>
              ) : blocked ? (
                <div className="mt-3 rounded-2xl border border-[rgba(251,113,133,0.35)] bg-[rgba(251,113,133,0.06)] p-3.5">
                  <div className="flex items-center gap-2 text-[12.5px] font-semibold text-[#fda4af]">
                    <ShieldAlert size={15} /> Network not on the allow list
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--text-2)]">
                    The {blocked.portal === "admin" ? "FIU-IND" : "bank"} portal only answers approved addresses. Your
                    address <span className="mono text-[#fda4af]">{blocked.ip}</span> is not approved yet. Ask FIU-IND for
                    access and it is granted from the oversight portal.
                  </p>

                  {reqState === "sent" || blocked.pending ? (
                    <div className="mt-3 rounded-xl border border-[var(--line)] bg-black/25 p-3">
                      <div className="flex items-center gap-2 text-[11.5px] text-[var(--medium)]">
                        <Clock size={13} /> Request submitted — waiting for approval
                      </div>
                      <div className="mt-1 text-[10.5px] leading-relaxed text-[var(--muted)]">
                        This page checks every few seconds. You can also sign in again once you are approved.
                      </div>
                      <button type="button" className="btn btn-sm mt-2.5" onClick={checkApproval}>
                        <Loader2 size={12} /> Check now
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={sendRequest} className="mt-3 space-y-2">
                      <div className="grid grid-cols-2 gap-2">
                        <label className="block">
                          <span className="label">Your name</span>
                          <input
                            className="input"
                            value={reqForm.name}
                            onChange={(e) => setReqForm({ ...reqForm, name: e.target.value })}
                            placeholder="Neha Kulkarni"
                            required
                          />
                        </label>
                        <label className="block">
                          <span className="label">Work email</span>
                          <input
                            className="input"
                            type="email"
                            value={reqForm.email}
                            onChange={(e) => setReqForm({ ...reqForm, email: e.target.value })}
                            placeholder="you@bank.in"
                            required
                          />
                        </label>
                      </div>
                      <label className="block">
                        <span className="label">Institution / desk</span>
                        <input
                          className="input"
                          value={reqForm.bank_code}
                          onChange={(e) => setReqForm({ ...reqForm, bank_code: e.target.value })}
                          placeholder="ICICI Bank — AML operations"
                        />
                      </label>
                      <label className="block">
                        <span className="label">Why do you need access?</span>
                        <input
                          className="input"
                          value={reqForm.reason}
                          onChange={(e) => setReqForm({ ...reqForm, reason: e.target.value })}
                          placeholder="Quarterly STR review"
                        />
                      </label>
                      {reqError && <div className="text-[11px] text-[#fda4af]">{reqError}</div>}
                      <button type="submit" className="btn btn-primary w-full py-2.5" disabled={reqState === "sending"}>
                        {reqState === "sending" ? <Loader2 size={14} className="spin" /> : <Send size={14} />}
                        Request access
                      </button>
                    </form>
                  )}

                  <button
                    type="button"
                    className="mt-3 text-[10.5px] text-[var(--muted)] transition hover:text-[var(--text)]"
                    onClick={() => {
                      setBlocked(null);
                      setReqState("idle");
                    }}
                  >
                    Back to sign in
                  </button>
                </div>
              ) : mode === "register" ? (
                <form onSubmit={submitRegister} className="mt-3 space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="label">Full name</span>
                      <input
                        className="input"
                        value={reg.name}
                        onChange={(e) => setReg({ ...reg, name: e.target.value })}
                        placeholder="Asha Menon"
                        autoComplete="name"
                        required
                      />
                    </label>
                    <label className="block">
                      <span className="label">Mobile</span>
                      <input
                        className="input"
                        value={reg.mobile}
                        onChange={(e) => setReg({ ...reg, mobile: e.target.value })}
                        placeholder="9845012345"
                        inputMode="numeric"
                        autoComplete="tel"
                        minLength={10}
                        maxLength={10}
                        required
                      />
                    </label>
                  </div>
                  <label className="block">
                    <span className="label">Email</span>
                    <input
                      className="input"
                      type="email"
                      value={reg.email}
                      onChange={(e) => setReg({ ...reg, email: e.target.value })}
                      placeholder="you@example.com"
                      autoComplete="email"
                      required
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="label">City</span>
                      <input
                        className="input"
                        value={reg.city}
                        onChange={(e) => setReg({ ...reg, city: e.target.value })}
                        placeholder="Bengaluru"
                        autoComplete="address-level2"
                      />
                    </label>
                    <label className="block">
                      <span className="label">PAN</span>
                      <input
                        className="input mono uppercase"
                        value={reg.pan}
                        onChange={(e) => setReg({ ...reg, pan: e.target.value.toUpperCase() })}
                        placeholder="ABCDE1234F"
                        maxLength={10}
                        pattern="[A-Z]{5}[0-9]{4}[A-Z]"
                        title="Ten characters, like ABCDE1234F"
                        required
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block">
                      <span className="label">Password</span>
                      <input
                        className="input"
                        type={show ? "text" : "password"}
                        value={reg.password}
                        onChange={(e) => setReg({ ...reg, password: e.target.value })}
                        autoComplete="new-password"
                        minLength={8}
                        required
                      />
                    </label>
                    <label className="block">
                      <span className="label">Confirm</span>
                      <input
                        className="input"
                        type={show ? "text" : "password"}
                        value={reg.confirm}
                        onChange={(e) => setReg({ ...reg, confirm: e.target.value })}
                        autoComplete="new-password"
                        minLength={8}
                        required
                      />
                    </label>
                  </div>
                  <p className="text-[10.5px] leading-relaxed text-[var(--faint)]">
                    Only masks leave this form: the PAN is stored as XXXXXX{reg.pan.slice(-4) || "----"} and your email as
                    a token. The next step is the camera, which enrols your face template.
                  </p>

                  {regError && (
                    <div className="rounded-xl border border-[rgba(251,113,133,0.35)] bg-[rgba(251,113,133,0.09)] px-3 py-2 text-[11px] text-[#fda4af]">
                      {regError}
                    </div>
                  )}

                  <button type="submit" disabled={regBusy} className="btn btn-primary w-full py-2.5">
                    {regBusy ? "Creating account…" : "Register and enrol face"}
                    {!regBusy && <ScanFace size={15} />}
                  </button>
                  <button
                    type="button"
                    className="w-full py-1 text-[10.5px] text-[var(--muted)] transition hover:text-[var(--text)]"
                    onClick={() => {
                      setMode("signin");
                      setRegError(null);
                    }}
                  >
                    I already have an account — sign in
                  </button>
                </form>
              ) : (
                <form onSubmit={submit} className="mt-3 space-y-3">
                  <label className="block">
                    <span className="label">Email</span>
                    <input
                      className="input"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      autoComplete="username"
                      required
                    />
                  </label>
                  <label className="block">
                    <span className="label">Password</span>
                    <div className="relative">
                      <input
                        className="input pr-10"
                        type={show ? "text" : "password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        autoComplete="current-password"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShow((s) => !s)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--muted)] transition hover:text-[var(--text)]"
                        aria-label={show ? "Hide password" : "Show password"}
                      >
                        {show ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>
                  </label>

                  {error && (
                    <div className="rounded-xl border border-[rgba(251,113,133,0.35)] bg-[rgba(251,113,133,0.09)] px-3 py-2 text-[11px] text-[#fda4af]">
                      {error}
                    </div>
                  )}

                  <button type="submit" disabled={busy} className="btn btn-primary w-full py-2.5">
                    {busy ? "Verifying…" : "Continue"}
                    {!busy && <ArrowRight size={15} />}
                  </button>
                  {portal === "customer" && (
                    <button
                      type="button"
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--accent-line)] bg-[var(--accent-soft)] py-2 text-[11.5px] font-medium transition hover:brightness-125"
                      style={{ color: "var(--accent)" }}
                      onClick={() => {
                        setMode("register");
                        setRegError(null);
                        setReg({ name: "", email: "", mobile: "", city: "", pan: "", password: "", confirm: "" });
                      }}
                    >
                      <UserPlus size={13} /> New customer? Register here
                    </button>
                  )}
                  {portal !== "customer" && (
                    <button
                      type="button"
                      className="w-full py-1 text-[10.5px] text-[var(--muted)] transition hover:text-[var(--text)]"
                      onClick={() => setBlocked({ ip: "this device", portal })}
                    >
                      Not on the allow list? Request access
                    </button>
                  )}
                </form>
              )}

              {accounts.length > 0 && (
                <div className="mt-4 rounded-2xl border border-[var(--line)] bg-white/[0.015] p-2.5">
                  <div className="mb-1.5 flex items-center gap-1.5 px-1 text-[9px] font-semibold uppercase tracking-[0.12em] text-[var(--faint)]">
                    <CheckCircle2 size={10} style={{ color: "var(--accent)" }} /> Demo accounts · password {DEMO_PASSWORD}
                  </div>
                  <div className="space-y-0.5">
                    {accounts.map((a) => (
                      <button
                        key={a.email}
                        onClick={() => setEmail(a.email)}
                        className="group flex w-full items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-left transition hover:bg-white/[0.045]"
                      >
                        <span className="truncate text-[11.5px]">{a.name}</span>
                        <span className="mono shrink-0 text-[10px] text-[var(--muted)] transition group-hover:text-[var(--accent)]">
                          {a.email}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <p className="mt-3.5 flex items-center gap-1.5 text-[10px] text-[var(--faint)]">
                <Lock size={10} /> Rate-limited · lockout after 5 failures · every sign-in is hash-chained.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
