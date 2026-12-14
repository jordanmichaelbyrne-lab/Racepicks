import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/app/lib/supabase/server";
import { createAdminClient } from "@/app/lib/supabase/admin";
import { getAllPlayerEmails } from "@/app/lib/email-recipients";
import AdminSubmitButton from "../components/AdminSubmitButton";
import { sendLaunchTest, sendLaunchToAll } from "./actions";
import { buildLaunchEmail, LAUNCH_EMAIL_TYPE, LAUNCH_SUBJECT } from "./launch-email";

// Sending to every player takes ~0.15s each — give the server up to 60s.
export const maxDuration = 60;

type PageProps = {
  searchParams: Promise<{
    test?: string;
    sent?: string;
    failed?: string;
    error?: string;
  }>;
};

export default async function AnnouncePage({ searchParams }: PageProps) {
  const params = await searchParams;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();
  if (profile?.role !== "admin") redirect("/");

  const admin = createAdminClient();
  const players = await getAllPlayerEmails(admin);
  const playerCount = new Set(players.map((p) => p.email.trim().toLowerCase())).size;

  const { data: log } = await admin
    .from("scheduled_email_log")
    .select("status, message")
    .eq("email_type", LAUNCH_EMAIL_TYPE)
    .in("status", ["started", "sent"]);

  const alreadySent = (log ?? []).length > 0;
  const lastMessage = (log ?? []).map((l) => l.message).filter(Boolean).slice(-1)[0];
  const previewHtml = buildLaunchEmail("Jordan");

  return (
    <main className="min-h-screen bg-black px-4 py-10 text-white sm:px-6">
      <div className="mx-auto max-w-3xl">
        <Link
          href="/admin"
          className="text-sm font-semibold text-neutral-400 transition hover:text-orange-500"
        >
          ← Back to admin dashboard
        </Link>

        <header className="mt-8">
          <p className="text-xs font-bold uppercase tracking-[0.3em] text-orange-500">
            Announcements
          </p>
          <h1 className="mt-3 text-4xl font-black uppercase sm:text-5xl">App Launch Email</h1>
          <p className="mt-3 text-sm text-neutral-400">
            Tells every player the iPhone app is live and Android is coming soon.
          </p>
        </header>

        {params.test === "sent" && (
          <div className="mt-6 rounded-xl border border-green-900 bg-green-950/40 px-5 py-4 text-sm font-semibold text-green-400">
            ✓ Test email sent to your own inbox. Check how it looks (and the spam folder).
          </div>
        )}
        {params.sent && (
          <div className="mt-6 rounded-xl border border-green-900 bg-green-950/40 px-5 py-4 text-sm font-semibold text-green-400">
            ✓ Sent to {params.sent} players{params.failed && params.failed !== "0" ? ` — ${params.failed} failed (see the Scheduled Emails log)` : ""}.
          </div>
        )}
        {params.error && (
          <div className="mt-6 rounded-xl border border-red-900 bg-red-950/40 px-5 py-4 text-sm font-semibold text-red-400">
            {params.error}
          </div>
        )}

        <section className="mt-8 rounded-2xl border border-neutral-800 bg-neutral-950 p-6">
          <p className="text-xs font-black uppercase tracking-[0.3em] text-neutral-500">Status</p>
          <p className="mt-3 text-sm text-neutral-300">
            Subject: <strong className="text-white">{LAUNCH_SUBJECT}</strong>
          </p>
          <p className="mt-1 text-sm text-neutral-300">
            Recipients: <strong className="text-white">{playerCount}</strong> players
            (about {Math.ceil((playerCount * 0.15) / 60 * 10) / 10 || 0} min to send)
          </p>
          <p className="mt-1 text-sm text-neutral-300">
            Sent already:{" "}
            <strong className={alreadySent ? "text-orange-400" : "text-white"}>
              {alreadySent ? "Yes" : "No"}
            </strong>
          </p>
          {lastMessage && <p className="mt-2 text-xs text-neutral-500">{lastMessage}</p>}
        </section>

        <section className="mt-6 rounded-2xl border border-neutral-800 bg-neutral-950 p-6">
          <p className="text-xs font-black uppercase tracking-[0.3em] text-orange-500">
            Preview
          </p>
          <iframe
            title="Email preview"
            srcDoc={previewHtml}
            sandbox=""
            className="mt-4 h-[720px] w-full rounded-xl border border-neutral-800 bg-black"
          />
        </section>

        <section className="mt-6 rounded-2xl border border-neutral-800 bg-neutral-950 p-6">
          <p className="text-xs font-black uppercase tracking-[0.3em] text-orange-500">
            Step 1 · Send a test to yourself
          </p>
          <p className="mt-2 text-sm text-neutral-400">
            Goes only to your own admin email ({user.email}). Do this first.
          </p>
          <form action={sendLaunchTest} className="mt-4">
            <AdminSubmitButton
              pendingText="Sending test…"
              className="w-full rounded-xl border border-orange-500 px-7 py-4 font-black uppercase text-orange-500 transition hover:bg-orange-500 hover:text-black"
            >
              Send test to me
            </AdminSubmitButton>
          </form>
        </section>

        <section className="mt-6 rounded-2xl border border-orange-500/40 bg-orange-500/10 p-6">
          <p className="text-xs font-black uppercase tracking-[0.3em] text-orange-300">
            Step 2 · Send to every player
          </p>
          <p className="mt-2 text-sm text-orange-200/80">
            Only do this once the App Store link opens on your phone. It can only be sent one time.
          </p>
          <form action={sendLaunchToAll} className="mt-4">
            <AdminSubmitButton
              pendingText="Sending to all players… please keep this page open"
              confirmMessage={`Send the app launch email to ALL ${playerCount} players now? This cannot be undone and will not send twice.`}
              className="w-full rounded-xl bg-orange-500 px-7 py-4 font-black uppercase text-black transition hover:bg-orange-400"
            >
              {alreadySent ? "Already sent" : `Send to all ${playerCount} players`}
            </AdminSubmitButton>
          </form>
        </section>
      </div>
    </main>
  );
}