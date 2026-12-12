import { cn } from "@/lib/cn";

/** A tick box drawn by hand: inked in green, and coloured in with a pen tick when it's done. */
export default function InkBox({
  done,
  size = 19,
}: {
  done: boolean;
  size?: number;
}) {
  return (
    <svg
      aria-hidden
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={cn(
        "ink-box shrink-0 overflow-visible",
        done && "ink-box-done",
      )}
    >
      <path
        className="ink-box-fill"
        d="M4.2 4.6 C9 3.7 15.4 4.3 20 3.9 C20.5 8.9 19.9 15.1 20.4 19.9 C15.2 20.6 9.1 19.8 4 20.4 C3.6 15.3 4.3 9.6 4.2 4.6 Z"
      />
      <path
        className="ink-box-line"
        d="M3.6 4.4 C9.5 3.2 15 4.4 20.6 3.6 M20.1 3.2 C20.9 9 19.8 15 20.6 20.3 M20.9 20 C15 20.9 9 19.6 3.4 20.6 M3.9 21 C3.3 15 4.4 9 3.8 3.8"
      />
      {done && (
        <path
          className="ink-box-tick"
          pathLength={1}
          d="M6.6 12.6 C8.4 13.8 9.6 15.6 10.6 17 C13 11.6 17 6.4 22.4 2.2"
        />
      )}
    </svg>
  );
}
