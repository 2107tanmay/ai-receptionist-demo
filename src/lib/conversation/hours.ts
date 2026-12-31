import type { EngineConfig, EngineHour } from "./types";

/**
 * Business-hours and slot maths, correct across timezones without a
 * dependency: the demo is an Austin TX business but may be presented from
 * anywhere, so every comparison is done in the business's own timezone
 * using Intl rather than the server's local clock.
 */

const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

/** Offset, in ms, between an instant and the wall clock a timezone shows. */
function tzOffsetMs(date: Date, timeZone: string): number {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const p: Record<string, string> = {};
  for (const part of dtf.formatToParts(date)) p[part.type] = part.value;
  const asUtc = Date.UTC(
    Number(p.year),
    Number(p.month) - 1,
    Number(p.day),
    Number(p.hour) % 24,
    Number(p.minute),
    Number(p.second),
  );
  return asUtc - date.getTime();
}

export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  dayOfWeek: number;
  minuteOfDay: number;
}

/** Break an instant into wall-clock parts in the given timezone. */
export function zonedParts(date: Date, timeZone: string): ZonedParts {
  const shifted = new Date(date.getTime() + tzOffsetMs(date, timeZone));
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    dayOfWeek: shifted.getUTCDay(),
    minuteOfDay: shifted.getUTCHours() * 60 + shifted.getUTCMinutes(),
  };
}

/** Build the instant at a given wall-clock time in a timezone. */
export function zonedTimeToUtc(
  year: number,
  month: number,
  day: number,
  minuteOfDay: number,
  timeZone: string,
): Date {
  const hour = Math.floor(minuteOfDay / 60);
  const minute = minuteOfDay % 60;
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  // One correction pass resolves all but the ambiguous DST-fold hour.
  const corrected = guess - tzOffsetMs(new Date(guess), timeZone);
  return new Date(corrected - (tzOffsetMs(new Date(corrected), timeZone) - tzOffsetMs(new Date(guess), timeZone)));
}

function hourFor(config: EngineConfig, dayOfWeek: number): EngineHour | undefined {
  return config.hours.find((h) => h.dayOfWeek === dayOfWeek);
}

/** Is the business open at this instant? */
export function isOpenAt(config: EngineConfig, at: Date): boolean {
  const parts = zonedParts(at, config.timezone);
  const today = hourFor(config, parts.dayOfWeek);
  if (!today || today.closed) return false;
  return parts.minuteOfDay >= today.openMinute && parts.minuteOfDay < today.closeMinute;
}

/** Minutes past midnight → "8:00 am". */
export function formatMinute(minuteOfDay: number): string {
  const h24 = Math.floor(minuteOfDay / 60);
  const m = minuteOfDay % 60;
  const suffix = h24 >= 12 ? "pm" : "am";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return m === 0 ? `${h12}:00 ${suffix}` : `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** Spoken summary of the week, collapsing runs of identical days. */
export function describeHours(config: EngineConfig): string {
  const groups: { days: number[]; label: string }[] = [];
  for (let d = 1; d <= 7; d++) {
    const dow = d % 7; // start the week on Monday, end on Sunday
    const h = hourFor(config, dow);
    const label = !h || h.closed ? "closed" : `${formatMinute(h.openMinute)} to ${formatMinute(h.closeMinute)}`;
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.days.push(dow);
    else groups.push({ days: [dow], label });
  }

  return groups
    .map((g) => {
      const first = DAY_NAMES[g.days[0] as number];
      const last = DAY_NAMES[g.days[g.days.length - 1] as number];
      const span = g.days.length === 1 ? first : `${first} to ${last}`;
      return g.label === "closed" ? `${span} we're closed` : `${span} we're open ${g.label}`;
    })
    .join(", ");
}

export interface Slot {
  iso: string;
  /** "Thursday at 10:00 am" */
  label: string;
}

/**
 * The next bookable appointment starts, respecting business hours, the
 * booking lead time, the slot length, and anything already on the calendar.
 */
export function availableSlots(
  config: EngineConfig,
  now: Date,
  busySlots: string[] = [],
  count = 3,
  horizonDays = 14,
): Slot[] {
  const slotMinutes = Math.max(15, config.slotMinutes);
  const earliest = new Date(now.getTime() + config.bookingLeadHours * 3600_000);
  const busy = new Set(busySlots);
  const out: Slot[] = [];

  for (let dayOffset = 0; dayOffset < horizonDays && out.length < count; dayOffset++) {
    const cursor = new Date(now.getTime() + dayOffset * 86_400_000);
    const parts = zonedParts(cursor, config.timezone);
    const h = hourFor(config, parts.dayOfWeek);
    if (!h || h.closed) continue;

    for (let m = h.openMinute; m + slotMinutes <= h.closeMinute; m += slotMinutes) {
      const start = zonedTimeToUtc(parts.year, parts.month, parts.day, m, config.timezone);
      if (start.getTime() < earliest.getTime()) continue;
      if (busy.has(start.toISOString())) continue;
      out.push({ iso: start.toISOString(), label: describeSlot(start, config.timezone) });
      if (out.length >= count) break;
    }
  }

  return out;
}

/** "Thursday at 10:00 am" — spoken, not an ISO string. */
export function describeSlot(at: Date, timeZone: string): string {
  const p = zonedParts(at, timeZone);
  return `${DAY_NAMES[p.dayOfWeek]} at ${formatMinute(p.minuteOfDay)}`;
}

/** "Thursday, March 6 at 10:00 am" — for confirmations and the dashboard. */
export function describeSlotLong(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "long",
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(at);
}

export { DAY_NAMES };
