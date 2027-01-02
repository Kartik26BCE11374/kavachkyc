import { useEffect, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Zap } from "lucide-react";
import { useLive, type LiveEvent } from "../lib/auth";
import { inr } from "../lib/format";

interface Row {
  key: string;
  direction: string;
  amount: number;
  channel: string;
  bank_code: string;
  customer_name: string;
  counterparty: string;
  at: string;
}

export function LiveTicker({ initial = [] }: { initial?: any[] }) {
  const { events, connected } = useLive();
  const [rows, setRows] = useState<Row[]>(initial);

  useEffect(() => {
    setRows(initial);
  }, [initial]);

  useEffect(() => {
    const txns = events.filter((e) => e.type === "txn").slice(0, 14) as LiveEvent[];
    if (!txns.length) return;
    setRows((prev) => {
      const seen = new Set(prev.map((r) => r.key));
      const next = txns
        .map((e) => ({
          key: `${e.ref}-${e.at}`,
          direction: e.direction,
          amount: e.amount,
          channel: e.channel,
          bank_code: e.bank_code,
          customer_name: e.customer_name,
          counterparty: e.counterparty,
          at: e.at || "",
        }))
        .filter((r) => !seen.has(r.key));
      return [...next, ...prev].slice(0, 24);
    });
  }, [events, initial]);

  const doubled = [...rows, ...rows];

  return (
    <div className="relative overflow-hidden rounded-2xl border border-[var(--line)] bg-[rgba(8,12,19,0.6)] backdrop-blur-md">
      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-14 bg-gradient-to-r from-[#080c13] to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-14 bg-gradient-to-l from-[#080c13] to-transparent" />

      <div className="flex items-center gap-3 px-3 py-2">
        <span
          className="flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-[3px] text-[9px] font-semibold uppercase tracking-[0.14em]"
          style={{ borderColor: "var(--accent-line)", color: "var(--accent)", background: "var(--accent-soft)" }}
        >
          <Zap size={9} /> <span className="hidden sm:inline">live tape</span>
        </span>

        <div className="relative min-w-0 flex-1 overflow-hidden">
          <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-8 bg-gradient-to-r from-[rgba(8,12,19,0.95)] to-transparent" />
          <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-8 bg-gradient-to-l from-[rgba(8,12,19,0.95)] to-transparent" />
          <div className="ticker-track items-center gap-5 px-2">
            {doubled.length === 0 && (
              <span className="text-[11px] text-[var(--muted)]">Waiting for the next transaction…</span>
            )}
            {doubled.map((r, i) => (
              <span key={`${r.key}-${i}`} className="flex shrink-0 items-center gap-2 text-[11px]">
                <span
                  className="grid h-4 w-4 place-items-center rounded-full"
                  style={{
                    background: r.direction === "IN" ? "rgba(52,211,153,0.14)" : "rgba(251,146,60,0.14)",
                    color: r.direction === "IN" ? "var(--low)" : "var(--high)",
                  }}
                >
                  {r.direction === "IN" ? <ArrowDownLeft size={9} /> : <ArrowUpRight size={9} />}
                </span>
                <span className="mono text-[var(--text-2)]">{inr(r.amount)}</span>
                <span className="text-[9.5px] uppercase tracking-wider text-[var(--faint)]">{r.channel}</span>
                <span className="rounded border border-[var(--line)] px-1 text-[9px] text-[var(--muted)]">{r.bank_code}</span>
                <span className="max-w-[120px] truncate text-[10px] text-[var(--muted)]">{r.customer_name}</span>
                <span className="mono max-w-[150px] truncate text-[9.5px] text-[var(--faint)]">→ {r.counterparty}</span>
                <span className="h-3 w-px bg-[var(--line)]" />
              </span>
            ))}
          </div>
        </div>

        <span className="relative z-20 flex shrink-0 items-center gap-1.5 bg-[rgba(8,12,19,0.95)] pl-2 text-[9px] uppercase tracking-[0.12em] text-[var(--faint)]">
          <span className={connected ? "live-dot" : "live-dot opacity-25"} />
          <span className="hidden sm:inline">{connected ? "streaming" : "paused"}</span>
        </span>
      </div>
    </div>
  );
}
