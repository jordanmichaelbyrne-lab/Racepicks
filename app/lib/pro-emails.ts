// MX Gatepicks Pro — automated emails (shared logic).
//
// Three emails, each run by its own once-a-day cron route:
//   1. Transfers-close reminder — Pro team owners, the day picks close (daytime)
//   2. Build-your-team nudge     — players with NO Pro team, early in the week,
//                                  first few rounds of the season only
//   3. Pro round results         — Pro team owners, after a round's Pro scores
//                                  are final
//
// Safety rules built in:
//   - Each email is sent ONCE per round (checked against scheduled_email_log,
//     and a "started" row is written BEFORE any email goes out).
//   - Daily runs that find nothing to do write nothing to the log, so the
//     Scheduled Emails page is not flooded with "skipped" rows.
//   - A logged-in ADMIN visiting a cron URL in the browser never emails
//     players. It sends ONE "[TEST]" email to the admin only, ignores the
//     timing rules, and writes no log row.

import { NextResponse } from "next/server";
import { Resend } from "resend";
import { createClient } from "@/app/lib/supabase/server";
import { createAdminClient } from "@/app/lib/supabase/admin";
import { getAllPlayerEmails } from "@/app/lib/email-recipients";
import {
  wrapEmailHtml,
  standardEmailHeaders,
  escapeHtml,
  emailInfoCard,
  emailCallout,
  emailPicksClose,
} from "@/app/lib/email-template";
import { delay, EMAIL_SEND_DELAY_MS } from "@/app/lib/email-send-delay";
import { formatSeriesName } from "@/app/lib/series-finale";

// ---------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------

export const PRO_SEASON = 2027;

export const PRO_LOCK_EMAIL_TYPE = "pro_transfers_close_reminder";
export const PRO_NUDGE_EMAIL_TYPE = "pro_build_team_nudge";
export const PRO_RESULTS_EMAIL_TYPE = "pro_round_results";

const FROM = "MX Gatepicks <notifications@mxgatepicks.com>";
const SITE = "https://www.mxgatepicks.com";

const SALARY_CAP = 31.0;
const FACTORY_TOKEN_LIMIT = 3;
const CHALLENGER_TOKEN_LIMIT = 5;

// Each cron runs ONCE A DAY (Vercel Hobby plan limit), so each window below
// is 24 hours wide — exactly one daily run lands inside it for any close time.
// The lock reminder goes out on the morning of close day (cron 08:00 Brisbane),
// well away from the existing "picks close in 6 hours" email.
const LOCK_REMINDER_MIN_HOURS_BEFORE_CLOSE = 3;
const LOCK_REMINDER_MAX_HOURS_BEFORE_CLOSE = 27;
const LOCK_REMINDER_FIRST_HOUR = 7; // Brisbane, inclusive
const LOCK_REMINDER_LAST_HOUR = 21; // Brisbane, inclusive

// The nudge is only sent for the first few rounds of the Pro season.
const NUDGE_MAX_COMPLETED_ROUNDS = 3;

// Results wait this long after the LAST score calculation, so an admin
// correction/recalculation right after publishing doesn't email wrong numbers.
// (The results cron runs once a day at 19:00 Brisbane.)
const RESULTS_SETTLE_MINUTES = 60;

const resend = new Resend(process.env.RESEND_API_KEY);

// ---------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------

export type AdminClient = ReturnType<typeof createAdminClient>;

type Player = { id: string; email: string; display_name: string | null };

type EventRow = {
  id: string;
  venue: string;
  series: string;
  season: number;
  round_number: number;
  picks_close_at: string;
  race_date: string;
  status: string;
  entry_list_stage: string | null;
  final_entry_imported_at: string | null;
};

type TeamRow = {
  id: string;
  user_id: string;
  team_name: string | null;
  manufacturer: string | null;
};

type Message = { to: string; subject: string; html: string };

type Caller =
  | { kind: "cron" }
  | {
      kind: "admin";
      userId: string;
      email: string | null;
      displayName: string | null;
    };

type RunResult = Record<string, unknown>;

type ScoreRow = {
  team_id: string;
  event_id: string;
  rider_points_total: number | null;
  manufacturer_bonus: number | null;
  total_points: number | null;
  calculated_at: string | null;
};

