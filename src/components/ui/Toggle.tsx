import { cn } from '../../lib/utils';

interface ToggleProps {
  checked: boolean;
  onChange: () => void;
  label: string;
  disabled?: boolean;
  size?: 'md' | 'sm';
}

export function Toggle({ checked, onChange, label, disabled = false, size = 'md' }: ToggleProps) {
  const isSmall = size === 'sm';
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      disabled={disabled}
      className={cn(
        'relative inline-flex shrink-0 items-center rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/45 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
        isSmall ? 'h-5 w-9' : 'h-6 w-11',
        checked ? 'bg-brand-600' : 'bg-ink/15 hover:bg-ink/20',
      )}
    >
      <span
        className={cn(
          'inline-block transform rounded-full bg-white shadow-[0_2px_5px_rgba(10,32,27,0.25)] transition-transform duration-200',
          isSmall ? 'size-4' : 'size-[18px]',
          checked ? (isSmall ? 'translate-x-[19px]' : 'translate-x-[23px]') : isSmall ? 'translate-x-0.5' : 'translate-x-[3px]',
        )}
      />
    </button>
  );
}
