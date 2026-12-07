const TICK_MS = 10_000;

export function parseQuarterlyMonths(text) {
  const raw = String(text ?? process.env.QUARTERLY_MONTHS ?? "1,4,7,10").trim();
  const months = raw
    .split(/[,;]+/)
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isInteger(n));
  if (months.length === 0) {
    throw new Error("QUARTERLY_MONTHS must list one or more month numbers (1-12).");
  }
  for (const m of months) {
    if (m < 1 || m > 12) {
      throw new Error(`QUARTERLY_MONTHS invalid month ${m}.`);
    }
  }
  return [...new Set(months)].sort((a, b) => a - b);
}

export function parseQuarterlyDayOfMonth(text) {
  const raw = String(text ?? process.env.QUARTERLY_DAY_OF_MONTH ?? "1").trim();
  const day = Number(raw);
  if (!Number.isInteger(day) || day < 1 || day > 31) {
    throw new Error(`QUARTERLY_DAY_OF_MONTH must be 1-31 (got "${raw}").`);
  }
  return day;
}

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

/** Clock times on each scheduled calendar day (comma-separated). */
export function parseRunTimes(text) {
  const raw = String(text ?? process.env.RUN_AT ?? "13:00").trim();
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

function formatRunLabel(utcMs, timeZone) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(utcMs));
}

function runInstantToFields(utcMs, timeZone) {
  const parts = wallPartsFromInstant(utcMs, timeZone);
  const year = pickPart(parts, "year");
  const month = pickPart(parts, "month");
  const day = pickPart(parts, "day");
  const hour = pickPart(parts, "hour");
  const minute = pickPart(parts, "minute");
  return {
    utcMs,
    iso: new Date(utcMs).toISOString(),
    localTime: formatHm(hour, minute),
    localDate: `${year}-${pad2(month)}-${pad2(day)}`,
    label: formatRunLabel(utcMs, timeZone),
    year,
    month,
    day,
    hour,
    minute,
  };
}

export function computeNextRun(
  times,
  months,
  dayOfMonth,
  timeZone = scheduleTimeZone(),
) {
  const list = Array.isArray(times) ? times : [times];
  const monthSet = new Set(months);
  const nowMs = Date.now();
  let clock = wallClockInZone(timeZone);

  for (let i = 0; i < 500; i++) {
    if (monthSet.has(clock.month) && clock.day === dayOfMonth) {
      for (const { hour, minute } of list) {
        const utcMs = zonedWallTimeToUtcMs(
          { year: clock.year, month: clock.month, day: clock.day, hour, minute },
          timeZone,
        );
        if (utcMs > nowMs) {
          const fields = runInstantToFields(utcMs, timeZone);
          return {
            ...fields,
            phrase: `${fields.label} (${timeZone})`,
          };
        }
      }
    }
    clock = calendarDayAfter(clock, timeZone);
  }
  throw new Error("Could not find next scheduled run within search window.");
}

function isRunDue(now, months, dayOfMonth, times) {
  if (!months.includes(now.month) || now.day !== dayOfMonth) {
    return false;
  }
  return times.some((t) => t.hour === now.hour && t.minute === now.minute);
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

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const MONTH_NAMES = [
  "",
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export async function startSchedule(onRun) {
  const timeZone = scheduleTimeZone();
  const times = parseRunTimes();
  const months = parseQuarterlyMonths();
  const dayOfMonth = parseQuarterlyDayOfMonth();
  let lastRunKey = "";
  for (;;) {
    const now = wallClockInZone(timeZone);
    const key = minuteKey(now);
    if (isRunDue(now, months, dayOfMonth, times) && lastRunKey !== key) {
      lastRunKey = key;
      await onRun(key);
    }
    await sleep(TICK_MS);
  }
}

/** @deprecated use startSchedule */
export async function startDailySchedule(onRun) {
  return startSchedule(onRun);
}

export function describeSchedule() {
  const timeZone = scheduleTimeZone();
  const times = parseRunTimes();
  const months = parseQuarterlyMonths();
  const dayOfMonth = parseQuarterlyDayOfMonth();
  const runAt = times.map(({ hour, minute }) => formatHm(hour, minute)).join(", ");
  const monthLabel = months.map((m) => MONTH_NAMES[m]).join(", ");
  const next = computeNextRun(times, months, dayOfMonth, timeZone);
  const scheduleSummary = `Quarterly on day ${dayOfMonth} of ${monthLabel} at ${runAt}`;

  return {
    timeZone,
    scheduleSummary,
    runAt,
    times,
    quarterlyMonths: months,
    quarterlyDayOfMonth: dayOfMonth,
    nextRun: next.phrase,
    nextRunLabel: next.label,
    nextRunIso: next.iso,
    nextRunLocalDate: next.localDate,
    nextRunLocalTime: next.localTime,
  };
}