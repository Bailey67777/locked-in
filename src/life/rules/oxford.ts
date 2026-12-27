import { addDays, dateName, dayAt, type DayKey } from "./days.ts";
import { PUZZLES } from "./puzzles.ts";
import type { Tree } from "./types.ts";

/**
 * Applying for Economics and Management in autumn 2027, to start in 2028. Every date is from the page it links to,
 * read on the day in CHECKED. A date that isn't out has no `date`: it says what last year's was, and is never counted down to.
 */
export const CHECKED: DayKey = "2026-12-26";
export type OxDate = { title: string; date?: DayKey; when?: string; last?: string; note?: string; big?: boolean; link: string };
export const DATES: OxDate[] = [
  { title: "Balliol talk: setting taxes", date: "2027-01-19", when: "4pm, online, free", link: "https://www.balliol.ox.ac.uk/admissions/schools-and-outreach/outreach-talks-and-events" },
  { title: "Balliol talk: behavioural economics", date: "2027-02-08", when: "4pm, online, free", link: "https://www.balliol.ox.ac.uk/admissions/schools-and-outreach/outreach-talks-and-events" },
  { title: "Balliol talk: econometrics", date: "2027-02-22", when: "4pm, online, free", link: "https://www.balliol.ox.ac.uk/admissions/schools-and-outreach/outreach-talks-and-events" },
  { title: "Balliol talk: calculus in economics", date: "2027-03-02", when: "4pm, online, free", link: "https://www.balliol.ox.ac.uk/admissions/schools-and-outreach/outreach-talks-and-events" },
  { title: "UCAS opens", last: "12 May 2026", link: "https://www.ucas.com/applying/applying-to-university/dates-and-deadlines-for-uni-applications" },
  { title: "Oxford open day", date: "2027-06-30", link: "https://www.ox.ac.uk/admissions/undergraduate/supercurricular-hub" },
  { title: "Oxford open day", date: "2027-07-01", link: "https://www.ox.ac.uk/admissions/undergraduate/supercurricular-hub" },
  { title: "Oxford open day", date: "2027-09-17", link: "https://www.ox.ac.uk/admissions/undergraduate/supercurricular-hub" },
  { title: "Book the TARA test", last: "20 July to 28 September 2026", note: "Miss this and you can't apply that year.", big: true, link: "https://esat-tmua.ac.uk/deadlines/" },
  { title: "TARA test", last: "12 to 16 October 2026", note: "It replaced the TSA.", big: true, link: "https://esat-tmua.ac.uk/deadlines/" },
  { title: "Application deadline", date: "2027-10-15", when: "6pm", big: true, link: "https://www.ox.ac.uk/admissions/undergraduate/applying/guide-for-applicants/results" },
  { title: "Interviews", last: "9 to 16 December 2026", link: "https://www.ox.ac.uk/admissions/undergraduate/applying/guide-for-applicants/interviews/interview-timetables" },
  { title: "Decision day", last: "12 January 2027", link: "https://www.st-hildas.ox.ac.uk/current-applicant-information-2026-7" },
];

/** To answer out loud, one after another. They have no right answer: the point is to think where someone can hear it. */
const QUESTIONS = [
  "Should a football club charge as much as fans will pay?",
  "Why do supermarkets sell milk so cheaply?",
  "If everyone saved more this year, would the country be richer?",
  "Is it ever right to ban something people want to buy?",
  "Why might a company pay its workers more than it has to?",
  "Would you rather run a monopoly or a firm with one strong rival?",
  "How would you work out what a tree in a city is worth?",
  "Why do queues exist when prices could go up instead?",
  "Is a country in debt like a family in debt?",
  "Should universities charge more for courses that lead to better pay?",
  "What would happen if all ticket resale was made legal?",
  "Why do some shops close when they are still making money?",
  "How would you tell whether a boss is any good?",
  "If robots did half the jobs, who should get the money?",
  "Is it rational to vote?",
  "Why do people tip in some countries and not in others?",
  "How many petrol stations does a town need, and who should decide?",
  "Can a price be unfair if both sides agreed to it?",
  "Why don't firms cut wages in a recession as often as they cut jobs?",
  "Would a four-day week make a country poorer?",
  "What could make a good business idea fail?",
  "Does advertising make anything better for the buyer?",
  "Should the government ever save a failing company?",
  "Why is water cheap and a diamond expensive?",
  "How would you stop overfishing without a police force?",
  "Is it better to give poor people money or things?",
  "Why is it hard to get a taxi when it rains?",
  "Should a business ever lie to the people it is negotiating with?",
  "What is a brand worth if the product is the same?",
  "Would you pay more tax to live in a more equal country?",
  "Why do most new restaurants close?",
  "Is a fall in prices good news?",
  "How would you get people to eat less sugar?",
  "Why do big companies buy small ones instead of copying them?",
  "Should you be allowed to sell one of your kidneys?",
  "If a shop doubled its prices, how would you guess what happens next?",
  "Is it fair that a footballer earns more than a nurse?",
  "What does a manager do that the team could not do alone?",
  "Why do some countries stay poor for a very long time?",
  "Would you hire the cleverest person or the hardest worker?",
  "Should a country buy its food from abroad if that is cheaper?",
  "Why do people buy lottery tickets?",
  "How could you tell whether an advert worked?",
  "Is it better to be first with an idea, or second?",
  "Who gains and who loses when the minimum wage goes up?",
  "Why do airlines charge two people in the same row different prices?",
  "Does it matter who owns a company?",
  "How would you decide what a new hospital is worth?",
  "What would happen if nobody had to work?",
  "When is it a good idea to give something away for free?",
];
type Said = NonNullable<NonNullable<Tree["oxford"]>["answers"]>[DayKey] & { day: DayKey };
/** Talking points and puzzles take turns. A puzzle's number starts at a hundred, so neither list can shift the other. */
const PUZZLE = 100;
const ORDER = QUESTIONS.flatMap((_, i) => (PUZZLES[i] ? [i, PUZZLE + i] : [i]));
/** The first answers went by the week, so theirs is worked out from the date. */
const which = (a: Said) => a.q ?? Math.round(Date.parse(a.day) / 604_800_000) % 26;
export const questionOf = (q: number) => (q >= PUZZLE ? PUZZLES[(q - PUZZLE) % PUZZLES.length] : QUESTIONS[q % QUESTIONS.length]);
const said = (tree: Tree): Said[] => Object.entries(tree.oxford?.answers ?? {}).map(([day, a]) => ({ day, ...a })).sort((a, b) => a.at - b.at);
export const lastAnswer = (tree: Tree): Said | undefined => said(tree).at(-1);
/** Under this it was a slip of the thumb, not an answer. */
export const SHORT = 15;
export type Ask = { q: number; text: string; follow?: string };
/**
 * One a day. The same question all day, so he can have another go at it. The day after, Claude's follow-up to what he
 * said if there is one, the way a tutor would press him, and then the next on the list.
 */
