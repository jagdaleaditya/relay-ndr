"use client";
import "./globals.css";
import { useEffect, useState } from "react";
import type { checkHealth } from "../server/health";
type Status =
  Awaited<ReturnType<typeof checkHealth>>["database"] | "offline" | "checking";
const labels: Record<Status, string> = {
  connected: "Database connected",
  unavailable: "Database unavailable",
  configuration_error: "Check DATABASE_URL",
  offline: "Health check failed",
  checking: "Checking database…",
};
export default function Home() {
  const [state, setState] = useState<{ status: Status; time?: string }>({
    status: "checking",
  });
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9000);
    let active = true;
    async function read() {
      try {
        const res = await fetch("/api/health", {
          cache: "no-store",
          signal: controller.signal,
        });
        const data = await res.json();
        if (!Object.hasOwn(labels, data.database)) throw Error();
        if (active)
          setState({
            status: data.database,
            time: new Date(data.checkedAt).toLocaleTimeString(),
          });
      } catch {
        if (active) setState({ status: "offline" });
      } finally {
        clearTimeout(timeout);
      }
    }
    void read();
    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [attempt]);
  const checking = state.status === "checking";
  return (
    <main>
      <header>
        <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden>
          <path fill="#087f73" d="M0 5h20l10 11-10 11H9l10-11H9z" />
          <circle cx="5" cy="23" r="4" fill="#ef723b" />
        </svg>
        Relay
      </header>
      <section>
        <div className="banner">
          <small>DELIVERY RECOVERY</small>
          <h1>System status</h1>
          <svg viewBox="0 0 240 130" aria-hidden>
            <path
              d="M10 97H86Q111 97 111 70T136 43H213"
              fill="none"
              stroke="#86daca"
              strokeDasharray="5 6"
              strokeWidth="2"
            />
            <circle cx="10" cy="97" r="6" fill="#bcf6db" />
            <path
              fill="#ff975f"
              fillRule="evenodd"
              d="M213 49Q175 7 213 5Q251 7 213 49M207 21a6 6 0 1 0 12 0a6 6 0 1 0-12 0"
            />
            <g stroke="#113c3b" strokeWidth="2" strokeLinejoin="round">
              <path fill="#b8f2da" d="m70 41 37 19v41l-37-19z" />
              <path fill="#5ac6ac" d="m107 60 37-19v41l-37 19z" />
              <path fill="#e1ffe9" d="m70 41 37-19 37 19-37 19z" />
              <path fill="#ff975f" d="m84 34 10-5 37 19v17l-10 5V53z" />
            </g>
          </svg>
        </div>
        <div className="row">
          <div role="status">
            <strong className={state.status}>{labels[state.status]}</strong>
            <p>
              {checking
                ? "Running a PostgreSQL query"
                : state.status === "connected"
                  ? "Last verified at " + state.time
                  : "Check the local setup in README.md and retry."}
            </p>
          </div>
          <button
            disabled={checking}
            onClick={() => {
              setState({ status: "checking" });
              retry((n) => n + 1);
            }}
          >
            Check again
          </button>
        </div>
      </section>
      <footer>
        Module 01 · Foundation <a href="/api/health">View health JSON ↗</a>
      </footer>
    </main>
  );
}
