import { useState, useEffect } from "react";
import {
  ChartColumn,
  FlaskConical,
  SlidersHorizontal,
  ScanText,
  ArrowUpRight,
} from "lucide-react";
import { request, reasons, languages } from "../ui/shared";
import { metrics, outreach, type Case } from "./types";
import type { Results } from "../server/lab";
import type { Policy } from "../server/agent/policy";
import "./insights.css";
const ask = <T,>(body: unknown) => request<T>("desk?insights", body);
const pct = (n: number, total: number) =>
  total ? (Math.round((1000 * n) / total) / 10).toFixed(1) + "%" : "—";
const money = (n: number) =>
  "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
export function Brief({ id }: { id: string }) {
  const [note, set] = useState(""),
    [busy, spin] = useState(false);
  return (
    <div className="brief">
      <button
        className="link"
        disabled={busy}
        onClick={async () => {
          spin(true);
          try {
            const r = await ask<{ summary: string; provider: string }>({
              task: "summary",
              id,
            });
            set(r.summary + " · " + r.provider);
          } catch {
            set("Summary unavailable. Please retry.");
          } finally {
            spin(false);
          }
        }}
      >
        <ScanText size={16} />
        {busy ? "Reviewing…" : "Summarize chat"}
      </button>
      <p role="status">{note}</p>
    </div>
  );
}
export function Insights({ rows, brands }: { rows: Case[]; brands: string[] }) {
  const [view, select] = useState(0);
  return (
    <section className="ins">
      <div className="switches">
        {[ChartColumn, FlaskConical, SlidersHorizontal].map((Icon, i) => (
          <button key={i} aria-pressed={view === i} onClick={() => select(i)}>
            <Icon size={16} />
            {["Performance", "Evaluation lab", "Brand rules"][i]}
          </button>
        ))}
      </div>
      {view === 0 ? (
        <Performance rows={rows} />
      ) : view === 1 ? (
        <Lab />
      ) : (
        <Rules brands={brands} />
      )}
    </section>
  );
}
function Performance({ rows }: { rows: Case[] }) {
  const [axis, group] = useState<"brand" | "reason" | "lang" | "at">("brand"),
    [cost, edit] = useState("");
  const m = metrics(rows);
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setClock(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);
  const contact = outreach(rows, clock);
  const groups = new Map<string, Case[]>();
  for (const r of rows) {
    const key =
      axis === "at"
        ? new Date(Date.parse(r.at) + 19800000).toISOString().slice(0, 10)
        : r[axis];
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(r);
  }
  const items = [...groups].sort(([a, x], [b, y]) =>
    axis === "at" ? b.localeCompare(a) : y.length - x.length,
  );
  const largest = Math.max(...items.map(([, v]) => v.length), 1);
  return (
    <>
      <div className="ins-grid">
        <article className="box funnel">
          <h2>Recovery funnel</h2>
          {["Failed attempts", "Contacted", "Resolved", "Rescued"].map(
            (name, i) => {
              const n = [rows.length, m.contacted, m.resolved, m.saved][i]!;
              return (
                <div key={name}>
                  <span>{name}</span>
                  <strong>{n.toLocaleString("en-IN")}</strong>
                  <small>{pct(n, rows.length)}</small>
                  <progress value={n} max={rows.length || 1} />
                </div>
              );
            },
          )}
          <p>
            Rescued counts verified non-return actions. Final delivery is
            unconfirmed.
          </p>
        </article>
        <article className="box impact">
          <h2>
            Potential freight savings <ArrowUpRight size={19} />
          </h2>
          <strong>
            {money(m.saved * 150)} – {money(m.saved * 200)}
          </strong>
          <p>If every rescue prevents a return at ₹150–200 each.</p>
          <label>
            Period spend (₹)
            <input
              className="field"
              type="number"
              min="0"
              placeholder="Enter total"
              value={cost}
              onChange={(e) => edit(e.target.value)}
            />
          </label>
          <div>
            Cost per rescue{" "}
            <b>
              {cost && +cost >= 0 && m.saved ? money(+cost / m.saved) : "—"}
            </b>
          </div>
          <p>Target under ₹10 · Include staff, hosting and messaging.</p>
        </article>
      </div>
      <div className="ins-grid">
        <article className="box">
          <div className="ins-row">
            <h2>Performance by</h2>
            <select
              className="field"
              aria-label="Breakdown"
              value={axis}
              onChange={(e) => group(e.target.value as typeof axis)}
            >
              <option value="brand">Brand</option>
              <option value="lang">Language</option>
              <option value="reason">Failure reason</option>
              <option value="at">Attempt day · IST</option>
            </select>
          </div>
          <p>Volume · Rescued / contacted · Rescue rate</p>
          <div className="breakdown">
            {!items.length && "No attempts in this period."}
            {items.map(([key, v]) => {
              const g = metrics(v);
              return (
                <div key={key}>
                  <b>{reasons[key] ?? languages[key] ?? key}</b>
                  <progress
                    aria-label={key + " attempts"}
                    value={v.length}
                    max={largest}
                  />
                  <span>{v.length}</span>
                  <span>
                    {g.saved} / {g.contacted}
                  </span>
                  <b>{pct(g.saved, g.contacted)}</b>
                </div>
              );
            })}
          </div>
        </article>
        <div className="ins-stack">
          <article className="box">
            <h2>Service targets</h2>
            <div className="target">
              <div>
                <strong>{pct(contact.fast, rows.length)}</strong>
                <p>Greeted within 30 min</p>
              </div>
              <div>
                <strong>
                  {m.median === null
                    ? "—"
                    : m.median < 60000
                      ? "< 1 min"
                      : Math.round(m.median / 60000) + " min"}
                </strong>
                <p>Median resolution · goal &lt; 2h</p>
              </div>
            </div>
            <p>
              Measured from the failed attempt to the first chat greeting.
              Includes historical imports.
            </p>
            <div className="contact-stats">
              <div>
                <span>Failures before first import</span>
                <b>{contact.backlog.toLocaleString("en-IN")}</b>
              </div>
              <div>
                <span>Within 30 min since launch</span>
                <b>
                  {contact.recent
                    ? contact.recentFast +
                      " / " +
                      contact.recent +
                      " · " +
                      pct(contact.recentFast, contact.recent)
                    : "No new failures"}
                </b>
              </div>
              <div>
                <span>Median import to greeting</span>
                <b>
                  {contact.median === null
                    ? "—"
                    : contact.median < 60000
                      ? "< 1 min"
                      : Math.round(contact.median / 60000) + " min"}
                </b>
              </div>
            </div>
            <p>
              Launch is the first recorded import. A greeting records chat
              activity. Customer receipt is unverified.
            </p>
            {(contact.urgent > 0 || contact.overdue > 0) && (
              <p role="status" className="contact-alert">
                Awaiting first chat · {contact.urgent} due within 10 min ·{" "}
                {contact.overdue} overdue
              </p>
            )}
          </article>
          <Usage />
        </div>
      </div>
    </>
  );
}
type Stats = {
  configured: string[];
  stats: {
    provider: string;
    calls: number;
    ok: number;
    ms: number;
    tokens: number | null;
  }[];
};
function Usage() {
  const [data, set] = useState<Stats>(),
    [error, fail] = useState(false);
  useEffect(() => {
    let live = true;
    const load = () =>
      ask<Stats>({ task: "usage" })
        .then((v) => {
          if (live) {
            set(v);
            fail(false);
          }
        })
        .catch(() => {
          if (live) fail(true);
        });
    void load();
    const timer = setInterval(load, 30000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, []);
  return (
    <article className="box">
      <h2>AI usage · 24h</h2>
      {error ? (
        "Usage unavailable"
      ) : !data ? (
        "Loading…"
      ) : (
        <>
          <p>Server-wide · {data.configured.join(" → ") || "Local only"}</p>
          {["cloudflare", "groq"].map((name, i) => {
            const r = data.stats.find((x) => x.provider === name);
            return (
              <div className="usage" key={name}>
                <b>{i ? "Groq · Qwen" : "Cloudflare · Gemma"}</b>
                <span>
                  {r?.calls ?? 0} / {i ? 60 : 200}
                </span>
                {r && (
                  <p>
                    {r.ok} valid · {r.calls - r.ok} failed or pending ·{" "}
                    {r.ms ?? "—"} ms avg · {r.tokens ?? "—"} reported tokens
                  </p>
                )}
              </div>
            );
          })}
        </>
      )}
    </article>
  );
}
function Lab() {
  const [rows, set] = useState<Results>([]),
    [error, fail] = useState(""),
    [busy, spin] = useState(false),
    [miss, toggle] = useState(false),
    [lang, filter] = useState("");
  async function run(hybrid: boolean) {
    spin(true);
    fail("");
    toggle(false);
    filter("");
    set([]);
    try {
      set(await ask<Results>({ task: "lab", hybrid }));
    } catch (e) {
      fail((e as Error).message);
    } finally {
      spin(false);
    }
  }
  const passed = rows.filter((x) => x.pass).length;
  const filtered = rows.filter(
    (x) => (!lang || lang === x.lang) && (!miss || !x.pass),
  );
  const hybrid = rows.length > 0 && "baseline" in rows[0]!;
  return (
    <article className="box">
      <h2>Conversation replay</h2>
      <p>
        Pilot replay runs locally with default rules, a fixed Monday, simulated
        serviceability and a two-step silence check. No shipment writes.
      </p>
      <div className="ins-row">
        <button
          className="btn primary"
          disabled={busy}
          onClick={() => run(false)}
        >
          Run pilot · 300
        </button>
        <button className="btn" disabled={busy} onClick={() => run(true)}>
          Compare AI · 8 probes
        </button>
      </div>
      <p>
        Comparison uses new examples. Only ambiguous turns can use provider
        quota. Safety and confirmations stay local.
      </p>
      {busy && <div className="skeleton" />}
      {error && <p className="warn">{error}</p>}
      {!!rows.length && (
        <>
          <div className="score">
            <strong>{pct(passed, rows.length)}</strong> {passed} of{" "}
            {rows.length} passed ·{" "}
            {hybrid
              ? "Local baseline " +
                rows.filter((x) => "baseline" in x && x.baseline === x.expected)
                  .length +
                " / " +
                rows.length
              : rows.filter((x) => x.expected === "no_reply").length +
                " silent cases"}{" "}
            · {rows.filter((x) => !x.fields).length} field errors
          </div>
          <div className="ins-row">
            <select
              className="field"
              aria-label="Language results"
              value={lang}
              onChange={(e) => filter(e.target.value)}
            >
              <option value="">All languages</option>
              {Array.from(new Set(rows.map((r) => r.lang))).map((l) => {
                const a = rows.filter((x) => x.lang === l);
                return (
                  <option key={l} value={l}>
                    {languages[l]} ·{" "}
                    {pct(a.filter((x) => x.pass).length, a.length)}
                  </option>
                );
              })}
            </select>
            <label>
              <input
                type="checkbox"
                checked={miss}
                onChange={() => toggle(!miss)}
              />{" "}
              Failures only
            </label>
            <a
              className="link"
              download="relay-results.json"
              href={
                "data:application/json;charset=utf-8," +
                encodeURIComponent(JSON.stringify(filtered))
              }
            >
              Export results
            </a>
          </div>
          <div className="labtable">
            <table>
              <thead>
                <tr>
                  {[
                    "Case",
                    "Language",
                    "Expected",
                    "Local",
                    "Result",
                    "Fields",
                    "Source",
                    "ms",
                    "Verdict",
                  ].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r.id}>
                    <td>{r.id}</td>
                    <td>{languages[r.lang]}</td>
                    <td>{r.expected}</td>
                    <td>{"baseline" in r ? String(r.baseline) : r.actual}</td>
                    <td>{r.actual}</td>
                    <td>{r.fields ? "OK" : "Mismatch"}</td>
                    <td>{r.provider}</td>
                    <td>{r.ms}</td>
                    <td>{r.pass ? "Pass" : "Review"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!filtered.length && <p>No matching cases.</p>}
          </div>
        </>
      )}
    </article>
  );
}
function Rules({ brands }: { brands: string[] }) {
  const [brand, pick] = useState(brands[0]!);
  return (
    <article className="box">
      <div className="ins-row">
        <h2>Automation settings</h2>
        <select
          className="field"
          aria-label="Brand"
          value={brand}
          onChange={(e) => pick(e.target.value)}
        >
          {brands.map((b) => (
            <option key={b}>{b}</option>
          ))}
        </select>
      </div>
      <p>
        Applies to new greetings and future turns. Existing reminder deadlines
        stay scheduled. Disabled actions and languages go to operators. STOP
        always opts out.
      </p>
      <Settings key={brand} brand={brand} />
    </article>
  );
}
function Settings({ brand }: { brand: string }) {
  const [v, set] = useState<Policy>(),
    [note, show] = useState(""),
    [busy, spin] = useState(false);
  useEffect(() => {
    let active = true;
    ask<Policy>({ task: "rules", brand })
      .then((v) => {
        if (active) set(v);
      })
      .catch(() => {
        if (active) show("Could not load settings. Reopen this tab to retry.");
      });
    return () => {
      active = false;
    };
  }, [brand]);
  if (!v)
    return note ? <p className="warn">{note}</p> : <div className="skeleton" />;
  return (
    <form
      onChange={() => show("")}
      onSubmit={async (e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        spin(true);
        try {
          await ask({
            task: "rules",
            brand,
            settings: {
              tone: data.get("tone"),
              minutes: Number(data.get("minutes")),
              misses: Number(data.get("misses")),
              languages: data.getAll("languages"),
              actions: data.getAll("actions"),
            },
          });
          show("Saved for " + brand);
        } catch {
          show("Save failed. Select at least one language and retry.");
        } finally {
          spin(false);
        }
      }}
    >
      <fieldset disabled={busy}>
        <div className="ins-grid">
          <div>
            <h3>Allowed actions</h3>
            {vOptions.map(([key, label]) => (
              <label key={key}>
                <input
                  type="checkbox"
                  name="actions"
                  value={key}
                  defaultChecked={v.actions.includes(key)}
                />
                {label}
              </label>
            ))}
          </div>
          <div>
            <h3>Languages</h3>
            {(["en", "hi", "hinglish", "ta"] as const).map((key) => (
              <label key={key}>
                <input
                  type="checkbox"
                  name="languages"
                  value={key}
                  defaultChecked={v.languages.includes(key)}
                />
                {languages[key]}
              </label>
            ))}
          </div>
        </div>
        <div className="ins-row">
          <label>
            Greeting
            <select className="field" name="tone" defaultValue={v.tone}>
              <option value="direct">Direct</option>
              <option value="warm">Warm</option>
              <option value="formal">Formal</option>
            </select>
          </label>
          <label>
            Reminder interval (min)
            <input
              type="number"
              required
              min={1}
              max={1440}
              className="field"
              name="minutes"
              defaultValue={v.minutes}
            />
          </label>
          <label>
            Hand off after unclear turns
            <input
              type="number"
              required
              min={1}
              max={5}
              className="field"
              name="misses"
              defaultValue={v.misses}
            />
          </label>
        </div>
        <div className="ins-row">
          <button className="btn primary">
            {busy ? "Saving…" : "Save rules"}
          </button>
          <b role="status">{note}</b>
        </div>
      </fieldset>
    </form>
  );
}
const vOptions = [
  ["reattempt", "Reschedule delivery"],
  ["payment-mode", "Switch to prepaid"],
  ["address", "Correct address"],
  ["rto", "Confirm return"],
] as const;
