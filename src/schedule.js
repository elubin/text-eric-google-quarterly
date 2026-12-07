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

function wallPartsFromInstant(ms, timeZone) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(ms));
}

function pickPart(parts, type) {
  return Number(parts.find((p) => p.type === type)?.value);
}

function wallClockInZone(timeZone) {
  const parts = wallPartsFromInstant(Date.now(), timeZone);
  return {
    year: pickPart(parts, "year"),
    month: pickPart(parts, "month"),
    day: pickPart(parts, "day"),
    hour: pickPart(parts, "hour"),
    minute: pickPart(parts, "minute"),
  };
}

export function zonedWallTimeToUtcMs({ year, month, day, hour, minute }, timeZone) {
  let utc = Date.UTC(year, month - 1, day, hour, minute, 0);
  for (let i = 0; i < 8; i++) {
    const parts = wallPartsFromInstant(utc, timeZone);
    const w = {
      year: pickPart(parts, "year"),
      month: pickPart(parts, "month"),
      day: pickPart(parts, "day"),
      hour: pickPart(parts, "hour"),
      minute: pickPart(parts, "minute"),
    };
    if (
      w.year === year &&
      w.month === month &&
      w.day === day &&
      w.hour === hour &&
      w.minute === minute
    ) {
      return utc;
    }
    const diffMin =
      (year - w.year) * 525_600 +
      (month - w.month) * 43_200 +
      (day - w.day) * 1_440 +
      (hour - w.hour) * 60 +
      (minute - w.minute);
    utc += diffMin * 60_000;
  }
  return utc;
}

function calendarDayAfter(clock, timeZone) {
  const noon = zonedWallTimeToUtcMs(
    { year: clock.year, month: clock.month, day: clock.day, hour: 12, minute: 0 },
    timeZone,
  );
  const parts = wallPartsFromInstant(noon + 86_400_000, timeZone);
  return {
    year: pickPart(parts, "year"),
    month: pickPart(parts, "month"),
    day: pickPart(parts, "day"),
  };
}

export function computeNextRun(times, timeZone = scheduleTimeZone()) {
  const list = Array.isArray(times) ? times : [times];
  const now = wallClockInZone(timeZone);
  const nowMin = minutesOfDay(now.hour, now.minute);
  let best = null;

  for (const { hour, minute } of list) {
    const targetMin = minutesOfDay(hour, minute);
    const isToday = targetMin > nowMin;
    const delta = isToday ? targetMin - nowMin : 24 * 60 - nowMin + targetMin;
    const date = isToday ? now : calendarDayAfter(now, timeZone);
    if (!best || delta < best.delta) {
      best = { ...date, hour, minute, delta, isToday };
    }
  }

  const utcMs = zonedWallTimeToUtcMs(
    { year: best.year, month: best.month, day: best.day, hour: best.hour, minute: best.minute },
    timeZone,
  );
  const label = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(utcMs));

  return {
    utcMs,
    iso: new Date(utcMs).toISOString(),
    localTime: formatHm(best.hour, best.minute),
    localDate: `${best.year}-${pad2(best.month)}-${pad2(best.day)}`,
    label,
    phrase: `${best.isToday ? "today" : "tomorrow"} at ${formatHm(best.hour, best.minute)} (${timeZone})`,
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
  const next = computeNextRun(times, timeZone);
  return {
    timeZone,
    dailyAt: times.map(({ hour, minute }) => formatHm(hour, minute)).join(", "),
    times,
    nextRun: next.phrase,
    nextRunLabel: next.label,
    nextRunIso: next.iso,
    nextRunLocalDate: next.localDate,
    nextRunLocalTime: next.localTime,
  };
}