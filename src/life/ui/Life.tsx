"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { dayAt, type DayKey } from "../rules/days.ts";
import { latestHabits } from "../rules/habits.ts";
import { lookVars, skyAt, type LookChoice } from "../rules/look.ts";
import { morningScore } from "../rules/rate.ts";
import { BRISTOL, type Place, type SubjectId } from "../rules/types.ts";
import { Academics, SubjectPage } from "./Academics.tsx";
import { Habits, Submit } from "./Habits.tsx";
import { FromPhone, Health } from "./Health.tsx";
import { LockScreen, PairScreen } from "./Lock.tsx";
import { Oxford } from "./Oxford.tsx";
import { DayPage, Mark, Settings, Setup } from "./Pages.tsx";
import { act, begin, getSnap, serverSnap, subscribe } from "./store.ts";
import { YouTube } from "./YouTube.tsx";
import { Year } from "./Year.tsx";

const TABS = ["YouTube", "Health", "Habits", "Academics", "Oxford"] as const;
type Tab = (typeof TABS)[number];

const kept = <T,>(k: string, otherwise: T): T => { try { return (JSON.parse(localStorage.getItem(k) ?? "null") as T) ?? otherwise; } catch { return otherwise; } };
const keep = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* only for this visit, then */ } };

export default function Life() {
  const { phase, tree, lock, unsent, online } = useSyncExternalStore(subscribe, getSnap, () => serverSnap);
  const [now, setNow] = useState(0);
  const [look, setLook] = useState<LookChoice>("auto");
  const [place, setPlace] = useState<Place>(BRISTOL);
  useEffect(() => {
    const t0 = setTimeout(() => { setNow(Date.now()); setLook(kept<LookChoice>("life:look", "auto")); setPlace(kept<Place>("life:place", BRISTOL)); }, 0);
    const end = begin();
    const t = setInterval(() => setNow(Date.now()), 20_000);
    const back = () => setNow(Date.now());
    document.addEventListener("visibilitychange", back);
    if (process.env.NODE_ENV === "production") navigator.serviceWorker?.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => undefined);
    return () => { clearTimeout(t0); clearInterval(t); end(); document.removeEventListener("visibilitychange", back); };
  }, []);
  const here = tree.settings?.place ?? place;
  const { lat, lon } = here;
  useEffect(() => { if (tree.settings?.place) keep("life:place", tree.settings.place); }, [tree.settings?.place]);
  const sky = useMemo(() => skyAt(now || 1_798_800_000_000, { lat, lon, name: "" }, look), [now, lat, lon, look]);
  useLayoutEffect(() => {
    if (!now) return;
    const root = document.documentElement;
    for (const [k, v] of Object.entries(lookVars(sky.scene))) root.style.setProperty(k, v);
    root.dataset.dark = sky.scene.dark ? "1" : "0";
    root.style.colorScheme = sky.scene.dark ? "dark" : "light";
    // The next opening starts in these colours instead of flashing white.
    keep("life:sky", root.style.cssText);
  }, [sky, now]);
  if (!now) return null;
  return (
    <>
      <div className="strip" aria-hidden />
      {phase === "pair" ? <PairScreen sky={sky} now={now} /> : phase === "lock" ? <LockScreen lock={lock} sky={sky} now={now} /> : <Open now={now} tree={tree} unsent={unsent} online={online} look={look} setLook={(l) => { setLook(l); keep("life:look", l); }} />}
    </>
  );
}

type Over = { is: "day"; day: DayKey } | { is: "submit"; day: DayKey } | { is: "subject"; subject: SubjectId } | { is: "settings" } | { is: "phone" } | { is: "habits" } | null;

function Open({ now, tree, unsent, online, look, setLook }: { now: number; tree: ReturnType<typeof getSnap>["tree"]; unsent: number; online: boolean; look: LookChoice; setLook: (l: LookChoice) => void }) {
  const today = dayAt(now);
  // Each time it opens: the mark (once a day), then the year, then habits.
  const [score] = useState(() => ((tree.settings?.morningSeen ?? "") >= today ? null : morningScore(tree, today, now)));
  const [step, setStep] = useState<"mark" | "year" | "in">(score === null ? "year" : "mark");
  const [tab, setTab] = useState<Tab>("Habits");
  const [over, setOver] = useState<Over>(null);
  const close = () => setOver(null);
  // Settings are hidden: three quick taps on Oxford.
  const taps = useRef<number[]>([]);
  const go = (t: Tab, at: number) => {
    taps.current = t === "Oxford" ? [...taps.current.filter((x) => at - x < 900), at] : [];
    if (taps.current.length >= 3) { taps.current = []; setOver({ is: "settings" }); } else setTab(t);
  };
  if (step === "mark" && score !== null) return <Mark score={score} onClose={() => { act({ do: "seen", day: today }); setStep("year"); }} />;
  if (over?.is === "day") return <DayPage tree={tree} now={now} day={over.day} onClose={close} />;
  if (step === "year") return <Year tree={tree} today={today} now={now} onClose={() => setStep("in")} onDay={(day) => setOver({ is: "day", day })} />;
  if (over?.is === "submit") return <Submit tree={tree} day={over.day} onClose={close} />;
  if (over?.is === "subject") return <SubjectPage tree={tree} subject={over.subject} today={today} onClose={close} />;
  if (over?.is === "phone") return <FromPhone onClose={() => setOver({ is: "settings" })} />;
  if (over?.is === "settings") return <Settings tree={tree} now={now} look={look} setLook={setLook} onHabits={() => setOver({ is: "habits" })} onPhone={() => setOver({ is: "phone" })} onClose={close} unsent={unsent} online={online} />;
  if (!latestHabits(tree).length || over?.is === "habits") return <Setup tree={tree} first={!latestHabits(tree).length} onDone={close} />;
  return (
    <div className="app">
      {tab === "Habits" ? <Habits tree={tree} today={today} now={now} onDay={(day) => setOver({ is: "day", day })} onSubmit={(day) => setOver({ is: "submit", day })} /> : tab === "Academics" ? <Academics tree={tree} today={today} onSubject={(subject) => setOver({ is: "subject", subject })} /> : tab === "Health" ? <Health tree={tree} today={today} /> : tab === "Oxford" ? <Oxford tree={tree} today={today} /> : <YouTube tree={tree} today={today} />}
      <nav>{TABS.map((t) => <button key={t} type="button" className={t === tab ? "on" : ""} aria-current={t === tab ? "page" : undefined} onClick={(e) => go(t, e.timeStamp)}>{t}</button>)}</nav>
    </div>
  );
}
