import {
  describeSchedule,
  parseRunTimes,
  computeNextRun,
  parseQuarterlyMonths,
  parseQuarterlyDayOfMonth,
} from "../src/schedule.js";

if (!process.env.SMS_PING_API_KEY) {
  console.error("SMS_PING_API_KEY is required for runtime; smoke only checks modules.");
}

const times = parseRunTimes("13:00");
const months = parseQuarterlyMonths("1,4,7,10");
const day = parseQuarterlyDayOfMonth("1");
const qNext = computeNextRun(times, months, day, "America/New_York");
if (!qNext.label) {
  throw new Error("computeNextRun failed");
}
const sched = describeSchedule();
if (!sched.runAt || !sched.scheduleSummary.includes("Quarterly")) {
  throw new Error("describeSchedule failed");
}
console.log("smoke ok", sched.scheduleSummary, "next", qNext.localDate);