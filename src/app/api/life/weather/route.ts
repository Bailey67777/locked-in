import { BRISTOL, type Place } from "@/life/rules/types";
import { allowed } from "@/life/server/auth";
import { get, space } from "@/life/server/db";
import { guard, json } from "@/life/server/http";

export const dynamic = "force-dynamic";

type Report = { current: { temperature_2m: number; weather_code: number; time: string }; hourly: { time: string[]; precipitation_probability: number[]; weather_code: number[] }; daily: { temperature_2m_max: number[]; temperature_2m_min: number[]; sunrise: string[]; sunset: string[] } };

/** POST: today's weather. Open-Meteo is told roughly where (about ten kilometres), and nothing about whose app this is. */
export const POST = guard(async (req) => {
  if (!(await allowed(req))) return json({ error: "locked" }, 401);
  const { lat, lon } = (await get<Place>(`${space("life")}/settings/place`)) ?? BRISTOL;
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(1)}&longitude=${lon.toFixed(1)}&current=temperature_2m,weather_code&hourly=precipitation_probability,weather_code&daily=temperature_2m_max,temperature_2m_min,sunrise,sunset&timezone=auto&forecast_days=1`;
  // Never a saved copy: the first look of the morning used to be handed the last one, from the day before.
  const r = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(5000) }).catch(() => null);
  if (!r?.ok) return json({ error: "weather" }, 502);
  const w = (await r.json()) as Report, hour = w.current.time.slice(0, 13);
  const wet = w.hourly.time.findIndex((t, i) => t.slice(0, 13) >= hour && w.hourly.precipitation_probability[i] >= 50);
  // The word is for what is left of the day, and always says the same as the line about rain under it.
  const left = w.hourly.weather_code.filter((_, i) => w.hourly.time[i].slice(0, 13) >= hour), dry = left.filter((c) => c < 51);
  const code = wet < 0 ? Math.max(0, ...dry) : Math.max(61, ...left);
  return json({ now: Math.round(w.current.temperature_2m), high: Math.round(w.daily.temperature_2m_max[0]), low: Math.round(w.daily.temperature_2m_min[0]), code, rain: wet < 0 ? null : w.hourly.time[wet].slice(0, 13) === hour ? "now" : w.hourly.time[wet].slice(11, 16), up: w.daily.sunrise[0].slice(11, 16), down: w.daily.sunset[0].slice(11, 16) });
});
