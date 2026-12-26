"use client";

import { useEffect, useState } from "react";

const APP_STORE_URL = "https://apps.apple.com/au/app/id6842863372";
const GOOGLE_PLAY_URL =
  "https://play.google.com/store/apps/details?id=com.mxgatepicks.app";

function isNativeApp(): boolean {
  const cap = (
    window as unknown as {
      Capacitor?: { isNativePlatform?: () => boolean };
    }
  ).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

/**
 * "Get the app" block with App Store + Google Play links.
 * Hidden inside the native iOS/Android app (no point asking someone
 * who already has the app to download it).
 */
export default function GetTheApp() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    setShow(!isNativeApp());
  }, []);

  if (!show) return null;

  const buttonClass =
    "flex items-center justify-center rounded-full border border-zinc-700 px-7 py-4 font-black transition hover:border-orange-500 hover:bg-orange-500 hover:text-black";

  return (
    <section className="mx-auto max-w-3xl px-6 py-16 text-center">
      <p className="text-sm font-black uppercase tracking-[0.35em] text-orange-500">
        Get the app
      </p>
      <h2 className="mt-4 text-3xl font-black tracking-tight md:text-5xl">
        MX Gatepicks on your phone
      </h2>
      <p className="mx-auto mt-4 max-w-xl text-lg text-zinc-400">
        Make your picks, build your Pro team and follow the leaderboard from
        iPhone or Android. Free in 2027.
      </p>
      <div className="mt-8 flex flex-col items-center justify-center gap-4 sm:flex-row">
        <a
          href={APP_STORE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonClass}
        >
          Download on the App Store
        </a>
        <a
          href={GOOGLE_PLAY_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonClass}
        >
          Get it on Google Play
        </a>
      </div>
    </section>
  );
}
