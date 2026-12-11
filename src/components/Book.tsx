"use client";

import { useEffect, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { useHub } from "@/lib/hub/store";
import { todoLists, uid } from "@/lib/hub/model";
import { addDays, parseKey } from "@/lib/dates";
import { dayProgress } from "@/lib/model";
import {
  haptic,
  playAllDone,
  playSound,
  playTodo,
  playUntick,
} from "@/lib/sounds";
import { cn } from "@/lib/cn";
import { CheckIcon, ChevronIcon, MoreIcon, PlusIcon } from "./Icons";
import Sheet from "./Sheet";
import TodoSettings from "./TodoSettings";

const OPEN_KEY = "locked-in:book-open";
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
const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const SHORT_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** The time a to-do was ticked (only ever called from a tap). */
const stamp = () => Date.now();

/** A computer screen (or an iPad sideways) shows both pages at once; a phone shows one page at a time. */
function useWide(): boolean {
  const query = "(min-width: 860px) and (min-height: 600px)";
  const [wide, setWide] = useState(
    () => typeof window !== "undefined" && window.matchMedia(query).matches,
  );
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setWide(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return wide;
}

/**
 * The app is one book. It opens from its cover onto today: the left page is the day (rating, last night's sleep and
 * the journal), the right page is the non-negotiables and the to-do list. Turn the pages to go back through the days.
 */
export default function Book({
  onMore,
  onOpened,
}: {
  onMore: () => void;
  onOpened: () => void;
}) {
  const { today, data } = useStore();
  const wide = useWide();
  const [closed, setClosed] = useState(() => {
    try {
      return sessionStorage.getItem(OPEN_KEY) !== "1";
    } catch {
      return true;
    }
  });
  const [opening, setOpening] = useState(false);
  const [date, setDate] = useState(today);
  const [side, setSide] = useState<0 | 1>(0); // a phone shows one page: 0 the day, 1 habits and to-dos
  const [turn, setTurn] = useState<"fwd" | "back" | null>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);

  // The book starts on the first day anything was written and ends tomorrow (for writing tomorrow's to-dos).
  const first = [today, ...Object.keys(data.days)].sort()[0];
  const last = addDays(today, 1);

  useEffect(() => {
    if (!closed) onOpened();
  }, [closed, onOpened]);

  const open = () => {
    if (opening) return;
    setOpening(true);
    haptic(12);
    window.setTimeout(() => {
      setClosed(false);
      setOpening(false);
      try {
        sessionStorage.setItem(OPEN_KEY, "1");
      } catch {
        /* ignore */
      }
    }, 760);
  };

  const go = (d: string, s: 0 | 1, dir: "fwd" | "back") => {
    setDate(d);
    setSide(s);
    setTurn(dir);
  };
  const canNext = wide ? date < last : side === 0 || date < last;
  const canPrev = wide ? date > first : side === 1 || date > first;
  const next = () => {
    if (!canNext) return;
    if (!wide && side === 0) go(date, 1, "fwd");
    else go(addDays(date, 1), 0, "fwd");
  };
  const prev = () => {
    if (!canPrev) return;
    if (!wide && side === 1) go(date, 0, "back");
    else go(addDays(date, -1), wide ? 0 : 1, "back");
  };
  const jump = (d: string) => {
    if (!d || d === date) return;
    const clamped = d < first ? first : d > last ? last : d;
    go(clamped, 0, clamped > date ? "fwd" : "back");
  };

  // Arrow keys turn the pages (not while writing).
  const keys = useRef({ next, prev });
  useEffect(() => {
    keys.current = { next, prev };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (
        el &&
        (el.tagName === "TEXTAREA" ||
          el.tagName === "INPUT" ||
          el.isContentEditable)
      )
        return;
      if (e.key === "ArrowRight") keys.current.next();
      if (e.key === "ArrowLeft") keys.current.prev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // On a phone a sideways swipe turns the page (not one that starts in the writing).
  const onTouchStart = (e: React.TouchEvent) => {
    const el = e.target as HTMLElement;
    touch.current = el.closest("textarea, input")
      ? null
      : { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const t = touch.current;
    touch.current = null;
    if (!t) return;
    const dx = e.changedTouches[0].clientX - t.x;
    const dy = e.changedTouches[0].clientY - t.y;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
    if (dx < 0) next();
    else prev();
  };

  const isToday = date === today;
  const back = !isToday ? (
    <button
      type="button"
      onClick={() => go(today, 0, date < today ? "fwd" : "back")}
      className="tap rounded-full border border-[var(--paper-faint)] px-3.5 py-1.5 text-[12.5px] font-medium text-[var(--paper-muted)]"
    >
      Today
    </button>
  ) : null;
  const arrow = (dir: "left" | "right") => {
    const enabled = dir === "left" ? canPrev : canNext;
    return (
      <button
        type="button"
        onClick={dir === "left" ? prev : next}
        disabled={!enabled}
        aria-label={dir === "left" ? "Previous page" : "Next page"}
        className="tap flex h-10 w-10 items-center justify-center rounded-full text-[var(--paper-muted)] disabled:opacity-25"
      >
        <ChevronIcon dir={dir} width={20} height={20} />
      </button>
    );
  };

  const left = (
    <DayPage
      date={date}
      first={first}
      last={last}
      onPick={jump}
      onMore={onMore}
    />
  );
  const right = <ListsPage date={date} showDate={!wide} fit={wide} />;
  const turnClass =
    turn === "fwd" ? "turn-fwd" : turn === "back" ? "turn-back" : undefined;

  // Wide: the closed book is the right half, sliding to the middle; the cover swings open on the spine.
  const caseStyle = wide
    ? {
        clipPath:
          closed && !opening
            ? "inset(-80px -80px -80px 50%)"
            : "inset(-80px -80px -80px 0)",
        transition: "clip-path 0.75s cubic-bezier(0.55,0.05,0.4,1)",
      }
    : undefined;
  const slide = wide
    ? {
        transform: closed && !opening ? "translateX(-25%)" : "none",
        transition: "transform 0.75s cubic-bezier(0.55,0.05,0.4,1)",
      }
    : undefined;

  return (
    <div
      className="fixed inset-0 flex items-center justify-center overflow-hidden bg-bg"
      style={{
        paddingTop: wide ? 36 : "calc(env(safe-area-inset-top, 0px) + 10px)",
        paddingBottom: wide
          ? 56
          : "calc(env(safe-area-inset-bottom, 0px) + 26px)",
        paddingLeft: wide ? 76 : 8,
        paddingRight: wide ? 76 : 8,
      }}
    >
      <div className="titlebar fixed inset-x-0 top-0" />
      {/* On a big screen the arrows sit on the desk either side of the book, and "Today" underneath it. */}
      {wide && !closed && (
        <>
          <DeskArrow dir="left" enabled={canPrev} onClick={prev} />
          <DeskArrow dir="right" enabled={canNext} onClick={next} />
          {!isToday && (
            <button
              type="button"
              onClick={() => go(today, 0, date < today ? "fwd" : "back")}
              className="tap absolute bottom-3 left-1/2 z-20 -translate-x-1/2 rounded-full px-4 py-2 text-[13px] font-medium text-muted hover:text-ink"
            >
              Back to today
            </button>
          )}
        </>
      )}
      <div
        className="relative"
        style={{
          width: wide ? "min(1180px, 100%)" : "100%",
          height: wide ? "min(820px, 100%)" : "100%",
          ...slide,
        }}
      >
        {/* The ribbon hangs out of the bottom of the book on today's page (and while it's shut). */}
        {(isToday || closed) && (
          <div
            aria-hidden
            className="ribbon absolute z-0"
            style={{
              right: wide ? "9%" : "14%",
              bottom: wide ? -34 : -22,
              width: wide ? 15 : 13,
              height: 80,
            }}
          />
        )}

        <div
          className={cn(
            "book-case relative z-10 flex h-full w-full",
            wide ? "rounded-[10px] p-[7px]" : "rounded-[9px] p-[5px]",
          )}
          style={caseStyle}
          onTouchStart={wide ? undefined : onTouchStart}
          onTouchEnd={wide ? undefined : onTouchEnd}
        >
          {wide ? (
            <>
              <section
                key={`l-${date}`}
                className={cn(
                  "paper page-left edge-left relative flex min-w-0 flex-1 flex-col rounded-l-[5px] rounded-r-[2px]",
                  turnClass,
                )}
              >
                {left}
                <div className="h-7 shrink-0" />
              </section>
              <section
                key={`r-${date}`}
                className={cn(
                  "paper page-right edge-right relative flex min-w-0 flex-1 flex-col rounded-l-[2px] rounded-r-[5px]",
                  turnClass,
                )}
              >
                {right}
                <div className="h-3 shrink-0" />
              </section>
            </>
          ) : (
            <section
              key={`${date}-${side}`}
              className={cn(
                "paper relative flex min-w-0 flex-1 flex-col rounded-[5px]",
                side === 0 ? "page-left" : "page-right",
                turnClass,
              )}
            >
              {side === 0 ? left : right}
              <footer className="flex shrink-0 items-center justify-between px-3 pb-2">
                {arrow("left")}
                <div className="flex items-center gap-1.5">
                  {back ?? (
                    <>
                      <span
                        className={cn(
                          "h-1.5 w-1.5 rounded-full",
                          side === 0
                            ? "bg-[var(--paper-ink)]"
                            : "bg-[var(--paper-faint)]",
                        )}
                      />
                      <span
                        className={cn(
                          "h-1.5 w-1.5 rounded-full",
                          side === 1
                            ? "bg-[var(--paper-ink)]"
                            : "bg-[var(--paper-faint)]",
                        )}
                      />
                    </>
                  )}
                </div>
                {arrow("right")}
              </footer>
            </section>
          )}
        </div>

        {closed && (
          <Cover wide={wide} opening={opening} today={today} onOpen={open} />
        )}
      </div>
    </div>
  );
}

function DeskArrow({
  dir,
  enabled,
  onClick,
}: {
  dir: "left" | "right";
  enabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!enabled}
      aria-label={dir === "left" ? "Previous day" : "Next day"}
      className={cn(
        "tap absolute top-1/2 z-20 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full text-muted transition-colors hover:text-ink disabled:opacity-20",
        dir === "left" ? "left-3" : "right-3",
      )}
    >
      <ChevronIcon dir={dir} width={24} height={24} />
    </button>
  );
}

/* ---------- the cover ---------- */

function Cover({
  wide,
  opening,
  today,
  onOpen,
}: {
  wide: boolean;
  opening: boolean;
  today: string;
  onOpen: () => void;
}) {
  const d = parseKey(today);
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label="Open the book"
      className={cn(
        "cover absolute z-20 flex flex-col items-center justify-center overflow-hidden text-left",
        wide
          ? "inset-y-0 left-1/2 right-0 rounded-r-[10px] rounded-l-[3px]"
          : "inset-0 rounded-[9px]",
        opening && (wide ? "cover-opening-wide" : "cover-opening"),
      )}
      style={{ backfaceVisibility: "hidden" }}
    >
      <div className="cover-frame pointer-events-none absolute inset-[18px] rounded-[6px]" />
      <div className="flex flex-col items-center">
        <span className="foil text-[76px] font-bold leading-none tracking-[-0.05em]">
          Hugo
        </span>
        <span className="mt-5 h-px w-14 bg-white/15" />
        <span className="mt-5 font-mono text-[11.5px] uppercase tracking-[0.32em] text-white/45">
          {SHORT_DAYS[d.getDay()]} {d.getDate()}{" "}
          {MONTHS[d.getMonth()].slice(0, 3)}
        </span>
      </div>
    </button>
  );
}

/* ---------- the left page: the day ---------- */

function DayPage({
  date,
  first,
  last,
  onPick,
  onMore,
}: {
  date: string;
  first: string;
  last: string;
  onPick: (d: string) => void;
  onMore: () => void;
}) {
  const { getDay, updateDay } = useStore();
  const claude = useHub().data.ratings[date]?.score;
  const day = getDay(date);
  const d = parseKey(date);
  const picker = useRef<HTMLInputElement>(null);
  const [rating, setRating] = useState(false);

  const pick = () => {
    const el = picker.current;
    if (!el) return;
    try {
      el.showPicker();
    } catch {
      el.focus();
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col px-6 pt-7 sm:px-8 sm:pt-8">
      <header className="flex shrink-0 items-start justify-between gap-4">
        <button
          type="button"
          onClick={pick}
          className="relative text-left"
          aria-label="Go to a day"
        >
          <div className="text-[34px] font-bold leading-none tracking-[-0.04em]">
            {WEEKDAYS[d.getDay()]}
          </div>
          <div className="mt-2 font-mono text-[12.5px] text-[var(--paper-muted)]">
            {d.getDate()} {MONTHS[d.getMonth()]} {d.getFullYear()}
          </div>
          <input
            ref={picker}
            type="date"
            value={date}
            min={first}
            max={last}
            onChange={(e) => onPick(e.target.value)}
            tabIndex={-1}
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-0"
          />
        </button>
        <button
          type="button"
          onClick={onMore}
          aria-label="More"
          className="tap -mr-1.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--paper-muted)]"
        >
          <MoreIcon width={20} height={20} />
        </button>
      </header>

      <div className="mt-6 grid shrink-0 grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setRating((r) => !r)}
          aria-expanded={rating}
          className="tap relative flex h-[84px] flex-col justify-between rounded-[14px] border-[1.5px] border-[var(--paper-line)] px-4 py-3 text-left"
        >
          <span className="text-[12.5px] text-[var(--paper-muted)]">
            Rating
          </span>
          <span className="flex items-baseline gap-1 tabular-nums">
            <span
              className={cn(
                "text-[30px] font-bold leading-none tracking-[-0.03em]",
                !day.ratings.day && "text-[var(--paper-faint)]",
              )}
            >
              {day.ratings.day || "–"}
            </span>
            <span className="text-[14px] text-[var(--paper-muted)]">/10</span>
          </span>
          {typeof claude === "number" && (
            <span className="absolute right-3.5 top-3 font-mono text-[11px] text-[var(--paper-muted)]">
              Claude {claude.toFixed(2)}
            </span>
          )}
        </button>
        <Sleep key={date} date={date} value={day.sleep} />
      </div>

      {rating && (
        <div
          className="mt-3 grid shrink-0 grid-cols-10 gap-1"
          role="radiogroup"
          aria-label="Rate the day"
        >
          {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={day.ratings.day === n}
              onClick={() => {
                updateDay(date, (x) => ({
                  ...x,
                  ratings: { ...x.ratings, day: x.ratings.day === n ? 0 : n },
                }));
                haptic(8);
                setRating(false);
              }}
              className={cn(
                "tap flex aspect-square items-center justify-center rounded-full text-[14px] font-semibold tabular-nums",
                day.ratings.day === n
                  ? "bg-[var(--accent)] text-[var(--on-accent)]"
                  : "border border-[var(--paper-line)]",
              )}
            >
              {n}
            </button>
          ))}
        </div>
      )}

      <Journal key={date} date={date} />
    </div>
  );
}

/** Last night's sleep score, typed in. Saved when you leave the box. */
function Sleep({ date, value }: { date: string; value?: number }) {
  const { updateDay } = useStore();
  const [text, setText] = useState(value === undefined ? "" : String(value));
  const [focused, setFocused] = useState(false);
  const [seen, setSeen] = useState(value);
  if (value !== seen && !focused) {
    setSeen(value);
    setText(value === undefined ? "" : String(value));
  }
  const save = () => {
    const n =
      text.trim() === ""
        ? undefined
        : Math.max(0, Math.min(100, Math.round(Number(text))));
    const next = n === undefined || Number.isNaN(n) ? undefined : n;
    if (next !== value) updateDay(date, (x) => ({ ...x, sleep: next }));
    setText(next === undefined ? "" : String(next));
  };
  return (
    <label className="relative flex h-[84px] cursor-text flex-col justify-between rounded-[14px] border-[1.5px] border-[var(--paper-line)] px-4 py-3">
      <span className="text-[12.5px] text-[var(--paper-muted)]">Sleep last night</span>
      <input
        value={text}
        onChange={(e) => setText(e.target.value.replace(/\D/g, "").slice(0, 3))}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          save();
        }}
        onKeyDown={(e) =>
          e.key === "Enter" && (e.target as HTMLInputElement).blur()
        }
        inputMode="numeric"
        placeholder="–"
        aria-label="Sleep score last night"
        className="w-full bg-transparent text-[30px] font-bold leading-none tracking-[-0.03em] tabular-nums outline-none placeholder:text-[var(--paper-faint)]"
      />
    </label>
  );
}

