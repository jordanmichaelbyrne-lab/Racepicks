import {
  handleProCron,
  runProResults,
  PRO_RESULTS_EMAIL_TYPE,
} from "@/app/lib/pro-emails";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const maxDuration = 60;

export async function GET(request: Request) {
  return handleProCron(request, PRO_RESULTS_EMAIL_TYPE, runProResults);
}