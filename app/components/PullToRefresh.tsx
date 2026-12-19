"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

/*
 * Pull-to-refresh for the MX Gatepicks iPhone / Android app.
 *
 * - Only active inside the Capacitor app (mobile browsers already have
 *   their own pull-to-refresh, and desktop has no touch).
 * - Only starts when the page is scrolled to the very top, and ignores
 *   touches on inputs or inside an already-scrolled container, so it
 *   never fights normal scrolling.
 * - Switched off on screens where a reload could lose unsaved work
 *   (picks, admin forms, login / signup). The Pro team builder opts out
 *   itself with data-no-pull, so the Pro team page can still refresh.
 * - Does a full page reload, so server data AND client-loaded data
 *   (banter, unread counts) are all fresh.
 */

const THRESHOLD = 55; // damped pull distance (px) needed to trigger
const MAX_PULL = 90;

const DISABLED_PATHS = [
  "/admin",
  "/picks",
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
];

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
    if (node.matches("input, textarea, select, [data-no-pull]")) return true;
    if (node.scrollTop > 0) return true;
    node = node.parentElement;
  }

  return false;
}

export default function PullToRefresh() {
  const pathname = usePathname();

  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const startY = useRef<number | null>(null);
  const pullRef = useRef(0);

  const disabled = DISABLED_PATHS.some(
    (path) => pathname === path || pathname.startsWith(path + "/")
  );

  // iOS only applies the :active (pressed) style once the page has a
  // touch listener. A no-op one on the document switches that on for
  // every button and link in the app, so the press animations work.
  useEffect(() => {
    const noop = () => {};
    document.addEventListener("touchstart", noop, { passive: true });
    return () => document.removeEventListener("touchstart", noop);
  }, []);

  useEffect(() => {
    if (disabled || !isNativeApp()) return;

    function reset() {
      startY.current = null;
      pullRef.current = 0;
      setPull(0);
    }

    function onTouchStart(event: TouchEvent) {
      if (event.touches.length !== 1) return;
      if (window.scrollY > 0) return;
      if (shouldIgnoreTouch(event.target)) return;

      startY.current = event.touches[0].clientY;
    }

    function onTouchMove(event: TouchEvent) {
      if (startY.current === null) return;

      if (window.scrollY > 0) {
        reset();
        return;
      }

      const distance = event.touches[0].clientY - startY.current;

      if (distance <= 0) {
        pullRef.current = 0;
        setPull(0);
        return;
      }

      const damped = Math.min(MAX_PULL, distance * 0.5);
      pullRef.current = damped;
      setPull(damped);
    }

    function onTouchEnd() {
      if (startY.current === null) return;

      const reached = pullRef.current >= THRESHOLD;
      startY.current = null;

      if (reached) {
        setRefreshing(true);
        setPull(THRESHOLD);
        window.location.reload();
      } else {
        pullRef.current = 0;
        setPull(0);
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
  }, [disabled]);

  if (disabled || (pull === 0 && !refreshing)) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed left-1/2 z-[60]"
      style={{
        top: "calc(env(safe-area-inset-top, 0px) + 8px)",
        transform: `translate(-50%, ${pull - 40}px)`,
        opacity: Math.min(1, pull / THRESHOLD),
      }}
    >
      <div className="flex h-9 w-9 items-center justify-center rounded-full border border-zinc-700 bg-zinc-900 shadow-lg">
        <div
          className={`h-4 w-4 rounded-full border-2 border-orange-500 border-t-transparent ${
            refreshing ? "animate-spin" : ""
          }`}
          style={
            refreshing ? undefined : { transform: `rotate(${pull * 4}deg)` }
          }
        />
      </div>
    </div>
  );
}
