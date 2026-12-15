// The App Launch announcement email. Built with the same branded wrapper as
// every other MX Gatepicks email, so it looks identical to the rest.
import {
  wrapEmailHtml,
  escapeHtml,
  emailInfoCard,
  emailCallout,
} from "@/app/lib/email-template";

export const LAUNCH_EMAIL_TYPE = "app_launch_announcement";
export const APP_STORE_URL = "https://apps.apple.com/au/app/id6842863372";
export const LAUNCH_SUBJECT = "MX Gatepicks is now on the App Store 🏁";

export function buildLaunchEmail(displayName: string | null): string {
  const bodyHtml = `
    <p>Hi ${escapeHtml(displayName ?? "there")},</p>
    <p>
      Big news — <strong>MX Gatepicks is now available on iPhone.</strong>
      Download it from the App Store and sign in with the same login you
      already use.
    </p>
    ${emailInfoCard(
      `✅ Same login, same picks, same leaderboard<br />` +
        `✅ MX Gatepicks Pro — build a five-rider team under the $31M cap<br />` +
        `✅ Free to play for all of the 2027 season<br />` +
        `✅ A new Scoring page that explains every bonus`
    )}
    <p>
      The 2027 season opens with <strong>Anaheim 1 on Sunday 10 January</strong>
      (Australian time), so now is the perfect time to get set up.
    </p>
    ${emailCallout(
      `Android? The Google Play app is coming soon. Until then, MX Gatepicks works great in your phone's browser at mxgatepicks.com.`
    )}
    <p>See you on the leaderboard,<br /><strong>Jordan</strong></p>
  `;

  return wrapEmailHtml({
    headline: "Now on the App Store",
    eyebrow: "MX Gatepicks · iPhone app",
    bodyHtml,
    ctaText: "Download on the App Store",
    ctaHref: APP_STORE_URL,
    preheaderText:
      "MX Gatepicks is now on iPhone. Same login, free in 2027, Anaheim 1 opens the season on 10 January.",
  });
}