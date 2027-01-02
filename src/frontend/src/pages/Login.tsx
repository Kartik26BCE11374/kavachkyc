import { useEffect, useState } from "react";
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
import clsx from "clsx";

const PORTALS: { key: Role; label: string; icon: React.ReactNode; blurb: string; home: string }[] = [
  {
    key: "customer",
    label: "Customer",
    icon: <UserRound size={15} />,
    blurb: "Masked KYC status across every bank you hold, plus granular DPDP consent.",
    home: "/app/customer",
  },
  {
    key: "bank",
    label: "Bank / Principal Officer",
    icon: <Building2 size={15} />,
    blurb: "Live AML alerts, dynamic thresholds, registry controls and Section 12A packages.",
    home: "/app/bank",
  },
  {
    key: "admin",
    label: "FIU-IND Oversight",
    icon: <Landmark size={15} />,
    blurb: "Consortium compliance scores and RFI ageing — without a single byte of PII.",
    home: "/app/admin",
  },
];

const PILLARS = [
  { icon: <Fingerprint size={15} />, title: "Tokenised by default", text: "PAN, VPA and account numbers exist only as HMAC-SHA256 tokens on the platform." },
  { icon: <Lock size={15} />, title: "Bank-held vaults", text: "Raw KYC is sealed with a per-bank key. The platform can store it, never read it." },
  { icon: <Zap size={15} />, title: "Cross-bank correlation", text: "Split transfers surface because tokens join — not because raw data is shared." },
];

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
    if (user) navigate(user.role === "customer" ? "/app/customer" : user.role === "bank" ? "/app/bank" : "/app/admin", { replace: true });
  }, [user, navigate]);

  const pick = (p: Role) => {
    setPortal(p);
    setError(null);
    const first =
      p === "customer" ? demo?.customer?.[0] : p === "bank" ? demo?.bank?.[0] : demo?.admin?.[0];
    if (first) setEmail(first.email);
  };

  const home = (u: User) =>
    u.role === "customer" ? "/app/customer" : u.role === "bank" ? "/app/bank" : "/app/admin";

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
          : e.message || "Face verification failed",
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

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_0.95fr]">
      {/* brand side */}
      <div className="relative hidden flex-col justify-between overflow-hidden border-r border-[var(--line)] p-10 lg:flex">
        <div className="grid-lines pointer-events-none absolute inset-0 opacity-60" />
        <div className="pointer-events-none absolute -left-24 top-10 h-72 w-72 rounded-full bg-[#22d3ee]/10 blur-3xl" />
        <div className="pointer-events-none absolute -right-16 bottom-0 h-80 w-80 rounded-full bg-[#818cf8]/10 blur-3xl" />

        <div className="relative">
          <div className="flex items-center gap-2.5">
            <div className="grid h-10 w-10 place-items-center rounded-xl border border-[#22d3ee]/40 bg-[#22d3ee]/10">
              <ShieldCheck size={19} className="text-[#22d3ee]" />
            </div>
            <div className="leading-tight">
              <div className="text-[15px] font-bold tracking-tight">KavachKYC</div>
              <div className="text-[10px] uppercase tracking-[0.18em] text-[var(--muted)]">Blind KYC fabric · RegTech</div>
            </div>
          </div>

          <h1 className="mt-14 max-w-xl text-[42px] font-bold leading-[1.08] tracking-tight">
            <span className="text-gradient">Banks stay blind.</span>
            <br />
            Laundering doesn't hide.
          </h1>
          <p className="mt-5 max-w-lg text-[14px] leading-relaxed text-[#a8b8cd]">
            Three isolated portals over one tokenised fabric. Customers see their masked KYC and own their
            consent. Banks see live cross-bank risk on metadata alone. FIU-IND sees the consortium —
            never a customer.
          </p>

          <div className="mt-9 space-y-3.5">
            {PILLARS.map((p) => (
              <div key={p.title} className="flex gap-3">
                <div className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-[var(--line)] bg-white/[0.04] text-[#22d3ee]">
                  {p.icon}
                </div>
                <div>
                  <div className="text-[12.5px] font-semibold">{p.title}</div>
                  <div className="text-[11.5px] leading-relaxed text-[var(--muted)]">{p.text}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="relative grid grid-cols-3 gap-3">
          {[
            ["4", "banks connected"],
            ["12", "tokenised subjects"],
            ["0", "raw fields central"],
          ].map(([v, l]) => (
            <div key={l} className="rounded-xl border border-[var(--line)] bg-white/[0.025] px-3 py-2.5">
              <div className="mono text-[20px] font-semibold text-[#22d3ee]">{v}</div>
              <div className="text-[10px] uppercase tracking-wider text-[var(--muted)]">{l}</div>
            </div>
          ))}
        </div>
      </div>

      {/* form side */}
      <div className="flex items-center justify-center p-5 sm:p-10">
        <div className="w-full max-w-[430px]">
          <div className="mb-6 flex items-center gap-2 lg:hidden">
            <ShieldCheck size={18} className="text-[#22d3ee]" />
            <span className="text-[15px] font-bold">KavachKYC</span>
          </div>

          <h2 className="text-[22px] font-semibold tracking-tight">
            {mode === "register" ? "Create your KavachKYC account" : "Sign in to your portal"}
          </h2>
          <p className="mt-1 text-[12.5px] text-[var(--muted)]">
            {mode === "register"
              ? "Register once, enrol your face, then see your masked KYC across every bank you link."
              : "Each portal is a separate trust boundary with its own role guard."}
          </p>

          <div className="mt-5 grid grid-cols-3 gap-1.5">
            {PORTALS.map((p) => (
              <button
                key={p.key}
                onClick={() => pick(p.key)}
                className={clsx(
                  "flex flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-[11px] font-medium transition",
                  portal === p.key
                    ? "border-[#22d3ee]/45 bg-[#22d3ee]/10 text-[#67e8f9]"
                    : "border-[var(--line)] text-[var(--muted)] hover:text-[var(--text)]"
                )}
              >
                {p.icon}
                {p.label.split(" ")[0]}
              </button>
            ))}
          </div>
          <p className="mt-2 min-h-[32px] text-[11.5px] leading-relaxed text-[var(--muted)]">
            {PORTALS.find((p) => p.key === portal)?.blurb}
          </p>

          {face ? (
            <div className="mt-4 rounded-xl border border-[var(--line-strong)] bg-white/[0.025] p-4">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <div className="text-[13px] font-semibold">
                    {face.face.enrolled ? "Verify it is you" : "Enrol your face"}
                  </div>
                  <div className="mono text-[10.5px] text-[var(--muted)]">
                    {face.user.email} ·{" "}
                    {face.face.enrolled
                      ? "template on file"
                      : mode === "register"
                        ? "new account · enrolment"
                        : "first sign-in"}
                  </div>
                </div>
                <button
                  type="button"
                  className="text-[11px] text-[var(--muted)] hover:text-[var(--text)]"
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
              <p className="mt-3 flex items-start gap-1.5 text-[10.5px] leading-relaxed text-[var(--muted)]">
                <ScanFace size={11} className="mt-0.5 shrink-0" />
                {face.face.enrolled
                  ? "A password alone cannot open this portal. The session is only minted after the face step."
                  : "Your face is turned into a 64-bit template now and matched on every future sign-in. No photograph leaves this device."}
              </p>
            </div>
          ) : blocked ? (
            <div className="mt-4 rounded-xl border border-[rgba(251,113,133,0.35)] bg-[rgba(251,113,133,0.07)] p-4">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-[#fda4af]">
                <ShieldAlert size={15} /> This network is not on the allow list
              </div>
              <p className="mt-1.5 text-[11.5px] leading-relaxed text-[#cbd5e1]">
                The {blocked.portal === "admin" ? "FIU-IND" : "bank"} portal only answers approved addresses.
                Your address <span className="mono text-[#fda4af]">{blocked.ip}</span> is not approved yet.
                Ask FIU-IND for access and it will be granted from the oversight portal.
              </p>

              {reqState === "sent" || blocked.pending ? (
                <div className="mt-3 rounded-lg border border-[var(--line)] bg-black/20 p-3">
                  <div className="flex items-center gap-2 text-[12px] text-[var(--medium)]">
                    <Clock size={13} /> Request submitted — waiting for FIU-IND approval
                  </div>
                  <div className="mt-1 text-[11px] text-[var(--muted)]">
                    This page checks every few seconds. You can also sign in again once you are approved.
                  </div>
                  <button type="button" className="btn btn-sm mt-2" onClick={checkApproval}>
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
                  <button type="submit" className="btn btn-primary w-full py-2" disabled={reqState === "sending"}>
                    {reqState === "sending" ? <Loader2 size={14} className="spin" /> : <Send size={14} />}
                    Request access
                  </button>
                </form>
              )}

              <button
                type="button"
                className="mt-3 text-[11px] text-[var(--muted)] underline-offset-2 hover:text-[var(--text)] hover:underline"
                onClick={() => {
                  setBlocked(null);
                  setReqState("idle");
                }}
              >
                Back to sign in
              </button>
            </div>
          ) : mode === "register" ? (
            <form onSubmit={submitRegister} className="mt-4 space-y-3">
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
              <p className="text-[10.5px] leading-relaxed text-[var(--muted)]">
                Only masks leave this form: the PAN is stored as XXXXXX{reg.pan.slice(-4) || "----"} and your email as
                a token. The next step is the camera, which enrols your face template.
              </p>

              {regError && (
                <div className="rounded-lg border border-[rgba(251,113,133,0.35)] bg-[rgba(251,113,133,0.1)] px-3 py-2 text-[11.5px] text-[#fda4af]">
                  {regError}
                </div>
              )}

              <button type="submit" disabled={regBusy} className="btn btn-primary w-full py-2.5">
                {regBusy ? "Creating account…" : "Register and enrol face"}
                {!regBusy && <ScanFace size={15} />}
              </button>
              <button
                type="button"
                className="w-full text-[11px] text-[var(--muted)] underline-offset-2 hover:text-[var(--text)] hover:underline"
                onClick={() => {
                  setMode("signin");
                  setRegError(null);
                }}
              >
                I already have an account — sign in
              </button>
            </form>
          ) : (
            <form onSubmit={submit} className="mt-4 space-y-3">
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
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--muted)] hover:text-[var(--text)]"
                  aria-label={show ? "Hide password" : "Show password"}
                >
                  {show ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </label>

            {error && (
              <div className="rounded-lg border border-[rgba(251,113,133,0.35)] bg-[rgba(251,113,133,0.1)] px-3 py-2 text-[11.5px] text-[#fda4af]">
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
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#22d3ee]/35 bg-[#22d3ee]/[0.07] py-2 text-[11.5px] font-medium text-[#67e8f9] transition hover:bg-[#22d3ee]/15"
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
                className="w-full text-[11px] text-[var(--muted)] underline-offset-2 hover:text-[var(--text)] hover:underline"
                onClick={() => setBlocked({ ip: "this device", portal })}
              >
                Not on the allow list? Request access
              </button>
            )}
          </form>
          )}

          {accounts.length > 0 && (
            <div className="mt-5 rounded-xl border border-[var(--line)] bg-white/[0.02] p-3">
              <div className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--muted)]">
                <CheckCircle2 size={11} className="text-[#4ade80]" /> Demo accounts · password {demo?.password}
              </div>
              <div className="space-y-1">
                {accounts.map((a) => (
                  <button
                    key={a.email}
                    onClick={() => setEmail(a.email)}
                    className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left transition hover:bg-white/5"
                  >
                    <span className="text-[11.5px]">{a.name}</span>
                    <span className="mono text-[10.5px] text-[var(--muted)]">{a.email}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <p className="mt-4 flex items-center gap-1.5 text-[10.5px] text-[var(--muted)]">
            <Lock size={10} /> Rate-limited · lockout after 5 failures · every sign-in is hash-chained.
          </p>
        </div>
      </div>
    </div>
  );
}
