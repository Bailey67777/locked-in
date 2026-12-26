import { type DayKey } from "./days.ts";
import { spokeOn } from "./oxford.ts";
import type { Tree } from "./types.ts";

export type Due = "speak" | "tara" | "photos";
/** What he does every day and hasn't yet. From half past nine at night the app shows these in red. */
export function stillToDo(tree: Tree, day: DayKey): { is: Due; name: string }[] {
  const p = tree.days?.[day]?.photos, out: { is: Due; name: string }[] = [];
  if (!spokeOn(tree, day)) out.push({ is: "speak", name: "Oxford answer" });
  if (!tree.oxford?.tara?.[day]?.done) out.push({ is: "tara", name: "TARA" });
  if (!p?.face || !p.body) out.push({ is: "photos", name: "Photos" });
  return out;
}
