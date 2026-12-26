import { londonMs, type DayKey } from "./days.ts";

const RAD = Math.PI / 180;

/** Sunrise and sunset for a place, good to a minute or two. Null when the sun doesn't rise or set there that day. */
export function sunTimes(day: DayKey, lat: number, lon: number): { rise: number; set: number } | null {
  const noon = londonMs(day, "12:00");
  const n = Math.floor((Date.parse(`${day}T00:00:00Z`) - Date.UTC(Number(day.slice(0, 4)), 0, 0)) / 86_400_000);
  const g = ((2 * Math.PI) / 365) * (n - 0.5);
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const c = Math.cos(90.833 * RAD) / (Math.cos(lat * RAD) * Math.cos(dec)) - Math.tan(lat * RAD) * Math.tan(dec);
  if (Math.abs(c) > 1) return null;
  const half = Math.acos(c) / RAD;
  const midnight = Math.round(noon / 86_400_000 - 0.5) * 86_400_000; // midnight UTC of that day
  const at = (min: number) => midnight + min * 60_000;
  return { rise: at(720 - 4 * (lon + half) - eq), set: at(720 - 4 * (lon - half) - eq) };
}

/** How full the moon is: 0 new, 0.5 full, back to 1. */
export const moonPhase = (ms: number) => ((((ms - Date.UTC(2000, 0, 6, 18, 14)) / 86_400_000 / 29.530588853) % 1) + 1) % 1;
