import { useId } from 'react';
import { BANK_MAP } from '../../data/banks';
import type { BankId } from '../../types';
import { cn } from '../../lib/utils';

export function LogoMark({ size = 34, className }: { size?: number; className?: string }) {
  const uid = useId().replace(/:/g, '');
  const gradientId = `kavach-mark-${uid}`;
  return (
    <svg
      width={Math.round(size * 0.93)}
      height={size}
      viewBox="0 0 40 44"
      fill="none"
      className={cn('shrink-0', className)}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradientId} x1="8" y1="4" x2="33" y2="40" gradientUnits="userSpaceOnUse">
          <stop stopColor="#1A9C87" />
          <stop offset="0.55" stopColor="#0E6F5E" />
          <stop offset="1" stopColor="#0A4339" />
        </linearGradient>
      </defs>
      <path
        d="M20 1.9 35.4 7.4v12.7c0 9.4-6.1 17.5-15.4 21.9C10.7 37.6 4.6 29.5 4.6 20.1V7.4L20 1.9Z"
        fill={`url(#${gradientId})`}
      />
      <path
        d="M20 4.2 33.2 8.9v11.2c0 8.3-5.3 15.4-13.2 19.3-7.9-3.9-13.2-11-13.2-19.3V8.9L20 4.2Z"
        stroke="rgba(248,237,210,0.34)"
        strokeWidth="1"
      />
      <path
        d="M12.2 15.9 20 21.3l7.8-5.4M20 21.3v10"
        stroke="#F6E8C8"
        strokeWidth="1.65"
        strokeLinecap="round"
        opacity="0.94"
      />
      <circle cx="12.2" cy="15.9" r="2.65" fill="#F6E8C8" />
      <circle cx="27.8" cy="15.9" r="2.65" fill="#F6E8C8" />
      <circle cx="20" cy="31.9" r="2.65" fill="#F6E8C8" />
      <circle cx="20" cy="21.3" r="2.35" fill="#E2AE4D" />
    </svg>
  );
}

interface LogoProps {
  dark?: boolean;
  compact?: boolean;
  size?: number;
  className?: string;
  wordmarkClassName?: string;
}

export function Logo({ dark = false, compact = false, size = 32, className, wordmarkClassName }: LogoProps) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark size={size} />
      {!compact ? (
        <span
          className={cn(
            'text-[20px] font-extrabold leading-none tracking-[-0.045em]',
            dark ? 'text-[#f7f3e8]' : 'text-ink',
            wordmarkClassName,
          )}
        >
          Kavach<span className={dark ? 'text-gold-300' : 'text-brand-700'}>KYC</span>
        </span>
      ) : null}
    </span>
  );
}

const BANK_MARK_SIZES = {
  sm: 'size-8 rounded-[10px] text-[15px]',
  md: 'size-10 rounded-[12px] text-[18px]',
  lg: 'size-12 rounded-[14px] text-[21px]',
} as const;

export function BankMark({
  bankId,
  size = 'md',
  className,
}: {
  bankId: BankId;
  size?: keyof typeof BANK_MARK_SIZES;
  className?: string;
}) {
  const bank = BANK_MAP[bankId];
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center font-display font-semibold leading-none text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.22),0_6px_14px_-8px_rgba(10,32,27,0.55)]',
        BANK_MARK_SIZES[size],
        className,
      )}
      style={{ backgroundColor: bank.color }}
      aria-hidden="true"
    >
      {bank.mark}
    </span>
  );
}

export function CustomerAvatar({
  initials,
  size = 'md',
  className,
}: {
  initials: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const sizes = {
    sm: 'size-8 text-[11px]',
    md: 'size-10 text-[13px]',
    lg: 'size-12 text-[15px]',
  } as const;
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#245F53] to-[#0A2C25] font-bold tracking-[0.02em] text-gold-100 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.16)]',
        sizes[size],
        className,
      )}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}

export function TokenChip({
  value,
  tone = 'light',
  className,
}: {
  value: string;
  tone?: 'light' | 'dark' | 'gold';
  className?: string;
}) {
  return (
    <code
      className={cn(
        'inline-flex items-center rounded-lg px-2 py-1 font-mono text-[11px] font-medium tracking-[0.01em]',
        tone === 'light' && 'bg-ink/[0.055] text-ink-soft',
        tone === 'dark' && 'bg-white/[0.08] text-gold-100',
        tone === 'gold' && 'bg-gold-100 text-gold-600',
        className,
      )}
    >
      {value}
    </code>
  );
}