const EVENT_COLUMNS =
  "id, venue, series, season, round_number, picks_close_at, race_date, status, entry_list_stage, final_entry_imported_at";

// ---------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------

const money = (n: number) => `$${n.toFixed(2)}M`;

function ordinal(n: number): string {
  const lastTwo = n % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return `${n}th`;
  const last = n % 10;
  if (last === 1) return `${n}st`;
  if (last === 2) return `${n}nd`;
  if (last === 3) return `${n}rd`;
  return `${n}th`;
}

function brisbaneHour(date = new Date()): number {
  return Number(
    new Intl.DateTimeFormat("en-AU", {
      hour: "numeric",
      hourCycle: "h23",
      timeZone: "Australia/Brisbane",
    }).format(date)
  );
}

function closeLabel(iso: string): string {
  return new Intl.DateTimeFormat("en-AU", {
    dateStyle: "full",
    timeStyle: "short",
    timeZone: "Australia/Brisbane",
  }).format(new Date(iso));
}

function eyebrowFor(event: EventRow): string {
  return `MX Gatepicks Pro · ${event.season} ${formatSeriesName(event.series)} · Round ${event.round_number}`;
}

// Monday 00:00 UTC of the week containing `date` — same rule as the
// transfer window in app/pro/lib/transferWindow.ts.
function mondayOfWeek(date: Date): Date {
  const d = new Date(date);
  const day = d.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diff);
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

function dedupePlayers(players: Player[]): Player[] {
  const seen = new Set<string>();
  return players.filter((p) => {
    const key = p.email.trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// Supabase returns at most ~1000 rows and long .in() lists make long URLs,
// so big lookups go through this in chunks of 100.
async function fetchInChunks<T>(
  ids: string[],
  run: (
    chunk: string[]
  ) => PromiseLike<{ data: unknown; error: { message: string } | null }>
): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await run(ids.slice(i, i + 100));
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as T[]));
  }
  return out;
}

// ---------------------------------------------------------------------
// Auth, logging, sending
// ---------------------------------------------------------------------

async function getCaller(request: Request): Promise<Caller | null> {
  const secret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");

  if (secret && authHeader === `Bearer ${secret}`) {
    return { kind: "cron" };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;

    const { data: profile } = await supabase
      .from("profiles")
      .select("role, display_name")
      .eq("id", user.id)
      .single();

    if (profile?.role !== "admin") return null;

    return {
      kind: "admin",
      userId: user.id,
      email: user.email ?? null,
      displayName: profile.display_name ?? null,
    };
  } catch {
    return null;
  }
}

async function logRow(
  supabase: AdminClient,
  emailType: string,
  status: string,
  message: string,
  extra?: { eventId?: string; recipientsCount?: number; failedCount?: number }
) {
  const { error } = await supabase.from("scheduled_email_log").insert({
    email_type: emailType,
    status,
    event_id: extra?.eventId ?? null,
    recipients_count: extra?.recipientsCount ?? null,
    failed_count: extra?.failedCount ?? null,
    message,
  });

  if (error) {
    console.error(`${emailType}: failed to write log row:`, error);
  }
}

async function alreadyHandled(
  supabase: AdminClient,
  emailType: string,
  eventId: string
): Promise<boolean> {
  const { data, error } = await supabase
    .from("scheduled_email_log")
    .select("status")
    .eq("email_type", emailType)
    .eq("event_id", eventId)
    .in("status", ["started", "sent"])
    .limit(1);

  if (error) throw new Error(error.message);
  return Boolean(data && data.length > 0);
}

async function sendOne(message: Message): Promise<boolean> {
  try {
    const result = await resend.emails.send({
      from: FROM,
      to: message.to,
      subject: message.subject,
      html: message.html,
      headers: standardEmailHeaders,
    });
    if (result.error) {
      console.error(`Resend error for ${message.to}:`, result.error);
      return false;
    }
    return true;
  } catch (err) {
    console.error(`Failed to email ${message.to}:`, err);
    return false;
  }
}