/** The day's writing, on ruled paper. Saved a moment after you stop typing, and when you leave the page. */
function Journal({ date }: { date: string }) {
  const { getDay, updateDay } = useStore();
  const stored = getDay(date).journal ?? "";
  const [text, setText] = useState(stored);
  const [focused, setFocused] = useState(false);
  const [seen, setSeen] = useState(stored);
  const timer = useRef<number | undefined>(undefined);
  const pending = useRef<string | null>(null);

  // Written somewhere else (another device) while not writing here: show it.
  if (stored !== seen && !focused) {
    setSeen(stored);
    setText(stored);
  }

  const flush = () => {
    window.clearTimeout(timer.current);
    if (pending.current !== null) {
      const v = pending.current;
      pending.current = null;
      updateDay(date, (x) => ({ ...x, journal: v }));
    }
  };
  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      const v = pending.current;
      if (v !== null) updateDay(date, (x) => ({ ...x, journal: v }));
    },
    [date, updateDay],
  );

  return (
    <textarea
      value={text}
      onChange={(e) => {
        const v = e.target.value;
        setText(v);
        pending.current = v;
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(flush, 700);
      }}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        flush();
        setFocused(false);
      }}
      aria-label="Journal"
      spellCheck
      className="ruled mt-6 min-h-[160px] w-full flex-1 resize-none bg-transparent pb-2 text-[16.5px] text-[var(--paper-ink)] outline-none"
    />
  );
}

