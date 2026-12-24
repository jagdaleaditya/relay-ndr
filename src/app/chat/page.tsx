"use client";
import { useState, useEffect, useRef } from "react";
import {
  Languages,
  ChevronDown,
  RotateCcw,
  Sunrise,
  Sun,
  Sunset,
  ArrowRight,
  LockKeyhole,
  CircleCheck,
  ChevronRight,
  Link2Off,
  LoaderCircle,
  CalendarDays,
  Check,
  CreditCard,
  Headphones,
  MapPin,
  Package,
  SendHorizontal,
  ShieldCheck,
  X,
} from "lucide-react";
import { Messages } from "../../ui/messages";
import { request, type Thread, RequestError } from "../../ui/shared";
import { say, type Lang } from "../../server/agent/copy";
import { Van } from "../../desk/van";
import { names, words } from "./words";
import "./style.css";

const labels = {
  en: [
    "Reschedule",
    "Fix address",
    "Pay online",
    "Talk to team",
    "Yes",
    "No",
    "Message",
    "Send",
    "House number and street",
    "Landmark",
    "Pincode",
    "Choose a slot",
    "Return parcel",
  ],
  hinglish: [
    "Din badlein",
    "Address sudharein",
    "Online pay",
    "Team se baat",
    "Haan",
    "Nahi",
    "Message",
    "Bhejein",
    "House number aur street",
    "Landmark",
    "PIN",
    "Samay chunein",
    "Wapas bhejein",
  ],
  hi: [
    "दिन बदलें",
    "पता सुधारें",
    "ऑनलाइन भुगतान",
    "टीम से बात",
    "हाँ",
    "नहीं",
    "संदेश",
    "भेजें",
    "मकान नंबर और गली",
    "पहचान",
    "पिनकोड",
    "समय चुनें",
    "वापस भेजें",
  ],
  ta: [
    "தேதி மாற்றம்",
    "முகவரி மாற்றம்",
    "ஆன்லைனில்",
    "உதவி",
    "ஆம்",
    "இல்லை",
    "செய்தி",
    "அனுப்பு",
    "வீட்டு எண் மற்றும் தெரு",
    "அடையாளம்",
    "அஞ்சல் குறியீடு",
    "நேரத்தைத் தேர்வு செய்க",
    "திருப்பி அனுப்புங்கள்",
  ],
} as const;
function Sheet({
  children,
  close,
  title,
  label,
}: {
  children: React.ReactNode;
  close: () => void;
  title: string;
  label: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = ref.current!;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="sheet-title"
      onCancel={close}
      className="picker"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div>
        <div className="pick-title">
          <h2 id="sheet-title">{title}</h2>
          <button aria-label={label} onClick={close}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
function Chat() {
  const [data, set] = useState<Thread>(),
    [error, fail] = useState<"offline" | "invalid" | "failed" | "">(""),
    [text, write] = useState(""),
    [pending, send] = useState(""),
    [panel, show] = useState(""),
    [day, pick] = useState(""),
    [slot, time] = useState<"morning" | "afternoon" | "evening">(),
    [chosen, choose] = useState<Lang>(),
    [refresh, retry] = useState(0);
  const busy = useRef(false),
    ver = useRef(0),
    timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    let active = true,
      delay = 2500;
    const reset = () => location.reload();
    async function poll() {
      clearTimeout(timer.current);
      if (!active) return;
      if (!busy.current && !document.hidden) {
        const rev = ++ver.current;
        try {
          const r = await request<Thread>("chat", {
            token: location.hash.slice(1),
          });
          if (active && rev === ver.current) {
            set(r);
            fail((e) => (e === "offline" ? "" : e));
            if (r.state !== "waiting" || r.pending)
              show((p) => (p === "safe" ? p : ""));
            delay = 2500;
          }
        } catch (e) {
          if (active && rev === ver.current) {
            if (e instanceof RequestError && [403, 404].includes(e.status)) {
              fail("invalid");
              set(undefined);
              return;
            }
            fail("offline");
            delay = Math.min(delay * 2, 20000);
          }
        }
      }
      if (active) timer.current = setTimeout(poll, delay);
    }
    void poll();
    document.addEventListener("visibilitychange", poll);
    window.addEventListener("online", poll);
    window.addEventListener("hashchange", reset);
    return () => {
      active = false;
      clearTimeout(timer.current);
      document.removeEventListener("visibilitychange", poll);
      window.removeEventListener("online", poll);
      window.removeEventListener("hashchange", reset);
    };
  }, [refresh]);
  if (!data)
    return (
      <div className="chat-load" role="status">
        {error ? (
          <>
            <Link2Off size={32} />
            <h1>
              {error === "invalid"
                ? "This chat link is unavailable"
                : "Unable to connect"}
            </h1>
            <p>
              {error === "invalid"
                ? "Open the latest link from your delivery message or ask the sender for a fresh link."
                : "Check your internet connection and try again."}
            </p>
            {error !== "invalid" && (
              <button
                className="btn primary"
                onClick={() => retry((r) => r + 1)}
              >
                Try again
              </button>
            )}
          </>
        ) : (
          <>
            <div className="skeleton" />
            <div className="skeleton" />
          </>
        )}
      </div>
    );
  const l =
    chosen && data.languages?.includes(chosen) ? chosen : (data.lang as Lang);
  const ui = labels[l],
    w = words(l),
    waiting = data.state === "waiting",
    human = ["ops", "manual"].includes(data.state),
    active = waiting || human;
  const state = data.state as
    | "waiting"
    | "ops"
    | "manual"
    | "resolved"
    | "closed"
    | "executing"
    | "opt_out";
  const status = data.pending && waiting ? w("review") : w(state);
  const locale = l === "ta" ? "ta-IN" : l === "hi" ? "hi-IN" : "en-IN";
  const dateLabel = (d: string) =>
    new Date(d).toLocaleDateString(locale, {
      weekday: "short",
      day: "numeric",
      month: "short",
      timeZone: "Asia/Kolkata",
    });
  async function submit(value: string, quick = true) {
    if (!value.trim() || busy.current || !data) return;
    const draft = quick ? text : "";
    ++ver.current;
    busy.current = true;
    send(value);
    write(draft);
    fail("");
    show("");
    try {
      const r = await request<Thread>("chat", {
        token: location.hash.slice(1),
        text: value,
        last: data.messages.at(-1)?.seq,
        language: quick ? l : chosen,
      });
      set(r);
      pick("");
      time(undefined);
    } catch (e) {
      if (e instanceof RequestError && [403, 404].includes(e.status)) {
        set(undefined);
        fail("invalid");
        return;
      }
      if (!quick || panel === "address") write(value);
      fail("failed");
      retry((i) => i + 1);
    } finally {
      busy.current = false;
      send("");
    }
  }
  const actionList = [
    {
      kind: "reattempt",
      label: ui[0],
      Icon: CalendarDays,
    },
    { kind: "address", label: ui[1], Icon: MapPin },
    ...(data.reason === "COD_NOT_READY"
      ? [
          {
            kind: "payment-mode",
            label: ui[2],
            Icon: CreditCard,
          },
        ]
      : []),
    ...(data.reason === "CUSTOMER_REFUSED"
      ? [
          {
            kind: "rto",
            label: ui[12],
            Icon: RotateCcw,
          },
        ]
      : []),
    { kind: "team", label: ui[3], Icon: Headphones },
  ].filter(
    (a) => a.kind === "team" || data.actions?.includes(a.kind) !== false,
  );
  if (
    data.reason === "ADDRESS_ISSUE" ||
    data.reason === "COD_NOT_READY" ||
    data.reason === "CUSTOMER_REFUSED"
  ) {
    const first =
      data.reason === "ADDRESS_ISSUE"
        ? "address"
        : data.reason === "COD_NOT_READY"
          ? "payment-mode"
          : "rto";
    actionList.sort(
      (a, b) => Number(b.kind === first) - Number(a.kind === first),
    );
  }
  const enabled = data.languages ?? Object.keys(names);
  const review = data.review;
  return (
    <section className="phone" lang={l === "hinglish" ? "hi-Latn" : l}>
      <aside className="parcel">
        <div className="parcel-info">
          <span>
            <Package size={16} />
            {w("shipment")}
          </span>
          <h1>{data.brand}</h1>
          <p>
            {data.awb} · {data.city}
          </p>
        </div>
        <Van />
        <div className="progress-line">
          <i className={state === "resolved" ? "complete" : ""} />
          {status}
        </div>
        <div className="privacy">
          <ShieldCheck size={20} />
          <div>
            <b>{w("safety")}</b>
            <p>{w("privacy")}</p>
          </div>
        </div>
      </aside>
      <header>
        <div className="chat-logo">
          <svg width="29" height="29" viewBox="0 0 32 32" aria-hidden>
            <path fill="#007766" d="M0 5h20l10 11-10 11H9l10-11H9z" />
            <circle cx="5" cy="23" r="4" fill="#ef723b" />
          </svg>
        </div>
        <div>
          <h2>Dellivery</h2>
          <p>{human ? w("desk") : w("support")}</p>
        </div>
        <label className="lang">
          <Languages size={16} />
          {names[l]}
          <ChevronDown size={14} />
          <select
            aria-label="Language"
            value={l}
            onChange={(e) => choose(e.target.value as Lang)}
          >
            {Object.entries(names)
              .filter(([k]) => enabled.includes(k) || k === l)
              .map(([k, name]) => (
                <option key={k} value={k}>
                  {name}
                </option>
              ))}
          </select>
        </label>
        <button
          className="safety"
          onClick={() => show("safe")}
          aria-label={w("safety")}
        >
          <ShieldCheck size={21} />
        </button>
      </header>
      <Messages
        messages={data.messages}
        customer
        pending={pending}
        desk={w("desk")}
        assistant={w("bot")}
        sending={w("sending")}
        locale={locale}
      >
        {data.messages.length <= 1 && waiting && !pending && (
          <p className="safety-tip">
            <LockKeyhole size={14} />
            {w("privacy")}
          </p>
        )}
      </Messages>
      {error && (
        <div className="warn" role="alert">
          {error === "offline" ? w("reconnect") : w("failed")}
        </div>
      )}
      {active ? (
        <footer>
          {waiting &&
            !pending &&
            (data.pending ? (
              <div className="review">
                <strong>{w("review")}</strong>
                {review && (
                  <p>
                    {review.kind === "reattempt"
                      ? dateLabel(review.date) +
                        " · " +
                        say(l, review.slot) +
                        " · IST"
                      : review.kind === "address"
                        ? [
                            review.line1,
                            review.landmark,
                            review.city,
                            review.pincode,
                          ].join(", ")
                        : review.kind === "rto"
                          ? say(l, "rto")
                          : say(l, "prepaid")}
                  </p>
                )}
                <div>
                  <button className="btn" onClick={() => submit(ui[5])}>
                    {w("cancel")}
                  </button>
                  <button className="btn primary" onClick={() => submit(ui[4])}>
                    <Check size={17} />
                    {w("confirm")}
                  </button>
                </div>
              </div>
            ) : (
              <div className="quick">
                <strong>{w("actions")}</strong>
                <div>
                  {actionList.map(({ kind, label, Icon }) => (
                    <button
                      key={kind}
                      onClick={() =>
                        kind === "reattempt"
                          ? show("slot")
                          : kind === "address"
                            ? show("address")
                            : submit(label)
                      }
                    >
                      <i>
                        <Icon size={19} />
                      </i>
                      {label}
                      <ChevronRight size={16} />
                    </button>
                  ))}
                </div>
              </div>
            ))}
          <form
            className="compose"
            onSubmit={(e) => {
              e.preventDefault();
              void submit(text, false);
            }}
          >
            <input
              placeholder={ui[6]}
              aria-label={ui[6]}
              value={text}
              maxLength={1500}
              disabled={!!pending}
              onChange={(e) => write(e.target.value)}
            />
            <button disabled={!!pending || !text.trim()} aria-label={ui[7]}>
              {pending ? (
                <LoaderCircle className="spinning" size={20} />
              ) : (
                <SendHorizontal size={20} />
              )}
            </button>
          </form>
        </footer>
      ) : (
        <div className="chat-end" role="status">
          {state === "executing" ? (
            <LoaderCircle className="spinning" />
          ) : state === "resolved" ? (
            <CircleCheck />
          ) : (
            <LockKeyhole />
          )}
          {status}
        </div>
      )}
      {panel && (
        <Sheet
          title={
            panel === "safe"
              ? w("safety")
              : panel === "slot"
                ? ui[11] + " · IST"
                : ui[1] + " · " + data.city
          }
          label={w("close")}
          close={() => show("")}
        >
          {panel === "safe" ? (
            <p>{w("privacy")}</p>
          ) : panel === "slot" ? (
            <>
              <p>{w("slotHelp")}</p>
              <div className="choices">
                {data.days.map((d) => (
                  <button
                    key={d}
                    aria-pressed={d === day}
                    onClick={() => pick(d)}
                  >
                    {dateLabel(d)}
                  </button>
                ))}
              </div>
              <div className="choices">
                {(["morning", "afternoon", "evening"] as const).map((s, i) => {
                  const Icon = [Sunrise, Sun, Sunset][i]!;
                  return (
                    <button
                      key={s}
                      aria-pressed={s === slot}
                      onClick={() => time(s)}
                    >
                      <Icon size={22} />
                      {say(l, s)}
                    </button>
                  );
                })}
              </div>
              <button
                className="btn primary"
                disabled={!data.days.includes(day) || !slot}
                onClick={() => slot && submit(day + " " + say(l, slot))}
              >
                {w("preview")}
                <ArrowRight size={17} />
              </button>
            </>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                void submit(
                  [
                    String(fd.get("house")).trim(),
                    "landmark " + String(fd.get("landmark")).trim(),
                    "PIN " + fd.get("pin"),
                  ].join(", "),
                );
              }}
            >
              <p>{w("addressHelp")}</p>
              <label>
                {ui[8]}
                <input
                  required
                  className="field"
                  autoComplete="address-line1"
                  name="house"
                  pattern=".*[0-9].*"
                  title={w("addressHelp")}
                  maxLength={180}
                />
              </label>
              <label>
                {ui[9]}
                <input
                  required
                  className="field"
                  name="landmark"
                  pattern=".*\S.*"
                  maxLength={100}
                />
              </label>
              <label>
                {ui[10]}
                <input
                  required
                  className="field"
                  name="pin"
                  autoComplete="postal-code"
                  inputMode="numeric"
                  maxLength={6}
                  pattern="[1-9][0-9]{5}"
                  title={w("addressHelp")}
                />
              </label>
              <button className="btn primary">
                {w("preview")}
                <ArrowRight size={17} />
              </button>
            </form>
          )}
        </Sheet>
      )}
    </section>
  );
}
export default function Page() {
  return (
    <main className="customer">
      <Chat />
    </main>
  );
}
