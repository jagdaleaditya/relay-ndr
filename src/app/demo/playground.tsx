"use client";
import { useState, useRef, useEffect } from "react";
import { Send, RotateCcw, ShieldCheck } from "lucide-react";
import type { Decision } from "../../server/agent/conversation";
import type { Lang } from "../../server/agent/copy";
import { sandboxTurn, trace } from "./sandbox";
import { languages } from "../../ui/shared";
import type { demoCases } from "../../server/demo";
type Samples = Awaited<ReturnType<typeof demoCases>>;
const examples = {
  en: [
    "Tomorrow evening, not morning",
    "Pay online",
    "Talk to a person",
    "yes",
    "no",
  ],
  hi: ["कल सुबह नहीं, शाम को आना", "ऑनलाइन भुगतान", "टीम से बात", "हाँ", "नहीं"],
  ta: [
    "நாளை காலை வேண்டாம், மாலை வேண்டும்",
    "ஆன்லைனில் செலுத்த",
    "ஆபரேட்டர்",
    "ஆம்",
    "இல்லை",
  ],
  hinglish: [
    "kal subah nahi, shaam ko aana",
    "online payment",
    "team se baat",
    "haan",
    "nahi",
  ],
} as const;
const address = "Flat 402, Green Residency, Near Central Mall, Mumbai, 400069";
export default function Playground({ cases }: { cases: Samples }) {
  const [lang, select] = useState<Lang>("hi");
  const [turns, set] = useState<{ message: string; decision: Decision }[]>([]);
  const [input, edit] = useState("");
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const log = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLInputElement>(null);
  const current = turns.at(-1)?.decision;
  const done = current?.closed || turns.length >= 20;
  const fields = current && trace(current);
  const sample = cases.find((c) => c.row.lang === lang)!;
  const [time, pay, human, yes, no] = examples[lang];
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [turns]);
  function reset(l: Lang) {
    select(l);
    set([]);
    edit("");
    fail("");
  }
  async function send(text: string) {
    if (done || busy || !text.trim()) return;
    wait(true);
    fail("");
    try {
      const decision = await sandboxTurn(current?.context ?? { lang }, text);
      set((prev) => [...prev, { message: text.trim(), decision }]);
      edit("");
    } catch {
      fail("Could not process that message. Try a shorter request.");
    } finally {
      wait(false);
    }
  }
  return (
    <div className="reviewGrid">
      <section className="box">
        <div className="reviewLanguages" aria-label="Reply language">
          {(Object.keys(examples) as Lang[]).map((l) => (
            <button
              key={l}
              disabled={busy}
              aria-pressed={l === lang}
              onClick={() => {
                if (lang !== l) reset(l);
              }}
            >
              {languages[l]}
            </button>
          ))}
        </div>
        <div
          ref={log}
          className="reviewChat freeLog"
          role="log"
          aria-label="Simulated conversation"
        >
          <div>{sample.intro}</div>
          {turns.flatMap(({ message, decision: d }, i) => [
            <div key={i + "q"}>{message}</div>,
            <div key={i + "a"}>
              {d.execute
                ? "Preview only · " +
                  [trace(d).intent, trace(d).detail].filter(Boolean).join(" · ")
                : d.outcome === "ops"
                  ? "Handoff simulated · no operator contacted"
                  : d.text || trace(d).status}
            </div>,
          ])}
        </div>
        {done ? (
          <button className="btn primary" onClick={() => reset(lang)}>
            {current?.closed
              ? "Start a new conversation"
              : "20 turns reached · Start again"}
          </button>
        ) : (
          <>
            <div className="reviewLanguages prompts">
              {(current?.context.pending
                ? [
                    [yes, yes],
                    [no, no],
                  ]
                : [
                    ["Reschedule", time],
                    ["Correct address", address],
                    ["Prepaid", pay],
                    ["Human help", human],
                  ]
              ).map(([label, text]) => (
                <button
                  key={label}
                  disabled={busy}
                  onClick={() => {
                    edit(text!);
                    box.current?.focus();
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            <form
              className="freeComposer"
              onSubmit={(e) => {
                e.preventDefault();
                void send(input);
              }}
            >
              <input
                ref={box}
                autoComplete="off"
                disabled={busy}
                maxLength={400}
                aria-label="Customer message"
                value={input}
                onChange={(e) => edit(e.target.value)}
                placeholder="Type a message or choose a suggestion"
              />
              <button
                className="btn primary"
                aria-label="Send message"
                disabled={busy || !input.trim()}
              >
                <Send size={18} />
              </button>
            </form>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="freeFoot">
          <span>
            Use fictional details only. Changing language resets this chat.
          </span>
          <button className="link" disabled={busy} onClick={() => reset(lang)}>
            <RotateCcw size={15} /> Reset
          </button>
        </div>
      </section>
      <aside className="box" aria-live="polite">
        <strong>{sample.row.awb} · Mumbai</strong>
        <h2>Decision trace</h2>
        {fields ? (
          <>
            <h3>
              <ShieldCheck size={20} />
              {fields.intent}
            </h3>
            <p>{fields.status}</p>
            {fields.detail && <p>{fields.detail}</p>}
          </>
        ) : (
          <p>
            Type your own request or select a suggestion, then press Send. Watch
            how Relay handles corrections and asks for confirmation.
          </p>
        )}
        <hr />
        <p>
          <b>Test conditions</b>
          <br />
          Thursday, 24 Dec 2026 · 2:35 pm IST
          <br />
          Today through Saturday · Sunday excluded
          <br />
          Sample Mumbai PIN · 400069
        </p>
        <p>
          Local rules only. Your messages stay in this tab. No shipment, payment
          or operator request is sent.
        </p>
        <a
          className="link"
          href="https://github.com/jagdaleaditya/relay-ndr/blob/main/docs/evaluator.md"
        >
          Test with your sandbox key →
        </a>
      </aside>
    </div>
  );
}