// Admin = test (one email to the admin, nothing logged).
// Cron  = real (log "started", send to everyone, log "sent").
async function deliver(
  supabase: AdminClient,
  caller: Caller,
  emailType: string,
  event: EventRow,
  messages: Message[],
  label: string
): Promise<RunResult> {
  if (caller.kind === "admin") {
    const first = messages[0];
    if (!first) return { test: true, message: "Nothing to send." };

    const ok = await sendOne({
      ...first,
      subject: `[TEST] ${first.subject}`,
    });

    return {
      test: true,
      sentTo: first.to,
      subject: first.subject,
      message: ok
        ? `TEST email sent to ${first.to}. No players were emailed and nothing was logged.`
        : "TEST email failed to send — check the Resend and Vercel logs.",
    };
  }

  if (messages.length === 0) {
    return { message: "No recipients — nothing sent." };
  }

  // Written BEFORE sending so an overlapping run can never send twice.
  await logRow(
    supabase,
    emailType,
    "started",
    `${label} started for ${messages.length} players.`,
    { eventId: event.id, recipientsCount: messages.length }
  );

  let sent = 0;
  const failed: string[] = [];

  for (const message of messages) {
    if (await sendOne(message)) {
      sent += 1;
    } else {
      failed.push(message.to);
    }
    await delay(EMAIL_SEND_DELAY_MS);
  }

  const summary = `${label} sent to ${sent} of ${messages.length} players.`;

  await logRow(supabase, emailType, "sent", summary, {
    eventId: event.id,
    recipientsCount: sent,
    failedCount: failed.length,
  });

  return { message: summary, failedEmails: failed };
}

// ---------------------------------------------------------------------
// Data loading
// ---------------------------------------------------------------------

async function loadEvent(
  supabase: AdminClient,
  includeUpcoming: boolean
): Promise<EventRow | null> {
  const statuses = includeUpcoming ? ["open", "upcoming"] : ["open"];

  for (const status of statuses) {
    const { data, error } = await supabase
      .from("events")
      .select(EVENT_COLUMNS)
      .eq("status", status)
      .order("race_date", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (data) return data as EventRow;
  }

  return null;
}

async function loadTeams(supabase: AdminClient): Promise<TeamRow[]> {
  const { data, error } = await supabase
    .from("pro_teams")
    .select("id, user_id, team_name, manufacturer")
    .eq("season", PRO_SEASON);

  if (error) throw new Error(error.message);
  return (data ?? []) as TeamRow[];
}

async function loadPlayers(supabase: AdminClient): Promise<Player[]> {
  const everyone = (await getAllPlayerEmails(supabase)) as Player[];
  return dedupePlayers(everyone);
}

// Reads every score row for the season, paging past Supabase's
// 1000-row default limit.
async function loadAllScores(supabase: AdminClient): Promise<ScoreRow[]> {
  const rows: ScoreRow[] = [];

  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("pro_team_round_scores")
      .select(
        "team_id, event_id, rider_points_total, manufacturer_bonus, total_points, calculated_at"
      )
      .eq("season", PRO_SEASON)
      .order("id", { ascending: true })
      .range(from, from + 999);

    if (error) throw new Error(error.message);

    const page = (data ?? []) as ScoreRow[];
    rows.push(...page);
    if (page.length < 1000) break;
  }

  return rows;
}

function adminAsPlayer(caller: Caller): Player | null {
  if (caller.kind !== "admin" || !caller.email) return null;
  return {
    id: caller.userId,
    email: caller.email,
    display_name: caller.displayName,
  };
}

// ---------------------------------------------------------------------
// 1. TRANSFERS CLOSE REMINDER
// ---------------------------------------------------------------------

type RosterRider = {
  riderId: string;
  name: string;
  classification: string;
  salary: number | null;
  injuredFreeTransfer: boolean;
};

