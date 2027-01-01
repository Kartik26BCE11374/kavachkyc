import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { cn } from '../../lib/utils';

type ToastTone = 'success' | 'info' | 'warn' | 'error';

interface ToastOptions {
  title: string;
  description?: string;
  tone?: ToastTone;
}

interface ToastItem extends Required<Pick<ToastOptions, 'title' | 'tone'>> {
  id: number;
  description?: string;
}

interface ToastContextValue {
  toast: (options: ToastOptions) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const TONE_STYLES: Record<ToastTone, { icon: typeof Info; wrap: string; bar: string }> = {
  success: { icon: CheckCircle2, wrap: 'bg-brand-50 text-brand-700', bar: 'bg-brand-600' },
  info: { icon: Info, wrap: 'bg-[#EAF0FA] text-[#2B4F8F]', bar: 'bg-[#2B4F8F]' },
  warn: { icon: AlertTriangle, wrap: 'bg-[#FBF2DE] text-[#92610F]', bar: 'bg-gold-500' },
  error: { icon: XCircle, wrap: 'bg-[#FBEAE7] text-danger', bar: 'bg-danger' },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const counter = useRef(0);
  const timers = useRef<Map<number, number>>(new Map());

  const dismiss = useCallback((id: number) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
    const timer = timers.current.get(id);
    if (timer) {
      window.clearTimeout(timer);
      timers.current.delete(id);
    }
  }, []);

  const toast = useCallback(
    (options: ToastOptions) => {
      counter.current += 1;
      const id = counter.current;
      const item: ToastItem = {
        id,
        title: options.title,
        description: options.description,
        tone: options.tone ?? 'success',
      };
      setItems((prev) => [...prev.slice(-3), item]);
      const timer = window.setTimeout(() => dismiss(id), 4800);
      timers.current.set(id, timer);
    },
    [dismiss],
  );

  useEffect(() => {
    const map = timers.current;
    return () => {
      map.forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-4 bottom-4 z-[130] flex flex-col items-end gap-2.5 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-[390px]"
        aria-live="polite"
        aria-atomic="false"
      >
        {items.map((item) => {
          const tone = TONE_STYLES[item.tone];
          const Icon = tone.icon;
          return (
            <div
              key={item.id}
              role="status"
              className="toast-enter pointer-events-auto relative w-full overflow-hidden rounded-2xl border border-line bg-white/95 p-3.5 pr-10 shadow-[0_16px_44px_-18px_rgba(8,31,26,0.35)] backdrop-blur"
            >
              <span className={cn('absolute inset-y-0 left-0 w-1', tone.bar)} />
              <div className="flex items-start gap-3">
                <span className={cn('mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full', tone.wrap)}>
                  <Icon className="size-[17px]" strokeWidth={2.2} />
                </span>
                <div className="min-w-0">
                  <p className="text-[13.5px] font-bold leading-5 text-ink">{item.title}</p>
                  {item.description ? (
                    <p className="mt-0.5 text-[12.5px] leading-[1.5] text-muted">{item.description}</p>
                  ) : null}
                </div>
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                className="absolute right-2.5 top-2.5 rounded-lg p-1.5 text-ink/35 transition hover:bg-ink/5 hover:text-ink"
                aria-label="Dismiss notification"
              >
                <X className="size-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
