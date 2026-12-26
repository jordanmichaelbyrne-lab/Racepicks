"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

const FACEBOOK_URL = "https://www.facebook.com/mxgatepicks";
const INSTAGRAM_URL = "https://www.instagram.com/mxgatepicks/";
const APP_STORE_URL = "https://apps.apple.com/au/app/id6842863372";
const GOOGLE_PLAY_URL =
  "https://play.google.com/store/apps/details?id=com.mxgatepicks.app";
const SUPPORT_EMAIL = "support@mxgatepicks.com";

function isNativeApp(): boolean {
  const cap = (
    window as unknown as {
      Capacitor?: { isNativePlatform?: () => boolean };
    }
  ).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

const linkClass = "transition hover:text-orange-500";

export default function Footer() {
  const [native, setNative] = useState(false);
  const [bugHref, setBugHref] = useState(`mailto:${SUPPORT_EMAIL}`);

  useEffect(() => {
    setNative(isNativeApp());

    const subject = "MX Gatepicks bug report";
    const body = [
      "What went wrong?",
      "",
      "",
      "What did you expect to happen?",
      "",
      "",
      "Steps to reproduce:",
      "1. ",
      "",
      "---",
      `Page: ${window.location.href}`,
      `Device: ${navigator.userAgent}`,
    ].join("\n");

    setBugHref(
      `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(
        subject
      )}&body=${encodeURIComponent(body)}`
    );
  }, []);

  return (
    <footer className="mt-auto border-t border-zinc-900 bg-black px-6 py-10 text-center text-sm text-zinc-500">
      <div className="mx-auto flex max-w-3xl flex-col items-center gap-6">
        <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-3 font-bold">
          <a
            href={FACEBOOK_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={linkClass}
          >
            Facebook
          </a>
          <a
            href={INSTAGRAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={linkClass}
          >
            Instagram
          </a>
          {!native && (
            <>
              <a
                href={APP_STORE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className={linkClass}
              >
                App Store
              </a>
              <a
                href={GOOGLE_PLAY_URL}
                target="_blank"
                rel="noopener noreferrer"
                className={linkClass}
              >
                Google Play
              </a>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
          <Link href="/pro/how-to-play" className={linkClass}>
            How to play
          </Link>
          <a href={bugHref} className={linkClass}>
            Report a bug
          </a>
          <Link href="/terms" className={linkClass}>
            Terms
          </Link>
          <Link href="/privacy" className={linkClass}>
            Privacy
          </Link>
        </div>

        <p className="text-xs text-zinc-600">
          &copy; {new Date().getFullYear()} MX Gatepicks. Not affiliated with
          AMA, Feld Entertainment or the SMX League.
        </p>
      </div>
    </footer>
  );
}
