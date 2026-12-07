import http from "node:http";
import { describeSchedule } from "./schedule.js";
import { runManualPingOnce } from "./run-daily-ping.js";
import { log } from "./logger.js";

const DEFAULT_URL = "https://www.bocatennisladder.com/api/sms/ping";

function webEnabled() {
  const v = String(process.env.WEB_UI_ENABLED ?? "1").trim().toLowerCase();
  return v !== "0" && v !== "false" && v !== "no";
}

function webPort() {
  const n = Number(process.env.WEB_PORT || "8891");
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 8891;
}

function pingUrl() {
  return String(process.env.SMS_PING_URL || DEFAULT_URL).trim() || DEFAULT_URL;
}

function json(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(body);
}

function html(res, status, body) {
  res.writeHead(status, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(body);
}

function statusPayload() {
  const sched = describeSchedule();
  return {
    timeZone: sched.timeZone,
    scheduleSummary: sched.scheduleSummary,
    runAt: sched.runAt,
    nextRunPhrase: sched.nextRun,
    nextRunLabel: sched.nextRunLabel,
    nextRunIso: sched.nextRunIso,
    nextRunLocalDate: sched.nextRunLocalDate,
    nextRunLocalTime: sched.nextRunLocalTime,
    smsPingUrl: pingUrl(),
    serverTimeIso: new Date().toISOString(),
  };
}

function homePage() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Google Voice SMS ping</title>
  <style>
    :root { font-family: system-ui, sans-serif; color: #1a1a1a; background: #f4f6f8; }
    body { max-width: 36rem; margin: 2rem auto; padding: 0 1rem; }
    .card { background: #fff; border-radius: 12px; padding: 1.25rem 1.5rem; box-shadow: 0 1px 3px rgba(0,0,0,.08); margin-bottom: 1rem; }
    h1 { font-size: 1.35rem; margin: 0 0 .5rem; }
  .next { font-size: 1.1rem; font-weight: 600; margin: .5rem 0; }
    .meta { color: #555; font-size: .9rem; line-height: 1.5; }
    button { font-size: 1rem; padding: .6rem 1.2rem; border: 0; border-radius: 8px; background: #0b5fff; color: #fff; cursor: pointer; }
    button:disabled { opacity: .5; cursor: wait; }
    #result { margin-top: 1rem; font-size: .9rem; white-space: pre-wrap; word-break: break-word; }
    .ok { color: #0a7a2f; }
    .err { color: #b00020; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Google Voice SMS ping</h1>
    <p class="meta">Scheduled pings keep your Google Voice number active via Boca Tennis Ladder.</p>
    <p class="next" id="next-label">Loading…</p>
    <p class="meta" id="schedule-meta"></p>
    <p class="meta" id="updated"></p>
  </div>
  <div class="card">
    <p class="meta">Send one test SMS now (uses server <code>SMS_PING_API_KEY</code>, not your browser).</p>
    <button type="button" id="test-btn">Test ping now</button>
    <div id="result" aria-live="polite"></div>
  </div>
  <script>
    const nextLabel = document.getElementById("next-label");
    const scheduleMeta = document.getElementById("schedule-meta");
    const updated = document.getElementById("updated");
    const btn = document.getElementById("test-btn");
    const result = document.getElementById("result");

    async function refreshStatus() {
      const res = await fetch("/api/status");
      const data = await res.json();
      nextLabel.textContent = "Next run: " + data.nextRunLabel;
      scheduleMeta.innerHTML =
        "<strong>" + data.scheduleSummary + "</strong> (" + data.timeZone + ")<br />" +
        "API: <code>" + data.smsPingUrl + "</code>";
      updated.textContent = "Status refreshed " + new Date(data.serverTimeIso).toLocaleString();
    }

    btn.addEventListener("click", async () => {
      btn.disabled = true;
      result.className = "";
      result.textContent = "Calling API…";
      try {
        const res = await fetch("/api/ping", { method: "POST" });
        const data = await res.json();
        result.className = data.ok ? "ok" : "err";
        result.textContent = JSON.stringify(data, null, 2);
        await refreshStatus();
      } catch (e) {
        result.className = "err";
        result.textContent = String(e);
      } finally {
        btn.disabled = false;
      }
    });

    refreshStatus();
    setInterval(refreshStatus, 30_000);
  </script>
</body>
</html>`;
}

let pingInFlight = false;

async function handlePing(res) {
  if (pingInFlight) {
    json(res, 429, { ok: false, error: "A ping is already in progress." });
    return;
  }
  pingInFlight = true;
  try {
    log("Web UI: manual test ping");
    const last = await runManualPingOnce();
    json(res, last.ok ? 200 : 502, {
      ok: last.ok,
      status: last.status,
      body: last.body,
      error: last.error,
    });
  } finally {
    pingInFlight = false;
  }
}

export function startWebServer() {
  if (!webEnabled()) {
    log("Web UI disabled (WEB_UI_ENABLED=0).");
    return null;
  }

  const port = webPort();
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);

    try {
      if (req.method === "GET" && url.pathname === "/") {
        html(res, 200, homePage());
        return;
      }
      if (req.method === "GET" && url.pathname === "/api/status") {
        json(res, 200, statusPayload());
        return;
      }
      if (req.method === "POST" && url.pathname === "/api/ping") {
        await handlePing(res);
        return;
      }
      json(res, 404, { error: "Not found" });
    } catch (error) {
      log(`Web UI error: ${error.message || error}`);
      json(res, 500, { ok: false, error: error.message || String(error) });
    }
  });

  server.listen(port, "0.0.0.0", () => {
    log(`Web UI listening on http://0.0.0.0:${port}/`);
  });

  return server;
}