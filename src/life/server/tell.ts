import "server-only";
import { derive, get, patch, space } from "./db";
import { sendTo, type Sub } from "./push-core.mts";

/** Tells one of his devices something. One that has turned alerts off is forgotten. */
export async function tellOne(id: string, title: string, body: string): Promise<boolean> {
  const to = await get<Sub>(`${space("auth")}/devices/${id}/push`);
  if (!to) return false;
  const r = await sendTo(to, derive("push"), title, body);
  if (r === "gone") await patch(`${space("auth")}/devices/${id}`, { push: null });
  return r === "sent";
}
