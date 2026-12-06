import { describeSchedule, parseRunTimes } from "../src/schedule.js";

if (!process.env.SMS_PING_API_KEY) {
  console.error("SMS_PING_API_KEY is required for runtime; smoke only checks modules.");
}

const times = parseRunTimes("13:00,19:00");
if (times.length !== 2) {
  throw new Error("parseRunTimes expected two slots");
}
const sched = describeSchedule();
if (!sched.dailyAt) {
  throw new Error("describeSchedule failed");
}
console.log("smoke ok", sched.dailyAt, sched.timeZone);
