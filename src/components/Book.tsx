"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { useHub } from "@/lib/hub/store";
import { todoLists, uid, MAX_TODOS, type TodoWithId } from "@/lib/hub/model";
import { addDays, parseKey } from "@/lib/dates";
import { dayHasEntry, dayProgress } from "@/lib/model";
import { haptic, playAllDone, SOUND_IDS } from "@/lib/sounds";
import { loadSfx, setSfxOn, sfx } from "@/lib/sfx";
import { cn } from "@/lib/cn";
import { ChevronIcon, CloseIcon } from "./Icons";
import InkBox, { InkRing } from "./InkBox";
import MonthInk from "./MonthInk";
import Tome from "./Tome";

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
type Side = 0 | 1 | 2;
const anyOf = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];

/** A name typed all in capitals is unreadable in a joined hand: write it as words. */
const inHand = (s: string) =>
  s === s.toUpperCase() && /[A-Z]{3}/.test(s)
    ? s.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase())
    : s;

/** A computer screen (or an iPad sideways) shows both pages at once; a phone shows one page at a time. */
export function useWide(): boolean {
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
  const [closing, setClosing] = useState(false);
  const [justOpened, setJustOpened] = useState(false);
  const [date, setDate] = useState(today);
  const [side, setSide] = useState<Side>(0); // a phone shows one page: the day, the non-negotiables or the to-dos
  const [turn, setTurn] = useState<"fwd" | "back" | null>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);

  // The book starts on the first day anything was written and ends tomorrow (for writing tomorrow's to-dos).
  const first = [today, ...Object.keys(data.days)].sort()[0];
  const last = addDays(today, 1);

  useEffect(() => {
    if (!closed) onOpened();
  }, [closed, onOpened]);

  const soundsOn = data.settings.soundsOn;
  useEffect(() => {
    setSfxOn(soundsOn);
  }, [soundsOn]);
  useEffect(() => loadSfx(), []);

  // The pictures are fetched straight away, so the cover never opens onto a blank.
  useEffect(() => {
    for (const name of ["grass", "open", "closed", "cover", "endpaper", "card"])
      new Image().src = `/book/${name}.webp`;
  }, []);

  const open = () => {
    if (opening) return;
    setOpening(true);
    haptic(12);
    sfx.open();
    window.setTimeout(
      () => {
        setClosed(false);
        setOpening(false);
        setJustOpened(true);
        try {
          sessionStorage.setItem(OPEN_KEY, "1");
        } catch {
          /* ignore */
        }
      },
      wide ? 1250 : 760,
    );
  };

  const shut = () => {
    if (closing) return;
    setClosing(true);
    setJustOpened(false);
    setTurn(null);
    sfx.shut();
    window.setTimeout(() => {
      setClosed(true);
      setClosing(false);
      try {
        sessionStorage.removeItem(OPEN_KEY);
      } catch {
        /* ignore */
      }
    }, wide ? 1150 : 420);
  };

  const go = (d: string, s: Side, dir: "fwd" | "back") => {
    sfx.flip();
    setDate(d);
    setSide(s);
    setTurn(dir);
    setJustOpened(false);
  };
  const canNext = wide ? date < last : side < 2 || date < last;
  const canPrev = wide ? date > first : side > 0 || date > first;
  const next = () => {
    if (!canNext) return;
    if (!wide && side < 2) go(date, (side + 1) as Side, "fwd");
    else go(addDays(date, 1), 0, "fwd");
  };
  const prev = () => {
    if (!canPrev) return;
    if (!wide && side > 0) go(date, (side - 1) as Side, "back");
    else go(addDays(date, -1), wide ? 0 : 2, "back");
  };
  const jump = (d: string) => {
    if (!d || d === date) return;
    const clamped = d < first ? first : d > last ? last : d;
    go(clamped, 0, clamped > date ? "fwd" : "back");
  };

  // Open the book anywhere: some other day that has something written in it.
  const random = () => {
    const written = Object.keys(data.days).filter(
      (k) => k !== date && k <= today && dayHasEntry(data.days[k]),
    );
    if (written.length) jump(anyOf(written));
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
      onRandom={wide ? undefined : random}
    />
  );
  const right = (
    <ListsPage
      key={date}
      date={date}
      part={wide ? "both" : side === 2 ? "todos" : "habits"}
    />
  );
  const turnClass =
    turn === "fwd" ? "turn-fwd" : turn === "back" ? "turn-back" : undefined;

  if (wide)
    return (
      <Tome
        date={date}
        left={left}
        right={right}
        closed={closed}
        opening={opening}
        justOpened={justOpened}
        turn={turn}
        onOpen={open}
        canPrev={canPrev}
        canNext={canNext}
        onPrev={prev}
        onNext={next}
        onShut={shut}
        closing={closing}
        onRandom={random}
        onToday={
          isToday
            ? undefined
            : () => go(today, 0, date < today ? "fwd" : "back")
        }
      />
    );

  return (
    <div
      className="lawn fixed inset-0 flex items-center justify-center overflow-hidden"
      style={{
        paddingTop: "calc(env(safe-area-inset-top, 0px) + 10px)",
        paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 26px)",
        paddingLeft: 8,
        paddingRight: 8,
      }}
    >
      <div className="relative h-full w-full">
        {/* The ribbon hangs out of the bottom of the book on today's page. */}
        {isToday && (
          <div
            aria-hidden
            className="ribbon absolute z-0"
            style={{ right: "14%", bottom: -22, width: 13, height: 80 }}
          />
        )}

        <div
          className="book-case relative z-10 flex h-full w-full rounded-[9px] p-[5px]"
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
        >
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
                    {[0, 1, 2].map((i) => (
                      <span
                        key={i}
                        className={cn(
                          "h-1.5 w-1.5 rounded-full",
                          side === i
                            ? "bg-[var(--paper-ink)]"
                            : "bg-[var(--paper-faint)]",
                        )}
                      />
                    ))}
                  </>
                )}
              </div>
              {arrow("right")}
            </footer>
          </section>
        </div>
      </div>

      {/* shut: the same blue book, on the same lawn */}
      {(closed || closing) && (
        <div
          className={cn(
            "lawn fixed inset-0 z-20 flex items-center justify-center",
            opening && "bk-lawn-away",
            closing && "bk-lawn-back",
          )}
        >
          <button
            type="button"
            onClick={open}
            aria-label="Open the book"
            className={cn("w-[min(100%,520px)]", opening && "cover-opening")}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/book/closed.webp" alt="" className="w-full" />
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------- the left page: the day ---------- */

function DayPage({
  date,
  first,
  last,
  onPick,
  onMore,
  onRandom,
}: {
  date: string;
  first: string;
  last: string;
  onPick: (d: string) => void;
  onMore: () => void;
  onRandom?: () => void;
}) {
  const { getDay, updateDay } = useStore();
  const claude = useHub().data.ratings[date]?.score;
  const day = getDay(date);
  const d = parseKey(date);
  const picker = useRef<HTMLInputElement>(null);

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
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-6 pt-6 sm:px-8 sm:pt-3">
      <header className="flex shrink-0 items-start justify-between gap-2">
        <div className="min-w-0 pt-1">
          <button
            type="button"
            onClick={pick}
            className="relative block text-left"
            aria-label="Go to a day"
          >
            <div className="day-name fancy">{WEEKDAYS[d.getDay()]}</div>
            <div className="day-date">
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
            onClick={() => {
              sfx.tap();
              onMore();
            }}
            className="ink-link tap mt-3"
          >
            more
          </button>
          {onRandom && (
            <button
              type="button"
              onClick={onRandom}
              className="ink-link tap mt-2 block"
            >
              random entry
            </button>
          )}
        </div>
        <MonthInk
          key={date.slice(0, 7)}
          date={date}
          first={first}
          last={last}
          onPick={onPick}
        />
      </header>

      <div className="page-rule" />

      {/* printed scales, with the day's marks ringed in pen */}
      <Scale
        label="Day"
        name="Rate the day"
        value={day.ratings.day}
        onPick={(n) =>
          updateDay(date, (x) => ({ ...x, ratings: { ...x.ratings, day: n } }))
        }
      />
      <Scale
        label="Happiness"
        name="Happiness"
        value={day.ratings.happy}
        onPick={(n) =>
          updateDay(date, (x) => ({ ...x, ratings: { ...x.ratings, happy: n } }))
        }
      />
      <div className="entry entry-pair">
        <NumberEntry
          key={`steps-${date}`}
          label="Steps"
          note="of 10,000"
          aria="Steps, out of 10,000"
          max={100000}
          value={day.steps}
          onSave={(n) => updateDay(date, (x) => ({ ...x, steps: n }))}
        />
        <NumberEntry
          key={`sleep-${date}`}
          label="Sleep"
          aria="Sleep score last night"
          max={100}
          value={day.sleep}
          onSave={(n) => updateDay(date, (x) => ({ ...x, sleep: n }))}
        />
      </div>
      {typeof claude === "number" && (
        <div className="shrink-0 text-right text-[14px] text-[var(--paper-muted)]">
          Claude gave it {claude.toFixed(2)}
        </div>
      )}

      <Journal key={`journal-${date}`} date={date} />
    </div>
  );
}

/** One to ten, printed, with the chosen number ringed. Tap it again to rub the ring out. */
function Scale({
  label,
  name,
  value,
  onPick,
}: {
  label: string;
  name: string;
  value: number;
  onPick: (n: number) => void;
}) {
  return (
    <div className="entry">
      <span className="entry-label fancy">{label}</span>
      <div
        className="flex flex-1 justify-between"
        role="radiogroup"
        aria-label={name}
      >
        {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            onClick={() => {
              onPick(value === n ? 0 : n);
              haptic(8);
              sfx.tick();
            }}
            className="rate tap"
          >
            {n}
            {value === n && <InkRing />}
          </button>
        ))}
      </div>
    </div>
  );
}

