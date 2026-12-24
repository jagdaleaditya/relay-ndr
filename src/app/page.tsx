"use client";
import "./globals.css";
import { useEffect, useState, useRef } from "react";
import {
  ChartNoAxesCombined,
  LayoutDashboard,
  MessagesSquare,
  Package,
  RefreshCw,
  CalendarDays,
  Download,
  Search,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  LogOut,
  SlidersHorizontal,
} from "lucide-react";
import { Insights } from "../desk/insights";
import { Inbox } from "../desk/inbox";
import { Overview, Table, num } from "../desk/overview";
import {
  reasons,
  states,
  languages,
  stamp,
  clock,
  request,
} from "../ui/shared";
import type { Feed, Case } from "../desk/types";
const tabs = [
  { label: "Overview", Icon: LayoutDashboard },
  { label: "Inbox", Icon: MessagesSquare },
  { label: "Shipments", Icon: Package },
  { label: "Insights", Icon: ChartNoAxesCombined },
];
function Logo() {
  return (
    <div className="logo">
      <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden>
        <path fill="#087f73" d="M0 5h20l10 11-10 11H9l10-11H9z" />
        <circle cx="5" cy="23" r="4" fill="#ef723b" />
      </svg>
      Relay
    </div>
  );
}
function csv(rows: Case[]) {
  const table = [
    ["AWB", "Brand", "City", "Reason", "State", "Language", "Last update UTC"],
    ...rows.map((r) => [
      r.awb,
      r.brand,
      r.city,
      r.reason,
      r.state,
      r.lang,
      r.updated,
    ]),
  ];
  const content = table
    .map((line) =>
      line
        .map(
          (v) =>
            '"' + v.replace(/^[=+@\-\t\r]/, "'$&").replaceAll('"', '""') + '"',
        )
        .join(","),
    )
    .join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type: "text/csv" }));
  a.download = "relay-shipments.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 500);
}
type Filters = Partial<Record<"brand" | "lang" | "reason" | "state", string>>;
export default function Desk() {
  const [feed, set] = useState<Feed>(),
    [error, fail] = useState(""),
    [auth, login] = useState(false),
    [tick, reload] = useState(0),
    [busy, spin] = useState(false),
    [menu, toggle] = useState(false);
  const version = useRef("");
  const [tab, view] = useState(0),
    [query, search] = useState(""),
    [filters, filter] = useState<Filters>({}),
    [page, flip] = useState(0),
    [selected, pick] = useState(""),
    [period, range] = useState("0"),
    [cutoff, cut] = useState(0);
  function refresh() {
    reload((n) => n + 1);
  }
  useEffect(() => {
    let active = true;
    async function load(manual = false) {
      if (!manual && document.hidden) return;
      if (manual) spin(true);
      try {
        const data = await request<Feed>(
          "desk?v=" + encodeURIComponent(version.current),
        );
        if (!active) return;
        if (data.items) {
          version.current = data.revision;
          set(data);
        }
        fail("");
        login(false);
      } catch (e) {
        if (active) {
          const msg = (e as Error).message;
          if (msg === "Sign in") {
            login(true);
            set(undefined);
            version.current = "";
          } else fail(msg);
        }
      } finally {
        if (active) spin(false);
      }
    }
    void load(true);
    const id = setInterval(() => {
      if (!auth) void load();
    }, 4500);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [tick, auth]);
  async function session(action: string, text?: string) {
    try {
      await request("desk", { action, text });
      version.current = "";
      set(undefined);
      login(action === "logout");
      fail("");
      toggle(false);
      refresh();
    } catch (e) {
      fail((e as Error).message);
    }
  }
  function navigate(n: number, f: Filters = {}, id = "") {
    view(n);
    search("");
    flip(0);
    filter(f);
    pick(id);
    toggle(false);
  }
  function openRow(r: Case) {
    navigate(1, {}, r.id);
  }
  const items = feed?.items ?? [];
  const byDate = items.filter((r) => !cutoff || Date.parse(r.at) >= cutoff);
  const rows = byDate.filter(
    (r) =>
      Object.entries(filters).every(
        ([k, v]) => !v || r[k as keyof Filters] === v,
      ) &&
      [r.awb, r.city, r.brand].some((v) =>
        v.toLowerCase().includes(query.toLowerCase().trim()),
      ),
  );
  const row = items.find((r) => r.id === selected);
  const brands = Array.from(new Set(items.map((r) => r.brand))).sort();
  const options = {
    state: states,
    reason: reasons,
    lang: languages,
    brand: Object.fromEntries(brands.map((b) => [b, b])),
  };
  const pageCount = Math.max(1, Math.ceil(rows.length / 15)),
    current = Math.min(page, pageCount - 1);
  const urgent = items.filter((r) => r.state === "ops").length;
  if (auth)
    return (
      <main className="sign">
        <form
          className="box"
          onSubmit={(e) => {
            e.preventDefault();
            void session(
              "login",
              String(new FormData(e.currentTarget).get("password")),
            );
          }}
        >
          <Logo />
          <h2>Operator sign in</h2>
          <input
            className="field"
            name="password"
            type="password"
            placeholder="Desk password"
            required
          />
          {error && <div className="warn">{error}</div>}
          <button className="btn primary">Sign in</button>
        </form>
      </main>
    );
  return (
    <>
      <header className="top">
        <div className="wrap">
          <Logo />
          <nav>
            {tabs.map(({ label, Icon }, i) => (
              <button
                className={tab === i ? "current" : ""}
                key={label}
                onClick={() => navigate(i)}
              >
                <Icon size={17} />
                {label}
                {i === 1 && urgent > 0 && <em>{urgent}</em>}
              </button>
            ))}
          </nav>
          <div className="tools">
            <button className="connection" onClick={() => toggle(!menu)}>
              <i className={error ? "bad" : ""} />
              {error ? "Offline" : feed ? "Live" : "Connecting"}
            </button>
            <button
              className={"refresh " + (busy ? "busy" : "")}
              onClick={refresh}
              aria-label="Refresh data"
            >
              <RefreshCw size={17} />
            </button>
            <button
              className="avatar"
              aria-label="Workspace details"
              onClick={() => toggle(!menu)}
            >
              OP
            </button>
            {menu && (
              <div className="pop box">
                <b>Operations desk</b>
                <p>Sandbox · India (IST)</p>
                <p>
                  Last full sync{" "}
                  {feed?.scan
                    ? stamp(feed.scan) + " " + clock(feed.scan)
                    : "pending"}
                </p>
                <a
                  href="/api/health"
                  target="_blank"
                  rel="noreferrer"
                  className="link"
                >
                  Database status
                </a>
                {!feed?.local && (
                  <button className="link" onClick={() => session("logout")}>
                    <LogOut size={15} /> Sign out
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </header>
      <main className={"wrap workspace " + (tab === 1 ? "inbox-page" : "")}>
        <div className="heading">
          <div>
            <h1>
              {
                [
                  "Recovery overview",
                  "Conversation inbox",
                  "Shipments",
                  "Recovery insights",
                ][tab]
              }
            </h1>
            <p>
              {tab === 0
                ? "Monitor failed deliveries and recovery activity."
                : num(rows.length) + " shipments · India Standard Time"}
            </p>
          </div>
          <div className="heading-actions">
            <label className="period btn">
              <CalendarDays size={16} />
              <select
                aria-label="Attempt period"
                value={period}
                onChange={(e) => {
                  const v = e.target.value;
                  range(v);
                  cut(v === "0" ? 0 : Date.now() - Number(v) * 86400000);
                  flip(0);
                  pick("");
                }}
              >
                <option value="0">All time</option>
                <option value="1">Last 24 hours</option>
                <option value="7">Last 7 days</option>
                <option value="30">Last 30 days</option>
              </select>
              <ChevronDown size={14} />
            </label>
            {tab !== 1 ? (
              <button
                className="btn primary"
                disabled={!rows.length}
                onClick={() => csv(rows)}
              >
                <Download size={16} />
                Export CSV
              </button>
            ) : (
              <button
                className="btn"
                onClick={() => navigate(1, { state: "ops" })}
              >
                Needs attention
              </button>
            )}
          </div>
        </div>
        {error && (
          <p className="warn" role="alert">
            {error} <button onClick={refresh}>Retry</button>
          </p>
        )}
        {!feed ? (
          !error && (
            <>
              <div className="skeleton" />
              <div className="skeleton" />
            </>
          )
        ) : !items.length ? (
          <div className="box empty">
            No shipments yet. Run npm run tms:sync to import your sandbox.
          </div>
        ) : tab === 3 ? (
          <Insights rows={rows} brands={brands} />
        ) : !tab ? (
          <Overview
            rows={byDate}
            select={openRow}
            go={(k, v) => navigate(2, k ? { [k]: v } : {})}
          />
        ) : (
          <>
            <div className="filters">
              <label className="field search">
                <Search size={17} />
                <input
                  aria-label="Search shipments"
                  placeholder="Search AWB, brand or city"
                  value={query}
                  onChange={(e) => {
                    search(e.target.value);
                    flip(0);
                    pick("");
                  }}
                />
              </label>
              {(["state", "reason", "lang", "brand"] as const).map((k, i) => (
                <select
                  key={k}
                  aria-label={k}
                  className="field"
                  value={filters[k] || ""}
                  onChange={(e) => {
                    filter({ ...filters, [k]: e.target.value });
                    flip(0);
                    pick("");
                  }}
                >
                  <option value="">
                    {
                      [
                        "All statuses",
                        "All reasons",
                        "All languages",
                        "All brands",
                      ][i]
                    }
                  </option>
                  {Object.entries(options[k]).map(([id, value]) => (
                    <option key={id} value={id}>
                      {value}
                    </option>
                  ))}
                </select>
              ))}
              <button
                className="icon"
                title="Reset filters"
                aria-label="Reset filters"
                onClick={() => {
                  navigate(tab);
                  range("0");
                  cut(0);
                }}
              >
                <SlidersHorizontal size={16} />
              </button>
            </div>
            {tab === 2 ? (
              <section className="box">
                <Table
                  rows={rows.slice(current * 15, current * 15 + 15)}
                  select={openRow}
                />
                <div className="pager">
                  <span>
                    Page {current + 1} of {pageCount}
                  </span>
                  <button
                    className="icon"
                    aria-label="Previous page"
                    disabled={!current}
                    onClick={() => flip(current - 1)}
                  >
                    <ChevronLeft size={17} />
                  </button>
                  <button
                    className="icon"
                    aria-label="Next page"
                    disabled={current >= pageCount - 1}
                    onClick={() => flip(current + 1)}
                  >
                    <ChevronRight size={17} />
                  </button>
                </div>
              </section>
            ) : (
              <Inbox
                rows={rows}
                row={row}
                select={(r) => pick(r?.id ?? "")}
                refresh={refresh}
              />
            )}
          </>
        )}
      </main>
    </>
  );
}
