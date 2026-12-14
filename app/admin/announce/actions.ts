"use server";

import { redirect } from "next/navigation";
import { Resend } from "resend";
import { createClient } from "@/app/lib/supabase/server";
import { createAdminClient } from "@/app/lib/supabase/admin";
import { getAllPlayerEmails } from "@/app/lib/email-recipients";
import { standardEmailHeaders } from "@/app/lib/email-template";
import { delay, EMAIL_SEND_DELAY_MS } from "@/app/lib/email-send-delay";
import {
  buildLaunchEmail,
  LAUNCH_EMAIL_TYPE,
  LAUNCH_SUBJECT,
} from "./launch-email";

const resend = new Resend(process.env.RESEND_API_KEY);
const FROM = "MX Gatepicks <notifications@mxgatepicks.com>";

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();
  if (error) throw new Error(error.message);
  if (profile?.role !== "admin") redirect("/");

  return { userEmail: user.email ?? null };
}

// STEP 1 — sends ONE copy, only to the logged-in admin.
export async function sendLaunchTest() {
  const { userEmail } = await requireAdmin();
  if (!userEmail) redirect("/admin/announce?error=" + encodeURIComponent("Your admin account has no email address."));

  let problem: string | null = null;
  try {
    const result = await resend.emails.send({
      from: FROM,
      to: userEmail,
      subject: `[TEST] ${LAUNCH_SUBJECT}`,
      html: buildLaunchEmail("Jordan"),
      headers: standardEmailHeaders,
    });
    if (result.error) problem = result.error.message;
  } catch (err) {
    problem = err instanceof Error ? err.message : "Could not send the test email.";
  }

  if (problem) redirect("/admin/announce?error=" + encodeURIComponent(problem));
  redirect("/admin/announce?test=sent");
}

// STEP 2 — sends to every player. Refuses to run twice.
export async function sendLaunchToAll() {
  await requireAdmin();
  const supabase = createAdminClient();

  const { data: already } = await supabase
    .from("scheduled_email_log")
    .select("status")
    .eq("email_type", LAUNCH_EMAIL_TYPE)
    .in("status", ["started", "sent"])
    .limit(1);

  if (already && already.length > 0) {
    redirect("/admin/announce?error=" + encodeURIComponent("This email has already been sent (or a send was started). It will not be sent twice."));
  }

  const everyone = await getAllPlayerEmails(supabase);
  const seen = new Set<string>();
  const players = everyone.filter((p) => {
    const key = p.email.trim().toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  if (players.length === 0) {
    redirect("/admin/announce?error=" + encodeURIComponent("No player emails found."));
  }

  // Written BEFORE sending, so a double-click can never send it twice.
  await supabase.from("scheduled_email_log").insert({
    email_type: LAUNCH_EMAIL_TYPE,
    status: "started",
    recipients_count: players.length,
    message: `App launch email started for ${players.length} players.`,
  });

  let sent = 0;
  const failed: string[] = [];

  for (const player of players) {
    try {
      const result = await resend.emails.send({
        from: FROM,
        to: player.email,
        subject: LAUNCH_SUBJECT,
        html: buildLaunchEmail(player.display_name),
        headers: standardEmailHeaders,
      });
      if (result.error) {
        console.error(`Launch email: Resend error for ${player.email}:`, result.error);
        failed.push(player.email);
      } else {
        sent += 1;
      }
    } catch (err) {
      console.error(`Launch email: failed for ${player.email}:`, err);
      failed.push(player.email);
    }
    await delay(EMAIL_SEND_DELAY_MS);
  }

  await supabase.from("scheduled_email_log").insert({
    email_type: LAUNCH_EMAIL_TYPE,
    status: "sent",
    recipients_count: sent,
    failed_count: failed.length,
    message: `App launch email sent to ${sent} of ${players.length} players.${
      failed.length ? ` Failed: ${failed.join(", ")}` : ""
    }`,
  });

  redirect(`/admin/announce?sent=${sent}&failed=${failed.length}`);
}