import { NextResponse } from "next/server";
import { Resend } from "resend";
import { createClient } from "../../../lib/supabase/server";

const resend = new Resend(process.env.RESEND_API_KEY);

const CONTENT_TYPES = ["post", "comment", "group_message"];

export async function POST(request: Request) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "You must be signed in to report content." },
        { status: 401 }
      );
    }

    const body = await request.json();

    const contentType = String(body.contentType ?? "");
    const contentId = String(body.contentId ?? "");
    const postId = body.postId ? String(body.postId) : null;
    const reportedUserId = body.reportedUserId
      ? String(body.reportedUserId)
      : null;
    const reason = String(body.reason ?? "").slice(0, 200);
    const contentSnapshot = String(body.contentSnapshot ?? "").slice(0, 500);

    if (!CONTENT_TYPES.includes(contentType) || !contentId || !reason) {
      return NextResponse.json(
        { error: "Invalid report." },
        { status: 400 }
      );
    }

    const { error: insertError } = await supabase
      .from("banter_reports")
      .insert({
        reporter_id: user.id,
        content_type: contentType,
        content_id: contentId,
        reported_user_id: reportedUserId,
        reason,
        content_snapshot: contentSnapshot,
      });

    if (insertError) {
      console.error("Banter report insert error:", insertError);
      return NextResponse.json(
        { error: "Could not save the report." },
        { status: 500 }
      );
    }

    // Email support so reports are actioned quickly. A failed email must
    // never make the report itself fail, it is already saved above.
    try {
      const link =
        contentType === "post"
          ? `https://www.mxgatepicks.com/banter/posts/${contentId}`
          : contentType === "comment" && postId
          ? `https://www.mxgatepicks.com/banter/posts/${postId}`
          : "(private group message: find it in the admin tools / Supabase)";

      await resend.emails.send({
       from: "MX Gatepicks <notifications@mxgatepicks.com>",
        to: "support@mxgatepicks.com",
        subject: `Banter report: ${contentType} (${reason})`,
        text: [
          `A ${contentType} was reported.`,
          ``,
          `Reason: ${reason}`,
          `Content ID: ${contentId}`,
          `Reported user ID: ${reportedUserId ?? "unknown"}`,
          `Reporter user ID: ${user.id}`,
          `Link: ${link}`,
          ``,
          `Content:`,
          contentSnapshot,
          ``,
          `Admins can delete the post or comment directly in the app.`,
        ].join("\n"),
      });
    } catch (emailError) {
      console.error("Banter report email error:", emailError);
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Banter report error:", error);
    return NextResponse.json(
      { error: "Something went wrong." },
      { status: 500 }
    );
  }
}