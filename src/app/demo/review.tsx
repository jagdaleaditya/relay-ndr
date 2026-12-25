"use client";
import Playground from "./playground";
import Link from "next/link";
import { useState } from "react";
import { PackageCheck, ShieldCheck } from "lucide-react";
import { Overview, Table } from "../../desk/overview";
import type { demoCases } from "../../server/demo";
import { languages } from "../../ui/shared";
type Samples = Awaited<ReturnType<typeof demoCases>>;
export default function Review({ cases }: { cases: Samples }) {
  const [free, mode] = useState(true);
  const [sample, pick] = useState(cases[0]!);
  const [choice, choose] = useState<number>();
  const [panel, show] = useState<"case" | "overview" | "list">("case");
  const [list, filter] = useState(cases.map((c) => c.row));
  const result = choice === undefined ? undefined : sample.choices[choice];
  const action = result?.action;
  function open(id: string) {
    mode(false);
    pick(cases.find((c) => c.row.id === id)!);
    choose(undefined);
    show("case");
    window.scrollTo(0, 0);
  }
  return (
    <>
      <header className="top reviewHeader">
        <div className="wrap">
          <div className="logo">
            <PackageCheck color="var(--green)" />
            Relay
          </div>
          <Link className="link" href="/" prefetch={false}>
            Operator sign in →
          </Link>
        </div>
      </header>
      <main className="wrap workspace review">
        <div className="heading">
          <div>
            <h1>
              {panel === "case"
                ? free
                  ? "Try a delivery conversation"
                  : "Try a delivery correction"
                : panel === "list"
                  ? "Sample shipments"
                  : "Recovery overview"}
            </h1>
            <p>
              Synthetic shipments · 24 Dec 2026, IST · No customer contact or
              TMS writes
            </p>
          </div>
          <button
            className="btn"
            onClick={() => show(panel === "case" ? "overview" : "case")}
          >
            {panel === "case"
              ? "View sample dashboard"
              : "Back to conversation"}
          </button>
        </div>
        {panel === "case" && (
          <div className="demoMode">
            <button aria-pressed={free} onClick={() => mode(true)}>
              Free chat
            </button>
            <button aria-pressed={!free} onClick={() => mode(false)}>
              Guided example
            </button>
          </div>
        )}
        <div hidden={panel !== "case" || !free}>
          <Playground cases={cases} />
        </div>
        {panel === "overview" ? (
          <Overview
            rows={cases.map((c) => c.row)}
            select={(r) => open(r.id)}
            go={(key, value) => {
              filter(
                cases.map((c) => c.row).filter((r) => !key || r[key] === value),
              );
              show("list");
            }}
          />
        ) : panel === "list" ? (
          <section className="box">
            <button className="link" onClick={() => show("overview")}>
              ← Overview
            </button>
            <Table rows={list} select={(r) => open(r.id)} />
          </section>
        ) : free ? null : (
          <div className="reviewGrid">
            <section className="box">
              <div className="reviewLanguages">
                {cases.map((c) => (
                  <button
                    key={c.row.id}
                    aria-pressed={sample === c}
                    onClick={() => open(c.row.id)}
                  >
                    {languages[c.row.lang]}
                  </button>
                ))}
              </div>
              <div className="reviewChat" aria-live="polite">
                <div>{sample.intro}</div>
                <div>{sample.message}</div>
                <div>{sample.prompt}</div>
                {result && (
                  <>
                    <div>{result.reply}</div>
                    {action?.kind === "reattempt" ? (
                      <div>
                        Preview only · {action.date} · {action.slot}. Nothing
                        was sent.
                      </div>
                    ) : (
                      <div>{result.text}</div>
                    )}
                  </>
                )}
              </div>
              {result ? (
                <button className="link" onClick={() => choose(undefined)}>
                  ↺ Try another reply
                </button>
              ) : (
                <div className="reviewLanguages">
                  {sample.choices.map((c, i) => (
                    <button key={i} onClick={() => choose(i)}>
                      {c.reply} · {i === 0 ? "Confirm" : "Decline"}
                    </button>
                  ))}
                </div>
              )}
            </section>
            <aside className="box" aria-live="polite">
              <strong>{sample.row.awb} · Mumbai</strong>
              <h2>Decision trace</h2>
              <p>
                The customer rules out morning and asks for tomorrow evening.
                Check the proposed slot, then try both replies.
              </p>
              <h3>
                <ShieldCheck size={20} />
                {!result
                  ? "Awaiting confirmation"
                  : action
                    ? "Action preview"
                    : "No change requested"}
              </h3>
              {action?.kind === "reattempt" ? (
                <p>
                  Reattempt · {action.date} · {action.slot}
                </p>
              ) : (
                <p>
                  {result
                    ? "The customer declined. Relay needs a new preference."
                    : "The proposal alone cannot change a shipment."}
                </p>
              )}
              <hr />
              <p>
                Relay runs its conversation rules on fixed examples. This demo
                stops before sending any action. The sample dashboard stays at
                its original state.
              </p>
              <a
                className="link"
                href="https://github.com/jagdaleaditya/relay-ndr/blob/main/docs/evaluator.md"
              >
                Test with your sandbox key →
              </a>
            </aside>
          </div>
        )}
      </main>
    </>
  );
}
