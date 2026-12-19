"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

/*
 * Swipe-right-from-the-left-edge to go back, for the MX Gatepicks
 * iPhone / Android app (the same gesture iOS apps normally have).
 *
 * - Only active inside the Capacitor app.
 * - Only starts when the finger lands within EDGE px of the left edge,
 *   so it never fights normal scrolling or horizontal scroll areas.
 * - Needs a mostly-horizontal drag of at least TRIGGER px to go back.
 * - Does nothing when there is no page to go back to.
 * - Ignores inputs and anything marked data-no-swipe.
 */

const EDGE = 28; // px from the left edge where a swipe may start
const TRIGGER = 90; // px of drag needed to go back
const MAX_DRAG = 140;

function isNativeApp(): boolean {
  const cap = (
    window as unknown as {
      Capacitor?: { isNativePlatform?: () => boolean };
    }
  ).Capacitor;

  return Boolean(cap?.isNativePlatform?.());
}

function shouldIgnoreTouch(target: EventTarget | null): boolean {
  let node = target instanceof HTMLElement ? target : null;

  while (node && node !== document.body) {
    if (node.matches("input, textarea, select, [data-no-swipe]")) return true;
    node = node.parentElement;
  }

  return false;
}

export default function SwipeBack() {
  const router = useRouter();
  const [drag, setDrag] = useState(0);
  const [top, setTop] = useState(0);

  const start = useRef<{ x: number; y: number } | null>(null);
  const mode = useRef<"pending" | "horizontal" | "vertical">("pending");
  const dragRef = useRef(0);

  useEffect(() => {
    if (!isNativeApp()) return;

    function reset() {
      start.current = null;
      mode.current = "pending";
      dragRef.current = 0;
      setDrag(0);
    }

    function onTouchStart(event: TouchEvent) {
      if (event.touches.length !== 1) return;

      const touch = event.touches[0];
      if (touch.clientX > EDGE) return;
      if (shouldIgnoreTouch(event.target)) return;

      start.current = { x: touch.clientX, y: touch.clientY };
      mode.current = "pending";
      setTop(touch.clientY);
    }

    function onTouchMove(event: TouchEvent) {
      if (!start.current) return;

      const touch = event.touches[0];
      const dx = touch.clientX - start.current.x;
      const dy = Math.abs(touch.clientY - start.current.y);

      if (mode.current === "pending") {
        if (Math.abs(dx) < 8 && dy < 8) return;
        mode.current = dx > 0 && dx > dy * 1.5 ? "horizontal" : "vertical";
      }

      if (mode.current !== "horizontal") {
        if (dragRef.current !== 0) reset();
        return;
      }

      const clamped = Math.max(0, Math.min(MAX_DRAG, dx));
      dragRef.current = clamped;
      setDrag(clamped);
    }

    function onTouchEnd() {
      if (!start.current) return;

      const reached = mode.current === "horizontal" && dragRef.current >= TRIGGER;
      reset();

      if (reached && window.history.length > 1) {
        router.back();
      }
    }

    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    window.addEventListener("touchcancel", reset, { passive: true });

    return () => {
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", reset);
    };
  }, [router]);

  if (drag === 0) return null;

  const ready = drag >= TRIGGER;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed left-0 z-[60]"
      style={{
        top: top - 22,
        transform: `translateX(${Math.min(drag * 0.5, 56) - 44}px)`,
        opacity: Math.min(1, drag / TRIGGER),
      }}
    >
      <div
        className={`flex h-11 w-11 items-center justify-center rounded-full border shadow-lg transition-colors ${
          ready
            ? "border-orange-500 bg-orange-500 text-black"
            : "border-zinc-700 bg-zinc-900 text-white"
        }`}
      >
        <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5">
          <path
            d="M15 5l-7 7 7 7"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    </div>
  );
}