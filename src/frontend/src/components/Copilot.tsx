import { useEffect, useRef, useState } from "react";
import { Bot, CornerDownLeft, Database, Sparkles, X } from "lucide-react";
import { api } from "../lib/api";
import { useScrollLock } from "../lib/motion";

interface Message {
  role: "user" | "ai";
  text: string;
  bullets?: string[];
  sources?: string[];
  intent?: string;
}

const SUGGESTIONS = [
  "Who are the riskiest customers right now?",
  "Explain Rahul Verma",
  "Draft an RFI for Kavya Reddy",
  "What are our thresholds?",
  "How is our privacy posture?",
];

export function Copilot({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  useScrollLock(open);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, busy]);

  const send = async (text: string) => {
    const question = text.trim();
    if (!question || busy) return;
    setMessages((m) => [...m, { role: "user", text: question }]);
    setInput("");
    setBusy(true);
    try {
      const res = await api<{ answer: string; bullets: string[]; sources: string[]; intent: string }>("/api/ai/chat", {
        body: { message: question },
      });
      setMessages((m) => [
        ...m,
        { role: "ai", text: res.answer, bullets: res.bullets, sources: res.sources, intent: res.intent },
      ]);
    } catch (e: any) {
      setMessages((m) => [...m, { role: "ai", text: e.message || "The analyst is unavailable." }]);
    } finally {
      setBusy(false);
    }
  };

  if (!open) return null;

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/55 backdrop-blur-md" onClick={onClose} />
      <aside className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[452px] flex-col border-l border-[var(--line-2)] bg-[rgba(7,11,17,0.94)] backdrop-blur-2xl sm:inset-y-3 sm:right-3 sm:rounded-3xl sm:border sm:shadow-[var(--depth-3)]">
        <header className="flex items-center gap-3 border-b border-[var(--line)] px-4 py-3.5">
          <div className="relative grid h-9 w-9 place-items-center rounded-xl" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
            <span className="ring-pulse absolute inset-0 rounded-xl border border-[var(--accent-line)]" />
            <Bot size={17} />
          </div>
          <div className="min-w-0 leading-tight">
            <div className="display text-[13px] font-semibold">Kavach AI analyst</div>
            <div className="flex items-center gap-1.5 text-[9.5px] uppercase tracking-[0.1em] text-[var(--faint)]">
              <span className="live-dot" /> grounded on the tokenised ledger
            </div>
          </div>
          <button
            onClick={onClose}
            className="ml-auto rounded-lg p-1.5 text-[var(--muted)] transition hover:bg-white/5 hover:text-[var(--text)]"
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </header>

        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
          {messages.length === 0 && (
            <div className="space-y-3">
              <p className="text-[12px] leading-relaxed text-[var(--muted)]">
                Ask about risk, cases, thresholds or privacy posture. Every number I quote comes from the database — I
                never invent figures, and I never see raw customer data.
              </p>
              <div className="flex flex-wrap gap-1.5">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    onClick={() => send(s)}
                    className="rounded-full border border-[var(--line)] px-2.5 py-1.5 text-[10.5px] text-[var(--muted)] transition-all duration-300 hover:border-[var(--accent-line)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m, i) => (
            <div key={i} className={m.role === "user" ? "flex justify-end" : "flex justify-start"} style={{ animation: "fade-up .4s var(--ease-out) both" }}>
              <div
                className={
                  m.role === "user"
                    ? "max-w-[85%] rounded-2xl rounded-br-md px-3.5 py-2 text-[12px] font-medium"
                    : "w-full rounded-2xl rounded-bl-md border border-[var(--line)] bg-white/[0.022] px-3.5 py-3"
                }
                style={
                  m.role === "user"
                    ? { background: "linear-gradient(135deg, var(--accent), color-mix(in srgb, var(--accent-2) 70%, var(--accent)))", color: "var(--accent-ink)" }
                    : undefined
                }
              >
                {m.role === "ai" && (
                  <div className="mb-1.5 flex items-center gap-1.5 text-[9px] uppercase tracking-[0.12em]" style={{ color: "var(--accent)" }}>
                    <Sparkles size={10} /> {m.intent?.replace("_", " ")}
                  </div>
                )}
                <p className={m.role === "ai" ? "text-[12px] leading-relaxed text-[var(--text-2)]" : ""}>{m.text}</p>
                {m.bullets && m.bullets.length > 0 && (
                  <ul className="mt-2 space-y-1.5">
                    {m.bullets.map((b, j) => (
                      <li key={j} className="flex gap-2 text-[11.5px] leading-relaxed text-[var(--text-2)]">
                        <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full" style={{ background: "var(--accent)" }} />
                        <span className="mono">{b}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {m.sources && m.sources.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-1 border-t border-[var(--line)] pt-2 text-[9px] text-[var(--faint)]">
                    <Database size={9} /> grounded in
                    {m.sources.map((s) => (
                      <span key={s} className="rounded border border-[var(--line)] px-1.5 py-0.5 font-mono">
                        {s}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}

          {busy && (
            <div className="flex items-center gap-2 text-[11px] text-[var(--muted)]">
              <span className="flex gap-1">
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className="h-1.5 w-1.5 rounded-full"
                    style={{
                      background: "var(--accent)",
                      animation: `float-y 1s ${i * 0.15}s var(--ease-in-out) infinite`,
                    }}
                  />
                ))}
              </span>
              analysing ledger…
            </div>
          )}
          <div ref={endRef} />
        </div>

        <div className="border-t border-[var(--line)] p-3">
          <div className="flex items-end gap-2">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send(input);
                }
              }}
              rows={2}
              placeholder="Ask the analyst…"
              className="input resize-none"
            />
            <button
              onClick={() => send(input)}
              disabled={busy || !input.trim()}
              className="btn btn-primary h-[44px] w-[44px] shrink-0 !p-0"
              aria-label="Send"
            >
              <CornerDownLeft size={16} />
            </button>
          </div>
          <p className="mt-2 text-[9px] leading-relaxed text-[var(--faint)]">
            AI output is decision support. A human officer must approve every hold, block or filing.
          </p>
        </div>
      </aside>
    </>
  );
}