export async function runProLockReminder(
  supabase: AdminClient,
  caller: Caller
): Promise<RunResult> {
  const test = caller.kind === "admin";

  const event = await loadEvent(supabase, test);
  if (!event) return { message: "No open event." };

  if (!test) {
    if (event.season !== PRO_SEASON) {
      return { message: "Not a Pro season event — skipping." };
    }

    const hoursToClose =
      (new Date(event.picks_close_at).getTime() - Date.now()) / 3_600_000;

    if (
      hoursToClose < LOCK_REMINDER_MIN_HOURS_BEFORE_CLOSE ||
      hoursToClose > LOCK_REMINDER_MAX_HOURS_BEFORE_CLOSE
    ) {
      return { message: "Not inside the reminder window — skipping." };
    }

    const hour = brisbaneHour();
    if (hour < LOCK_REMINDER_FIRST_HOUR || hour > LOCK_REMINDER_LAST_HOUR) {
      return { message: "Outside the 7am–9pm Brisbane sending hours." };
    }

    if (await alreadyHandled(supabase, PRO_LOCK_EMAIL_TYPE, event.id)) {
      return { message: "Already sent for this round." };
    }
  }

  const teams = await loadTeams(supabase);
  if (teams.length === 0) return { message: "No Pro teams yet." };

  const players = await loadPlayers(supabase);
  const playerById = new Map(players.map((p) => [p.id, p]));

  // Who gets one: every team owner (cron), or just the admin (test).
  let pairs: { team: TeamRow; player: Player }[] = [];

  if (test) {
    const admin = adminAsPlayer(caller);
    if (!admin) return { test: true, message: "Your admin account has no email address." };
    const team = teams.find((t) => t.user_id === admin.id) ?? teams[0];
    pairs = [{ team, player: admin }];
  } else {
    for (const team of teams) {
      const player = playerById.get(team.user_id);
      if (player) pairs.push({ team, player });
    }
  }

  if (pairs.length === 0) return { message: "No team owners with email addresses." };

  const teamIds = pairs.map((p) => p.team.id);

  const links = await fetchInChunks<{
    team_id: string;
    rider_id: string;
    classification_at_time: string | null;
  }>(teamIds, (ids) =>
    supabase
      .from("pro_team_riders")
      .select("team_id, rider_id, classification_at_time")
      .in("team_id", ids)
      .is("removed_at", null)
  );

  const riderIds = Array.from(new Set(links.map((l) => l.rider_id)));

  const riders = await fetchInChunks<{ id: string; full_name: string }>(
    riderIds,
    (ids) => supabase.from("riders").select("id, full_name").in("id", ids)
  );

  const seasons = await fetchInChunks<{
    rider_id: string;
    current_salary: number | null;
    injury_transfer_eligible: boolean | null;
  }>(riderIds, (ids) =>
    supabase
      .from("pro_rider_seasons")
      .select("rider_id, current_salary, injury_transfer_eligible")
      .eq("season", PRO_SEASON)
      .in("rider_id", ids)
  );

  const transfers = await fetchInChunks<{
    team_id: string;
    factory_tokens_used: number | null;
    challenger_tokens_used: number | null;
  }>(teamIds, (ids) =>
    supabase
      .from("pro_transfers")
      .select("team_id, factory_tokens_used, challenger_tokens_used")
      .eq("season", PRO_SEASON)
      .eq("is_free_transfer", false)
      .in("team_id", ids)
  );

  // Entry list is only a reliable warning once the FINAL list is in.
  const finalListImported =
    event.entry_list_stage === "final" || Boolean(event.final_entry_imported_at);

  let confirmedRiders: Set<string> | null = null;

  if (finalListImported) {
    const { data: entries, error: entriesError } = await supabase
      .from("event_entries")
      .select("rider_id")
      .eq("event_id", event.id)
      .eq("confirmed", true);

    if (entriesError) throw new Error(entriesError.message);

    confirmedRiders = new Set(
      ((entries ?? []) as { rider_id: string }[]).map((e) => e.rider_id)
    );
  }

  const nameById = new Map(riders.map((r) => [r.id, r.full_name]));
  const seasonById = new Map(seasons.map((s) => [s.rider_id, s]));

  const messages: Message[] = pairs.map(({ team, player }) => {
    const roster: RosterRider[] = links
      .filter((l) => l.team_id === team.id)
      .map((l) => {
        const season = seasonById.get(l.rider_id);
        return {
          riderId: l.rider_id,
          name: nameById.get(l.rider_id) ?? "Unknown rider",
          classification: l.classification_at_time ?? "",
          salary: season?.current_salary ?? null,
          injuredFreeTransfer: Boolean(season?.injury_transfer_eligible),
        };
      });

    const teamTransfers = transfers.filter((t) => t.team_id === team.id);
    const factoryUsed = teamTransfers.reduce(
      (sum, t) => sum + (t.factory_tokens_used ?? 0),
      0
    );
    const challengerUsed = teamTransfers.reduce(
      (sum, t) => sum + (t.challenger_tokens_used ?? 0),
      0
    );

    return {
      to: player.email,
      subject: `Pro transfers close soon — ${event.venue}`,
      html: buildLockEmail({
        player,
        team,
        event,
        roster,
        confirmedRiders,
        factoryLeft: Math.max(0, FACTORY_TOKEN_LIMIT - factoryUsed),
        challengerLeft: Math.max(0, CHALLENGER_TOKEN_LIMIT - challengerUsed),
      }),
    };
  });

  return deliver(
    supabase,
    caller,
    PRO_LOCK_EMAIL_TYPE,
    event,
    messages,
    "Pro transfers-close reminder"
  );
}

