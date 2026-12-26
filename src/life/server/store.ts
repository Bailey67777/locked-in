import "server-only";
import { applyWrites, writesFor, type Op, type Refusal } from "../rules/ops.ts";
import type { Tree, Writes } from "../rules/types.ts";
import { get, patch, space } from "./db";

const PARTS = ["habits", "days", "ratings", "todos", "grades", "exams", "notes", "notnow", "faces", "goals", "gym", "oxford", "youtube", "settings"] as const;

/** Everything the app shows. Copies of the old app live beside it under `old` and are never sent. */
export async function load(): Promise<Tree> {
  const parts = await Promise.all(PARTS.map((p) => get(`${space("life")}/${p}`)));
  return Object.fromEntries(PARTS.map((p, i) => [p, parts[i]]).filter(([, v]) => v)) as Tree;
}
export const write = (writes: Writes) => (Object.keys(writes).length ? patch(space("life"), writes) : Promise.resolve());

/** Runs his notes through the rules in the order he made them, and keeps the ones that hold. */
export async function run(ops: Op[], now = Date.now()): Promise<{ tree: Tree; refused: { id: string; why: Refusal }[] }> {
  let tree = await load();
  const writes: Writes = {};
  const refused: { id: string; why: Refusal }[] = [];
  for (const op of ops) {
    const r = writesFor(tree, op, now);
    if ("refused" in r) {
      refused.push({ id: String(op?.id ?? ""), why: r.refused });
      continue;
    }
    // A later write to somewhere inside an earlier one can't go in the same batch: send what there is first.
    const clash = Object.keys(r.writes).some((a) => Object.keys(writes).some((b) => a !== b && (a.startsWith(`${b}/`) || b.startsWith(`${a}/`))));
    if (clash) {
      await write(writes);
      for (const k of Object.keys(writes)) delete writes[k];
    }
    Object.assign(writes, r.writes);
    tree = applyWrites(tree, r.writes);
  }
  await write(writes);
  return { tree, refused };
}
