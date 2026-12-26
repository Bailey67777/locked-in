import "server-only";
import { dayAt, isLate } from "../rules/days.ts";
import { stillToDo } from "../rules/tonight.ts";
import { derive, get, patch, space, swap } from "./db";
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
  await Promise.all(devices.map(async ([id, d]) => { if ((await sendTo(d.push!, derive("push"), "Not done yet", left.map((x) => x.name).join(", "))) === "gone") await patch(`${space("auth")}/devices/${id}`, { push: null }); }));
}
