const TICK_MS = 10_000;

function parseSingleRunAt(part) {
  const raw = String(part).trim();
  const match = raw.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) {
    throw new Error(`Each RUN_AT time must look like HH:MM (got "${raw}").`);
  }
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) {
    throw new Error(`RUN_AT hour must be 0-23 (got ${match[1]}).`);
  }
  if (!Number.isInteger(minute) || minute < 0 || minute > 59) {
    throw new Error(`RUN_AT minute must be 0-59 (got ${match[2]}).`);
  }
  return { hour, minute };
}

/** One or more local times per day (comma/semicolon/space separated). */
export function parseRunTimes(text) {
  const raw = String(text ?? process.env.RUN_AT ?? "13:00,19:00").trim();
  const parts = raw.split(/[,;]+/).map((s) => s.trim()).filter(Boolean);
  if (parts.length === 0) {
    throw new Error("RUN_AT must include at least one HH:MM time.");
  }
  const times = parts.map(parseSingleRunAt);
  const seen = new Set();
  for (const { hour, minute } of times) {
    const key = `${hour}:${minute}`;
    if (seen.has(key)) {
      throw new Error(`Duplicate RUN_AT time ${formatHm(hour, minute)}.`);
    }
    seen.add(key);
  }
  times.sort((a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute));
  return times;
}

/** @deprecated use parseRunTimes; returns first time only */
export function parseRunAt(text) {
  return parseRunTimes(text)[0];
}

export function scheduleTimeZone() {
  return String(process.env.TZ || "America/New_York").trim() || "America/New_York";
}

function wallClockInZone(timeZone) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const pick = (type) => Number(parts.find((p) => p.type === type)?.value);
  return {
    year: pick("year"),
    month: pick("month"),
    day: pick("day"),
    hour: pick("hour"),
    minute: pick("minute"),
  };
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

export function formatHm(hour, minute) {
  return `${pad2(hour)}:${pad2(minute)}`;
}

function minuteKey(clock) {
  return `${clock.year}-${clock.month}-${clock.day}T${formatHm(clock.hour, clock.minute)}`;
}

function minutesOfDay(hour, minute) {
  return hour * 60 + minute;
}

export function nextRunPhrase(times, timeZone) {
  const list = Array.isArray(times) ? times : [times];
  const now = wallClockInZone(timeZone);
  const nowMin = minutesOfDay(now.hour, now.minute);
  let best = null;

  for (const { hour, minute } of list) {
    const targetMin = minutesOfDay(hour, minute);
    const isToday = targetMin > nowMin;
    const delta = isToday ? targetMin - nowMin : 24 * 60 - nowMin + targetMin;
    if (!best || delta < best.delta) {
      best = { hour, minute, isToday, delta };
    }
  }

  const at = formatHm(best.hour, best.minute);
  const when = best.isToday ? "today" : "tomorrow";
  return `${when} at ${at} (${timeZone})`;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function startDailySchedule(onDailyRun) {
  const timeZone = scheduleTimeZone();
  const times = parseRunTimes();
  let lastRunKey = "";
  for (;;) {
    const now = wallClockInZone(timeZone);
    const key = minuteKey(now);
    const due = times.some((t) => t.hour === now.hour && t.minute === now.minute);
    if (due && lastRunKey !== key) {
      lastRunKey = key;
      await onDailyRun(key);
    }
    await sleep(TICK_MS);
  }
}

export function describeSchedule() {
  const timeZone = scheduleTimeZone();
  const times = parseRunTimes();
  return {
    timeZone,
    dailyAt: times.map(({ hour, minute }) => formatHm(hour, minute)).join(", "),
    times,
    nextRun: nextRunPhrase(times, timeZone),
  };
}