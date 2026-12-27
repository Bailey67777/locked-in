"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { DayKey } from "../rules/days.ts";
import { type Kind, CLOCK, EMPTY, EMPTY_TEST, NO_HINTS, PART, PARTS, PART_CLOCK, TEN, answered, dueAgain, hintFor, lastTest, setFor, setOf, testFor, testOf, wrongIn } from "../rules/tara.ts";
import type { TaraQ, TaraSet, Tree } from "../rules/types.ts";
import { Cross } from "./bits.tsx";
import { chime } from "./sound.ts";
import { act } from "./store.ts";

const LETTERS = "ABCDE";
type Mode = "start" | "ten" | "whole" | "wholeEnd" | "wholeWrong" | "end" | "wrong" | "again";
type Props = { tree: Tree; today: DayKey; onClose: () => void };

const time = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Ten made-up questions a day, or a whole test whenever he wants one. Both have a clock, and nothing is marked until he hands it in. */
export function Tara({ tree, today, onClose }: Props) {
  const rec = tree.oxford?.tara?.[today], [whole] = useState(() => testFor(tree)), begun = whole ? tree.oxford?.tests?.[whole.id] : undefined, before = lastTest(tree);
  const [mode, setMode] = useState<Mode>(() => (rec && !rec.done && setOf(tree, rec.set) ? "ten" : "start"));
  const [again] = useState(() => dueAgain(tree, today));
  // With nothing kept for today there is nothing to show at the end, so it goes back to the start.
  if (mode === "start" || ((mode === "end" || mode === "wrong") && !rec)) return (
    <main className="page tarapage">
      <Top title="TARA" onClose={onClose} />
      <div className="picks">
        <button type="button" className="card" onClick={() => setMode(rec?.done ? "end" : "ten")}><b>Today&apos;s 10</b><span>{rec?.done ? `${rec.right}/${TEN}` : `${CLOCK / 60} minutes`}</span></button>
        <button type="button" className="card" disabled={!whole} onClick={() => setMode("whole")}><b>Whole test</b><span>{!whole ? "The next one is being written" : begun ? `${PARTS[begun.part === 1 ? 1 : 0]}, carry on` : `${PART * 2} questions, ${(PART_CLOCK * 2) / 60} minutes, no hints`}</span></button>
        {before?.right && <button type="button" className="quiet" onClick={() => setMode("wholeEnd")}>Last whole test: {before.right[0] + before.right[1]}/{PART * 2}</button>}
      </div>
    </main>
  );
  if (mode === "whole" && whole) return <Whole tree={tree} id={whole.id} onClose={onClose} onDone={() => setMode("wholeEnd")} />;
  if (mode === "wholeEnd" && before) return <WholeEnd tree={tree} onClose={onClose} onLook={() => setMode("wholeWrong")} />;
  if (mode === "wholeWrong" && before) return <Wrong set={testOf(tree, before.id)} picks={before.picks} onClose={onClose} />;
  if (mode === "ten") return <Test tree={tree} today={today} onClose={onClose} onDone={() => setMode("end")} />;
  if (mode === "wrong") return <Wrong set={rec && setOf(tree, rec.set)} picks={rec?.picks ?? ""} onClose={onClose} />;
  if (mode === "again") return <Again items={again} onClose={onClose} />;
  return <End tree={tree} today={today} more={again.length} onClose={onClose} onAgain={() => setMode("again")} onLook={() => setMode("wrong")} />;
}

const Top = ({ title, clock, onClose }: { title: string; clock?: React.ReactNode; onClose: () => void }) => <header><h1>{title}</h1>{clock}<button type="button" className="x" aria-label="Close" onClick={onClose}><Cross /></button></header>;

/** The words shrink until the whole question fits: nothing in the app scrolls. */
function useFit(...on: unknown[]) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => { let px = 19; do el.style.fontSize = `${px}px`; while (el.scrollHeight > el.clientHeight + 1 && (px -= 0.5) >= 11); };
    fit();
    const size = new ResizeObserver(fit);
    size.observe(el);
    return () => size.disconnect();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- fitted again whenever what is shown changes
  }, on);
  return box;
}

