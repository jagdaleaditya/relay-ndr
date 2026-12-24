import { Brief } from "./insights";
import { useState, useEffect, useRef } from "react";
import {
  ArrowLeft,
  Link2Off,
  Copy,
  Check,
  Clock3,
  ExternalLink,
  PackageOpen,
  SendHorizontal,
  UserRound,
  Undo2,
  PanelRight,
  MessagesSquare,
} from "lucide-react";
import type { Case, Detail } from "./types";
import { Badge, Brand } from "./overview";
import { clock, stamp, request, reasons, languages } from "../ui/shared";
import { Messages } from "../ui/messages";
const labels: Record<string, string> = {
  NDR_RECEIVED: "Failure imported",
  contacted: "Chat opened",
  customer_message: "Customer replied",
  confirmation: "Confirmation requested",
  invalid_pin: "Pincode rejected",
  "operator.revoke": "Earlier chat links revoked",
  "operator.take": "Operator took over",
  "operator.release": "Automation resumed",
  "operator.reply": "Operator replied",
  no_reply: "Sent to operations",
  ops: "Human support requested",
  reminder: "Reminder sent",
  reset: "Proposal declined",
  opt_out: "Opt-out requested",
};
export function Conversation({
  row,
  back,
  refresh,
}: {
  row: Case;
  back: () => void;
  refresh: () => void;
}) {
  const [data, set] = useState<Detail>(),
    [text, write] = useState(""),
    [error, fail] = useState(""),
    [sending, send] = useState(""),
    [info, show] = useState(false);
  const [copied, copy] = useState(false);
  const working = useRef(false),
    rev = useRef(0);
  useEffect(() => {
    let mounted = true;
    async function load() {
      if (working.current || document.hidden) return;
      const n = ++rev.current;
      try {
        const d = await request<Detail>(
          "desk?id=" + encodeURIComponent(row.id),
        );
        if (mounted && n === rev.current) {
          set(d);
          fail((old) => (old.startsWith("Connection") ? "" : old));
        }
      } catch {
        if (mounted && n === rev.current)
          fail("Connection lost. Reconnecting…");
      }
    }
    void load();
    const interval = setInterval(load, 2500);
    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, [row.id]);
  async function command(action: string) {
    if (working.current) return;
    working.current = true;
    ++rev.current;
    send(action);
    fail("");
    try {
      set(
        await request<Detail>("desk", {
          action,
          id: row.id,
          text: action === "reply" ? text : undefined,
        }),
      );
      if (action === "reply") write("");
      refresh();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      working.current = false;
      send("");
    }
  }
  const c = data?.chat;
  const state = c?.state ?? row.state;
  const manual = state === "manual" && data?.mine;
  return (
    <div className={"thread " + (info ? "with-info" : "")}>
      <section className="discussion">
        <div className="thread-head">
          <button
            aria-label="Back to list"
            className="mobile-back icon"
            onClick={back}
          >
            <ArrowLeft size={17} />
          </button>
          <div>
            <b>{row.awb}</b>
            <p>
              {row.brand} · {row.city}
            </p>
          </div>
          <button
            aria-label="Shipment details"
            className="icon details-toggle"
            onClick={() => show(!info)}
          >
            <PanelRight size={18} />
          </button>
        </div>
        {error && (
          <div role="alert" className="warn">
            {error}
          </div>
        )}
        {!data ? (
          <div className="skeleton" />
        ) : !c ? (
          <div className="empty">
            <PackageOpen />
            No outreach yet
            <button
              disabled={!!sending}
              className="btn primary"
              onClick={() => command("start")}
            >
              Start conversation
            </button>
          </div>
        ) : (
          <>
            <div className="controls">
              <Badge state={state} />
              <div className="chat-links">
                <button
                  className="copy-link"
                  disabled={!!sending}
                  aria-label="Revoke previous links"
                  title="Revoke previous links"
                  onClick={() => {
                    if (
                      window.confirm(
                        "Invalidate all previous customer links for this chat? You can copy a fresh link afterwards.",
                      )
                    ) {
                      copy(false);
                      void command("revoke");
                    }
                  }}
                >
                  <Link2Off size={16} />
                </button>
                <button
                  className="copy-link"
                  aria-label={copied ? "Copied" : "Copy private chat link"}
                  title={copied ? "Copied" : "Copy private chat link"}
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(
                        new URL(data.link, location.href).href,
                      );
                      copy(true);
                      setTimeout(() => copy(false), 2200);
                    } catch {
                      fail(
                        "Open Customer chat and copy its address from your browser.",
                      );
                    }
                  }}
                >
                  {copied ? <Check size={16} /> : <Copy size={16} />}
                </button>
                <a
                  className="link"
                  href={data.link}
                  target="_blank"
                  rel="noreferrer"
                >
                  Customer chat <ExternalLink size={14} />
                </a>
              </div>
            </div>
            <Messages
              messages={c.messages}
              pending={sending === "reply" ? text : undefined}
            />
            <div className="thread-actions">
              {manual ? (
                <>
                  <form
                    className="reply"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void command("reply");
                    }}
                  >
                    <input
                      className="field"
                      placeholder="Reply as operator…"
                      aria-label="Operator reply"
                      value={text}
                      maxLength={800}
                      disabled={!!sending}
                      onChange={(e) => write(e.target.value)}
                    />
                    <button
                      className="icon primary"
                      aria-label="Send reply"
                      disabled={!!sending || !text.trim()}
                    >
                      <SendHorizontal size={18} />
                    </button>
                  </form>
                  <button
                    className="link"
                    disabled={!!sending}
                    onClick={() => command("release")}
                  >
                    <Undo2 size={15} /> Resume automation
                  </button>
                </>
              ) : ["waiting", "ops", "manual"].includes(state) ? (
                <button
                  disabled={!!sending || !data.available}
                  className="btn primary"
                  onClick={() => command("take")}
                >
                  <UserRound size={16} />
                  {data.available
                    ? "Take over"
                    : "Another operator is replying"}
                </button>
              ) : (
                <span className="muted">
                  {state === "executing"
                    ? "Checking shipment…"
                    : "Conversation ended"}
                </span>
              )}
            </div>
          </>
        )}
      </section>
      <aside className="details">
        <div className="thread-head">
          <h3>Shipment details</h3>
          <button
            aria-label="Close details"
            className="icon details-toggle"
            onClick={() => show(false)}
          >
            <ArrowLeft size={16} />
          </button>
        </div>
        <div className="facts">
          <Brand name={row.brand} />
          <dl>
            {[
              ["City", row.city],
              ["Language", languages[c?.lang ?? row.lang]],
              ["Attempt", row.attempt],
              [
                "COD amount",
                data ? "₹" + data.amount.toLocaleString("en-IN") : "…",
              ],
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          {c && <Brief key={row.id + row.updated} id={row.id} />}
          <div className="reason">
            <b>{reasons[row.reason]}</b>
            <p>{data?.remark}</p>
          </div>
          <h3>
            <Clock3 size={16} /> Shipment timeline
          </h3>
          {data &&
            [
              ...data.events,
              { event: "Delivery attempt failed", at: row.at },
            ].map((e, i) => (
              <div className="event" key={i}>
                <b>{labels[e.event] ?? e.event.replace(/[_.-]/g, " ")}</b>
                <small>
                  {stamp(e.at)} · {clock(e.at)} IST
                </small>
              </div>
            ))}
        </div>
      </aside>
    </div>
  );
}
export function Inbox({
  rows,
  row,
  select,
  refresh,
}: {
  rows: Case[];
  row?: Case;
  select: (r?: Case) => void;
  refresh: () => void;
}) {
  const [limit, more] = useState(50);
  return (
    <div className={"box inbox " + (row ? "selected" : "")}>
      <div className="queue">
        <div className="queue-title">
          Queue <span>{rows.length.toLocaleString("en-IN")}</span>
        </div>
        {rows.slice(0, limit).map((r) => (
          <button
            className={"case " + (r.id === row?.id ? "active" : "")}
            key={r.id}
            onClick={() => select(r)}
          >
            <div>
              <b>{r.brand}</b>
              <small>{stamp(r.updated)}</small>
            </div>
            <p>{r.awb}</p>
            <span>{reasons[r.reason]}</span>
            <Badge state={r.state} />
          </button>
        ))}
        {!rows.length && <div className="empty">No matches</div>}
        {rows.length > limit && (
          <button className="btn" onClick={() => more(limit + 50)}>
            Show more
          </button>
        )}
      </div>
      {row ? (
        <Conversation
          key={row.id}
          row={row}
          back={() => select()}
          refresh={refresh}
        />
      ) : (
        <div className="empty">
          <div className="queue-art">
            <MessagesSquare size={32} />
          </div>
          <h2>
            {rows.length
              ? "Choose a conversation"
              : "No matching conversations"}
          </h2>
          {rows.length ? (
            <>
              <p>View messages, check the timeline or take over a chat.</p>
              <button className="btn primary" onClick={() => select(rows[0])}>
                Open first shipment
              </button>
            </>
          ) : (
            <p>Try a different status or clear your filters.</p>
          )}
        </div>
      )}
    </div>
  );
}