function buildLockEmail(input: {
  player: Player;
  team: TeamRow;
  event: EventRow;
  roster: RosterRider[];
  confirmedRiders: Set<string> | null;
  factoryLeft: number;
  challengerLeft: number;
}): string {
  const { player, team, event, roster, confirmedRiders } = input;

  const teamName = escapeHtml(team.team_name || "your team");
  const teamValue = roster.reduce((sum, r) => sum + (r.salary ?? 0), 0);

  const warnings: string[] = [];

  if (roster.length === 0) {
    warnings.push(
      "Your team has no riders yet. Add riders before picks close or it won't score this round."
    );
  }

  if (confirmedRiders) {
    for (const rider of roster) {
      if (!confirmedRiders.has(rider.riderId)) {
        warnings.push(
          `${escapeHtml(rider.name)} is not on the confirmed entry list.`
        );
      }
    }
  }

  for (const rider of roster) {
    if (rider.injuredFreeTransfer) {
      warnings.push(
        `${escapeHtml(rider.name)} is injured — a free transfer is available.`
      );
    }
  }

  const rosterLines = roster
    .map((r) => {
      const tag = r.classification
        ? ` <span style="color:#71717a;">· ${escapeHtml(
            r.classification.charAt(0).toUpperCase() + r.classification.slice(1)
          )}</span>`
        : "";
      const salary = r.salary == null ? "—" : money(r.salary);
      return `${escapeHtml(r.name)}${tag} — ${salary}`;
    })
    .join("<br />");

  const rosterCard = roster.length
    ? emailInfoCard(
        `${rosterLines}<br /><span style="color:#a1a1aa;">Team value ${money(
          teamValue
        )} of ${money(SALARY_CAP)} cap</span><br /><span style="color:#a1a1aa;">Transfers left: ${
          input.factoryLeft
        } Factory · ${input.challengerLeft} Challenger</span>`
      )
    : "";

  const warningBlock = warnings.length
    ? emailCallout(warnings.join("<br />"))
    : "";

  const bodyHtml = `
    <p>Hi ${escapeHtml(player.display_name ?? "there")},</p>
    <p>
      Transfers for <strong>${escapeHtml(team.team_name || "your Pro team")}</strong>
      close when picks close for <strong>${escapeHtml(event.venue)}</strong>.
      If you're happy with your team, you don't need to do anything.
    </p>
    ${emailPicksClose(closeLabel(event.picks_close_at))}
    ${warningBlock}
    ${rosterCard}
  `;

  return wrapEmailHtml({
    headline: "Pro transfers close soon",
    eyebrow: eyebrowFor(event),
    bodyHtml,
    ctaText: "Check Your Team",
    ctaHref: `${SITE}/pro/team`,
    preheaderText: `Transfers for ${event.venue} close soon — check ${teamName}`,
  });
}

// ---------------------------------------------------------------------
// 2. BUILD-YOUR-TEAM NUDGE
// ---------------------------------------------------------------------

