"use client";

import { Children, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { dayAt, isLate, isMorning, type DayKey } from "../rules/days.ts";
import { forgotten, liveLift } from "../rules/gym.ts";
import { latestHabits } from "../rules/habits.ts";
import { lookVars, skyAt, type LookChoice } from "../rules/look.ts";
import { morningScore } from "../rules/rate.ts";
import { stillToDo, type Due } from "../rules/tonight.ts";
import { BRISTOL, type Place, type SubjectId } from "../rules/types.ts";
import { Academics, SubjectPage } from "./Academics.tsx";
import { Habits, Submit, Todos } from "./Habits.tsx";
import { Gym, type GymView } from "./Gym.tsx";
import { Landing } from "./Landing.tsx";
import { Camera, Compare, FromPhone, Health } from "./Health.tsx";
import { LockScreen, PairScreen } from "./Lock.tsx";
import { KillList } from "./Kill.tsx";
import { Oxford, Speak } from "./Oxford.tsx";
import { Morning } from "./Morning.tsx";
import { DayPage, Settings, Setup } from "./Pages.tsx";
import { act, begin, getSnap, serverSnap, subscribe } from "./store.ts";
import { Tara } from "./Tara.tsx";
import { Year } from "./Year.tsx";

const PHONE = ["Health", "To do", "Today", "Habits", "Academics", "Oxford"], LAPTOP = ["Health", "Today", "Academics", "Oxford"];
/** On a laptop there is room for the to-dos and the habits side by side, so they are one page there. */
const WIDE = "(min-width:900px)";
const onWide = (go: () => void) => { const m = matchMedia(WIDE); m.addEventListener("change", go); return () => m.removeEventListener("change", go); };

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

type Over = { is: "day"; day: DayKey } | { is: "submit"; day: DayKey } | { is: "subject"; subject: SubjectId } | { is: "settings"; page?: "goals" } | { is: Due } | { is: "phone" } | { is: "compare" } | { is: "habits" } | null;

function Open({ now, tree, unsent, online, look, setLook }: { now: number; tree: ReturnType<typeof getSnap>["tree"]; unsent: number; online: boolean; look: LookChoice; setLook: (l: LookChoice) => void }) {
  const today = dayAt(now);
  // Each time it opens: the morning (once a day, before midday), then the year, then the kill list, then the tabs.
  // In the middle of a lift he goes straight back to it.
  const [gym, setGym] = useState<GymView>(() => { const l = liveLift(tree, now); return l ? { is: "lift", id: l.id } : null; });
  // Half way through his ten questions, coming back goes straight to where he was.
  const [over, setOver] = useState<Over>(() => { const r = tree.oxford?.tara?.[today]; return r && !r.done && now - (r.at ?? 0) < 3600_000 ? { is: "tara" } : null; });
  const [step, setStep] = useState<"morning" | "year" | "list" | "in">(gym || over?.is === "tara" ? "in" : isMorning(now) && (tree.settings?.morningSeen ?? "") < today && latestHabits(tree).length ? "morning" : "year");
  const wide = useSyncExternalStore(onWide, () => matchMedia(WIDE).matches, () => false), names = wide ? LAPTOP : PHONE;
  const tab = useRef("Today"), jumpRef = useRef<(name: string) => void>(() => undefined);
  const close = () => setOver(null);
  // A lift he forgot to finish is finished for him, so it still counts.
  useEffect(() => { for (const f of forgotten(tree, now)) act({ do: "lift", item: f.id, lift: f.lift }); }, [tree, now]);
  const left = isLate(now) ? stillToDo(tree, today) : [];
  if (gym) return <Gym tree={tree} today={today} now={now} view={gym} go={setGym} />;
  if (step === "morning") return <Morning tree={tree} today={today} now={now} score={morningScore(tree, today, now)} onClose={() => { act({ do: "seen", day: today }); setStep("year"); }} />;
  if (over?.is === "day") return <DayPage tree={tree} now={now} day={over.day} onClose={close} onSubmit={() => setOver({ is: "submit", day: over.day })} />;
  if (over?.is === "submit") return <Submit tree={tree} day={over.day} onClose={close} />;
  if (step === "year") return <Year tree={tree} today={today} now={now} onClose={() => setStep("list")} onDay={(day) => setOver({ is: "day", day })} />;
  if (step === "list") return <KillList tree={tree} onClose={() => setStep("in")} onWrite={() => { setStep("in"); setOver({ is: "settings", page: "goals" }); }} />;
  if (over?.is === "speak") return <Speak tree={tree} today={today} onClose={close} />;
  if (over?.is === "tara") return <Tara tree={tree} today={today} onClose={close} />;
  if (over?.is === "photos") return <Camera tree={tree} today={today} onClose={close} />;
  if (over?.is === "compare") return <Compare tree={tree} onClose={close} />;
  if (over?.is === "subject") return <SubjectPage tree={tree} subject={over.subject} today={today} onClose={close} />;
  if (over?.is === "phone") return <FromPhone onClose={() => setOver({ is: "settings" })} />;
  if (over?.is === "settings") return <Settings start={over.page} tree={tree} now={now} look={look} setLook={setLook} onHabits={() => setOver({ is: "habits" })} onPhone={() => setOver({ is: "phone" })} onClose={close} unsent={unsent} online={online} />;
  if (!latestHabits(tree).length || over?.is === "habits") return <Setup tree={tree} first={!latestHabits(tree).length} onDone={close} />;
  return (
    <div className="deck">
    {left.length > 0 && <section className="due" role="alert"><h2>Not done yet</h2><div>{left.map((d) => <button key={d.is} type="button" onClick={() => setOver({ is: d.is })}>{d.name}</button>)}</div></section>}
    <Tabs key={names.length} names={names} first={() => Math.max(0, names.includes(tab.current) ? names.indexOf(tab.current) : names.indexOf("Today"))} jumpRef={jumpRef} onTab={(i) => { tab.current = names[i]; }} onName={(i) => { if (names[i] === "Oxford") setOver({ is: "settings" }); if (names[i] === "Health") setOver({ is: "compare" }); }}>
      <Health tree={tree} today={today} now={now} go={setGym} onCompare={() => setOver({ is: "compare" })} />
      {!wide && <Todos tree={tree} today={today} now={now} onDay={(day) => setOver({ is: "day", day })} onSubmit={(day) => setOver({ is: "submit", day })} />}
      <Landing wide={wide} onGo={(name) => jumpRef.current(name)} tree={tree} today={today} now={now} onDay={(day) => setOver({ is: "day", day })} onSubmit={(day) => setOver({ is: "submit", day })} />
      {!wide && <Habits tree={tree} today={today} now={now} onDay={(day) => setOver({ is: "day", day })} onSubmit={(day) => setOver({ is: "submit", day })} />}
      <Academics tree={tree} today={today} onSubject={(subject) => setOver({ is: "subject", subject })} />
      <Oxford tree={tree} today={today} onSettings={() => setOver({ is: "settings" })} onSpeak={() => setOver({ is: "speak" })} onTara={() => setOver({ is: "tara" })} />
    </Tabs>
    </div>
  );
}

/** He swipes between them. On a laptop their names are along the top, and the arrow keys work too. `onName` is three quick clicks on a name. */
function Tabs({ names, jumpRef, first, onTab, onName, children }: { names: string[]; jumpRef: React.RefObject<(name: string) => void>; first: () => number; onTab: (i: number) => void; onName: (i: number) => void; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null), at = useRef(0), taps = useRef({ i: -1, n: 0, t: 0 }), [here, setHere] = useState(first);
  const click = (i: number, t: number) => { const q = taps.current; taps.current = { i, n: q.i === i && t - q.t < 500 ? q.n + 1 : 1, t }; to(i); if (taps.current.n === 3) onName(i); };
  const to = (i: number) => { const el = box.current; if (el && i !== at.current) { at.current = i; setHere(i); onTab(i); el.scrollTo({ left: i * el.clientWidth }); } };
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
      el.scrollTo({ left: Math.max(0, Math.min(names.length - 1, at.current + by)) * el.clientWidth, behavior: "smooth" });
    };
    jumpRef.current = (name) => el.scrollTo({ left: names.indexOf(name) * el.clientWidth, behavior: "smooth" });
    const size = new ResizeObserver(put);
    size.observe(el);
    document.addEventListener("keydown", keys);
    return () => { size.disconnect(); document.removeEventListener("keydown", keys); };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- where it starts is only asked once
  }, []);
  return <>
    <nav className="names">{names.map((n, i) => <button key={n} type="button" aria-current={i === here || undefined} onClick={(e) => click(i, e.timeStamp)}>{n}</button>)}</nav>
    <div className="tabs" ref={box} onScroll={(e) => { const el = e.currentTarget; if (!el.clientWidth) return; at.current = Math.round(el.scrollLeft / el.clientWidth); setHere(at.current); onTab(at.current); }}>{Children.toArray(children).map((c, i) => <div key={names[i]} className="tab" role="group" aria-label={names[i]}>{c}</div>)}</div>
  </>;
}