/** A number written on a dotted line. Saved when you leave it. */
function NumberEntry({
  label,
  note,
  aria,
  max,
  value,
  onSave,
}: {
  label: string;
  note?: string;
  aria: string;
  max: number;
  value?: number;
  onSave: (n: number | undefined) => void;
}) {
  const [text, setText] = useState(value === undefined ? "" : String(value));
  const [focused, setFocused] = useState(false);
  const [seen, setSeen] = useState(value);
  if (value !== seen && !focused) {
    setSeen(value);
    setText(value === undefined ? "" : String(value));
  }
  const save = () => {
    const next =
      text === "" ? undefined : Math.min(max, Math.round(Number(text)));
    if (next !== value) onSave(next);
    setText(next === undefined ? "" : String(next));
  };
  return (
    <label className="flex cursor-text items-center gap-2.5">
      <span className="entry-label fancy">{label}</span>
      <input
        value={text}
        onChange={(e) => {
          const v = e.target.value
            .replace(/\D/g, "")
            .slice(0, String(max).length);
          if (v.length >= text.length) sfx.write();
          else sfx.rub();
          setText(v);
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          save();
        }}
        onKeyDown={(e) =>
          e.key === "Enter" && (e.target as HTMLInputElement).blur()
        }
        inputMode="numeric"
        aria-label={aria}
        className="number-line"
      />
      {note && <span className="entry-note">{note}</span>}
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

  const box = useFit<HTMLTextAreaElement>();
  return (
    <textarea
      ref={box}
      value={text}
      onChange={(e) => {
        const v = e.target.value;
        if (v.length >= text.length) sfx.write();
        else sfx.rub();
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
      className="ruled mt-3 min-h-[160px] w-full flex-1 resize-none bg-transparent pb-2 text-[16.5px] text-[var(--paper-ink)] outline-none"
    />
  );
}

/* ---------- the right page: non-negotiables and to-dos ---------- */

/**
 * Nothing in the book scrolls: whatever is in the box is written smaller until it fits. Sizes inside are
 * multiplied by --fit.
 */
function useFit<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const fit = () => {
    const el = ref.current;
    if (!el) return;
    let k = 1;
    el.style.setProperty("--fit", "1");
    while (el.scrollHeight > el.clientHeight + 1 && k > 0.55) {
      k -= 0.03;
      el.style.setProperty("--fit", k.toFixed(2));
    }
  };
  useLayoutEffect(fit);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const later = () => requestAnimationFrame(fit);
    el.addEventListener("input", later);
    window.addEventListener("resize", later);
    void document.fonts?.ready.then(later);
    return () => {
      el.removeEventListener("input", later);
      window.removeEventListener("resize", later);
    };
  }, []);
  return ref;
}

