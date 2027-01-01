import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronRight,
  LockKeyhole,
  Menu,
  RotateCcw,
  X,
} from 'lucide-react';
import { PORTALS, PORTAL_LIST, type PortalConfig, type PortalKey } from '../../config/portals';
import { useAppStore } from '../../store/AppStore';
import { useToast } from '../ui/Toast';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Overlay';
import { Logo } from '../brand/Brand';
import { cn } from '../../lib/utils';
import type { AppState } from '../../types';

function navBadgeValue(portal: PortalKey, badgeKey: 'alerts' | 'rfis' | undefined, state: AppState): number | null {
  if (!badgeKey) return null;
  if (portal === 'bank' && badgeKey === 'alerts') {
    const count = state.alerts.filter((alert) => alert.status === 'open' || alert.status === 'reviewing').length;
    return count || null;
  }
  if (portal === 'bank' && badgeKey === 'rfis') {
    const count = state.rfis.filter((rfi) => rfi.bankId === 'aranya' && rfi.status !== 'submitted').length;
    return count || null;
  }
  if (portal === 'admin' && badgeKey === 'rfis') {
    const count = state.rfis.filter((rfi) => rfi.status !== 'submitted').length;
    return count || null;
  }
  return null;
}

function SidebarContent({
  portal,
  onNavigate,
  onReset,
  onClose,
}: {
  portal: PortalConfig;
  onNavigate?: () => void;
  onReset: () => void;
  onClose?: () => void;
}) {
  const { state } = useAppStore();
  const Icon = portal.icon;

  return (
    <div className="flex h-full min-h-0 flex-col px-5 pb-5 pt-6">
      <div className="flex items-center justify-between px-1">
        <Link
          to={portal.route}
          onClick={onNavigate}
          className="rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-300/60"
          aria-label={`${portal.label} home`}
        >
          <Logo dark size={32} wordmarkClassName="text-[20px]" />
        </Link>
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="flex size-9 items-center justify-center rounded-xl border border-white/10 text-white/60 transition hover:bg-white/10 hover:text-white"
          >
            <X className="size-4" />
          </button>
        ) : null}
      </div>

      <div className="mt-7 flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.045] px-3 py-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-gold-400/15 text-gold-300">
          <Icon className="size-[18px]" strokeWidth={2} />
        </span>
        <div className="min-w-0">
          <p className="text-[9.5px] font-bold uppercase tracking-[0.17em] text-white/38">{portal.label}</p>
          <p className="mt-0.5 truncate text-[12.5px] font-bold text-white/92">{portal.persona.organisation}</p>
        </div>
      </div>

      <p className="mb-2.5 mt-7 px-3 text-[10px] font-bold uppercase tracking-[0.17em] text-white/32">Workspace</p>
      <nav className="flex flex-col gap-1" aria-label={`${portal.label} navigation`}>
        {portal.nav.map((item) => {
          const ItemIcon = item.icon;
          const badge = navBadgeValue(portal.key, item.badgeKey, state);
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(
                  'group flex h-[42px] items-center gap-3 rounded-[13px] px-3 text-[13px] font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-300/60',
                  isActive
                    ? 'bg-[#f5f1e5] text-forest-950 shadow-[0_10px_22px_-14px_rgba(0,0,0,0.7)]'
                    : 'text-white/60 hover:bg-white/[0.06] hover:text-white',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <ItemIcon
                    className={cn('size-[17px] shrink-0 transition-colors', isActive ? 'text-brand-700' : 'text-white/45 group-hover:text-white/80')}
                    strokeWidth={2.1}
                  />
                  <span className="truncate">{item.label}</span>
                  {badge !== null ? (
                    <span
                      className={cn(
                        'tabular ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-md px-1.5 text-[10.5px] font-bold',
                        isActive ? 'bg-forest-900/10 text-forest-900' : 'bg-white/[0.09] text-white/60',
                      )}
                    >
                      {badge}
                    </span>
                  ) : null}
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="mt-6 rounded-2xl border border-white/[0.07] bg-gradient-to-br from-white/[0.055] to-transparent p-3.5">
        <div className="flex items-center gap-2 text-gold-300">
          <LockKeyhole className="size-3.5" strokeWidth={2.2} />
          <span className="text-[10.5px] font-bold uppercase tracking-[0.14em]">Privacy by architecture</span>
        </div>
        <p className="mt-2 text-[11.5px] leading-[1.55] text-white/48">
          This portal reads tokens and aggregates only. Raw customer identifiers never enter the KavachKYC matching layer.
        </p>
      </div>

      <div className="mt-auto space-y-3 pt-5">
        <div className="flex items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.04] p-3">
          <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-gold-300 to-gold-500 text-[12px] font-extrabold text-forest-950">
            {portal.persona.initials}
          </span>
          <div className="min-w-0">
            <p className="truncate text-[12.5px] font-bold text-white/95">{portal.persona.name}</p>
            <p className="truncate text-[11px] text-white/45">{portal.persona.role}</p>
          </div>
        </div>
        <div className="flex items-center justify-between px-1">
          <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-white/28">Demo workspace</span>
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-semibold text-white/50 transition hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold-300/60"
          >
            <RotateCcw className="size-3" />
            Reset demo
          </button>
        </div>
      </div>
    </div>
  );
}

function PortalSwitcher({ portal }: { portal: PortalConfig }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    setOpen(false);
  }, [portal.key]);

  const CurrentIcon = portal.icon;

  return (
    <div className="relative" ref={wrapRef}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        className={cn(
          'flex h-10 items-center gap-2 rounded-xl border bg-white px-2.5 text-[12.5px] font-bold text-ink shadow-[0_1px_2px_rgba(15,33,28,0.04)] transition hover:border-line-strong sm:px-3',
          open ? 'border-brand-400 ring-4 ring-brand-500/10' : 'border-line',
        )}
      >
        <span className="flex size-6 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
          <CurrentIcon className="size-3.5" strokeWidth={2.2} />
        </span>
        <span className="hidden sm:inline">{portal.shortLabel}</span>
        <span className="sm:hidden">Portals</span>
        <ChevronDown className={cn('size-3.5 text-muted transition-transform', open && 'rotate-180')} />
      </button>

      {open ? (
        <div
          role="menu"
          aria-label="Switch portal"
          className="animate-modal-in absolute right-0 top-[calc(100%+9px)] z-50 w-[318px] origin-top-right overflow-hidden rounded-[20px] border border-line bg-[#fffefb] p-2 shadow-float"
        >
          <p className="px-2.5 pb-1.5 pt-2 text-[10px] font-bold uppercase tracking-[0.16em] text-faint">
            Switch isolated portal
          </p>
          {PORTAL_LIST.map((item) => {
            const ItemIcon = item.icon;
            const active = item.key === portal.key;
            return (
              <button
                key={item.key}
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  navigate(item.route);
                }}
                className={cn(
                  'flex w-full items-start gap-3 rounded-[14px] px-2.5 py-2.5 text-left transition',
                  active ? 'bg-paper' : 'hover:bg-paper/70',
                )}
              >
                <span
                  className={cn(
                    'mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl',
                    active ? 'bg-brand-700 text-white' : 'bg-ink/[0.055] text-ink-soft',
                  )}
                >
                  <ItemIcon className="size-[17px]" strokeWidth={2.1} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="text-[13px] font-bold text-ink">{item.label}</span>
                    {active ? <Check className="size-3.5 text-brand-700" strokeWidth={2.6} /> : null}
                  </span>
                  <span className="mt-0.5 block text-[11.5px] leading-[1.45] text-muted">{item.tagline}</span>
                </span>
              </button>
            );
          })}
          <div className="mt-1.5 border-t border-line px-1 pb-1 pt-2">
            <Link
              to="/"
              onClick={() => setOpen(false)}
              className="flex items-center justify-between rounded-xl px-2 py-2 text-[12px] font-semibold text-muted transition hover:bg-paper hover:text-ink"
            >
              Back to overview site
              <ArrowUpRight className="size-3.5" />
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function PortalShell() {
  const location = useLocation();
  const portalKey = location.pathname.startsWith('/customer')
    ? 'customer'
    : location.pathname.startsWith('/admin')
      ? 'admin'
      : 'bank';
  const portal = PORTALS[portalKey];
  const { resetDemo } = useAppStore();
  const { toast } = useToast();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);

  const activeNav = portal.nav.find((item) => item.to === location.pathname) ?? portal.nav[0];

  useEffect(() => {
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileOpen]);

  const confirmReset = () => {
    resetDemo();
    setResetOpen(false);
    toast({
      title: 'Demo workspace restored',
      description: 'Seeded alerts, consents, registry entries and RFIs are back to their original state.',
      tone: 'success',
    });
  };

  return (
    <div className="min-h-dvh bg-paper">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[272px] flex-col overflow-y-auto scrollbar-thin bg-forest-900 lg:flex">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[radial-gradient(280px_180px_at_20%_0%,rgba(220,169,74,0.15),transparent_70%)]" />
        <SidebarContent portal={portal} onReset={() => setResetOpen(true)} />
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-[90] lg:hidden">
          <div
            className="animate-overlay-in absolute inset-0 bg-forest-950/60 backdrop-blur-[3px]"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="animate-drawer-left relative z-10 flex h-full w-[300px] max-w-[86vw] flex-col overflow-y-auto scrollbar-thin bg-forest-900 shadow-float">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[radial-gradient(280px_180px_at_20%_0%,rgba(220,169,74,0.15),transparent_70%)]" />
            <SidebarContent
              portal={portal}
              onNavigate={() => setMobileOpen(false)}
              onReset={() => {
                setMobileOpen(false);
                setResetOpen(true);
              }}
              onClose={() => setMobileOpen(false)}
            />
          </aside>
        </div>
      ) : null}

      <div className="lg:pl-[272px]">
        <header className="sticky top-0 z-30 border-b border-line/80 bg-paper/88 backdrop-blur-md">
          <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6 lg:h-[72px] lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation"
                className="flex size-10 items-center justify-center rounded-xl border border-line bg-white text-ink shadow-[0_1px_2px_rgba(15,33,28,0.04)] transition hover:border-line-strong lg:hidden"
              >
                <Menu className="size-[18px]" />
              </button>
              <Link to={portal.route} className="rounded-lg md:hidden" aria-label={`${portal.label} home`}>
                <Logo size={27} wordmarkClassName="text-[18px]" />
              </Link>
              <div className="hidden min-w-0 items-center gap-1.5 text-[12.5px] md:flex">
                <span className="font-medium text-muted">KavachKYC</span>
                <ChevronRight className="size-3.5 text-faint" />
                <span className="font-medium text-muted">{portal.label}</span>
                <ChevronRight className="size-3.5 text-faint" />
                <span className="truncate font-bold text-ink">{activeNav?.label}</span>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              <span className="hidden items-center gap-2 rounded-full border border-brand-200/80 bg-brand-50 px-3 py-1.5 text-[11.5px] font-bold text-brand-800 xl:inline-flex">
                <span className="relative flex size-1.5">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-brand-500 opacity-60" />
                  <span className="relative inline-flex size-1.5 rounded-full bg-brand-500" />
                </span>
                Blind layer live
              </span>
              <PortalSwitcher portal={portal} />
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1480px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>

      <Modal open={resetOpen} onClose={() => setResetOpen(false)} size="sm" ariaLabel="Reset demo data">
        <div className="p-6 sm:p-7">
          <span className="flex size-11 items-center justify-center rounded-2xl bg-gold-100 text-gold-600">
            <RotateCcw className="size-5" strokeWidth={2.1} />
          </span>
          <h2 className="mt-4 font-display text-[24px] font-semibold leading-tight tracking-[-0.025em] text-ink">
            Reset the demo workspace?
          </h2>
          <p className="mt-2 text-[13px] leading-relaxed text-muted">
            This restores every seeded customer, alert, consent, registry entry and RFI. Any changes you made in all three
            portals will be cleared.
          </p>
          <div className="mt-6 flex justify-end gap-2.5">
            <Button variant="secondary" onClick={() => setResetOpen(false)}>
              Keep working
            </Button>
            <Button variant="danger" onClick={confirmReset}>
              Reset demo
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