export function questionNow(tree: Tree, today: DayKey): Ask {
  const a = lastAnswer(tree), ask = (q: number, follow?: string): Ask => ({ q, text: follow ?? questionOf(q), ...(follow ? { follow } : {}) });
  if (!a) return ask(ORDER[0]);
  if (a.day >= today || a.secs < SHORT) return ask(which(a), a.follow);
  if (a.review?.next && !a.follow) return ask(which(a), a.review.next);
  return ask(ORDER[(ORDER.indexOf(which(a)) + 1) % ORDER.length]);
}
/** The question an answer was to. */
export const asked = (a: Said) => a.follow ?? questionOf(which(a));
/** The oldest answer from the last three days that Claude hasn't marked, so a night that went wrong is made up. */
export const toMark = (tree: Tree, today: DayKey) => said(tree).find((a) => !a.review && a.secs >= SHORT && a.day >= addDays(today, -3));

/** What the TARA needs from him next, once the dates are out: when booking opens, then when it shuts, then the test. */
export function taraNext(tree: Tree, today: DayKey): { what: string; date: DayKey } | null {
  const d = tree.oxford?.dates;
  if (!d) return null;
  if (!tree.oxford?.booked) {
    if (d.opens && today < d.opens) return { what: "TARA booking opens", date: d.opens };
    if (d.closes && today <= d.closes) return { what: "Book the TARA by", date: d.closes };
  }
  return d.from && today <= d.from ? { what: "TARA", date: d.from } : null;
}
/** Every date, with this year's TARA ones filled in once Claude has read them. */
export const datesNow = (tree: Tree): OxDate[] => DATES.map((d) => { const t = tree.oxford?.dates, date = d.title === "Book the TARA test" ? t?.closes : d.title === "TARA test" ? t?.from : undefined; return date ? { ...d, date, last: undefined, ...(d.title === "Book the TARA test" && t?.opens ? { when: `opens ${dateName(t.opens)}` } : {}) } : d; }).sort((a, b) => (a.date && b.date ? a.date.localeCompare(b.date) : 0));

/** Today's answer, once there is a real one. */
export const spokeOn = (tree: Tree, day: DayKey) => (tree.oxford?.answers?.[day]?.secs ?? 0) >= SHORT;

/** How much he has done for Oxford, adding up day by day: one for each answer, each ten questions and each whole test. */
export function growth(tree: Tree, today: DayKey): { day: DayKey; n: number }[] {
  const by = new Map<DayKey, number>(), add = (d: DayKey) => by.set(d, (by.get(d) ?? 0) + 1);
  for (const d of Object.keys(tree.oxford?.answers ?? {})) if (d <= today && spokeOn(tree, d)) add(d);
  for (const [d, r] of Object.entries(tree.oxford?.tara ?? {})) if (d <= today && r.done) add(d);
  for (const t of Object.values(tree.oxford?.tests ?? {})) if (t.done && dayAt(t.done) <= today) add(dayAt(t.done));
  const days = [...by.keys()].sort();
  if (!days.length) return [];
  let n = 0;
  const out = [{ day: addDays(days[0], -1), n: 0 }];
  for (let d = days[0]; d <= today; d = addDays(d, 1)) out.push({ day: d, n: (n += by.get(d) ?? 0) });
  return out;
}
export const TALK_SECS = 120;
