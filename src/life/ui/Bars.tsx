"use client";

import { useState } from "react";
import { dateName, longName, type DayKey } from "../rules/days.ts";

/** Bars by day, stacked when there is more than one thing in them. Touch a day to read it. `plain` leaves the numbers out of the key. */
export function Bars({ days, colours, names, plain, small, total, also, unit, label }: { days: { day: DayKey; by: number[] }[]; colours: string[]; names?: string[]; total: string; unit: string; plain?: boolean; small?: boolean; also?: string; label: string }) {
  const [picked, setPicked] = useState<number | null>(null);
  const sum = (by: number[]) => by.reduce((a, b) => a + b, 0), top = Math.max(1, ...days.map((d) => sum(d.by))), shown = picked === null ? null : days[picked];
  const say = (n: number) => n.toLocaleString("en-GB", { maximumFractionDigits: 1 });
  return (
    <div className={`card views after${small ? " little" : ""}`}>
      <p><b>{shown ? say(sum(shown.by)) : total}</b> {shown ? `on ${longName(shown.day)}` : unit}{also && !shown && <span className="also">{also}</span>}</p>
      <div className="bars" role="img" aria-label={label} onPointerLeave={() => setPicked(null)}>
        {days.map((d, i) => <span key={d.day} onPointerEnter={() => setPicked(i)} onPointerDown={() => setPicked(i)} className={picked === i ? "on" : ""}>{sum(d.by) ? d.by.map((n, c) => n > 0 && <i key={c} style={{ height: `${(n / top) * 100}%`, background: colours[c] }} />) : <i className="none" />}</span>)}
      </div>
      <p className="ends"><span>{dateName(days[0].day)}</span><span>{dateName(days[days.length - 1].day)}</span></p>
      {names && names.length > 1 && <p className="who">{names.map((n, i) => <span key={n}><i style={{ background: colours[i] }} />{n}{shown && !plain ? ` ${say(shown.by[i])}` : ""}</span>)}</p>}
    </div>
  );
}
