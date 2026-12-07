import { pingSmsOnce } from "./ping.js";
import { log, logSection } from "./logger.js";

function maxAttempts() {
  const n = Number(process.env.SMS_PING_MAX_ATTEMPTS || "3");
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 3;
}

function retryDelayMs() {
  const n = Number(process.env.SMS_PING_RETRY_DELAY_MS || "60000");
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 60_000;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function apiKeyFromEnv() {
  return String(process.env.SMS_PING_API_KEY || "").trim();
}

/** Single GET to the API (no retries) — used by the web UI test button. */
export async function runManualPingOnce() {
  const apiKey = apiKeyFromEnv();
  return pingSmsOnce({ apiKey });
}

export async function runWithRetries() {
  const apiKey = apiKeyFromEnv();
  const attempts = maxAttempts();
  const delayMs = retryDelayMs();
  let last;

  for (let i = 1; i <= attempts; i++) {
    logSection(`SMS ping attempt ${i}/${attempts}`);
    last = await pingSmsOnce({ apiKey });
    if (last.ok) {
      log(`Success: status=${last.status} body=${JSON.stringify(last.body)}`);
      return { ok: true, attempts: i, last };
    }
    log(`Failed: ${last.error || "unknown"}`);
    if (i < attempts && delayMs > 0) {
      log(`Retrying in ${delayMs / 1000}s...`);
      await sleep(delayMs);
    }
  }

  logSection("SMS ping failed after all attempts");
  return { ok: false, attempts, last };
}