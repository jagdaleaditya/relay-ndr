"use client";
import Link from "next/link";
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
  RotateCcw,
  Headphones,
  Clock3,
  UserRoundCheck,
  ArrowUpRight,
  LockKeyhole,
  Eye,
  EyeOff,
} from "lucide-react";
import { Van } from "../desk/van";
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
  const [visible, reveal] = useState(false),
    [returnList, remember] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (e.key === "Escape") toggle(false);
      if (
        e.key === "/" &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !(
          e.target instanceof HTMLInputElement ||
          e.target instanceof HTMLTextAreaElement ||
          e.target instanceof HTMLSelectElement
        ) &&
        searchRef.current
      ) {
        e.preventDefault();
        searchRef.current.focus();
      }
    }
    document.addEventListener("keydown", keys);
    return () => document.removeEventListener("keydown", keys);
  }, []);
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
    remember(false);
    view(n);
    search("");
    flip(0);
    filter(f);
    pick(id);
    toggle(false);
  }
  function openRow(r: Case) {
    if (tab === 2) {
      remember(true);
      view(1);
      pick(r.id);
      toggle(false);
    } else navigate(1, {}, r.id);
    window.scrollTo(0, 0);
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
  const urgent = byDate.filter((r) => r.state === "ops").length;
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
          <div className="sign-art">
            <Logo />
            <Van />
          </div>
          <div>
            <h2>Operator sign in</h2>
            <p>Open your delivery recovery workspace.</p>
          </div>
          <label className="pass">
            <LockKeyhole size={17} />
            <input
              className="field"
              name="password"
              autoComplete="current-password"
              aria-label="Desk password"
              type={visible ? "text" : "password"}
              placeholder="Desk password"
              required
            />
            <button
              type="button"
              aria-label={visible ? "Hide password" : "Show password"}
              onClick={() => reveal(!visible)}
            >
              {visible ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </label>
          {error && (
            <div role="alert" className="warn">
              {error}
            </div>
          )}
          <button className="btn primary">Sign in</button>
          <Link
            href="/demo"
            prefetch={false}
            style={{
              color: "var(--green)",
              textAlign: "center",
              fontWeight: 700,
            }}
          >
            Explore the demo without signing in →
          </Link>
        </form>
      </main>
    );
  return (
    <>
      <header className="top">
        <div className="wrap">
          <Logo />
          <nav aria-label="Workspace">
            {tabs.map(({ label, Icon }, i) => (
              <button
                className={tab === i ? "current" : ""}
                key={label}
                aria-current={tab === i ? "page" : undefined}
                onClick={() => navigate(i)}
              >
                <Icon size={17} />
                {label}
                {i === 1 && urgent > 0 && <em>{urgent}</em>}
              </button>
            ))}
          </nav>
          <div className="tools">
            <button
              aria-expanded={menu}
              className="connection"
              onClick={() => toggle(!menu)}
            >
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
                onClick={() =>
                  navigate(1, filters.state === "ops" ? {} : { state: "ops" })
                }
              >
                {filters.state === "ops"
                  ? "All conversations"
                  : "Needs attention"}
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
          <>
            <div className="shortcuts" aria-label="Conversation shortcuts">
              {(
                [
                  { key: "ops", title: "Needs attention", Icon: Headphones },
                  {
                    key: "manual",
                    title: "Human takeover",
                    Icon: UserRoundCheck,
                  },
                  { key: "waiting", title: "Waiting for reply", Icon: Clock3 },
                ] as const
              ).map(({ key, title, Icon }) => (
                <button
                  className={key}
                  key={key}
                  onClick={() => navigate(1, { state: key })}
                >
                  <Icon size={17} />
                  <span>{title}</span>
                  <strong>
                    {num(byDate.filter((r) => r.state === key).length)}
                  </strong>
                  <ArrowUpRight size={16} />
                </button>
              ))}
            </div>
            <Overview
              rows={byDate}
              select={openRow}
              go={(k, v) => navigate(2, k ? { [k]: v } : {})}
            />
          </>
        ) : (
          <>
            <div className="filters">
              <label className="field search">
                <Search size={17} />
                <input
                  type="search"
                  ref={searchRef}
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
                  title={options[k][filters[k] ?? ""]}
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
                <RotateCcw size={16} />
              </button>
            </div>
            {tab === 1 && returnList && (
              <button
                className="back-shipments link"
                onClick={() => {
                  pick("");
                  view(2);
                  remember(false);
                }}
              >
                <ChevronLeft size={16} />
                Back to filtered shipments
              </button>
            )}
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
                select={(r) => {
                  pick(r?.id ?? "");
                  if (!r && returnList) {
                    view(2);
                    remember(false);
                  }
                }}
                refresh={refresh}
              />
            )}
          </>
        )}
      </main>
    </>
  );
}
