import { isPaired } from "@/life/server/auth";
import { guard, json } from "@/life/server/http";

export const dynamic = "force-dynamic";

/** Is this device already paired? The phone asks instead of guessing, because it can lose its own note of it. */
export const POST = guard(async (req) => json({ paired: await isPaired(req) }));
