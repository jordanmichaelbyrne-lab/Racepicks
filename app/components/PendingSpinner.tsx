"use client";

import { useLinkStatus } from "next/link";

// Place INSIDE a <Link>. Shows a small spinner while that link's page
// is loading, so a tap always gives visible feedback.
export default function PendingSpinner() {
  const { pending } = useLinkStatus();

  if (!pending) return null;

  return (
    <span
      aria-hidden
      className="ml-2 inline-block h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent align-[-2px]"
    />
  );
}
