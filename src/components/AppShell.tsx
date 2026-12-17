"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useStore } from "@/lib/store";
import { useHub } from "@/lib/hub/store";
import { ChevronIcon, HealthIcon, SettingsIcon, StatsIcon } from "./Icons";
import Book, { useWide } from "./Book";
import HealthView from "./HealthView";
import Morning from "./Morning";
import StatsView from "./StatsView";
import SettingsView from "./SettingsView";
import Sheet from "./Sheet";

type View = "book" | "health" | "stats" | "settings";

const MORE: { id: Exclude<View, "book">; label: string; Icon: typeof HealthIcon }[] = [
  { id: "health", label: "Health", Icon: HealthIcon },
  { id: "stats", label: "Stats", Icon: StatsIcon },
  { id: "settings", label: "Settings", Icon: SettingsIcon },
];

/**
 * The app is the book. Everything else (Health, Stats, Settings) sits behind the "…" on the book's left
 * page and comes back to the book with the arrow at the top. The day plan lives in Structured now.
 */
export default function AppShell() {
  const { loaded, today } = useStore();
  const hub = useHub();
  const [view, setView] = useState<View>("book");
  const [more, setMore] = useState(false);
  const [opened, setOpened] = useState(false);

  useEffect(() => {
    // Back from approving the WHOOP connection: land on Settings, where it says whether it worked.
    const id = window.setTimeout(() => {
      if (new URLSearchParams(window.location.search).has("whoop")) {
        window.history.replaceState(null, "", window.location.pathname);
        setView("settings");
      }
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  const wide = useWide();

  const go = (v: View) => {
    setMore(false);
    setView(v);
    window.scrollTo({ top: 0 });
  };
  const onOpened = useCallback(() => setOpened(true), []);

  const ready = loaded && today !== "" && hub.loaded && hub.today !== "";
  if (!ready) return null;

  return (
    <>
      {view === "book" ? (
        <Book onMore={() => setMore(true)} onOpened={onOpened} />
      ) : (
        <div className="mx-auto flex min-h-dvh w-full max-w-[520px] flex-col">
          <div className="pt-safe" />
          <div className="titlebar" />
          <div className="px-3 pt-2">
            <button type="button" onClick={() => go("book")} className="tap flex h-10 items-center gap-1 rounded-full pl-1 pr-3 text-[14px] font-medium text-muted" aria-label="Back to the book">
              <ChevronIcon dir="left" width={18} height={18} />
              Book
            </button>
          </div>
          <main className="flex flex-1 flex-col px-5 pb-[calc(40px+env(safe-area-inset-bottom,0px))] pt-4">
            {view === "health" && <HealthView />}
            {view === "stats" && <StatsView />}
            {view === "settings" && <SettingsView />}
          </main>
        </div>
      )}

      {opened && <Morning quiet={wide} />}

      {more && (
        <Sheet label="More" onClose={() => setMore(false)}>
          <ul className="mt-2 divide-y divide-line border-y border-line">
            {MORE.map(({ id, label, Icon }) => (
              <li key={id}>
                <button type="button" onClick={() => go(id)} className="tap flex w-full items-center gap-4 py-3.5 text-left text-[17px] font-medium">
                  <Icon width={20} height={20} className="text-muted" />
                  {label}
                </button>
              </li>
            ))}
            <li>
              <Link href="/days" className="tap flex w-full items-center gap-4 py-3.5 text-left text-[17px] font-medium">
                <span className="flex h-5 w-5 items-center justify-center text-[18px] text-muted">▶</span>
                Days
              </Link>
            </li>
          </ul>
        </Sheet>
      )}
    </>
  );
}
