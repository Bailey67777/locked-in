"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import { ChevronIcon } from "./Icons";

/**
 * The book on a computer: a green leather journal lying on the lawn, path-traced in Blender. The pictures in
 * public/book are rendered by scripts/book-art, on a 1360×940 stage; everything here is placed on that stage
 * and the whole stage is scaled to the window, so the writing always sits exactly on the paper.
 */
const W = 1360;
const H = 940;

// (1480: the book and the slips of paper sticking out of its sides)
const scaleNow = () =>
  Math.min((window.innerWidth - 40) / 1480, window.innerHeight / 930, 1.35);

function useScale() {
  const [scale, setScale] = useState(scaleNow);
  useEffect(() => {
    const on = () => setScale(scaleNow());
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return scale;
}

/* eslint-disable @next/next/no-img-element -- local pictures at a fixed size, nothing for the image optimiser to do */
export default function Tome({
  date,
  left,
  right,
  closed,
  opening,
  justOpened,
  turn,
  onOpen,
  canPrev,
  canNext,
  onPrev,
  onNext,
  onToday,
  onShut,
  closing,
  onRandom,
}: {
  date: string;
  left: React.ReactNode;
  right: React.ReactNode;
  closed: boolean;
  opening: boolean;
  justOpened: boolean;
  turn: "fwd" | "back" | null;
  onOpen: () => void;
  canPrev: boolean;
  canNext: boolean;
  onPrev: () => void;
  onNext: () => void;
  onToday?: () => void;
  onShut: () => void;
  closing: boolean;
  onRandom: () => void;
}) {
  const scale = useScale();
  const shut = closed && !opening;
  const swinging = opening || closing;

  return (
    <div className="lawn fixed inset-0 overflow-hidden">
      <div className="titlebar fixed inset-x-0 top-0" />
      <div
        className="bk-stage absolute left-1/2 top-1/2"
        style={{
          width: W,
          height: H,
          transform: `translate(-50%, -50%) scale(${scale})`,
        }}
      >
        {/* the open book, with the writing on it (only its right half shows while the cover swings away) */}
        {!shut && (
          <div
            className={cn(
              "absolute inset-0",
              opening && "bk-slide-in",
              closing && "bk-slide-out",
            )}
          >
            <img
              src="/book/open.webp"
              alt=""
              draggable={false}
              className="pointer-events-none absolute inset-0 h-full w-full select-none"
            />
            {!swinging && (
              <div
                key={`l-${date}`}
                className={cn(
                  "bk-page paper absolute flex flex-col",
                  turn && "bk-ink-in",
                )}
                style={{
                  left: 80,
                  top: 64,
                  width: 600,
                  height: 770,
                  padding: "10px 26px 14px 16px",
                }}
              >
                {left}
              </div>
            )}
            <div
              key={`r-${date}`}
              className={cn(
                "bk-page paper absolute flex flex-col",
                turn && "bk-ink-in",
              )}
              style={{
                left: 680,
                top: 64,
                width: 600,
                height: 770,
                padding: "10px 16px 14px 26px",
              }}
            >
              {right}
            </div>
            {/* a leaf going over */}
            {turn && (
              <div
                key={`leaf-${date}`}
                aria-hidden
                className={cn(
                  "bk-leaf",
                  turn === "fwd" ? "bk-leaf-fwd" : "bk-leaf-back",
                )}
                style={{ left: turn === "fwd" ? 680 : 80 }}
              >
                <div
                  style={{
                    backgroundPosition:
                      turn === "fwd" ? "-680px -64px" : "-80px -64px",
                  }}
                />
                <div
                  style={{
                    backgroundPosition:
                      turn === "fwd" ? "-80px -64px" : "-680px -64px",
                  }}
                />
              </div>
            )}
          </div>
        )}

        {/* the shut book, and its cover swinging open on the spine */}
        {(closed || closing) && (
          <>
            <img
              src="/book/closed.webp"
              alt=""
              draggable={false}
              className={cn(
                "bk-closed pointer-events-none absolute top-0 select-none",
                opening && "bk-closed-away",
                closing && "bk-closed-back",
              )}
              style={{ left: 320, width: 720, height: H }}
            />
            {swinging ? (
              <div
                className={cn("bk-cover", closing && "bk-cover-back")}
                aria-hidden
              >
                <img src="/book/cover.webp" alt="" />
                <img src="/book/endpaper.webp" alt="" />
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpen}
                aria-label="Open the book"
                className="bk-open-button absolute cursor-pointer rounded-[14px]"
                style={{ left: 360, top: 40, width: 640, height: 830 }}
              />
            )}
          </>
        )}

        {/* slips of paper tucked into the sides of the book */}
        {!closed && !swinging && (
          <>
            <button
              type="button"
              onClick={onRandom}
              className="bk-slip bk-slip-random tap"
            >
              random entry
            </button>
            <button
              type="button"
              onClick={onShut}
              className="bk-slip bk-slip-close tap"
            >
              close book
            </button>
            {onToday && (
              <button
                type="button"
                onClick={onToday}
                className="bk-slip bk-slip-today tap"
              >
                back to today
              </button>
            )}
          </>
        )}

        {/* the endpaper settling away to show the first page */}
        {!closed && justOpened && !turn && (
          <img
            src="/book/endpaper.webp"
            alt=""
            aria-hidden
            className="bk-endpaper pointer-events-none absolute"
            style={{ left: 38, top: 36, width: 642, height: 840 }}
          />
        )}
      </div>

      {!closed && !closing && (
        <>
          <LawnArrow dir="left" enabled={canPrev} onClick={onPrev} />
          <LawnArrow dir="right" enabled={canNext} onClick={onNext} />
        </>
      )}
    </div>
  );
}

function LawnArrow({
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
        "lawn-button tap absolute top-1/2 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full disabled:pointer-events-none disabled:opacity-0",
        dir === "left" ? "left-3" : "right-3",
      )}
    >
      <ChevronIcon dir={dir} width={22} height={22} />
    </button>
  );
}