export async function runProNudge(
  supabase: AdminClient,
  caller: Caller
): Promise<RunResult> {
  const test = caller.kind === "admin";

  const event = await loadEvent(supabase, test);
  if (!event) return { message: "No open event." };

  if (!test) {
    if (event.season !== PRO_SEASON) {
      return { message: "Not a Pro season event — skipping." };
    }

    const closeMs = new Date(event.picks_close_at).getTime();
    const now = Date.now();
    const windowStartMs = mondayOfWeek(new Date(closeMs)).getTime();

    // From Tuesday of race week, until the final 24 hours.
    if (now < windowStartMs + 24 * 3_600_000) {
      return { message: "Too early in the week — skipping." };
    }
    if (closeMs - now < 24 * 3_600_000) {
      return { message: "Too close to picks closing — skipping." };
    }

    const hour = brisbaneHour();
    if (hour < 10 || hour > 19) {
      return { message: "Outside the 10am–7pm Brisbane sending hours." };
    }

    const { count, error: countError } = await supabase
      .from("events")
      .select("id", { count: "exact", head: true })
      .eq("status", "completed")
      .eq("season", PRO_SEASON);

    if (countError) throw new Error(countError.message);

    if ((count ?? 0) >= NUDGE_MAX_COMPLETED_ROUNDS) {
      return { message: "Past the first rounds — nudge no longer sent." };
    }

    if (await alreadyHandled(supabase, PRO_NUDGE_EMAIL_TYPE, event.id)) {
      return { message: "Already sent for this round." };
    }
  }

  const teams = await loadTeams(supabase);
  const teamOwnerIds = new Set(teams.map((t) => t.user_id));

  let recipients: Player[];

  if (test) {
    const admin = adminAsPlayer(caller);
    if (!admin) return { test: true, message: "Your admin account has no email address." };
    recipients = [admin];
  } else {
    const players = await loadPlayers(supabase);
    recipients = players.filter((p) => !teamOwnerIds.has(p.id));
  }

  const messages: Message[] = recipients.map((player) => ({
    to: player.email,
    subject: `Build your Pro team for ${event.venue}`,
    html: buildNudgeEmail(player, event),
  }));

  return deliver(
    supabase,
    caller,
    PRO_NUDGE_EMAIL_TYPE,
    event,
    messages,
    "Pro build-your-team nudge"
  );
}

function buildNudgeEmail(player: Player, event: EventRow): string {
  const bodyHtml = `
    <p>Hi ${escapeHtml(player.display_name ?? "there")},</p>
    <p>
      <strong>MX Gatepicks Pro</strong> is live and
      <strong>free for the 2027 season</strong>. Build a team within the
      <strong>$31M salary cap</strong> and score points every round,
      alongside your regular picks.
    </p>
    <p>
      You haven't built a team yet. Get yours in before picks close for
      <strong>${escapeHtml(event.venue)}</strong>.
    </p>
    ${emailPicksClose(closeLabel(event.picks_close_at))}
  `;

  return wrapEmailHtml({
    headline: "Build your Pro team",
    eyebrow: eyebrowFor(event),
    bodyHtml,
    ctaText: "Build Your Pro Team",
    ctaHref: `${SITE}/pro/team`,
    preheaderText: `MX Gatepicks Pro is free in 2027 — build your team for ${event.venue}`,
  });
}

// ---------------------------------------------------------------------
// 3. PRO ROUND RESULTS
// ---------------------------------------------------------------------

type ResultsData = {
  team: TeamRow;
  roundPoints: number;
  riderPoints: number;
  manufacturerBonus: number;
  seasonTotal: number;
  rank: number;
  prevRank: number | null;
  teamCount: number;
  winnerName: string;
  winnerPoints: number;
};

// 1 + the number of teams with strictly more points (ties share a rank).
function rankOf(teamId: string, totals: Map<string, number>): number {
  const mine = totals.get(teamId) ?? 0;
  let better = 0;
  for (const [id, total] of totals) {
    if (id !== teamId && total > mine) better += 1;
  }
  return better + 1;
}