/** `marked` shows which was right and why. Until then it only shows what he has picked. */
function Question({ q, mine, marked, hint, onPick }: { q: TaraQ; mine: number | null; marked?: boolean; hint?: boolean; onPick?: (n: number) => void }) {
  const box = useFit(q, marked, hint), top = Math.max(1, ...(q.c?.bars ?? []).map((b) => b[1]));
  return (
    <div className="ask10" ref={box}>
      <p>{q.p}</p>
      {q.t && <table className="card">{q.t.map((r, i) => i ? <tbody key={i}><tr>{r.map((c, j) => <td key={j}>{c}</td>)}</tr></tbody> : <thead key={i}><tr>{r.map((c, j) => <th key={j}>{c}</th>)}</tr></thead>)}</table>}
      {q.c && <div className="card chart" role="img" aria-label={q.c.bars.map(([l, v]) => `${l} ${v}`).join(", ")}>{q.c.bars.map(([l, v]) => <span key={l}><b>{v.toLocaleString("en-GB")}</b><i style={{ height: `${((v / top) * 5.4).toFixed(2)}em` }} /><em>{l}</em></span>)}</div>}
      <p className="q">{q.q}</p>
      <div className="card" role="radiogroup" aria-label="Answers">{q.o.map((o, i) => <button key={i} type="button" role="radio" aria-checked={mine === i} className={`opt${marked ? (i === q.a ? " yes" : mine === i ? " nope" : "") : mine === i ? " mine" : ""}`} disabled={marked} onClick={() => onPick?.(i)}><b>{LETTERS[i]}</b><span>{o}</span></button>)}</div>
      {marked ? <p className="why" role="status">{q.w}</p> : hint && <p className="why hint" role="status">{hintFor(q)}</p>}
    </div>
  );
}

/** He can go back, change his mind and skip about. The clock only runs while the questions are on the screen. */
function Test({ tree, today, onClose, onDone }: Props & { onDone: () => void }) {
  // The ten he opened stay put, even if Claude saves new ones while he is in the middle.
  const [set] = useState(() => setFor(tree, today)), rec = tree.oxford?.tara?.[today], here = rec?.set === set.id ? rec : undefined;
  const [picks, setPicks] = useState(here?.picks ?? EMPTY), [hints, setHints] = useState(here?.hints ?? NO_HINTS), [at, setAt] = useState(() => Math.max(0, picks.indexOf("-")));
  const clock = useRef({ had: here?.secs ?? 0, from: 0 }), [secs, setSecs] = useState(here?.secs ?? 0);
  const used = () => clock.current.had + (clock.current.from ? Math.floor((Date.now() - clock.current.from) / 1000) : 0);
  const save = (p = picks, h = hints, mark = false) => act({ do: "tara", day: today, set: set.id, picks: p, hints: h, secs: used(), mark });
  const last = useRef(save);
  useEffect(() => { last.current = save; });
  useEffect(() => {
    clock.current.from = Date.now();
    const t = setInterval(() => setSecs(used()), 250);
    // Before the app locks itself, which it does on the same event.
    const leave = () => { if (document.visibilityState === "hidden") last.current(); };
    document.addEventListener("visibilitychange", leave, true);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", leave, true); };
  }, []);
  const q = set.qs[at], mine = picks[at] === "-" ? null : Number(picks[at]), all = answered(picks) >= TEN, left = CLOCK - secs;
  const pick = (n: number) => { const p = picks.slice(0, at) + n + picks.slice(at + 1); setPicks(p); save(p); };
  const hint = () => { const h = hints.slice(0, at) + "1" + hints.slice(at + 1); setHints(h); save(picks, h); };
  const next = () => {
    if (all) { if (!save(picks, hints, true)) onDone(); return; }
    // The next one along, and from the end back to the first he skipped.
    setAt(at + 1 < TEN ? at + 1 : picks.indexOf("-"));
  };
  return (
    <main className="page tarapage">
      <Top title={`${at + 1} of ${TEN}`} clock={<span className={`clock${left < 0 ? " over" : ""}`} role="timer">{left < 0 ? `+${time(-left)}` : time(left)}</span>} onClose={() => { save(); onClose(); }} />
      <div className="ten">{set.qs.map((_, i) => <button key={i} type="button" aria-label={`Question ${i + 1}${picks[i] === "-" ? "" : ", answered"}`} aria-current={i === at || undefined} className={`${picks[i] === "-" ? "" : "did"}${i === at ? " here" : ""}`} onClick={() => setAt(i)} />)}</div>
      <Question key={at} q={q} mine={mine} hint={hints[at] === "1"} onPick={pick} />
      <div className="two"><button type="button" className="btn soft" disabled={hints[at] === "1"} onClick={hint}>Hint</button><button type="button" className="btn" onClick={next}>{all ? "Finish" : mine === null ? "Skip" : "Next"}</button></div>
    </main>
  );
}

