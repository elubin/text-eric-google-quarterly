import { fileURLToPath } from "node:url";
import { startSchedule, describeSchedule } from "./schedule.js";
import { runWithRetries } from "./run-daily-ping.js";
import { log, logSection } from "./logger.js";
import { startWebServer } from "./web.js";

function requireApiKey() {
  const key = String(process.env.SMS_PING_API_KEY || "").trim();
  if (!key) {
    throw new Error("Set SMS_PING_API_KEY in the environment.");
  }
  return key;
}

async function runDailyJob(runKey) {
  logSection(`Scheduled SMS ping ${runKey}`);
  const result = await runWithRetries();
  const { nextRun } = describeSchedule();
  if (result.ok) {
    log(`Daily ping complete after ${result.attempts} attempt(s). Next run ${nextRun}.`);
  } else {
    log(`Daily ping failed after ${result.attempts} attempt(s). Next run ${nextRun}.`);
  }
}

async function main() {
  requireApiKey();
  const runNow = process.argv.includes("--now") || process.env.RUN_PING_NOW === "1";

  logSection("google-voice quarterly SMS ping");
  const sched = describeSchedule();
  log(`Timezone: ${sched.timeZone}`);
  log(`Schedule: ${sched.scheduleSummary} (${sched.timeZone})`);
  log(`SMS URL: ${process.env.SMS_PING_URL || "https://www.bocatennisladder.com/api/sms/ping"}`);

  if (runNow) {
    await runDailyJob("manual");
    return;
  }

  startWebServer();

  log(`Next run: ${sched.nextRunLabel} (${sched.nextRun}). Polling every 10s.`);
  await startSchedule(runDailyJob);
}

const isDirectRun = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isDirectRun) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