function computeResults(
  event: EventRow,
  teams: TeamRow[],
  scores: ScoreRow[]
): Map<string, ResultsData> {
  const totals = new Map<string, number>();
  const prevTotals = new Map<string, number>();
  const thisRound = new Map<string, ScoreRow>();
  let hasPrevRounds = false;

  for (const team of teams) {
    totals.set(team.id, 0);
    prevTotals.set(team.id, 0);
  }

  for (const row of scores) {
    if (!totals.has(row.team_id)) continue;
    const points = row.total_points ?? 0;

    totals.set(row.team_id, (totals.get(row.team_id) ?? 0) + points);

    if (row.event_id === event.id) {
      thisRound.set(row.team_id, row);
    } else {
      hasPrevRounds = true;
      prevTotals.set(row.team_id, (prevTotals.get(row.team_id) ?? 0) + points);
    }
  }

  let winnerName = "—";
  let winnerPoints = -1;
  for (const team of teams) {
    const row = thisRound.get(team.id);
    if (row && (row.total_points ?? 0) > winnerPoints) {
      winnerPoints = row.total_points ?? 0;
      winnerName = team.team_name || "Unnamed Team";
    }
  }

  const out = new Map<string, ResultsData>();

  for (const team of teams) {
    const row = thisRound.get(team.id);
    if (!row) continue; // no score row for this round → nothing to report

    out.set(team.id, {
      team,
      roundPoints: row.total_points ?? 0,
      riderPoints: row.rider_points_total ?? 0,
      manufacturerBonus: row.manufacturer_bonus ?? 0,
      seasonTotal: totals.get(team.id) ?? 0,
      rank: rankOf(team.id, totals),
      prevRank: hasPrevRounds ? rankOf(team.id, prevTotals) : null,
      teamCount: teams.length,
      winnerName,
      winnerPoints: Math.max(0, winnerPoints),
    });
  }

  return out;
}

export async function runProResults(
  supabase: AdminClient,
  caller: Caller
): Promise<RunResult> {
  const test = caller.kind === "admin";

  if (!test) {
    const hour = brisbaneHour();
    if (hour < 7 || hour > 21) {
      return { message: "Outside the 7am–10pm Brisbane sending hours." };
    }
  }

  // Candidate rounds: completed Pro-season events.
  const cutoff = new Date(Date.now() - 10 * 86_400_000)
    .toISOString()
    .slice(0, 10);

  let query = supabase
    .from("events")
    .select(EVENT_COLUMNS)
    .eq("status", "completed")
    .eq("season", PRO_SEASON)
    .order("race_date", { ascending: test ? false : true });

  if (!test) query = query.gte("race_date", cutoff);

  const { data: eventData, error: eventError } = await query;
  if (eventError) throw new Error(eventError.message);

  const candidates = (eventData ?? []) as EventRow[];

  const teams = await loadTeams(supabase);
  if (teams.length === 0 && !test) return { message: "No Pro teams yet." };

  // Cheap exit for the common case: nothing recent and unsent.
  let event: EventRow | null = null;
  let scores: ScoreRow[] = [];

  if (candidates.length > 0 || !test) {
    const allScores = candidates.length > 0 ? await loadAllScores(supabase) : [];

    for (const candidate of candidates) {
      const rows = allScores.filter((s) => s.event_id === candidate.id);
      if (rows.length === 0) continue; // Pro scores not calculated (yet)

      if (!test) {
        if (await alreadyHandled(supabase, PRO_RESULTS_EMAIL_TYPE, candidate.id)) {
          continue;
        }

        const latestCalc = Math.max(
          ...rows.map((r) =>
            r.calculated_at ? new Date(r.calculated_at).getTime() : 0
          )
        );

        if (Date.now() - latestCalc < RESULTS_SETTLE_MINUTES * 60_000) {
          continue; // still settling — try again on the next daily run
        }
      }

      event = candidate;
      scores = allScores;
      break;
    }
  }

  if (!event) {
    if (!test) return { message: "No finished round waiting for a results email." };

    // TEST with no real scored round yet → send a clearly-labelled SAMPLE.
    const sampleEvent = await loadEvent(supabase, true);
    const admin = adminAsPlayer(caller);
    if (!sampleEvent) return { test: true, message: "No events found to build a sample from." };
    if (!admin) return { test: true, message: "Your admin account has no email address." };

    const team =
      teams.find((t) => t.user_id === admin.id) ??
      teams[0] ?? {
        id: "sample",
        user_id: admin.id,
        team_name: "Your Team",
        manufacturer: null,
      };

    const html = buildResultsEmail(admin, sampleEvent, {
      team,
      roundPoints: 142,
      riderPoints: 130,
      manufacturerBonus: 12,
      seasonTotal: 142,
      rank: 3,
      prevRank: null,
      teamCount: Math.max(teams.length, 24),
      winnerName: "Sample Winner",
      winnerPoints: 160,
    });

    return deliver(
      supabase,
      caller,
      PRO_RESULTS_EMAIL_TYPE,
      sampleEvent,
      [
        {
          to: admin.email,
          subject: `Your Pro result — ${sampleEvent.venue} (SAMPLE DATA)`,
          html,
        },
      ],
      "Pro round results"
    );
  }

  const results = computeResults(event, teams, scores);
  const players = await loadPlayers(supabase);
  const playerById = new Map(players.map((p) => [p.id, p]));

  let messages: Message[] = [];

  if (test) {
    const admin = adminAsPlayer(caller);
    if (!admin) return { test: true, message: "Your admin account has no email address." };

    const ownTeam = teams.find((t) => t.user_id === admin.id);
    const data =
      (ownTeam && results.get(ownTeam.id)) ?? Array.from(results.values())[0];

    if (!data) return { test: true, message: "No team results found for that round." };

    messages = [
      {
        to: admin.email,
        subject: `Your Pro result — ${event.venue}: ${data.roundPoints} pts`,
        html: buildResultsEmail(admin, event, data),
      },
    ];
  } else {
    for (const data of results.values()) {
      const player = playerById.get(data.team.user_id);
      if (!player) continue;

      messages.push({
        to: player.email,
        subject: `Your Pro result — ${event.venue}: ${data.roundPoints} pts`,
        html: buildResultsEmail(player, event, data),
      });
    }
  }

  return deliver(
    supabase,
    caller,
    PRO_RESULTS_EMAIL_TYPE,
    event,
    messages,
    "Pro round results"
  );
}