function End({ tree, today, more, onClose, onAgain, onLook }: Props & { more: number; onAgain: () => void; onLook: () => void }) {
  const rec = tree.oxford?.tara?.[today], set = rec && setOf(tree, rec.set);
  if (!rec) return null;
  const hints = [...(rec.hints ?? "")].filter((h) => h === "1").length, wrong = TEN - rec.right;
  return (
    <main className="page tarapage">
      <Top title="TARA" onClose={onClose} />
      <div className="total"><b>{rec.right}<small>/{TEN}</small></b>
        <p>{[rec.secs ? time(rec.secs) : "", hints ? `${hints} hint${hints > 1 ? "s" : ""}` : ""].filter(Boolean).join(", ")}</p>
        {set && <div className="marked">{set.qs.map((q, i) => <span key={i} className={rec.picks[i] === String(q.a) ? "yes" : "nope"}><b>{i + 1}</b></span>)}</div>}
      </div>
      {more > 0 && <button type="button" className="quiet" onClick={onAgain}>{more} you got wrong before</button>}
      {wrong > 0 && set ? <button type="button" className="btn" onClick={onLook}>See what you got wrong</button> : <button type="button" className="btn" onClick={onClose}>Done</button>}
    </main>
  );
}

/**
 * The whole test, a part at a time. No hints, and nothing said until both parts are handed in. When a part's time is up it
 * goes in by itself, as it would in the real one. The clock stops while the app is shut, so a phone call doesn't ruin it.
 */
function Whole({ tree, id, onClose, onDone }: { tree: Tree; id: string; onClose: () => void; onDone: () => void }) {
  const [set] = useState(() => testOf(tree, id)!), rec = tree.oxford?.tests?.[id];
  const [part, setPart] = useState<0 | 1>(rec?.part === 1 ? 1 : 0), [going, setGoing] = useState(Boolean(rec && rec.secs[rec.part === 1 ? 1 : 0] > 0)), [picks, setPicks] = useState(rec?.picks ?? EMPTY_TEST);
  const from = part * PART, mine = picks.slice(from, from + PART), [at, setAt] = useState(() => Math.max(0, mine.indexOf("-")));
  const spent = useRef<[number, number]>([rec?.secs[0] ?? 0, rec?.secs[1] ?? 0]), since = useRef(0), [secs, setSecs] = useState(rec?.secs[part] ?? 0);
  const used = (): [number, number] => { const n = Math.min(PART_CLOCK, spent.current[part] + (since.current ? Math.floor((Date.now() - since.current) / 1000) : 0)); return part ? [spent.current[0], n] : [n, spent.current[1]]; };
  const save = (p = picks, to: 0 | 1 | 2 = part) => act({ do: "test", set: id, picks: p, secs: used(), part: to });
  const handIn = () => {
    const now = used();
    if (save(picks, part ? 2 : 1)) return;
    if (part) { onDone(); return; }
    spent.current = now; since.current = 0;
    setPart(1); setAt(0); setSecs(0); setGoing(false);
  };
  const latest = useRef({ save, handIn, used });
  useEffect(() => { latest.current = { save, handIn, used }; });
  useEffect(() => {
    if (!going) return;
    since.current = Date.now();
    const t = setInterval(() => { const n = latest.current.used()[part]; setSecs(n); if (n >= PART_CLOCK) { clearInterval(t); latest.current.handIn(); } }, 250);
    const leave = () => { if (document.visibilityState === "hidden") latest.current.save(); };
    document.addEventListener("visibilitychange", leave, true);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", leave, true); };
  }, [going, part]);
  if (!going) return (
    <main className="page tarapage">
      <Top title={`Part ${part + 1}`} onClose={onClose} />
      <div className="total"><p className="big">{PARTS[part]}</p><b>{PART}</b><p>questions in {PART_CLOCK / 60} minutes</p></div>
      <button type="button" className="btn" onClick={() => setGoing(true)}>Start</button>
    </main>
  );
  const left = PART_CLOCK - secs, blank = PART - answered(mine), last = at === PART - 1;
  const pick = (n: number) => { const p = picks.slice(0, from + at) + n + picks.slice(from + at + 1); setPicks(p); save(p); };
  const ask = () => { if (!blank || window.confirm(`${blank} not answered. Hand it in anyway?`)) handIn(); };
  return (
    <main className="page tarapage">
      <Top title={`${at + 1} of ${PART}`} clock={<span className={`clock${left <= 300 ? " over" : ""}`} role="timer">{time(left)}</span>} onClose={() => { save(); onClose(); }} />
      <div className="ten many">{[...mine].map((c, i) => <button key={i} type="button" aria-label={`Question ${i + 1}${c === "-" ? "" : ", answered"}`} aria-current={i === at || undefined} className={`${c === "-" ? "" : "did"}${i === at ? " here" : ""}`} onClick={() => setAt(i)} />)}</div>
      <Question key={from + at} q={set.qs[from + at]} mine={mine[at] === "-" ? null : Number(mine[at])} onPick={pick} />
      <div className="two"><button type="button" className="btn soft" disabled={!at} onClick={() => setAt(at - 1)}>Back</button>{last || !blank ? <button type="button" className="btn" onClick={ask}>Hand in</button> : <button type="button" className="btn" onClick={() => setAt(at + 1)}>Next</button>}</div>
    </main>
  );
}

