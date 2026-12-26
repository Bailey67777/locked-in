import { useRef } from "react";
import { CROWN, ICONS } from "../rules/icons.ts";

export const Icon = ({ id, size = 20 }: { id: string; size?: number }) => <svg className="ic" viewBox="0 0 24 24" width={size} height={size} aria-hidden dangerouslySetInnerHTML={{ __html: ICONS[id] ?? ICONS.star }} />;
export const Crown = () => <svg className="crown" viewBox="0 0 24 24" aria-hidden dangerouslySetInnerHTML={{ __html: CROWN }} />;
export const Tick = () => <svg className="tk" viewBox="0 0 24 24" aria-hidden><path d="M5 12.500l4.700 4.700L19 7.500" /></svg>;
export const Mic = () => <svg className="ic" viewBox="0 0 24 24" width={28} height={28} aria-hidden><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.500 11.500a6.500 6.500 0 0 0 13 0M12 18v3" /></svg>;
export const Cross = () => <svg className="ic" viewBox="0 0 24 24" width={22} height={22} aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>;
/** Three quick taps on a heading: how he opens the things that have no button. */
export function useTriple(then: () => void) {
  const taps = useRef<number[]>([]);
  return (e: { timeStamp: number }) => { const at = e.timeStamp; taps.current = [...taps.current.filter((x) => at - x < 900), at]; if (taps.current.length >= 3) { taps.current = []; then(); } };
}
