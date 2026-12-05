"use client";

import { useState } from "react";
import { createClient } from "@/app/lib/supabase/client";

type ReportBlockButtonsProps = {
  currentUserId: string;
  contentType: "post" | "comment" | "group_message";
  contentId: string;
  postId?: string;
  authorId: string;
  authorName: string;
  contentSnapshot: string;
  onBlocked?: () => void;
  redirectAfterBlock?: string;
};

const REASONS = [
  "Spam",
  "Abusive or harassing",
  "Offensive or inappropriate",
  "Other",
];

export default function ReportBlockButtons({
  currentUserId,
  contentType,
  contentId,
  postId,
  authorId,
  authorName,
  contentSnapshot,
  onBlocked,
  redirectAfterBlock,
}: ReportBlockButtonsProps) {
  const supabase = createClient();

  const [showReasons, setShowReasons] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [message, setMessage] = useState("");

  if (authorId === currentUserId) {
    return null;
  }

  async function sendReport(reason: string) {
    setIsBusy(true);
    setMessage("");

    try {
      const response = await fetch("/api/banter/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contentType,
          contentId,
          postId,
          reportedUserId: authorId,
          reason,
          contentSnapshot: contentSnapshot.slice(0, 500),
        }),
      });

      if (!response.ok) {
        setMessage("Could not send the report. Please try again.");
      } else {
        setMessage("Reported. Thank you, we will review it.");
        setShowReasons(false);
      }
    } catch {
      setMessage("Could not send the report. Please try again.");
    }

    setIsBusy(false);
  }

  async function blockUser() {
    const confirmed = window.confirm(
      `Block ${authorName}? You will no longer see their posts or comments.`
    );

    if (!confirmed) {
      return;
    }

    setIsBusy(true);

    const { error } = await supabase.from("user_blocks").insert({
      blocker_id: currentUserId,
      blocked_id: authorId,
    });

    // 23505 = already blocked, which is fine.
    if (error && error.code !== "23505") {
      setMessage("Could not block this user. Please try again.");
      setIsBusy(false);
      return;
    }

    setIsBusy(false);

    if (redirectAfterBlock) {
      window.location.href = redirectAfterBlock;
      return;
    }

    onBlocked?.();
  }

  return (
    <>
      <button
        type="button"
        disabled={isBusy}
        onClick={() => setShowReasons((open) => !open)}
        className="text-sm font-bold text-zinc-500 transition hover:text-orange-400 disabled:opacity-40"
      >
        Report
      </button>

      <button
        type="button"
        disabled={isBusy}
        onClick={blockUser}
        className="text-sm font-bold text-zinc-500 transition hover:text-red-400 disabled:opacity-40"
      >
        Block
      </button>

      {showReasons && (
        <div className="flex w-full flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-zinc-500">Reason:</span>
          {REASONS.map((reason) => (
            <button
              key={reason}
              type="button"
              disabled={isBusy}
              onClick={() => sendReport(reason)}
              className="rounded-full border border-zinc-700 px-3 py-1 text-xs font-bold text-zinc-300 transition hover:border-orange-500 hover:text-orange-400 disabled:opacity-40"
            >
              {reason}
            </button>
          ))}
        </div>
      )}

      {message && (
        <p className="w-full text-xs font-bold text-orange-400">{message}</p>
      )}
    </>
  );
}