/**
 * On a computer the page is split down the middle: the non-negotiables on the left of the line, the to-dos on the
 * right. A phone gives each its own page.
 */
function ListsPage({
  date,
  part,
}: {
  date: string;
  part: "both" | "habits" | "todos";
}) {
  const phoneDay = part === "both" ? null : WEEKDAYS[parseKey(date).getDay()];
  return (
    <div
      className={cn(
        "flex min-h-0 flex-1 overflow-hidden",
        part === "both" ? "px-1 pt-1" : "px-6 pt-6",
      )}
    >
      {part !== "todos" && <Habits date={date} day={phoneDay} />}
      {part === "both" && <div aria-hidden className="col-line" />}
      {part !== "habits" && (
        <Todos date={date} day={phoneDay} narrow={part === "both"} />
      )}
    </div>
  );
}

function ColumnHead({
  title,
  aside,
  day,
}: {
  title: string;
  aside?: string;
  day: string | null;
}) {
  return (
    <header className="column-head">
      {day && (
        <div className="text-[15px] text-[var(--paper-muted)]">{day}</div>
      )}
      <div className="flex items-end justify-between gap-2">
        <h2 className="section-title fancy">{title}</h2>
        {aside && (
          <span className="shrink-0 text-[14px] text-[var(--paper-muted)]">
            {aside}
          </span>
        )}
      </div>
    </header>
  );
}

