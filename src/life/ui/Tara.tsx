"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { DayKey } from "../rules/days.ts";
import { paperFor, tenOf, type Ten } from "../rules/papers.ts";
import { EMPTY, TEN, answered, dueAgain, picksOn, rightIn, setFor, setOf, toRead } from "../rules/tara.ts";
import type { TaraQ, Tree } from "../rules/types.ts";
import { Cross } from "./bits.tsx";
import { chime } from "./sound.ts";
import { act } from "./store.ts";

const LETTERS = "ABCDEFGH";
type Mode = "read" | "paper" | "app" | "end" | "again";
type Props = { tree: Tree; today: DayKey; onClose: () => void };

/** Today's ten. A real past paper first, or ten in the app; then a few he got wrong before. No clock anywhere. */
export function Tara({ tree, today, onClose }: Props) {
  const rec = tree.oxford?.tara?.[today], ten = paperFor(tree, today);
  const [mode, setMode] = useState<Mode>(() => (rec?.done ? "end" : rec && setOf(tree, rec.set) ? "app" : rec && tenOf(rec.set) ? "paper" : toRead(tree).length ? "read" : ten ? "paper" : "app"));
  const [again] = useState(() => dueAgain(tree, today));
  if (mode === "read") return <Read tree={tree} today={today} onClose={onClose} onDone={() => setMode(ten ? "paper" : "app")} />;
  if (mode === "paper" && ten) return <Paper key={ten.id} tree={tree} today={today} ten={ten} onClose={onClose} onApp={() => setMode("app")} onDone={() => setMode("end")} />;
  if (mode === "again") return <Again items={again} onClose={onClose} />;
  if (mode === "end") return <End tree={tree} today={today} more={again.length} onClose={onClose} onAgain={() => setMode("again")} onLook={() => setMode("app")} />;
  return <InApp tree={tree} today={today} onClose={onClose} onDone={() => setMode("end")} />;
}

const Top = ({ title, onClose }: { title: string; onClose: () => void }) => <header><h1>{title}</h1><button type="button" className="x" aria-label="Close" onClick={onClose}><Cross /></button></header>;

/** What Claude said about the ones he got wrong in a real paper, one at a time. */
function Read({ tree, today, onClose, onDone }: Props & { onDone: () => void }) {
  const [all] = useState(() => toRead(tree)), [i, setI] = useState(0), m = all[i], paper = m?.ten ? tenOf(m.ten) : undefined;
  void today;
  if (!m || !paper) return null;
  const next = () => { act({ do: "read", item: m.id }); if (i + 1 < all.length) setI(i + 1); else onDone(); };
  return (
    <main className="page tarapage">
      <Top title="Last time" onClose={onClose} />
      <div className="card explain"><h2>{paper.paper}, question {m.n}</h2><p className="you">You said <b>{LETTERS[m.mine]}</b>. It was <b>{LETTERS[m.a]}</b>.</p><p>{m.why}</p></div>
      <button type="button" className="btn" onClick={next}>{i + 1 < all.length ? `Next, ${i + 1} of ${all.length}` : "Done reading"}</button>
    </main>
  );
}

/** He reads the questions in the real paper and puts his ten letters here. They are kept as he goes, and marked when he says. */
function Paper({ tree, today, ten, onClose, onApp, onDone }: Props & { ten: Ten; onApp: () => void; onDone: () => void }) {
  const picks = picksOn(tree, today, ten.id), n = answered(picks);
  const put = (i: number, k: number) => act({ do: "paper", day: today, set: ten.id, picks: picks.slice(0, i) + k + picks.slice(i + 1), mark: false });
  const mark = () => { if (act({ do: "paper", day: today, set: ten.id, picks, mark: true })) return; chime(rightIn(ten.key, picks)); onDone(); };
  return (
    <main className="page tarapage">
      <Top title={ten.paper} onClose={onClose} />
      <a className="btn soft" href={ten.link} target="_blank" rel="noopener noreferrer">Open the paper, questions {ten.from} to {ten.from + 9}</a>
      <div className="card sheet">{ten.key.map((_, i) => <div key={i} role="radiogroup" aria-label={`Question ${ten.from + i}`}><b>{ten.from + i}</b>{[...ten.letters].map((c, k) => <button key={c} type="button" role="radio" aria-checked={picks[i] === String(k)} className={picks[i] === String(k) ? "on" : ""} onClick={() => put(i, k)}>{c}</button>)}</div>)}</div>
      <button type="button" className="btn" disabled={n < TEN} onClick={mark}>{n < TEN ? `${n} of ${TEN}` : "Mark it"}</button>
      {picks === EMPTY && <button type="button" className="quiet" onClick={onApp}>Do ten in the app instead</button>}
    </main>
  );
}

function End({ tree, today, more, onClose, onAgain, onLook }: Props & { more: number; onAgain: () => void; onLook: () => void }) {
  const rec = tree.oxford?.tara?.[today], ten = rec && tenOf(rec.set);
  if (!rec) return null;
  return (
    <main className="page tarapage">
      <Top title={ten ? ten.paper : "TARA"} onClose={onClose} />
      <div className="total"><b>{rec.right}<small>/{TEN}</small></b>
        {ten ? <>
          <div className="marked">{ten.key.map((a, i) => { const ok = rec.picks[i] === String(a); return <span key={i} className={ok ? "yes" : "nope"}>{ten.from + i}<b>{ok ? LETTERS[a] : `${LETTERS[Number(rec.picks[i])]} → ${LETTERS[a]}`}</b></span>; })}</div>
          {rec.right < TEN && <p>Claude explains the wrong ones tonight.</p>}
        </> : <button type="button" className="quiet" onClick={onLook}>Look at them again</button>}
      </div>
      <button type="button" className="btn" onClick={more ? onAgain : onClose}>{more ? `${more} you got wrong before` : "Done"}</button>
    </main>
  );
}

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

