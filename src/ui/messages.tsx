"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { CheckCheck } from "lucide-react";
import { clock, stamp, type Message } from "./shared";
export function Messages({
  messages,
  customer = false,
  children,
  locale,
  assistant,
  desk,
  sending,
  pending,
}: {
  messages: Message[];
  customer?: boolean;
  children?: ReactNode;
  locale?: string;
  assistant?: string;
  desk?: string;
  sending?: string;
  pending?: string;
}) {
  const node = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const ownLast = (messages.at(-1)?.sender === "customer") === customer;
  function display(text: string) {
    if (!customer || !locale) return text;
    return text.replace(
      /^(\d{4}-\d\d-\d\d)(?= (?:morning|afternoon|evening|shaam|subah|dopahar|शाम|सुबह|दोपहर|காலை|மாலை|மதியம்)$)/iu,
      (d) => {
        const date = new Date(d);
        return Number.isNaN(+date) || date.toISOString().slice(0, 10) !== d
          ? d
          : date.toLocaleDateString(locale, {
              weekday: "short",
              day: "numeric",
              month: "short",
              timeZone: "Asia/Kolkata",
            }) + " ·";
      },
    );
  }
  useEffect(() => {
    const el = node.current;
    if (el && (follow.current || pending || ownLast))
      el.scrollTop = el.scrollHeight;
  }, [messages.length, pending, ownLast]);
  return (
    <div
      ref={node}
      onScroll={(e) => {
        const box = e.currentTarget;
        follow.current =
          box.scrollHeight - box.scrollTop - box.clientHeight < 72;
      }}
      className="stream"
      role="log"
      aria-label="Messages"
    >
      {messages.map((m, i) => {
        const own = (m.sender === "customer") === customer;
        return (
          <div key={m.seq} className="turn">
            {(!i || stamp(messages[i - 1]!.at) !== stamp(m.at)) && (
              <div className="date-pill">{stamp(m.at)} · IST</div>
            )}
            <div className={"bubble " + (own ? "own" : "")}>
              {m.sender !== "customer" && (
                <b>
                  {m.sender === "operator"
                    ? (desk ?? "Delivery desk")
                    : (assistant ?? "Relay assistant")}
                </b>
              )}
              {display(m.text)}
              <small>
                {clock(m.at)} {own && <CheckCheck size={14} />}
              </small>
            </div>
          </div>
        );
      })}
      {pending && (
        <div className="bubble own sending">
          {display(pending)}
          <small>{sending ?? "Sending…"}</small>
        </div>
      )}
      {children}
    </div>
  );
}