function Habits({ date, day }: { date: string; day: string | null }) {
  const { today, getDay, updateDay, updateSettings, data } = useStore();
  const soundsOn = data.settings.soundsOn;
  const record = getDay(date);
  const { done, total } = dayProgress(record);
  const future = date > today;
  // The list itself is changed from today's page (or tomorrow's): days gone by keep what they had.
  const editable = date >= today;
  const [sure, setSure] = useState<string | null>(null);
  const box = useFit<HTMLUListElement>();

  const toggle = (id: string) => {
    const target = record.habits.find((h) => h.id === id);
    if (!target || future) return;
    const on = !target.done;
    updateDay(date, (x) => ({
      ...x,
      habits: x.habits.map((h) => (h.id === id ? { ...h, done: !h.done } : h)),
    }));
    haptic(on ? 10 : 6);
    if (!on) return sfx.untick();
    sfx.tick();
    if (done + 1 === total && soundsOn) playAllDone();
  };
  const add = (name: string) => {
    updateSettings((s) => {
      const used = new Set(s.habits.map((h) => h.sound));
      const sound = SOUND_IDS.find((id) => !used.has(id)) ?? SOUND_IDS[0];
      return { ...s, habits: [...s.habits, { id: uid(), name, sound }] };
    });
    sfx.strike();
  };
  const remove = (id: string) => {
    updateSettings((s) => ({
      ...s,
      habits: s.habits.filter((h) => h.id !== id),
      habitsArchive: [
        ...(s.habitsArchive ?? []),
        ...s.habits.filter((h) => h.id === id),
      ],
    }));
    setSure(null);
    sfx.untick();
  };

  return (
    <section className="habit-column flex min-h-0 min-w-0 flex-col">
      <ColumnHead title="Non-negotiables" day={day} aside={`${done}/${total}`} />
      <ul ref={box} className="fit-list">
        {record.habits.map((h) => (
          <li key={h.id} className="habit-row" onMouseLeave={() => setSure(null)}>
            <button
              type="button"
              onClick={() => toggle(h.id)}
              disabled={future}
              aria-pressed={h.done}
              className="tap flex min-w-0 flex-1 items-center gap-2.5 self-stretch text-left disabled:active:scale-100"
            >
              <InkBox done={h.done} size={19} />
              <span className="habit-name min-w-0 flex-1">{inHand(h.name)}</span>
            </button>
            {editable && total > 1 && (
              <button
                type="button"
                onClick={() => (sure === h.id ? remove(h.id) : setSure(h.id))}
                onBlur={() => setSure(null)}
                aria-label={
                  sure === h.id
                    ? `Yes, remove ${h.name} for good`
                    : `Remove ${h.name}`
                }
                className={cn("row-cross tap", sure === h.id && "row-sure")}
              >
                {sure === h.id ? "remove?" : <CloseIcon width={12} height={12} />}
              </button>
            )}
          </li>
        ))}
        {editable && (
          <NewLine label="Add a non-negotiable" className="add-habit" onAdd={add} />
        )}
      </ul>
    </section>
  );
}