function Question({ q, mine, onPick }: { q: TaraQ; mine: number | null; onPick: (n: number) => void }) {
  const box = useFit(q, mine), top = Math.max(1, ...(q.c?.bars ?? []).map((b) => b[1]));
  return (
    <div className="ask10" ref={box}>
      <p>{q.p}</p>
      {q.t && <table className="card">{q.t.map((r, i) => i ? <tbody key={i}><tr>{r.map((c, j) => <td key={j}>{c}</td>)}</tr></tbody> : <thead key={i}><tr>{r.map((c, j) => <th key={j}>{c}</th>)}</tr></thead>)}</table>}
      {q.c && <div className="card chart" role="img" aria-label={q.c.bars.map(([l, v]) => `${l} ${v}`).join(", ")}>{q.c.bars.map(([l, v]) => <span key={l}><b>{v.toLocaleString("en-GB")}</b><i style={{ height: `${((v / top) * 5.4).toFixed(2)}em` }} /><em>{l}</em></span>)}</div>}
      <p className="q">{q.q}</p>
      <div className="card">{q.o.map((o, i) => <button key={i} type="button" className={`opt${mine !== null && i === q.a ? " yes" : mine === i ? " nope" : ""}`} disabled={mine !== null} onClick={() => onPick(i)}><b>{LETTERS[i]}</b><span>{o}</span></button>)}</div>
      {mine !== null && <p className="why" role="status">{q.w}</p>}
    </div>
  );
}

/** Ten in the app, one on the screen at a time. He picks, sees which was right and why, and goes on. */
function InApp({ tree, today, onClose, onDone }: Props & { onDone: () => void }) {
  // The ten he opened stay put, even if Claude saves new ones while he is in the middle.
  const [set] = useState(() => setFor(tree, today)), key = set.qs.map((q) => q.a);
  const picks = picksOn(tree, today, set.id), [at, setAt] = useState(() => Math.max(0, picks.indexOf("-")));
  const q = set.qs[at], mine = picks[at] === "-" ? null : Number(picks[at]);
  const pick = (n: number) => { if (mine !== null || act({ do: "tara", day: today, set: set.id, n: at, pick: n })) return; if (n === q.a) chime(rightIn(key, picks) + 1); };
  const next = () => { const i = picks.indexOf("-", at + 1), j = i >= 0 ? i : picks.indexOf("-"); if (j < 0) onDone(); else setAt(j); };
  return (
    <main className="page tarapage">
      <Top title={`${at + 1} of ${TEN}`} onClose={onClose} />
      <div className="ten">{set.qs.map((x, i) => <button key={i} type="button" aria-label={`Question ${i + 1}${picks[i] === "-" ? "" : picks[i] === String(x.a) ? ", right" : ", wrong"}`} className={`${picks[i] === "-" ? "" : picks[i] === String(x.a) ? "yes" : "nope"}${i === at ? " here" : ""}`} disabled={picks[i] === "-" && i !== picks.indexOf("-")} onClick={() => setAt(i)} />)}</div>
      <Question key={at} q={q} mine={mine} onPick={pick} />
      <button type="button" className="btn" disabled={mine === null} onClick={next}>{answered(picks) >= TEN ? "Finish" : "Next"}</button>
    </main>
  );
}

/** A few he got wrong a week or a month ago. */
function Again({ items, onClose }: { items: ReturnType<typeof dueAgain>; onClose: () => void }) {
  const [i, setI] = useState(0), [mine, setMine] = useState<number | null>(null), m = items[i], ten = m?.ten ? tenOf(m.ten) : undefined;
  if (!m) return null;
  const pick = (n: number) => { if (mine !== null) return; act({ do: "again", item: m.id, pick: n }); setMine(n); if (n === m.a) chime(5); };
  const next = () => { if (i + 1 < items.length) { setI(i + 1); setMine(null); } else onClose(); };
  return (
    <main className="page tarapage">
      <Top title={`From before, ${i + 1} of ${items.length}`} onClose={onClose} />
      {m.q ? <Question key={m.id} q={m.q} mine={mine} onPick={pick} /> : ten && (
        <div className="ask10 ref">
          <a className="btn soft" href={ten.link} target="_blank" rel="noopener noreferrer">Open {ten.paper}, question {m.n}</a>
          <div className="card sheet one"><div role="radiogroup" aria-label={`Question ${m.n}`}>{[...ten.letters].map((c, k) => <button key={c} type="button" role="radio" aria-checked={mine === k} disabled={mine !== null} className={mine !== null && k === m.a ? "yes" : mine === k ? "nope" : ""} onClick={() => pick(k)}>{c}</button>)}</div></div>
          {mine !== null && <p className="why" role="status">{mine === m.a ? "Right." : `It was ${LETTERS[m.a]}.`} {m.why}</p>}
        </div>
      )}
      <button type="button" className="btn" disabled={mine === null} onClick={next}>{i + 1 < items.length ? "Next" : "Done"}</button>
    </main>
  );
}