const KIND: Partial<Record<Kind, string>> = { conclusion: "Main conclusion", infer: "What must be true", assumption: "Assumptions", evidence: "New evidence", flaw: "Flaws", parallel: "Same reasoning", principle: "Principles", select: "Picking the facts", procedure: "Finding the method", similar: "Matching information" };
/** How it went: the two parts, then each kind of question, the weakest on top. */
function WholeEnd({ tree, onClose, onLook }: { tree: Tree; onClose: () => void; onLook: () => void }) {
  const rec = lastTest(tree), set = rec && testOf(tree, rec.id);
  if (!rec?.right) return null;
  const kinds = Object.entries(rec.by ?? {}).sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1]), right = rec.right[0] + rec.right[1];
  return (
    <main className="page tarapage">
      <Top title="Whole test" onClose={onClose} />
      <div className="card nums two2">{PARTS.map((p, i) => <div key={p}><b>{rec.right![i]}<small>/{PART}</small></b><span>{p}</span><small>{time(rec.secs[i])}</small></div>)}</div>
      <div className="card kinds">{kinds.map(([k, [n, of]]) => <div key={k}><span>{KIND[k as Kind] ?? k}</span><i><i style={{ width: `${(n / of) * 100}%` }} /></i><b>{n}/{of}</b></div>)}</div>
      {right < PART * 2 && set ? <button type="button" className="btn" onClick={onLook}>See the {PART * 2 - right} you got wrong</button> : <button type="button" className="btn" onClick={onClose}>Done</button>}
    </main>
  );
}

/** Only the ones he got wrong, one at a time: what he said, what it was, and why. */
function Wrong({ set, picks, onClose }: { set?: TaraSet; picks: string; onClose: () => void }) {
  const [i, setI] = useState(0), list = set ? wrongIn(set.qs, picks) : [], n = list[i];
  if (!set || n === undefined) return null;
  return (
    <main className="page tarapage">
      <Top title={list.length && picks.length > TEN ? `Part ${n < PART ? 1 : 2}, question ${(n % PART) + 1}` : `Question ${n + 1}`} onClose={onClose} />
      <Question key={n} q={set.qs[n]} mine={picks[n] === "-" ? null : Number(picks[n])} marked />
      <button type="button" className="btn" onClick={() => (i + 1 < list.length ? setI(i + 1) : onClose())}>{i + 1 < list.length ? `Next, ${i + 1} of ${list.length}` : "Done"}</button>
    </main>
  );
}

/** A few he got wrong a week or a month ago. */
function Again({ items, onClose }: { items: ReturnType<typeof dueAgain>; onClose: () => void }) {
  const [i, setI] = useState(0), [mine, setMine] = useState<number | null>(null), m = items[i];
  if (!m) return null;
  const pick = (n: number) => { if (mine !== null) return; act({ do: "again", item: m.id, pick: n }); setMine(n); if (n === m.a) chime(5); };
  const next = () => { if (i + 1 < items.length) { setI(i + 1); setMine(null); } else onClose(); };
  return (
    <main className="page tarapage">
      <Top title={`From before, ${i + 1} of ${items.length}`} onClose={onClose} />
      <Question key={m.id} q={m.q} mine={mine} marked={mine !== null} onPick={pick} />
      <button type="button" className="btn" disabled={mine === null} onClick={next}>{i + 1 < items.length ? "Next" : "Done"}</button>
    </main>
  );
}
