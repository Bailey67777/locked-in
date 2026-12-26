/**
 * What day it is, everywhere in Life Right. Always London time, whatever clock the phone or the server is on.
 *
 * His day turns at four in the morning, not midnight, so ticking something at half past twelve still counts for the
 * day he's been living. A day stays open until midday on the next one: that is how long he has to submit it.
 */

export type DayKey = string; // YYYY-MM-DD

/** Life Right officially starts here. Everything before is practice or the old app. */
export const START: DayKey = "2027-01-01";
export const TURN_HOUR = 4;
export const CUTOFF = "12:00";

const LONDON = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
export const pad = (n: number) => String(n).padStart(2, "0");

export type Clock = { y: number; mo: number; d: number; h: number; mi: number; s: number };

export function londonClock(ms: number): Clock {
  const p: Record<string, number> = {};
  for (const part of LONDON.formatToParts(new Date(ms))) if (part.type !== "literal") p[part.type] = Number(part.value);
  return { y: p.year, mo: p.month, d: p.day, h: p.hour % 24, mi: p.minute, s: p.second };
}

const offset = (ms: number) => {
  const p = londonClock(ms);
  return Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s) - Math.floor(ms / 1000) * 1000;
};

/** The moment a London wall-clock time happens. */
export function londonMs(day: DayKey, hhmm = "00:00"): number {
  const [y, mo, d] = day.split("-").map(Number);
  const [h, mi] = hhmm.split(":").map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  const first = offset(guess);
  const t = guess - first;
  const second = offset(t);
  return second === first ? t : guess - second;
}

export function addDays(day: DayKey, n: number): DayKey {
  const [y, mo, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1, d + n)).toISOString().slice(0, 10);
}

/** Whole days from a to b (negative when b is earlier). */
export const daysBetween = (a: DayKey, b: DayKey) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/** The calendar date in London at a moment. */
export function dateAt(ms: number): DayKey {
  const p = londonClock(ms);
  return `${p.y}-${pad(p.mo)}-${pad(p.d)}`;
}

/** The day he is living at a moment: the date, turning at four in the morning. */
export function dayAt(ms: number): DayKey {
  const date = dateAt(ms);
  return londonClock(ms).h < TURN_HOUR ? addDays(date, -1) : date;
}

/** "8:16" on the twelve-hour clock, no am or pm: he knows which is which. */
export function clock12(ms: number): string {
  const p = londonClock(ms);
  return `${p.h % 12 || 12}:${pad(p.mi)}`;
}
export function clock24(ms: number): string {
  const p = londonClock(ms);
  return `${pad(p.h)}:${pad(p.mi)}`;
}

/** 0 = Sunday … 6 = Saturday. */
export const weekdayOf = (day: DayKey) => new Date(`${day}T00:00:00Z`).getUTCDay();
export const isWeekend = (day: DayKey) => weekdayOf(day) % 6 === 0;

const WEEK = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const weekdayName = (day: DayKey) => WEEK[weekdayOf(day)];
/** "1 January" */
export const dateName = (day: DayKey) => `${Number(day.slice(8))} ${MONTHS[Number(day.slice(5, 7)) - 1]}`;
/** "Friday 1 January" */
export const longName = (day: DayKey) => `${weekdayName(day)} ${dateName(day)}`;

export function isDay(v: unknown): v is DayKey {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const [y, mo, d] = v.split("-").map(Number);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return y >= 2020 && y <= 2100 && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

/** The last moment a day can still be ticked or submitted. */
export const closesAt = (day: DayKey) => londonMs(addDays(day, 1), CUTOFF);

/** Today is open; yesterday is too, until midday. */
export function isOpen(day: DayKey, at: number): boolean {
  const today = dayAt(at);
  return day === today || (day === addDays(today, -1) && at < closesAt(day));
}

/** From half past nine at night until the day turns at four. */
export const isLate = (at: number) => { const c = londonClock(at); return c.h < TURN_HOUR || c.h > 21 || (c.h === 21 && c.mi >= 30); };
/** From when the day turns until midday: the only time the morning screen shows. */
export const isMorning = (at: number) => { const { h } = londonClock(at); return h >= TURN_HOUR && h < 12; };

/** The Monday a day's week starts on. */
export const mondayOf = (day: DayKey) => addDays(day, -((weekdayOf(day) + 6) % 7));

export function yearDays(year: number): DayKey[] {
  const out: DayKey[] = [];
  for (let d = `${year}-01-01`; d.startsWith(String(year)); d = addDays(d, 1)) out.push(d);
  return out;
}
export const monthLength = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** "today", "tomorrow", "in 3 days" */
export function inDays(from: DayKey, to: DayKey): string {
  const n = daysBetween(from, to);
  return n === 0 ? "today" : n === 1 ? "tomorrow" : n > 1 ? `in ${n} days` : n === -1 ? "yesterday" : `${-n} days ago`;
}
