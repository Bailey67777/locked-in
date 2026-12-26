import { type DayKey } from "./days.ts";
import type { Tree } from "./types.ts";

/**
 * Real past questions, ten at a time. The TARA grew out of the TSA and the first part of the BMAT, and the people who
 * make it link these papers and their answers: https://esat-tmua.ac.uk/tara-preparation-materials/
 * Only the official answers are kept here, read from their answer sheets on 26 December 2026. The questions stay on their site.
 */
const PAPERS: Record<string, [answers: string, at: string]> = {
  "TSA-2008": ["CCDBDDEACCDCEEDDAEBBDBCDDBCADBBECAABBCEABCCEAABCDD", "2026/06/01172310"],
  "TSA-2009": ["DCDBECEDECCBBEAECBDADDABCDEDBECCADBBDDACDEBCAAACBE", "2026/06/01172315"],
  "TSA-2010": ["EDCDADEBCBCDEABEBDBDCCDBBDCEABCCDDDBBEBECDACBDCBDA", "2026/06/01172318"],
  "TSA-2011": ["ACCEBEEDECCAACBACDBBABDCBDECCACBCCAEAAEDBECDDEABCC", "2026/06/01172322"],
  "TSA-2012": ["DAEDDBCCCEABABCBCADBACECDABDCBEAAADCCCCBCDDCECEDCE", "2026/06/01172326"],
  "TSA-2013": ["DDDCADDBDBABBCACCCEEEBCCBEDEABBBCBBBCEDDCCCEADCBAE", "2026/06/01172331"],
  "TSA-2014": ["CCCBEDCBCEABABCCCDDEBDCDCDBBBDBBACCECAACBCCACBDCBB", "2026/06/01172341"],
  "TSA-2015": ["EDBECDEDCBDBDEABACDECAABDBBCDDCDCABCDECCDCEDCCAACE", "2026/06/01154311"],
  "TSA-2016": ["DCCEBBCDACBCCBBBCCAEABEBDACACAADACDDAEDBACADCBBBEC", "2026/06/01154322"],
  "TSA-2017": ["EAEBBDAAACDCDAEACACDBCBBECADECDECBECDCAEABAACBBDDD", "2026/06/01154327"],
  "TSA-2018": ["BDEDBDCCEDEDDCCBBBDBABEDDEDAACEECCDBABAECECDDDADCC", "2026/06/01154334"],
  "TSA-2019": ["ECEBADEEBEDCCBBAEBEEAEBCCDBBAEBCAADBCECBEEACDEEDCD", "2026/06/01154343"],
  "TSA-2020": ["ABAEBDDCCCEDECDBBECCCABCDADDCCBBBADBDBBACBCCDCEBAD", "2026/06/01154218"],
  "TSA-2021": ["DBDBDDEDCEEDCDBADDBECBABCEBDCCDEAEBEACCDCDBDEDAECA", "2026/06/01154225"],
  "TSA-2022": ["ABEDEBCBCDAABCCDDDBBDDECDEBABCECCDDECDCDCDEDBCBCBD", "2026/06/01154234"],
  "TSA-2023": ["ADEEDDCCECDEEDCBEADBCCCEBEBCEBBABDDBAEECEDEAABEDBA", "2026/06/01154243"],
  "BMAT-2011": ["DECEFCADCCDDBCBDCBADFEDACCACDBCCDCC", "2025/08/06104349"],
  "BMAT-2012": ["DCFBEEACDBEBDDCCGABDBABECDCGCCCADCA", "2025/08/06104352"],
  "BMAT-2013": ["ACCCDCADADBBDBBCDBBCABDBBACDEDABABC", "2025/08/06104355"],
  "BMAT-2014": ["DCEBGBEBCDEDEFADDCFCCCDBBDEAEDCDCCB", "2025/08/06104358"],
  "BMAT-2015": ["DEAADCCBDAEDDBADAECCCAEBFCCAADBGBCB", "2025/08/06104400"],
  "BMAT-2016": ["DBBBADDCDDEDADBAADCCEHDCDBFDBDDAABD", "2025/08/06104405"],
  "BMAT-2017": ["CDDADCBCECGDBBADDBBBDCEEECBEECDCECB", "2025/08/06104407"],
  "BMAT-2018": ["BBDCDCDBBCCCDFAAAEACDCBCBDADCDADBAB", "2025/08/06104301"],
  "BMAT-2019": ["CCCBBCEEDHECBCCADDDCDBDBECDEACFCABC", "2025/08/06104306"],
  "BMAT-2020": ["DBDDBECEACBBDCACADDBDABBDABCCCCD", "2025/08/06104312"],
  "BMAT-2021": ["CCCADBDBABECCAEBBDDCAEDAAEEDCCCA", "2025/08/06104316"],
};
/** The two newest wait for the autumn, close to the real thing. */
const NEWEST = ["TSA-2022", "TSA-2023"], AUTUMN: DayKey = "2027-09-01";

/** `key` is the ten right answers, counted from 0 for A. */
export type Ten = { id: string; paper: string; from: number; key: number[]; link: string; letters: string };
const ten = (name: string, from: number): Ten => {
  const [test, year] = name.split("-"), [answers, at] = PAPERS[name];
  return { id: `${name}-${from}`, paper: `${test} ${year}`, from, key: [...answers.slice(from - 1, from + 9)].map((c) => c.charCodeAt(0) - 65), link: `https://uat-wp.s3.eu-west-2.amazonaws.com/wp-content/uploads/${at}/${name}-Section-1-Question-Paper.pdf`, letters: test === "TSA" ? "ABCDE" : "ABCDEFGH".slice(0, Math.max(5, [...answers].reduce((n, c) => Math.max(n, c.charCodeAt(0) - 64), 0))) };
};
/** Whole tens only: the last few questions of a BMAT paper are left out. */
export const TENS: Ten[] = [...Object.keys(PAPERS).filter((n) => !NEWEST.includes(n)), ...NEWEST].flatMap((n) => Array.from({ length: Math.floor(PAPERS[n][0].length / 10) }, (_, i) => ten(n, i * 10 + 1)));
export const tenOf = (id: string) => TENS.find((t) => t.id === id);

/** Today's real ten: what he has started, or the next he hasn't done. */
export function paperFor(tree: Tree, today: DayKey): Ten | undefined {
  const all = tree.oxford?.tara ?? {}, begun = all[today] && tenOf(all[today].set);
  if (begun) return begun;
  const used = new Set(Object.entries(all).filter(([d, r]) => d !== today && r.done).map(([, r]) => r.set));
  return TENS.find((t) => !used.has(t.id) && (today >= AUTUMN || !NEWEST.some((n) => t.id.startsWith(n))));
}
