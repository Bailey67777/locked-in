// Tells the app in public/os where its data lives, so the address and key never have to be written into a file in the repo.
// It gives away nothing new: both are already in the JavaScript the old app sends to every browser.
export const dynamic = "force-static";

export function GET() {
  const db = (process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL ?? "").replace(/\/$/, "");
  const key = process.env.NEXT_PUBLIC_DATA_KEY || "default";
  return new Response(`window.OSWEB=${JSON.stringify({ db, key })}`, { headers: { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-cache" } });
}
