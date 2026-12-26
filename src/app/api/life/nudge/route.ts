import { guard, json } from "@/life/server/http";
import { nudge } from "@/life/server/nudge";

export const dynamic = "force-dynamic";

/** Vercel knocks here a few times each evening (vercel.json). It says nothing back, and only ever tells his own devices. */
export const GET = guard(async () => { await nudge(); return json({ ok: true }); });
