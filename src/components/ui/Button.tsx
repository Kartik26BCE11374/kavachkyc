import type { ButtonHTMLAttributes } from 'react';
import { LoaderCircle } from 'lucide-react';
import { cn } from '../../lib/utils';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'ghost'
  | 'danger'
  | 'gold'
  | 'dark'
  | 'soft'
  | 'glass';

export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon' | 'icon-sm';

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-brand-700 text-white shadow-[0_12px_22px_-14px_rgba(11,90,77,0.95)] hover:bg-brand-800 active:bg-brand-900',
  secondary:
    'border border-line-strong bg-white text-ink shadow-[0_1px_0_rgba(15,33,28,0.03)] hover:border-ink/25 hover:bg-paper/70',
  ghost: 'text-ink-soft hover:bg-ink/[0.06] hover:text-ink',
  danger:
    'bg-danger text-white shadow-[0_12px_22px_-14px_rgba(185,71,55,0.9)] hover:bg-[#a43d2f] active:bg-[#8f3327]',
  gold: 'bg-gold-400 text-forest-950 shadow-[0_14px_26px_-14px_rgba(220,169,74,0.9)] hover:bg-gold-300 active:bg-gold-500',
  dark: 'bg-forest-900 text-[#f6f1e5] hover:bg-forest-800 active:bg-forest-950',
  soft: 'bg-brand-50 text-brand-800 hover:bg-brand-100',
  glass:
    'border border-white/15 bg-white/[0.06] text-[#f6f1e5] backdrop-blur-sm hover:border-white/25 hover:bg-white/[0.11]',
};

const SIZES: Record<ButtonSize, string> = {
  sm: 'h-8 gap-1.5 rounded-[10px] px-3 text-[12.5px]',
  md: 'h-10 gap-2 rounded-xl px-4 text-[13px]',
  lg: 'h-12 gap-2 rounded-[14px] px-5 text-[13.5px]',
  icon: 'size-10 rounded-xl',
  'icon-sm': 'size-8 rounded-[10px]',
};

export function buttonClasses(
  variant: ButtonVariant = 'primary',
  size: ButtonSize = 'md',
  className?: string,
): string {
  return cn(
    'inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap font-semibold transition-all duration-150 active:translate-y-px disabled:pointer-events-none disabled:opacity-45',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/45 focus-visible:ring-offset-2 focus-visible:ring-offset-white',
    VARIANTS[variant],
    SIZES[size],
    className,
  );
}

export function Spinner({ className }: { className?: string }) {
  return <LoaderCircle className={cn('size-4 animate-spin', className)} aria-hidden="true" />;
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  children,
  loading = false,
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClasses(variant, size, className)}
      disabled={disabled || loading}
      {...rest}
    >
      {loading ? <Spinner /> : null}
      {children}
    </button>
  );
}
