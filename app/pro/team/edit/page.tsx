import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/app/lib/supabase/server";
import Navbar from "@/app/components/Navbar";
import TeamEditor from "./TeamEditor";
import { getCurrentTransferWindow } from "@/app/pro/lib/transferWindow";
import { hasMxSeasonConcluded } from "@/app/pro/lib/seasonStage";
import { getSalaryTrends } from "@/app/pro/lib/salaryTrend";
import {
  FACTORY_TOKEN_LIMIT,
  CHALLENGER_TOKEN_LIMIT,
  type FreeReason,
} from "@/app/pro/lib/teamEdit";

const SEASON = 2027;

type RiderRef = {
  full_name: string;
  race_number: number | null;
  pro_eligible: boolean | null;
};

export default async function EditTeamPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("pro_access")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile?.pro_access) {
    redirect("/pro");
  }

  const { data: team } = await supabase
    .from("pro_teams")
    .select("id, team_name, manufacturer")
    .eq("user_id", user.id)
    .eq("season", SEASON)
    .maybeSingle();

  if (!team) {
    redirect("/pro/team");
  }

  const transferWindow = await getCurrentTransferWindow();

  if (!transferWindow.isOpen) {
    return (
      <main className="min-h-screen bg-black px-4 py-10 text-white sm:px-6">
        <div className="mx-auto max-w-7xl">
          <Navbar />
        </div>
        <div className="mx-auto mt-8 max-w-3xl">
          <h1 className="text-4xl font-black uppercase">Edit Team</h1>
          <div className="mt-6 rounded-2xl border border-neutral-800 bg-neutral-950 p-8 text-center">
            <p className="font-black">Transfers are closed right now</p>
            <p className="mt-2 text-sm text-neutral-400">
              You can change your team from Monday until picks close each week.
            </p>
          </div>
          <Link
            href="/pro/team"
            className="mt-6 inline-block text-sm font-bold text-neutral-400 transition hover:text-orange-500"
          >
            ← Back to your team
          </Link>
        </div>
      </main>
    );
  }

  const { data: rosterRows } = await supabase
    .from("pro_team_riders")
    .select("rider_id, classification_at_time, purchase_price")
    .eq("team_id", team.id)
    .is("removed_at", null);

  const roster = rosterRows ?? [];
  const rosterById = new Map(roster.map((r) => [r.rider_id, r]));

  const { data: seasonRows, error: seasonError } = await supabase
    .from("pro_rider_seasons")
    .select(
      "rider_id, sx_classification, mx_classification, smx_classification, current_salary, injury_transfer_eligible, smx_active, riders(full_name, race_number, pro_eligible)"
    )
    .eq("season", SEASON);

  if (seasonError) {
    throw new Error(seasonError.message);
  }

  const mxConcluded = transferWindow.isPreseason
    ? false
    : await hasMxSeasonConcluded(SEASON);

  const options: {
    rider_id: string;
    full_name: string;
    race_number: number | null;
    classification: string;
    salary: number;
    onTeam: boolean;
    notRacing: boolean;
    purchasePrice: number | null;
    freeReason: FreeReason | null;
  }[] = [];

  for (const row of seasonRows ?? []) {
    const info = (Array.isArray(row.riders) ? row.riders[0] : row.riders) as RiderRef | null;
    const onRoster = rosterById.get(row.rider_id);
    const classification =
      row.sx_classification || row.mx_classification || row.smx_classification;

    const eligible = Boolean(info?.pro_eligible && classification && row.current_salary);

    // Everyone Pro-eligible is pickable. Riders already on your team
    // are always shown too, even if they've since been removed from the
    // pool — so you can see them and swap them out.
    if (!eligible && !onRoster) continue;

    let freeReason: FreeReason | null = null;
    if (onRoster && !transferWindow.isPreseason) {
      if (info?.pro_eligible === false) freeReason = "not_racing";
      else if (row.injury_transfer_eligible) freeReason = "injury";
      else if (mxConcluded && row.smx_active === false) freeReason = "smx_non_qualification";
    }

    options.push({
      rider_id: row.rider_id,
      full_name: info?.full_name ?? "Unknown rider",
      race_number: info?.race_number ?? null,
      // Riders on your team keep the class they were saved with.
      classification: onRoster ? onRoster.classification_at_time : (classification as string),
      salary: row.current_salary ?? onRoster?.purchase_price ?? 0,
      onTeam: Boolean(onRoster),
      notRacing: Boolean(onRoster) && info?.pro_eligible === false,
      purchasePrice: onRoster ? onRoster.purchase_price : null,
      freeReason,
    });
  }

  const trends = await getSalaryTrends(
    options.map((o) => o.rider_id),
    SEASON
  );

  const riders = options.map((o) => ({
    ...o,
    trend: trends.get(o.rider_id) ?? { direction: "none" as const, changePercent: null },
  }));

  let tokensRemaining = { factory: FACTORY_TOKEN_LIMIT, challenger: CHALLENGER_TOKEN_LIMIT };

  if (!transferWindow.isPreseason) {
    const { data: pastTransfers } = await supabase
      .from("pro_transfers")
      .select("factory_tokens_used, challenger_tokens_used")
      .eq("team_id", team.id)
      .eq("season", SEASON)
      .eq("is_free_transfer", false);

    const factoryUsed = (pastTransfers ?? []).reduce((s, t) => s + t.factory_tokens_used, 0);
    const challengerUsed = (pastTransfers ?? []).reduce((s, t) => s + t.challenger_tokens_used, 0);

    tokensRemaining = {
      factory: FACTORY_TOKEN_LIMIT - factoryUsed,
      challenger: CHALLENGER_TOKEN_LIMIT - challengerUsed,
    };
  }

  return (
    <main className="min-h-screen bg-black px-4 py-10 text-white sm:px-6">
      <div className="mx-auto max-w-7xl">
        <Navbar />
      </div>

      <div className="mx-auto max-w-4xl">
        <Link
          href="/pro/team"
          className="mt-8 inline-block text-sm font-bold text-neutral-400 transition hover:text-orange-500"
        >
          ← Back to your team
        </Link>

        <header className="mt-4">
          <p className="text-xs font-bold uppercase tracking-[0.3em] text-orange-500">
            MX Gatepicks Pro · {SEASON}
          </p>
          <h1 className="mt-3 text-4xl font-black uppercase sm:text-5xl">Edit Team</h1>
          <p className="mt-3 max-w-2xl text-sm text-neutral-400">
            Change as many riders as you like, then save once. Your finished
            team must be 5 riders, under the $31.0M cap, with 2-3 Factory and
            2-3 Challenger. Manufacturer: {team.manufacturer} (locked).
          </p>
        </header>

        <div className="mt-8">
          <TeamEditor
            teamId={team.id}
            season={SEASON}
            riders={riders}
            currentIds={roster.map((r) => r.rider_id)}
            tokensRemaining={tokensRemaining}
            isPreseason={transferWindow.isPreseason}
            deadlineIso={
              transferWindow.isPreseason
                ? transferWindow.windowStart?.toISOString() ?? null
                : transferWindow.windowEnd?.toISOString() ?? null
            }
          />
        </div>
      </div>
    </main>
  );
}