function buildResultsEmail(
  player: Player,
  event: EventRow,
  data: ResultsData
): string {
  const teamName = escapeHtml(data.team.team_name || "Your team");

  let movement = "";
  if (data.prevRank !== null) {
    const diff = data.prevRank - data.rank;
    if (diff > 0) movement = ` <span style="color:#4ade80;">· up ${diff} ${diff === 1 ? "place" : "places"}</span>`;
    else if (diff < 0) movement = ` <span style="color:#f87171;">· down ${-diff} ${-diff === 1 ? "place" : "places"}</span>`;
    else movement = ` <span style="color:#a1a1aa;">· no change</span>`;
  }

  const bonusNote =
    data.manufacturerBonus > 0
      ? ` <span style="color:#71717a;">(riders ${data.riderPoints} + manufacturer bonus ${data.manufacturerBonus})</span>`
      : "";

  const card = emailInfoCard(
    `Round points: <strong>${data.roundPoints}</strong>${bonusNote}<br />` +
      `Season total: <strong>${data.seasonTotal}</strong><br />` +
      `Leaderboard: <strong>${ordinal(data.rank)}</strong> of ${data.teamCount}${movement}<br />` +
      `Round winner: ${escapeHtml(data.winnerName)} — ${data.winnerPoints} pts`
  );

  const bodyHtml = `
    <p>Hi ${escapeHtml(player.display_name ?? "there")},</p>
    <p>
      Here's how <strong>${teamName}</strong> went at
      <strong>${escapeHtml(event.venue)}</strong>.
    </p>
    ${card}
  `;

  return wrapEmailHtml({
    headline: "Pro round results",
    eyebrow: eyebrowFor(event),
    bodyHtml,
    ctaText: "View Pro Leaderboard",
    ctaHref: `${SITE}/pro/leaderboard`,
    preheaderText: `${data.roundPoints} points at ${event.venue} — you're ${ordinal(data.rank)} on the Pro leaderboard`,
  });
}

// ---------------------------------------------------------------------
// Route wrapper
// ---------------------------------------------------------------------

export async function handleProCron(
  request: Request,
  emailType: string,
  run: (supabase: AdminClient, caller: Caller) => Promise<RunResult>
) {
  const caller = await getCaller(request);

  if (!caller) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Service-role client — a cron job has no logged-in user, and the
  // Pro tables are protected by RLS (same reason as the other cron routes).
  const supabase = createAdminClient();

  try {
    return NextResponse.json(await run(supabase, caller));
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error(`${emailType}: run failed:`, err);

    if (caller.kind === "cron") {
      await logRow(supabase, emailType, "error", message);
    }

    return NextResponse.json({ error: message }, { status: 500 });
  }
}