function Todos({
  date,
  day,
  narrow,
}: {
  date: string;
  day: string | null;
  narrow: boolean;
}) {
  const { today } = useStore();
  const hub = useHub();
  const box = useFit<HTMLDivElement>();

  // Today's page has everything due (left-overs included); other days, what was written for that day.
  const lists = todoLists(hub.data.todos, today);
  const forDay =
    date === today
      ? lists.today
      : Object.entries(hub.data.todos)
          .filter(([, t]) => t.when !== "later" && t.date === date)
          .map(([id, t]) => ({ id, ...t }))
          .sort((a, b) => a.at - b.at);
  // The undated list is a standing one: it isn't part of a day that has gone.
  const misc = date >= today ? lists.later : null;
  const left = [...forDay, ...(misc ?? [])].filter((t) => !t.done).length;

  const toggle = (t: TodoWithId) => {
    hub.write(`todos/${t.id}/done`, t.done ? null : stamp());
    haptic(t.done ? 6 : 10);
    if (t.done) sfx.untick();
    else sfx.strike();
  };
  const add = (text: string, when: "day" | "later") => {
    hub.write(`todos/${uid()}`, {
      text,
      at: stamp(),
      when,
      ...(when === "day" ? { date } : {}),
    });
    sfx.strike();
  };
  const lines = (list: TodoWithId[]) =>
    list.map((t) => (
      <TodoLine
        key={t.id}
        todo={t}
        since={
          date === today && t.when !== "later" && t.date && t.date < today
            ? SHORT_DAYS[parseKey(t.date).getDay()]
            : undefined
        }
        onToggle={() => toggle(t)}
        onRename={(text) => hub.write(`todos/${t.id}/text`, text)}
        onRemove={() => {
          sfx.untick();
          hub.write(`todos/${t.id}`, null);
        }}
      />
    ));

  return (
    <section
      className={cn(
        "flex min-h-0 min-w-0 flex-1 flex-col",
        narrow && "todo-column",
      )}
    >
      <ColumnHead
        title="To do"
        day={day}
        aside={left > 0 ? `${left} left` : undefined}
      />
      <div ref={box} className="fit-list">
        <h3 className="list-title">
          {date === today
            ? "Today"
            : date === addDays(today, 1)
              ? "Tomorrow"
              : "That day"}
        </h3>
        <ul>
          {lines(forDay)}
          {date >= today && forDay.length < MAX_TODOS && (
            <NewLine
              label="Add a to-do"
              hint="write one…"
              onAdd={(text) => add(text, "day")}
            />
          )}
          {date < today && !forDay.length && (
            <li className="todo-line text-[var(--paper-muted)]">nothing</li>
          )}
        </ul>
        {misc && (
          <>
            <h3 className="list-title">Miscellaneous</h3>
            <ul>
              {lines(misc)}
              <NewLine
                label="Add a miscellaneous to-do"
                hint="write one…"
                onAdd={(text) => add(text, "later")}
              />
            </ul>
          </>
        )}
      </div>
    </section>
  );
}

