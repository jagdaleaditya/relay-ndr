import { useState } from "react";
import {
  ArrowUpRight,
  Clock3,
  MessageCircle,
  PackageCheck,
  PhoneOff,
  MapPin,
  CalendarDays,
  UserX,
  Wallet,
  LifeBuoy,
  ArrowRight,
  PackageOpen,
} from "lucide-react";
import { metrics, type Case } from "./types";
import { states, reasons, languages, stamp, clock } from "../ui/shared";
import { Van } from "./van";
export const num = (x: number) => x.toLocaleString("en-IN");
export function Badge({ state }: { state: string }) {
  return <span className={"badge " + state}>{states[state]}</span>;
}
export function Brand({ name }: { name: string }) {
  return (
    <span className="brand">
      <span className={"brandmark shade" + (name.charCodeAt(0) % 5)}>
        {name.slice(0, 1)}
      </span>
      {name}
    </span>
  );
}
export function Table({
  rows,
  select,
}: {
  rows: Case[];
  select: (x: Case) => void;
}) {
  return rows.length ? (
    <div className="scroll shiplist">
      <table>
        <thead>
          <tr>
            {[
              "Shipment ID",
              "Brand",
              "Failure reason",
              "Language",
              "Status",
              "Last activity",
              "",
            ].map((label) => (
              <th key={label}>{label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} onClick={() => select(r)}>
              <td>
                <button className="awb">{r.awb}</button>
              </td>
              <td>
                <Brand name={r.brand} />
              </td>
              <td>{reasons[r.reason]}</td>
              <td>{languages[r.lang]}</td>
              <td>
                <Badge state={r.state} />
              </td>
              <td className="muted">
                {stamp(r.updated)}, {clock(r.updated)}
              </td>
              <td>
                <ArrowUpRight size={16} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <div className="empty">
      <PackageOpen />
      No matching shipments
    </div>
  );
}
const icons = [PhoneOff, MapPin, CalendarDays, UserX, Wallet];
const colors: Record<string, string> = {
  hi: "#078473",
  en: "#5894db",
  ta: "#f4a162",
  hinglish: "#9777ce",
  unknown: "#c6d3d6",
};
type Jump = (key?: "state" | "lang" | "reason", value?: string) => void;
export function Overview({
  rows,
  go,
  select,
}: {
  rows: Case[];
  go: Jump;
  select: (r: Case) => void;
}) {
  const m = metrics(rows);
  const [hover, focus] = useState("");
  const groups = Object.keys(languages)
    .map((k) => ({ key: k, count: rows.filter((r) => r.lang === k).length }))
    .filter((x) => x.count > 0)
    .sort((a, b) => b.count - a.count);
  const breakdown = Object.keys(reasons)
    .map((k, i) => ({
      k,
      Icon: icons[i]!,
      n: rows.filter((r) => r.reason === k).length,
    }))
    .sort((a, b) => b.n - a.n);
  const active = groups.find((r) => r.key === hover);
  const median =
    m.median === null
      ? "—"
      : m.median < 60000
        ? "<1 min"
        : m.median < 3600000
          ? Math.round(m.median / 60000) + " min"
          : (m.median / 3600000).toFixed(1) + " hr";
  const entries = [
    {
      label: "Contacted",
      value: num(m.contacted),
      Icon: MessageCircle,
      info: "Shipments with a sent message",
      tint: "green",
    },
    {
      label: "Resolved",
      value: num(m.resolved),
      Icon: PackageCheck,
      info: "Verified actions, including returns",
      tint: "blue",
    },
    {
      label: "Rescue rate",
      value: m.rate === null ? "—" : parseFloat(m.rate.toFixed(2)) + "%",
      Icon: LifeBuoy,
      info: m.saved + " non-return actions / " + m.contacted + " contacted",
      tint: "orange",
    },
    {
      label: "Median resolution",
      value: median,
      Icon: Clock3,
      info: "First contact to verified action",
      tint: "purple",
    },
  ];
  return (
    <>
      <div className="stats">
        <button className="total" onClick={() => go()}>
          <span>Failed deliveries</span>
          <strong>{num(rows.length)}</strong>
          <span className="see">
            View shipments <ArrowRight size={15} />
          </span>
          <Van />
        </button>
        <div className="box metrics">
          {entries.map(({ Icon, label, tint, info, value }) => (
            <div key={label} title={info}>
              <i className={tint}>
                <Icon size={20} />
              </i>
              <div>
                <p>{label}</p>
                <strong>{value}</strong>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="charts">
        <section className="box">
          <div className="cardtitle">
            <h2>Failure reasons</h2>
            <span>Shipments</span>
          </div>
          {breakdown.map(({ k, Icon, n }) => (
            <button className="bar" key={k} onClick={() => go("reason", k)}>
              <Icon size={16} />
              <span>{reasons[k]}</span>
              <i>
                <b
                  style={{ width: (n / (breakdown[0]!.n || 1)) * 100 + "%" }}
                />
              </i>
              <strong>{num(n)}</strong>
              <small>{((n * 100) / (rows.length || 1)).toFixed(1)}%</small>
            </button>
          ))}
        </section>
        <section className="box">
          <div className="cardtitle">
            <h2>Language mix</h2>
          </div>
          <div className="mix">
            <div className="ring">
              <svg viewBox="0 0 120 120">
                <circle
                  cx="60"
                  cy="60"
                  r="50"
                  fill="none"
                  stroke="#eef4f4"
                  strokeWidth="15"
                />
                {groups.map(({ key, count }, index) => {
                  const length = (count / rows.length) * 100;
                  const at =
                    (groups
                      .slice(0, index)
                      .reduce((sum, g) => sum + g.count, 0) *
                      100) /
                    rows.length;
                  return (
                    <circle
                      key={key}
                      onClick={() => go("lang", key)}
                      onFocus={() => focus(key)}
                      onBlur={() => focus("")}
                      onMouseEnter={() => focus(key)}
                      onMouseLeave={() => focus("")}
                      cx="60"
                      cy="60"
                      r="50"
                      pathLength="100"
                      stroke={colors[key]}
                      strokeWidth={hover === key ? 18 : 15}
                      fill="none"
                      strokeDasharray={
                        Math.max(
                          0.01,
                          length - (groups.length > 1 ? 0.55 : 0),
                        ) + " 100"
                      }
                      strokeDashoffset={-at}
                      transform="rotate(-90 60 60)"
                    />
                  );
                })}
              </svg>
              <div>
                <b>{num(active?.count ?? rows.length)}</b>
                <small>{active ? languages[active.key] : "Total"}</small>
              </div>
            </div>
            <div className="legend">
              {groups.map(({ key, count }) => (
                <button
                  key={key}
                  onClick={() => go("lang", key)}
                  onFocus={() => focus(key)}
                  onBlur={() => focus("")}
                  onMouseEnter={() => focus(key)}
                  onMouseLeave={() => focus("")}
                >
                  <i style={{ background: colors[key] }} />
                  {languages[key]}
                  <b>{num(count)}</b>
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>
      <section className="box recent">
        <div className="cardtitle">
          <h2>Latest shipments</h2>
          <button className="link" onClick={() => go()}>
            View all <ArrowRight size={15} />
          </button>
        </div>
        <Table rows={rows.slice(0, 6)} select={select} />
      </section>
    </>
  );
}
