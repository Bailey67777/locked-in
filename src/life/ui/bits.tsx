import { useRef } from "react";
import { CROWN, ICONS } from "../rules/icons.ts";

export const Icon = ({ id, size = 20 }: { id: string; size?: number }) => <svg className="ic" viewBox="0 0 24 24" width={size} height={size} aria-hidden dangerouslySetInnerHTML={{ __html: ICONS[id] ?? ICONS.star }} />;
/** With rays over it on a day he came back after a miss. */
export const Crown = ({ back = false }: { back?: boolean }) => <svg className={`crown${back ? " back" : ""}`} viewBox={back ? "0 -9 24 31" : "0 0 24 24"} aria-hidden dangerouslySetInnerHTML={{ __html: back ? `${CROWN}<path d="M12-1.500v-6M4.500 1L1.300-4.200M19.500 1l3.200-5.200" fill="none" stroke-width="2.800" stroke-linecap="round"/>` : CROWN }} />;
export const Tick = () => <svg className="tk" viewBox="0 0 24 24" aria-hidden><path d="M5 12.500l4.700 4.700L19 7.500" /></svg>;
export const Mic = () => <svg className="ic" viewBox="0 0 24 24" width={28} height={28} aria-hidden><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3" /></svg>;
export const Lock = () => <svg className="ic" viewBox="0 0 24 24" width={15} height={15} aria-hidden><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>;
export const Cross = () => <svg className="ic" viewBox="0 0 24 24" width={22} height={22} aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>;
export const minsSecs = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, "0")}`;
/** Three quick taps on a heading: how he opens the things that have no button. */
export function useTriple(then: () => void) {
  const taps = useRef<number[]>([]);
  return (e: { timeStamp: number }) => { const at = e.timeStamp; taps.current = [...taps.current.filter((x) => at - x < 900), at]; if (taps.current.length >= 3) { taps.current = []; then(); } };
}
