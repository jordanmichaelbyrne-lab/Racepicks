"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/app/lib/supabase/server";
import { getCurrentTransferWindow } from "@/app/pro/lib/transferWindow";
import { hasMxSeasonConcluded } from "@/app/pro/lib/seasonStage";
import {
  FACTORY_TOKEN_LIMIT,
  CHALLENGER_TOKEN_LIMIT,
  TEAM_SIZE,
  planPairing,
  validateTeam,
  type FreeReason,
  type PlanOut,
  type PlanRider,
} from "@/app/pro/lib/teamEdit";

export type EditResult = { success: boolean; error?: string };

type RiderRef = { full_name: string; pro_eligible: boolean | null };

type SeasonRow = {
  rider_id: string;
  sx_classification: string | null;
  mx_classification: string | null;
  smx_classification: string | null;
  current_salary: number | null;
  injury_transfer_eligible: boolean | null;
  smx_active: boolean | null;
  riders: RiderRef | RiderRef[] | null;
};

function riderRef(row: SeasonRow): RiderRef | null {
  return Array.isArray(row.riders) ? (row.riders[0] ?? null) : row.riders;
}

function classOf(row: SeasonRow) {
  return row.sx_classification || row.mx_classification || row.smx_classification || null;
}

// Changes any number of riders in one go. Everything is validated on the
// finished 5-rider team, then applied all-or-nothing by a database
// function — so a half-finished edit can never be left behind.
export async function saveTeamEdit(
  teamId: string,
  season: number,
  newRiderIds: string[]
): Promise<EditResult> {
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
    return { success: false, error: "You don't have MX Gatepicks Pro access yet." };
  }

  // Window check — authoritative.
  const window = await getCurrentTransferWindow();

  if (!window.isOpen) {
    return {
      success: false,
      error: "Transfers are closed right now — open from Monday through picks close each week.",
    };
  }

  const isPreseason = window.isPreseason;

  if (newRiderIds.length !== TEAM_SIZE) {
    return { success: false, error: `You must select exactly ${TEAM_SIZE} riders.` };
  }

  if (new Set(newRiderIds).size !== newRiderIds.length) {
    return { success: false, error: "Each rider can only be selected once." };
  }

  const { data: team } = await supabase
    .from("pro_teams")
    .select("id, user_id, season")
    .eq("id", teamId)
    .maybeSingle();

  if (!team || team.user_id !== user.id) {
    return { success: false, error: "This isn't your team." };
  }

  if (team.season !== season) {
    return { success: false, error: "Wrong season for this team." };
  }

  if (isPreseason && window.eventSeason != null && team.season !== window.eventSeason) {
    return { success: false, error: "This team isn't in the upcoming season." };
  }

  // Current active roster.
  const { data: rosterRows } = await supabase
    .from("pro_team_riders")
    .select("id, rider_id, classification_at_time, purchase_price")
    .eq("team_id", teamId)
    .is("removed_at", null);

  const roster = rosterRows ?? [];

  if (roster.length !== TEAM_SIZE) {
    return {
      success: false,
      error: "Your roster doesn't have exactly 5 riders right now. Please contact support.",
    };
  }

  const newSet = new Set(newRiderIds);
  const currentIds = new Set(roster.map((r) => r.rider_id));

  const outRows = roster.filter((r) => !newSet.has(r.rider_id));
  const inIds = newRiderIds.filter((id) => !currentIds.has(id));

  if (outRows.length === 0) {
    return { success: false, error: "No changes to save — your team is the same." };
  }

  // Season data for everyone involved.
  const involvedIds = Array.from(new Set([...newRiderIds, ...roster.map((r) => r.rider_id)]));

  const { data: seasonData, error: seasonError } = await supabase
    .from("pro_rider_seasons")
    .select(
      "rider_id, sx_classification, mx_classification, smx_classification, current_salary, injury_transfer_eligible, smx_active, riders(full_name, pro_eligible)"
    )
    .eq("season", season)
    .in("rider_id", involvedIds);

  if (seasonError) {
    return { success: false, error: seasonError.message };
  }

  const seasonById = new Map(
    ((seasonData ?? []) as SeasonRow[]).map((row) => [row.rider_id, row])
  );

  // Incoming riders: must be Pro-eligible with classification + salary.
  const insPlan: PlanRider[] = [];

  for (const id of inIds) {
    const row = seasonById.get(id);
    const info = row ? riderRef(row) : null;

    if (!row || !info?.pro_eligible) {
      return {
        success: false,
        error: `${info?.full_name ?? "A selected rider"} is not currently Pro-eligible.`,
      };
    }

    const classification = classOf(row);

    if (!classification || !row.current_salary) {
      return {
        success: false,
        error: `${info.full_name} has no Pro data set up yet.`,
      };
    }

    insPlan.push({
      riderId: id,
      name: info.full_name,
      classification,
      salary: row.current_salary,
    });
  }

  // Whole-team validation. Kept riders count at their saved class and
  // current salary; new riders at their current class and salary.
  const classes: string[] = [];
  let totalCost = 0;

  for (const r of roster) {
    if (!newSet.has(r.rider_id)) continue;
    classes.push(r.classification_at_time);
    totalCost += seasonById.get(r.rider_id)?.current_salary ?? r.purchase_price;
  }

  for (const rider of insPlan) {
    classes.push(rider.classification);
    totalCost += rider.salary;
  }

  const validationError = validateTeam(classes, totalCost);
  if (validationError) {
    return { success: false, error: validationError };
  }

  // Riders going out — with free-transfer status for the token maths.
  const mxConcluded = isPreseason ? false : await hasMxSeasonConcluded(season);

  const outsPlan: PlanOut[] = outRows.map((r) => {
    const row = seasonById.get(r.rider_id);
    const info = row ? riderRef(row) : null;

    let freeReason: FreeReason | null = null;
    if (!isPreseason && row) {
      if (info?.pro_eligible === false) freeReason = "not_racing";
      else if (row.injury_transfer_eligible) freeReason = "injury";
      else if (mxConcluded && row.smx_active === false) freeReason = "smx_non_qualification";
    }

    return {
      riderId: r.rider_id,
      name: info?.full_name ?? "Rider",
      classification: r.classification_at_time,
      salary: row?.current_salary ?? r.purchase_price,
      purchasePrice: r.purchase_price,
      freeReason,
    };
  });

  // Tokens remaining (in-season only).
  let remaining = { factory: Number.MAX_SAFE_INTEGER, challenger: Number.MAX_SAFE_INTEGER };

  if (!isPreseason) {
    const { data: pastTransfers } = await supabase
      .from("pro_transfers")
      .select("factory_tokens_used, challenger_tokens_used")
      .eq("team_id", teamId)
      .eq("season", season)
      .eq("is_free_transfer", false);

    const factoryUsed = (pastTransfers ?? []).reduce((s, t) => s + t.factory_tokens_used, 0);
    const challengerUsed = (pastTransfers ?? []).reduce((s, t) => s + t.challenger_tokens_used, 0);

    remaining = {
      factory: FACTORY_TOKEN_LIMIT - factoryUsed,
      challenger: CHALLENGER_TOKEN_LIMIT - challengerUsed,
    };
  }

  const plan = planPairing(outsPlan, insPlan, remaining);

  if (!isPreseason && !plan.feasible) {
    return {
      success: false,
      error: `These changes need ${plan.factory} Factory and ${plan.challenger} Challenger transfer(s), but you only have ${remaining.factory} Factory and ${remaining.challenger} Challenger left.`,
    };
  }

  // Build the rows for the database function.
  const rowIdByRider = new Map(roster.map((r) => [r.rider_id, r.id]));

  const removals = plan.pairs.map((pair) => {
    const marketValue = pair.out.salary;
    const purchase = pair.out.purchasePrice;

    // Pre-season refunds the purchase price; in-season uses the
    // profit-sharing rule (50% of any gain, 100% of any loss).
    const soldPrice = isPreseason
      ? purchase
      : marketValue > purchase
        ? purchase + (marketValue - purchase) * 0.5
        : marketValue;

    const removalReason =
      isPreseason || !pair.out.freeReason || pair.out.freeReason === "not_racing"
        ? "transfer"
        : pair.out.freeReason === "injury"
          ? "free_injury_transfer"
          : "free_smx_non_qualification_transfer";

    return {
      id: rowIdByRider.get(pair.out.riderId),
      sold_price: soldPrice,
      removal_reason: removalReason,
    };
  });

  const additions = plan.pairs.map((pair) => ({
    team_id: teamId,
    rider_id: pair.in.riderId,
    classification_at_time: pair.in.classification,
    purchase_price: pair.in.salary,
  }));

  const transfers = plan.pairs.map((pair, i) => {
    const isFree = isPreseason || pair.out.freeReason !== null;

    return {
      team_id: teamId,
      season,
      out_rider_id: pair.out.riderId,
      in_rider_id: pair.in.riderId,
      out_classification: pair.out.classification,
      in_classification: pair.in.classification,
      factory_tokens_used: isFree ? 0 : pair.factory,
      challenger_tokens_used: isFree ? 0 : pair.challenger,
      is_free_transfer: isFree,
      free_transfer_reason:
        isPreseason || pair.out.freeReason === "not_racing" ? null : pair.out.freeReason,
      sold_price: removals[i].sold_price,
      purchase_price: pair.in.salary,
      transferred_by: user.id,
    };
  });

  const { error: rpcError } = await supabase.rpc("apply_pro_team_edit", {
    p_team_id: teamId,
    p_removals: removals,
    p_additions: additions,
    p_transfers: transfers,
  });

  if (rpcError) {
    console.error("apply_pro_team_edit failed:", rpcError);
    return {
      success: false,
      error: rpcError.message.includes("Could not find the function")
        ? "Team editing isn't set up yet (database function missing)."
        : rpcError.message,
    };
  }

  revalidatePath("/pro/team");
  revalidatePath("/pro/team/edit");

  return { success: true };
}
