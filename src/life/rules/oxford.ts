import type { DayKey } from "./days.ts";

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

export const PROOF = ["Essay", "Competition", "Leadership", "Volunteering", "Work", "Other"] as const;

/** To answer out loud. They have no right answer: the point is to think where someone can hear it. */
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
];
/** One a week, by the Monday it starts on. */
export const questionFor = (monday: DayKey) => QUESTIONS[(((Math.round(Date.parse(monday) / 604_800_000) % QUESTIONS.length) + QUESTIONS.length) % QUESTIONS.length)];
export const TALK_SECS = 120;
