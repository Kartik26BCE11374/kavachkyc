import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../../lib/utils';

export type BadgeTone =
  | 'neutral'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'gold'
  | 'dark'
  | 'outline'
  | 'violet'
  | 'teal';

const TONES: Record<BadgeTone, string> = {
  neutral: 'bg-ink/[0.055] text-ink-soft',
  success: 'bg-brand-50 text-brand-700',
  warning: 'bg-warn-soft text-warn',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
  gold: 'bg-gold-100 text-gold-600',
  dark: 'bg-forest-900 text-gold-100',
  outline: 'border border-line-strong bg-white/70 text-ink-soft',
  violet: 'bg-[#EFECF8] text-[#51438D]',
  teal: 'bg-[#E4F4F0] text-[#0E6B5C]',
};

const DOT_TONES: Record<BadgeTone, string> = {
  neutral: 'bg-ink/40',
  success: 'bg-brand-500',
  warning: 'bg-gold-500',
  danger: 'bg-danger',
  info: 'bg-info',
  gold: 'bg-gold-500',
  dark: 'bg-gold-300',
  outline: 'bg-ink/40',
  violet: 'bg-[#6F5FBD]',
  teal: 'bg-brand-500',
};

interface BadgeProps {
  tone?: BadgeTone;
  dot?: boolean;
  pulse?: boolean;
  icon?: LucideIcon;
  children: ReactNode;
  className?: string;
}

export function Badge({ tone = 'neutral', dot = false, pulse = false, icon: Icon, children, className }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold leading-none tracking-[0.01em]',
        TONES[tone],
        className,
      )}
    >
      {dot ? (
        <span className="relative flex size-1.5">
          {pulse ? <span className={cn('absolute inline-flex size-full animate-ping rounded-full opacity-60', DOT_TONES[tone])} /> : null}
          <span className={cn('relative inline-flex size-1.5 rounded-full', DOT_TONES[tone])} />
        </span>
      ) : null}
      {Icon ? <Icon className="size-3" strokeWidth={2.4} aria-hidden="true" /> : null}
      {children}
    </span>
  );
}
