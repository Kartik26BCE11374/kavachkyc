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

  const items = rows.length ? rows : [];
  const doubled = [...items, ...items];

  return (
    <div className="relative overflow-hidden border-y border-[var(--line)] bg-[#0a0f17]/70">
      <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-[#070a10] to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-[#070a10] to-transparent" />
      <div className="flex items-center gap-2 px-3 py-1.5">
        <span className="flex shrink-0 items-center gap-1.5 text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[var(--accent)]">
          <Zap size={10} /> live ingest
        </span>
        <div className="min-w-0 flex-1 overflow-hidden">
          <div className="ticker-track gap-6">
            {doubled.length === 0 && (
              <span className="text-[11px] text-[var(--muted)]">Waiting for the next transaction…</span>
            )}
            {doubled.map((r, i) => (
              <span key={`${r.key}-${i}`} className="flex shrink-0 items-center gap-2 text-[11px] text-[#b6c4d8]">
                {r.direction === "IN" ? (
                  <ArrowDownLeft size={11} className="text-[#4ade80]" />
                ) : (
                  <ArrowUpRight size={11} className="text-[#fb923c]" />
                )}
                <span className="mono">{inr(r.amount)}</span>
                <span className="text-[var(--muted)]">{r.channel}</span>
                <span className="rounded bg-white/5 px-1 text-[9.5px] text-[var(--muted)]">{r.bank_code}</span>
                <span className="text-[10px] text-[var(--muted)]">{r.customer_name}</span>
                <span className="text-[10px] text-[#5d6d84]">→ {r.counterparty}</span>
              </span>
            ))}
          </div>
        </div>
        <span className="shrink-0 text-[9.5px] text-[var(--muted)]">{connected ? "streaming" : "paused"}</span>
      </div>
    </div>
  );
}
