import "server-only";
import { dayAt, isLate } from "../rules/days.ts";
import { stillToDo } from "../rules/tonight.ts";
import { derive, get, patch, put, space, swap } from "./db";
import { sendTo, type Sub } from "./push-core.mts";
import { load } from "./store";

/**
 * After half past nine at night, tells his phone what he hasn't done yet. Once a night at most, whoever knocks:
 * the day is claimed before anything is sent, so knocking twice does nothing.
 */
export async function nudge(now = Date.now()): Promise<void> {
  if (!isLate(now)) return;
  const day = dayAt(now), said = `${space("auth")}/nudged`;
  if ((await get<string>(said)) === day) return;
  const left = stillToDo(await load(), day);
  const devices = Object.entries((await get<Record<string, { push?: Sub }>>(`${space("auth")}/devices`)) ?? {}).filter(([, d]) => d.push);
  if (!left.length || !devices.length) return;
  if (!(await swap<string, boolean>(said, (was) => (was === day ? { result: false } : { next: day, result: true })))) return;
  const sent = await Promise.all(devices.map(([id, d]) => tell(id, d.push!, "Not done yet", left.map((x) => x.name).join(", "))));
  // Nothing got through: let the next knock try again.
  if (!sent.includes(true)) await put(said, "");
}
/** Tells one device. One that has turned them off is forgotten. */
async function tell(id: string, to: Sub, title: string, body: string): Promise<boolean> {
  const r = await sendTo(to, derive("push"), title, body);
  if (r === "gone") await patch(`${space("auth")}/devices/${id}`, { push: null });
  return r === "sent";
}
export async function tellOne(id: string, title: string, body: string): Promise<boolean> {
  const to = await get<Sub>(`${space("auth")}/devices/${id}/push`);
  return to ? tell(id, to, title, body) : false;
}
