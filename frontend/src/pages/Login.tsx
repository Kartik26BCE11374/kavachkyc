import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Fingerprint,
  Landmark,
  Lock,
  ShieldCheck,
  UserRound,
  Zap,
} from "lucide-react";
import { useAuth, type Role } from "../lib/auth";
import { api } from "../lib/api";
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
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const [portal, setPortal] = useState<Role>("customer");
  const [email, setEmail] = useState("priya.sharma@example.com");
  const [password, setPassword] = useState("demo1234");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [demo, setDemo] = useState<any>(null);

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

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const u = await login(portal, email, password);
      navigate(u.role === "customer" ? "/app/customer" : u.role === "bank" ? "/app/bank" : "/app/admin", {
        replace: true,
      });
    } catch (err: any) {
      setError(err.message || "Sign-in failed");
    } finally {
      setBusy(false);
    }
  };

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

          <h2 className="text-[22px] font-semibold tracking-tight">Sign in to your portal</h2>
          <p className="mt-1 text-[12.5px] text-[var(--muted)]">
            Each portal is a separate trust boundary with its own role guard.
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

          <form onSubmit={submit} className="mt-4 space-y-3">
            <label className="block">
              <span className="label">Work email</span>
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
          </form>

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
