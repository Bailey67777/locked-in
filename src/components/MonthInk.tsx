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
 * The month, drawn into the foot of the day's page: each day is coloured in green by how many of the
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

  const cells = Array.from({ length: days }, (_, i) => {
    const key = `${month}-${two(i + 1)}`;
    const written = key <= today && (data.days[key] || key === today);
    const pct = written ? dayProgress(getDay(key)).pct : null;
    return { key, n: i + 1, pct };
  });
  const counted = cells.filter((c) => c.pct !== null);
  const average = counted.length
    ? Math.round(counted.reduce((a, c) => a + (c.pct ?? 0), 0) / counted.length)
    : null;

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
        className="tap flex h-6 w-6 items-center justify-center text-[20px] leading-none disabled:opacity-20"
      >
        {by < 0 ? "‹" : "›"}
      </button>
    );
  };

  return (
    <div className="month-ink shrink-0 pt-3">
      <div className="flex items-baseline justify-between">
        <div className="flex items-center gap-1">
          {arrow(-1)}
          <span className="min-w-[92px] text-center text-[18px] font-bold leading-none">
            {MONTHS[m - 1]}
          </span>
          {arrow(1)}
        </div>
        {average !== null && (
          <span className="text-[13.5px] text-[var(--paper-muted)]">
            {average}% of non-negotiables
          </span>
        )}
      </div>
      <div className="mt-1.5 grid grid-cols-7 gap-x-1.5 gap-y-1">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
          <span
            key={i}
            className="text-center text-[12px] leading-4 text-[var(--paper-muted)]"
          >
            {d}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <span key={`gap-${i}`} />
        ))}
        {cells.map((c) => {
          const off = c.key < first || c.key > last;
          return (
            <button
              key={c.key}
              type="button"
              disabled={off}
              onClick={() => {
                if (c.key === date) return;
                sfx.tap();
                onPick(c.key);
              }}
              aria-label={`${c.n} ${MONTHS[m - 1]}${c.pct === null ? "" : `, ${c.pct}% done`}`}
              aria-current={c.key === date ? "date" : undefined}
              className={cn(
                "month-day tap",
                c.key === date && "month-day-here",
                c.key === today && "month-day-today",
                (c.pct ?? 0) >= 60 && "month-day-full",
              )}
              style={
                {
                  "--fill":
                    c.pct === null || c.pct === 0
                      ? 0
                      : 0.14 + (c.pct / 100) * 0.86,
                } as React.CSSProperties
              }
            >
              <span className="relative">{c.n}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
