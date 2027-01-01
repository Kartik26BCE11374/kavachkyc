import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, Scale, ShieldCheck, Landmark } from 'lucide-react';
import { Logo } from '../components/brand/Brand';
import { buttonClasses } from '../components/ui/Button';

const PORTAL_LINKS = [
  { to: '/customer', label: 'Customer portal', icon: ShieldCheck },
  { to: '/bank', label: 'Principal Officer desk', icon: Landmark },
  { to: '/admin', label: 'FIU-IND oversight', icon: Scale },
];

export function NotFound() {
  return (
    <div className="bg-paper-grain flex min-h-dvh flex-col items-center justify-center px-5 py-16 text-ink">
      <Link to="/" aria-label="KavachKYC home" className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40">
        <Logo size={34} wordmarkClassName="text-[22px]" />
      </Link>

      <div className="mt-10 w-full max-w-[560px] rounded-[28px] border border-line bg-[#fffefb] p-7 text-center shadow-card sm:p-10">
        <p className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-brand-700">404 · token unresolved</p>
        <p className="mt-3 font-display text-[76px] font-medium leading-none tracking-[-0.05em] text-ink">404</p>
        <h1 className="mt-4 font-display text-[28px] font-medium leading-tight tracking-[-0.025em] text-ink">
          This route isn’t on the ledger.
        </h1>
        <p className="mx-auto mt-3 max-w-[400px] text-[13.5px] leading-[1.7] text-muted">
          The page you tried to reach doesn’t exist — or it was never meant to hold data in the first place. Try one of the three
          portals below.
        </p>

        <div className="mt-7 flex flex-col gap-2.5 text-left">
          {PORTAL_LINKS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className="group flex items-center gap-3 rounded-2xl border border-line bg-paper/40 px-4 py-3 transition hover:border-brand-300 hover:bg-brand-50/60"
              >
                <span className="flex size-9 items-center justify-center rounded-xl bg-white text-brand-700 shadow-soft">
                  <Icon className="size-4" strokeWidth={2.1} />
                </span>
                <span className="flex-1 text-[13px] font-bold text-ink">{item.label}</span>
                <ArrowUpRight className="size-4 text-faint transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-brand-700" />
              </Link>
            );
          })}
        </div>

        <div className="mt-7 flex items-center justify-center">
          <Link to="/" className={buttonClasses('secondary', 'md')}>
            <ArrowLeft className="size-4" /> Back to the overview
          </Link>
        </div>
      </div>

      <p className="mt-8 max-w-[420px] text-center text-[11.5px] leading-relaxed text-faint">
        KavachKYC is an independent concept demo. No real customer data is stored here.
      </p>
    </div>
  );
}