/** A to-do on its line: tick the box, or write over the words. Rub them all out, or cross the line, to remove it. */
function TodoLine({
  todo,
  since,
  onToggle,
  onRename,
  onRemove,
}: {
  todo: TodoWithId;
  since?: string;
  onToggle: () => void;
  onRename: (text: string) => void;
  onRemove: () => void;
}) {
  const [text, setText] = useState(todo.text);
  const [focused, setFocused] = useState(false);
  const [seen, setSeen] = useState(todo.text);
  if (todo.text !== seen && !focused) {
    setSeen(todo.text);
    setText(todo.text);
  }
  const save = () => {
    const t = text.trim();
    if (!t) onRemove();
    else if (t !== todo.text) onRename(t);
  };
  return (
    <li className="todo-line">
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={Boolean(todo.done)}
        aria-label={`Done: ${todo.text}`}
        className="tap flex shrink-0 items-center self-stretch"
      >
        <InkBox done={Boolean(todo.done)} size={19} />
      </button>
      <WrapField
        value={text}
        onChange={setText}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          save();
        }}
        label="To-do"
        className={cn("todo-text", Boolean(todo.done) && "todo-done")}
      />
      {since && (
        <span className="shrink-0 text-[13px] text-[var(--paper-muted)]">
          {since}
        </span>
      )}
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${todo.text}`}
        className="row-cross tap"
      >
        <CloseIcon width={12} height={12} />
      </button>
    </li>
  );
}

/** The empty line at the foot of a list. */
function NewLine({
  label,
  hint,
  className,
  onAdd,
}: {
  label: string;
  hint?: string;
  className?: string;
  onAdd: (text: string) => void;
}) {
  const [text, setText] = useState("");
  const add = () => {
    const t = text.trim();
    if (!t) return;
    setText("");
    onAdd(t);
  };
  return (
    <li className={cn("todo-line new-line", className)}>
      <span aria-hidden className="new-mark">
        +
      </span>
      <WrapField
        value={text}
        onChange={setText}
        onBlur={add}
        onEnter={add}
        label={label}
        placeholder={hint}
        className="todo-text"
      />
    </li>
  );
}

/** Words on a line that run on to the next one when they're long. Enter finishes. */
function WrapField({
  value,
  onChange,
  onFocus,
  onBlur,
  onEnter,
  label,
  placeholder,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  onFocus?: () => void;
  onBlur: () => void;
  onEnter?: () => void;
  label: string;
  placeholder?: string;
  className: string;
}) {
  return (
    <span className={cn("wrap-field", className)} data-value={value || " "}>
      <textarea
        rows={1}
        value={value}
        onChange={(e) => {
          const v = e.target.value.replace(/\n/g, " ");
          if (v.length >= value.length) sfx.write();
          else sfx.rub();
          onChange(v);
        }}
        onFocus={onFocus}
        onBlur={onBlur}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          if (onEnter) onEnter();
          else e.currentTarget.blur();
        }}
        aria-label={label}
        placeholder={placeholder}
        enterKeyHint="done"
      />
    </span>
  );
}
