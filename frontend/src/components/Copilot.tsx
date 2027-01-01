import { useEffect, useRef, useState } from "react";
import { Bot, CornerDownLeft, Database, Sparkles, X } from "lucide-react";
import { api } from "../lib/api";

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

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy]);

  const send = async (text: string) => {
    const question = text.trim();
    if (!question || busy) return;
    setMessages((m) => [...m, { role: "user", text: question }]);
    setInput("");
    setBusy(true);
    try {
      const res = await api<{ answer: string; bullets: string[]; sources: string[]; intent: string }>(
        "/api/ai/chat",
        { body: { message: question } }
      );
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
      <div className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <aside className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[440px] flex-col border-l border-[var(--line)] bg-[#080c13]/98 backdrop-blur-2xl">
        <header className="flex items-center gap-2.5 border-b border-[var(--line)] px-4 py-3">
          <div className="grid h-8 w-8 place-items-center rounded-lg" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
            <Bot size={16} />
          </div>
          <div className="leading-tight">
            <div className="text-[12.5px] font-semibold">Kavach AI analyst</div>
            <div className="text-[10px] text-[var(--muted)]">Grounded on the live tokenised ledger</div>
          </div>
          <button onClick={onClose} className="ml-auto rounded p-1 text-[var(--muted)] hover:text-[var(--text)]" aria-label="Close">
            <X size={16} />
          </button>
        </header>

        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
          {messages.length === 0 && (
            <div className="space-y-3">
              <p className="text-[12.5px] leading-relaxed text-[var(--muted)]">
                Ask about risk, cases, thresholds or privacy posture. Every number I quote comes from the
                database — I never invent figures, and I never see raw customer data.
              </p>
              <div className="flex flex-wrap gap-1.5">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    onClick={() => send(s)}
                    className="rounded-full border border-[var(--line)] px-2.5 py-1 text-[11px] text-[var(--muted)] transition hover:border-[var(--accent-line)] hover:text-[var(--accent)]"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m, i) => (
            <div key={i} className={m.role === "user" ? "flex justify-end" : ""}>
              <div
                className={
                  m.role === "user"
                    ? "max-w-[85%] rounded-2xl rounded-br-sm bg-[var(--accent)] px-3 py-2 text-[12.5px] font-medium text-[#06090f]"
                    : "w-full rounded-2xl rounded-bl-sm border border-[var(--line)] bg-white/[0.025] px-3 py-2.5"
                }
              >
                {m.role === "ai" && (
                  <div className="mb-1 flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-[var(--accent)]">
                    <Sparkles size={10} /> {m.intent?.replace("_", " ")}
                  </div>
                )}
                <p className={m.role === "ai" ? "text-[12.5px] leading-relaxed" : ""}>{m.text}</p>
                {m.bullets && m.bullets.length > 0 && (
                  <ul className="mt-2 space-y-1.5">
                    {m.bullets.map((b, j) => (
                      <li key={j} className="flex gap-2 text-[12px] leading-relaxed text-[#c9d6e8]">
                        <span className="mt-[6px] h-1 w-1 shrink-0 rounded-full bg-[var(--accent)]" />
                        <span className="mono text-[11.5px]">{b}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {m.sources && m.sources.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1 border-t border-[var(--line)] pt-1.5 text-[9.5px] text-[var(--muted)]">
                    <Database size={9} /> grounded in
                    {m.sources.map((s) => (
                      <span key={s} className="rounded bg-white/5 px-1.5 py-0.5 font-mono">
                        {s}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
          {busy && (
            <div className="flex items-center gap-2 text-[11.5px] text-[var(--muted)]">
              <span className="live-dot" /> analysing ledger…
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
              className="btn btn-primary h-[42px] w-[42px] p-0"
              aria-label="Send"
            >
              <CornerDownLeft size={15} />
            </button>
          </div>
          <p className="mt-1.5 text-[9.5px] text-[var(--muted)]">
            AI output is decision support. A human officer must approve every hold, block or filing.
          </p>
        </div>
      </aside>
    </>
  );
}
