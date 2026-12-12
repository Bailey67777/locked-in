"use client";

import { useState } from "react";
import { useStore } from "@/lib/store";
import { dayProgress } from "@/lib/model";
import { parseKey } from "@/lib/dates";
import { cn } from "@/lib/cn";
import { sfx } from "@/lib/sfx";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const two = (n: number) => String(n).padStart(2, "0");

/**
 * The month, small, in the top corner of the day's page: each day's square is painted green by how many of the
 * non-negotiables were done. Tap a day to turn to it.
 */
export default function MonthInk({
  date,
  first,
  last,
  onPick,
}: {
  date: string;
  first: string;
  last: string;
  onPick: (d: string) => void;
}) {
  const { data, today, getDay } = useStore();
  const [month, setMonth] = useState(date.slice(0, 7));
  const [y, m] = month.split("-").map(Number);
  const days = new Date(y, m, 0).getDate();
  const lead = (parseKey(`${month}-01`).getDay() + 6) % 7; // Monday first

  const step = (by: number) => {
    const d = new Date(y, m - 1 + by, 1);
    setMonth(`${d.getFullYear()}-${two(d.getMonth() + 1)}`);
    sfx.flip();
  };
  const arrow = (by: -1 | 1) => {
    const off = by < 0 ? month <= first.slice(0, 7) : month >= last.slice(0, 7);
    return (
      <button
        type="button"
        onClick={() => step(by)}
        disabled={off}
        aria-label={by < 0 ? "Previous month" : "Next month"}
        className="tap flex h-7 w-7 items-center justify-center text-[22px] leading-none disabled:opacity-0"
      >
        {by < 0 ? "‹" : "›"}
      </button>
    );
  };

  return (
    <div className="month-ink shrink-0">
      <div className="flex items-center justify-between">
        {arrow(-1)}
        <span className="month-name fancy">{MONTHS[m - 1]}</span>
        {arrow(1)}
      </div>
      <div className="month-grid">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
          <span key={i} className="month-head">
            {d}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <span key={`gap-${i}`} />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const key = `${month}-${two(i + 1)}`;
          const written = key <= today && (data.days[key] || key === today);
          const pct = written ? dayProgress(getDay(key)).pct : null;
          return (
            <button
              key={key}
              type="button"
              disabled={key < first || key > last}
              onClick={() => {
                if (key === date) return;
                sfx.tap();
                onPick(key);
              }}
              aria-label={`${i + 1} ${MONTHS[m - 1]}${pct === null ? "" : `, ${pct}% done`}`}
              aria-current={key === date ? "date" : undefined}
              className={cn(
                "month-day tap",
                key === date && "month-day-here",
                key === today && "month-day-today",
                (pct ?? 0) >= 55 && "month-day-full",
              )}
              style={
                {
                  "--fill": pct ? 0.16 + (pct / 100) * 0.84 : 0,
                } as React.CSSProperties
              }
            >
              <span className="relative">{i + 1}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
