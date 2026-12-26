import { addDays, dateAt, dayAt, isDay, londonMs, type DayKey } from "./days.ts";
import type { DayBody, Writes } from "./types.ts";

/** Reads what the iPhone Shortcut sends: one line for each stretch of sleep, "start | end | kind", and a step count. `had` is what a day already holds: a smaller number never replaces it. */
export function readHealth(body: Record<string, unknown>, now: number, had: (day: DayKey) => DayBody | undefined = () => undefined): Writes {
  const writes: Writes = {}, today = dayAt(now), okay = (d: DayKey) => d <= today && d >= addDays(today, -7);
  const nights: Record<DayKey, [number, number][]> = {};
  for (const line of String(body.sleep ?? "").slice(0, 60_000).split(/\n+/)) {
    const [a, b, kind = ""] = line.split("|").map((s) => s.trim());
    const from = Date.parse(a), to = Date.parse(b);
    // Lying awake and lying in bed aren't sleep.
    if (!(to > from) || to - from > 16 * 3600_000 || /awake|in ?bed/i.test(kind)) continue;
    const day = dateAt(to + 6 * 3600_000); // an evening nap's end still belongs to the next morning
    if (okay(day)) (nights[day] ??= []).push([from, to]);
  }
  for (const [day, parts] of Object.entries(nights)) {
    let total = 0, end = 0;
    for (const [from, to] of parts.sort((x, y) => x[0] - y[0])) { total += Math.max(0, to - Math.max(from, end)); end = Math.max(end, to); }
    const mins = Math.round(total / 60_000);
    if (mins < 60 || mins > 960 || mins < (had(day)?.slept ?? 0)) continue;
    writes[`days/${day}/body/slept`] = mins;
    const bed = Math.round((parts[0][0] - londonMs(day)) / 60_000);
    // Only a night's sleep has a bedtime: from six in the evening to six in the morning.
    if (bed >= -360 && bed <= 360) writes[`days/${day}/body/bed`] = bed;
  }
  const steps = Math.round(Number(String(body.steps ?? "").replace(/[^\d.]/g, "")));
  // The phone counts steps from midnight, not from four, so they go under the date and not the day he is living.
  const day = isDay(body.day) ? body.day : dateAt(now);
  if (steps > (had(day)?.steps ?? 0) && steps < 150_000 && (okay(day) || day === dateAt(now))) writes[`days/${day}/body/steps`] = steps;
  const heart = Math.round(Number(String(body.heart ?? "").replace(/[^\d.]/g, "")));
  if (heart >= 30 && heart <= 150 && okay(day)) writes[`days/${day}/body/heart`] = heart;
  return writes;
}
