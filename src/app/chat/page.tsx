"use client";
import { useState, useEffect, useRef } from "react";
import {
  BadgeCheck,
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
import { request, type Thread, states } from "../../ui/shared";
import { say, type Lang } from "../../server/agent/copy";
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
function Chat() {
  const [data, set] = useState<Thread>(),
    [error, fail] = useState(""),
    [text, write] = useState(""),
    [pending, send] = useState(""),
    [panel, show] = useState(""),
    [day, pick] = useState(""),
    [slot, time] = useState("");
  const busy = useRef(false),
    ver = useRef(0);
  useEffect(() => {
    let active = true;
    async function poll() {
      if (busy.current || document.hidden) return;
      const rev = ++ver.current;
      try {
        const r = await request<Thread>("chat", {
          token: location.hash.slice(1),
        });
        if (active && rev === ver.current) {
          set(r);
          fail((e) => (e.startsWith("Connection") ? "" : e));
        }
      } catch (e) {
        if (active && rev === ver.current)
          fail("Connection error. " + (e as Error).message);
      }
    }
    void poll();
    const timer = setInterval(poll, 2500);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);
  if (!data)
    return (
      <div className="chat-load">
        {error ? <p className="warn">{error}</p> : <div className="skeleton" />}
      </div>
    );
  const l = data.lang as Lang,
    ui = labels[l],
    waiting = data.state === "waiting",
    active = waiting || ["ops", "manual"].includes(data.state);
  async function submit(value: string) {
    if (!value.trim() || busy.current || !data) return;
    ++ver.current;
    busy.current = true;
    send(value);
    write("");
    fail("");
    show("");
    try {
      set(
        await request<Thread>("chat", {
          token: location.hash.slice(1),
          text: value,
          last: data.messages.at(-1)?.seq,
        }),
      );
      pick("");
      time("");
    } catch (e) {
      write(value);
      fail((e as Error).message);
    } finally {
      busy.current = false;
      send("");
    }
  }
  return (
    <section className="phone">
      <header>
        <div className="chat-logo">
          <Package size={25} />
        </div>
        <div>
          <h2>
            Dellivery <BadgeCheck size={18} fill="#b2f4d1" color="#095b50" />
          </h2>
          <p>
            {["manual", "ops"].includes(data.state)
              ? "Delivery desk"
              : "Delivery support"}
          </p>
        </div>
        <ShieldCheck size={21} />
      </header>
      <div className="summary">
        <b>{data.brand}</b>
        <span>
          {data.awb} · {data.city}
        </span>
      </div>
      <Messages messages={data.messages} customer pending={pending} />
      {error && (
        <div role="alert" className="warn">
          {error}
        </div>
      )}
      {active ? (
        <footer>
          {waiting &&
            !pending &&
            (panel ? (
              <div className="picker">
                <div className="pick-title">
                  <b>
                    {panel === "slot"
                      ? ui[11] + " · IST"
                      : ui[1] + " · " + data.city}
                  </b>
                  <button aria-label="Close" onClick={() => show("")}>
                    <X size={18} />
                  </button>
                </div>
                {panel === "slot" ? (
                  <>
                    <div className="choices">
                      {data.days.map((d) => (
                        <button
                          key={d}
                          className={"btn " + (day === d ? "primary" : "")}
                          onClick={() => pick(d)}
                        >
                          {new Date(d).toLocaleDateString(
                            l === "hi"
                              ? "hi-IN"
                              : l === "ta"
                                ? "ta-IN"
                                : "en-IN",
                            {
                              weekday: "short",
                              day: "numeric",
                              month: "short",
                              timeZone: "Asia/Kolkata",
                            },
                          )}
                        </button>
                      ))}
                    </div>
                    <div className="choices">
                      {(["morning", "afternoon", "evening"] as const).map(
                        (s) => (
                          <button
                            key={s}
                            onClick={() => time(say(l, s))}
                            className={
                              "btn " + (slot === say(l, s) ? "primary" : "")
                            }
                          >
                            {say(l, s)}
                          </button>
                        ),
                      )}
                    </div>
                    <button
                      className="btn primary"
                      disabled={!data.days.includes(day) || !slot}
                      onClick={() => submit(day + " " + slot)}
                    >
                      {ui[7]}
                    </button>
                  </>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const fd = new FormData(e.currentTarget);
                      void submit(
                        [
                          fd.get("house"),
                          "landmark " + fd.get("landmark"),
                          "PIN " + fd.get("pin"),
                        ].join(", "),
                      );
                    }}
                  >
                    <input
                      required
                      className="field"
                      name="house"
                      pattern=".*[0-9].*"
                      title="Include a house number"
                      maxLength={180}
                      aria-label={ui[8]}
                      placeholder={ui[8]}
                    />
                    <input
                      required
                      className="field"
                      name="landmark"
                      maxLength={100}
                      aria-label={ui[9]}
                      placeholder={ui[9]}
                    />
                    <input
                      required
                      className="field"
                      name="pin"
                      inputMode="numeric"
                      maxLength={6}
                      pattern="[1-9][0-9]{5}"
                      aria-label={ui[10]}
                      placeholder={ui[10]}
                    />
                    <button className="btn primary">{ui[7]}</button>
                  </form>
                )}
              </div>
            ) : (
              <div className="choices quick">
                {data.pending ? (
                  <>
                    <button
                      className="btn primary"
                      onClick={() => submit(ui[4])}
                    >
                      <Check size={16} />
                      {ui[4]}
                    </button>
                    <button className="btn" onClick={() => submit(ui[5])}>
                      {ui[5]}
                    </button>
                  </>
                ) : (
                  <>
                    <button className="btn" onClick={() => show("slot")}>
                      <CalendarDays size={15} />
                      {ui[0]}
                    </button>
                    <button className="btn" onClick={() => show("address")}>
                      <MapPin size={15} />
                      {ui[1]}
                    </button>
                    {data.reason === "COD_NOT_READY" && (
                      <button className="btn" onClick={() => submit(ui[2])}>
                        <CreditCard size={15} />
                        {ui[2]}
                      </button>
                    )}
                    {data.reason === "CUSTOMER_REFUSED" && (
                      <button className="btn" onClick={() => submit(ui[12])}>
                        {ui[12]}
                      </button>
                    )}
                    <button className="btn" onClick={() => submit(ui[3])}>
                      <Headphones size={15} />
                      {ui[3]}
                    </button>
                  </>
                )}
              </div>
            ))}
          {!panel && (
            <form
              className="compose"
              onSubmit={(e) => {
                e.preventDefault();
                void submit(text);
              }}
            >
              <input
                placeholder={ui[6]}
                aria-label="Message"
                value={text}
                maxLength={1500}
                onChange={(e) => write(e.target.value)}
              />
              <button disabled={!!pending || !text.trim()} aria-label="Send">
                <SendHorizontal size={20} />
              </button>
            </form>
          )}
        </footer>
      ) : (
        <div className="chat-end">{states[data.state]}</div>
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
