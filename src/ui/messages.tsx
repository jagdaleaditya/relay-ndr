"use client";
import { useEffect, useRef } from "react";
import { CheckCheck } from "lucide-react";
import { clock, stamp, type Message } from "./shared";
export function Messages({
  messages,
  customer = false,
  pending,
}: {
  messages: Message[];
  customer?: boolean;
  pending?: string;
}) {
  const node = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = node.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, pending]);
  return (
    <div ref={node} className="stream" role="log" aria-label="Messages">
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
                    ? "Delivery desk"
                    : "Relay assistant"}
                </b>
              )}
              {m.text}
              <small>
                {clock(m.at)} {own && <CheckCheck size={14} />}
              </small>
            </div>
          </div>
        );
      })}
      {pending && (
        <div className="bubble own sending">
          {pending}
          <small>Sending…</small>
        </div>
      )}
    </div>
  );
}
