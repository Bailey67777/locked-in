import { dayAt, type DayKey } from "./days.ts";
import { spokeOn } from "./oxford.ts";
import { testedOn } from "./tara.ts";
import type { Tree } from "./types.ts";

/** The four photos he takes every day: his face from the front and the side, then standing the same two ways. */
export const SHOTS = ["face", "face-side", "body", "body-side"] as const;
export type Shot = (typeof SHOTS)[number];

export type Due = "speak" | "tara" | "photos";
/** What he does every day and hasn't yet. From half past nine at night the app shows these in red. */
export function stillToDo(tree: Tree, day: DayKey): { is: Due; name: string }[] {
  const p = tree.days?.[day]?.photos, out: { is: Due; name: string }[] = [];
  if (!spokeOn(tree, day)) out.push({ is: "speak", name: "Oxford answer" });
  if (!tree.oxford?.tara?.[day]?.done && !testedOn(tree, day, dayAt)) out.push({ is: "tara", name: "TARA" });
  if (SHOTS.some((s) => !p?.[s])) out.push({ is: "photos", name: "Photos" });
  return out;
}