/* ---------- the right page: non-negotiables and to-dos ---------- */

/**
 * On a big screen (fit) the page never scrolls: the habits take the room they need, the to-do list the rest (it
 * scrolls inside if it's long, and the habits give way only on a very short window). On a phone it's a page of its
 * own and simply scrolls.
 */
function ListsPage({
  date,
  showDate,
  fit,
}: {
  date: string;
  showDate: boolean;
  fit: boolean;
}) {
  const { today, getDay, updateDay, data } = useStore();
  const hub = useHub();
  const soundsOn = data.settings.soundsOn;
  const day = getDay(date);
  const { done, total } = dayProgress(day);
  const future = date > today;
  const [text, setText] = useState("");
  const [editing, setEditing] = useState(false);
  const d = parseKey(date);

  const toggleHabit = (id: string) => {
    const target = day.habits.find((h) => h.id === id);
    if (!target || future) return;
    const on = !target.done;
    updateDay(date, (x) => ({
      ...x,
      habits: x.habits.map((h) => (h.id === id ? { ...h, done: !h.done } : h)),
    }));
    haptic(on ? 10 : 6);
    if (!soundsOn) return;
    if (!on) return playUntick();
    playSound(data.settings.habits.find((h) => h.id === id)?.sound);
    if (done + 1 === total) playAllDone();
  };

  // Today's page has everything due (left-overs included); other days, what was written for that day.
  const todos = (
    date === today
      ? todoLists(hub.data.todos, today).today
      : Object.entries(hub.data.todos)
          .filter(([, t]) => t.when !== "later" && t.date === date)
          .map(([id, t]) => ({ id, ...t }))
          .sort((a, b) => a.at - b.at)
  ).sort((a, b) => Number(Boolean(a.done)) - Number(Boolean(b.done)));
  const left = todos.filter((t) => !t.done).length;

  const toggleTodo = (id: string, isDone: boolean) => {
    hub.write(`todos/${id}/done`, isDone ? null : stamp());
    haptic(isDone ? 6 : 10);
    if (soundsOn) (isDone ? playUntick : playTodo)();
  };
  const add = () => {
    const t = text.trim();
    if (!t) return;
    hub.write(`todos/${uid()}`, { text: t, at: Date.now(), when: "day", date });
    setText("");
  };

  return (
    <div
      className={cn(
        "flex min-h-0 flex-1 flex-col px-6 pt-7 sm:px-8 sm:pt-8",
        fit ? "overflow-hidden" : "overflow-y-auto",
      )}
    >
      <header className="flex shrink-0 items-end justify-between gap-4">
        <div>
          {showDate && (
            <div className="mb-2 font-mono text-[12.5px] text-[var(--paper-muted)]">
              {SHORT_DAYS[d.getDay()]} {d.getDate()}{" "}
              {MONTHS[d.getMonth()].slice(0, 3)}
            </div>
          )}
          <h2 className="text-[22px] font-bold leading-none tracking-[-0.035em]">
            Non-negotiables
          </h2>
        </div>
        <span className="font-mono text-[12.5px] tabular-nums text-[var(--paper-muted)]">
          {done}/{total}
        </span>
      </header>

      <ul
        className={cn(
          "mt-4 border-t border-[var(--paper-line)]",
          fit ? "flex min-h-0 flex-col overflow-y-auto" : "shrink-0",
        )}
        style={fit ? { flex: "0 1 auto" } : undefined}
      >
        {day.habits.map((h) => (
          <li
            key={h.id}
            className={cn(
              "border-b border-[var(--paper-line)]",
              fit && "flex h-[28px] shrink-0",
            )}
          >
            <button
              type="button"
              onClick={() => toggleHabit(h.id)}
              disabled={future}
              aria-pressed={h.done}
              className={cn(
                "tap flex w-full items-center gap-3 text-left disabled:active:scale-100",
                fit ? "h-full" : "h-[34px]",
              )}
            >
              <span
                data-done={h.done || undefined}
                className={cn(
                  "tick flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border-[1.6px] transition-colors duration-200",
                  h.done
                    ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
                    : "border-[var(--paper-faint)]",
                )}
              >
                {h.done && <CheckIcon width={10} height={10} />}
              </span>
              <span
                className={cn(
                  "min-w-0 flex-1 truncate text-[15px] font-medium tracking-[-0.01em] transition-colors",
                  h.done
                    ? "text-[var(--paper-muted)] line-through decoration-[var(--paper-faint)]"
                    : "",
                )}
              >
                {h.name}
              </span>
            </button>
          </li>
        ))}
      </ul>

      <div
        className={cn("flex min-h-0 flex-col", !fit && "shrink-0")}
        style={fit ? { flex: "1 1 0", minHeight: 150 } : undefined}
      >
        <div className="mt-6 flex shrink-0 items-end justify-between gap-4">
          <h2 className="text-[22px] font-bold leading-none tracking-[-0.035em]">
            To do
          </h2>
          <div className="flex items-center gap-3">
            {left > 0 && (
              <span className="font-mono text-[12.5px] tabular-nums text-[var(--paper-muted)]">
                {left} left
              </span>
            )}
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="tap text-[12.5px] font-medium text-[var(--paper-muted)] underline decoration-[var(--paper-faint)] underline-offset-4"
            >
              Edit
            </button>
          </div>
        </div>

        <ul
          className={cn(
            "mt-4 border-t border-[var(--paper-line)]",
            fit && "min-h-0 overflow-y-auto",
          )}
        >
          {todos.map((t) => (
            <li key={t.id} className="border-b border-[var(--paper-line)]">
              <button
                type="button"
                onClick={() => toggleTodo(t.id, Boolean(t.done))}
                aria-pressed={Boolean(t.done)}
                className="tap flex min-h-[38px] w-full items-center gap-3 py-1.5 text-left"
              >
                <span
                  className={cn(
                    "flex h-[17px] w-[17px] shrink-0 items-center justify-center rounded-[4px] border-[1.6px] transition-colors",
                    t.done
                      ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
                      : "border-[var(--paper-faint)]",
                  )}
                >
                  {t.done && <CheckIcon width={10} height={10} />}
                </span>
                <span
                  className={cn(
                    "min-w-0 flex-1 text-[15px] leading-snug",
                    Boolean(t.done) &&
                      "text-[var(--paper-muted)] line-through decoration-[var(--paper-faint)]",
                  )}
                >
                  {t.text}
                </span>
                {date === today && t.date && t.date < today && !t.done && (
                  <span className="shrink-0 font-mono text-[11px] text-[var(--paper-muted)]">
                    {SHORT_DAYS[parseKey(t.date).getDay()]}
                  </span>
                )}
              </button>
            </li>
          ))}
          {date >= today && (
            <li className="sticky bottom-0 border-b border-[var(--paper-line)] bg-[var(--paper)]">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  add();
                }}
                className="flex h-[40px] items-center gap-3"
              >
                <PlusIcon
                  width={17}
                  height={17}
                  className="shrink-0 text-[var(--paper-faint)]"
                />
                <input
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Add"
                  enterKeyHint="done"
                  aria-label="Add a to-do"
                  className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-[var(--paper-faint)]"
                />
              </form>
            </li>
          )}
          {date < today && !todos.length && (
            <li className="py-3 text-[14px] text-[var(--paper-faint)]">–</li>
          )}
        </ul>
      </div>
      <div className="h-4 shrink-0" />

      {editing && (
        <Sheet label="To do" onClose={() => setEditing(false)}>
          <div className="mt-3">
            <TodoSettings />
          </div>
        </Sheet>
      )}
    </div>
  );
}
