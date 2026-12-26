"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { dayAt, type DayKey } from "../rules/days.ts";
import { liveLift } from "../rules/gym.ts";
import { latestHabits, progressOn } from "../rules/habits.ts";
import { lookVars, skyAt, type LookChoice } from "../rules/look.ts";
import { todosOn } from "../rules/ops.ts";
import { morningScore } from "../rules/rate.ts";
import { BRISTOL, type Place, type SubjectId } from "../rules/types.ts";
import { Academics, SubjectPage } from "./Academics.tsx";
import { Habits, Submit } from "./Habits.tsx";
import { Gym, type GymView } from "./Gym.tsx";
import { FromPhone, Health } from "./Health.tsx";
import { LockScreen, PairScreen } from "./Lock.tsx";
import { Oxford } from "./Oxford.tsx";
import { KillList, Morning } from "./Morning.tsx";
import { DayPage, Settings, Setup } from "./Pages.tsx";
import { act, begin, getSnap, serverSnap, subscribe } from "./store.ts";
import { YouTube } from "./YouTube.tsx";
import { Year } from "./Year.tsx";

const TABS = ["YouTube", "Health", "Habits", "Academics", "Oxford"] as const;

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
  // Each time it opens: the morning (once a day), then the year, then the kill list, then the tabs.
  const [score] = useState(() => ((tree.settings?.morningSeen ?? "") >= today ? null : morningScore(tree, today, now)));
  // In the middle of a lift he goes straight back to it.
  const [gym, setGym] = useState<GymView>(() => { const l = liveLift(tree, now); return l ? { is: "lift", id: l.id } : null; });
  const [step, setStep] = useState<"morning" | "year" | "list" | "in">(gym ? "in" : (tree.settings?.morningSeen ?? "") >= today || !latestHabits(tree).length ? "year" : "morning");
  const tab = useRef(TABS.indexOf("Habits"));
  const [over, setOver] = useState<Over>(null);
  const close = () => setOver(null);
  // Settings are hidden: three quick taps on the word Oxford.
  const taps = useRef<number[]>([]);
  const three = (at: number) => { taps.current = [...taps.current.filter((x) => at - x < 900), at]; if (taps.current.length >= 3) { taps.current = []; setOver({ is: "settings" }); } };
  if (gym) return <Gym tree={tree} today={today} now={now} view={gym} go={setGym} />;
  if (step === "morning") return <Morning tree={tree} today={today} score={score} onClose={() => { act({ do: "seen", day: today }); setStep("year"); }} />;
  if (over?.is === "day") return <DayPage tree={tree} now={now} day={over.day} onClose={close} />;
  if (step === "year") return <Year tree={tree} today={today} now={now} onClose={() => setStep(todosOn(tree, today).some((t) => !t.done) ? "list" : "in")} onDay={(day) => setOver({ is: "day", day })} />;
  if (step === "list") return <KillList tree={tree} today={today} done={progressOn(tree, today, now).done} onClose={() => setStep("in")} />;
  if (over?.is === "submit") return <Submit tree={tree} day={over.day} onClose={close} />;
  if (over?.is === "subject") return <SubjectPage tree={tree} subject={over.subject} today={today} onClose={close} />;
  if (over?.is === "phone") return <FromPhone onClose={() => setOver({ is: "settings" })} />;
  if (over?.is === "settings") return <Settings tree={tree} now={now} look={look} setLook={setLook} onHabits={() => setOver({ is: "habits" })} onPhone={() => setOver({ is: "phone" })} onClose={close} unsent={unsent} online={online} />;
  if (!latestHabits(tree).length || over?.is === "habits") return <Setup tree={tree} first={!latestHabits(tree).length} onDone={close} />;
  return (
    <Tabs first={() => tab.current} onTab={(i) => { tab.current = i; }}>
      <YouTube tree={tree} today={today} />
      <Health tree={tree} today={today} now={now} go={setGym} />
      <Habits tree={tree} today={today} now={now} onDay={(day) => setOver({ is: "day", day })} onSubmit={(day) => setOver({ is: "submit", day })} />
      <Academics tree={tree} today={today} onSubject={(subject) => setOver({ is: "subject", subject })} />
      <Oxford tree={tree} today={today} onTitle={three} />
    </Tabs>
  );
}

/** He swipes between them. On the Mac the arrow keys do the same. */
function Tabs({ first, onTab, children }: { first: () => number; onTab: (i: number) => void; children: React.ReactNode[] }) {
  const box = useRef<HTMLDivElement>(null), at = useRef(0);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    at.current = first();
    const put = () => { el.scrollLeft = at.current * el.clientWidth; };
    put();
    const keys = (e: KeyboardEvent) => {
      const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (!by || (e.target as HTMLElement).closest("input,textarea,select,.cover")) return;
      e.preventDefault();
      el.scrollTo({ left: Math.max(0, Math.min(TABS.length - 1, at.current + by)) * el.clientWidth, behavior: "smooth" });
    };
    const size = new ResizeObserver(put);
    size.observe(el);
    document.addEventListener("keydown", keys);
    return () => { size.disconnect(); document.removeEventListener("keydown", keys); };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- where it starts is only asked once
  }, []);
  return <div className="tabs" ref={box} onScroll={(e) => { const el = e.currentTarget; if (!el.clientWidth) return; at.current = Math.round(el.scrollLeft / el.clientWidth); onTab(at.current); }}>{children.map((c, i) => <div key={TABS[i]} className="tab" role="group" aria-label={TABS[i]}>{c}</div>)}</div>;
}
