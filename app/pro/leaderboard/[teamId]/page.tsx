import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/app/lib/supabase/server";
import { createAdminClient } from "@/app/lib/supabase/admin";
import Navbar from "@/app/components/Navbar";
import PendingSpinner from "@/app/components/PendingSpinner";
import SeasonProgression from "@/app/pro/team/SeasonProgression";
import { getTeamRankHistory } from "@/app/pro/lib/leagueRankHistory";

const SEASON = 2027;

type EventRow = {
  id: string;
  round_number: number;
  venue: string;
  series: string;
  race_date: string;
  picks_close_at: string;
};

type RiderRef = { full_name: string; race_number: number | null };

type RosterRow = {
  rider_id: string;
  classification_at_time: string;
  purchase_price: number;
  added_at: string;
  removed_at: string | null;
  riders: RiderRef | RiderRef[] | null;
};

type TeamScoreRow = {
  event_id: string;
  rider_points_total: number;
  manufacturer_bonus: number;
  total_points: number;
};

type RiderScoreRow = {
  event_id: string;
  rider_id: string;
  total_points: number;
};

function formatDateTime(date: string) {
  return new Intl.DateTimeFormat("en-AU", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Australia/Brisbane",
  }).format(new Date(date));
}

function getPositionLabel(position: number) {
  const lastTwo = position % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return `${position}th`;
  const last = position % 10;
  if (last === 1) return `${position}st`;
  if (last === 2) return `${position}nd`;
  if (last === 3) return `${position}rd`;
  return `${position}th`;
}

function getInitials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

function riderInfo(row: RosterRow): RiderRef {
  const info = Array.isArray(row.riders) ? row.riders[0] : row.riders;
  return info ?? { full_name: "Unknown rider", race_number: null };
}

// The roster exactly as it stood at a moment in time (a lock).
function rosterAt(rows: RosterRow[], atIso: string) {
  const t = new Date(atIso).getTime();
  return rows
    .filter(
      (r) =>
        new Date(r.added_at).getTime() <= t &&
        (!r.removed_at || new Date(r.removed_at).getTime() > t)
    )
    .sort((a, b) => {
      if (a.classification_at_time !== b.classification_at_time) {
        return a.classification_at_time === "factory" ? -1 : 1;
      }
      return riderInfo(a).full_name.localeCompare(riderInfo(b).full_name);
    });
}

function RiderCard({
  row,
  points,
}: {
  row: RosterRow;
  points: number | null;
}) {
  const info = riderInfo(row);
  const scored = points !== null;
  const hit = scored && points > 0;

  return (
    <div
      className={`rounded-xl border px-3 py-2 ${
        hit
          ? "border-green-500/40 bg-green-500/10"
          : "border-neutral-800 bg-black/30"
      }`}
    >
      <p
        className={`text-[10px] font-black uppercase tracking-widest ${
          row.classification_at_time === "factory"
            ? "text-neutral-400"
            : "text-orange-400"
        }`}
      >
        {row.classification_at_time}
      </p>
      <p className="mt-0.5 truncate text-sm font-bold text-white">
        {info.full_name}
      </p>
      <p
        className={`mt-0.5 text-xs font-black ${
          hit ? "text-green-400" : "text-neutral-500"
        }`}
      >
        {scored ? `+${points}` : "—"}
      </p>
    </div>
  );
}

export default async function ProTeamProfilePage({
  params,
}: {
  params: Promise<{ teamId: string }>;
}) {
  const { teamId } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: team } = await supabase
    .from("pro_teams")
    .select("id, user_id, team_name, manufacturer")
    .eq("id", teamId)
    .eq("season", SEASON)
    .maybeSingle();

  if (!team) {
    notFound();
  }

  const { data: profile } = await supabase
    .from("public_profiles")
    .select("id, display_name, avatar_url")
    .eq("id", team.user_id)
    .maybeSingle();

  const managerName = profile?.display_name ?? "Unknown";
  const teamName = team.team_name || managerName || "Unnamed Team";
  const isYou = team.user_id === user.id;

  const { data: eventData } = await supabase
    .from("events")
    .select("id, round_number, venue, series, race_date, picks_close_at")
    .eq("season", SEASON)
    .order("race_date", { ascending: true });

  const events = (eventData ?? []) as EventRow[];
  const nowMs = Date.now();

  // A round is "locked" once its picks have closed. Teams are only ever
  // shown as they were at a lock — never the live, still-editable roster.
  const lockedEvents = events.filter(
    (e) => new Date(e.picks_close_at).getTime() <= nowMs
  );

  const header = (
    <>
      <Link
        href="/pro/leaderboard"
        className="inline-block text-sm font-bold text-neutral-400 transition hover:text-orange-500"
      >
        ← Back to Pro Leaderboard
        <PendingSpinner />
      </Link>

      <section className="mt-6 overflow-hidden rounded-3xl border border-neutral-800 bg-neutral-900">
        <div className="bg-black/30 p-6 sm:p-8">
          <p className="text-xs font-black uppercase tracking-[0.35em] text-orange-500">
            MX Gatepicks Pro · {SEASON}
          </p>

          <div className="mt-5 flex items-center gap-5">
            {profile?.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={profile.avatar_url}
                alt={managerName}
                className="h-20 w-20 rounded-2xl object-cover"
              />
            ) : (
              <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-orange-500 text-2xl font-black text-black">
                {getInitials(teamName) || "PT"}
              </div>
            )}

            <div className="min-w-0">
              <h1 className="truncate text-3xl font-black uppercase tracking-tight sm:text-5xl">
                {teamName}
              </h1>
              <p className="mt-2 text-sm text-neutral-400">
                Managed by {managerName}
                {isYou && (
                  <span className="ml-2 rounded-full bg-orange-500 px-2 py-0.5 text-[10px] font-black uppercase text-black">
                    You
                  </span>
                )}
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );

  // Before the first lock: nothing about the lineup is shown.
  if (lockedEvents.length === 0) {
    const firstEvent = events[0] ?? null;

    return (
      <main className="min-h-screen bg-black px-4 py-10 text-white sm:px-6">
        <div className="mx-auto max-w-7xl">
          <Navbar />
        </div>
        <div className="mx-auto mt-8 max-w-3xl">
          {header}

          <section className="mt-6 rounded-3xl border border-orange-500/30 bg-orange-500/10 p-8 text-center">
            <p className="text-3xl">🔒</p>
            <h2 className="mt-3 text-xl font-black uppercase">
              Teams are revealed when picks lock
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-neutral-300">
              Everyone can keep changing their team until picks close, so
              lineups stay hidden until then
              {firstEvent
                ? ` — Round 1 (${firstEvent.venue}) locks ${formatDateTime(
                    firstEvent.picks_close_at
                  )}.`
                : "."}
            </p>
          </section>
        </div>
      </main>
    );
  }

  // Everything below reads other players' rosters, which normal player
  // permissions don't allow — so it uses the server-only client, scoped
  // to THIS team, and only ever shows data as of a lock.
  const admin = createAdminClient();

  const { data: rosterData } = await admin
    .from("pro_team_riders")
    .select(
      "rider_id, classification_at_time, purchase_price, added_at, removed_at, riders(full_name, race_number)"
    )
    .eq("team_id", team.id);

  const rosterRows = (rosterData ?? []) as RosterRow[];

  const { data: teamScoreData } = await admin
    .from("pro_team_round_scores")
    .select("event_id, rider_points_total, manufacturer_bonus, total_points")
    .eq("team_id", team.id);

  const teamScores = new Map<string, TeamScoreRow>(
    ((teamScoreData ?? []) as TeamScoreRow[]).map((s) => [s.event_id, s])
  );

  const lockedIds = lockedEvents.map((e) => e.id);
  const teamRiderIds = Array.from(new Set(rosterRows.map((r) => r.rider_id)));

  const riderPoints = new Map<string, number>();
  if (teamRiderIds.length > 0) {
    const { data: riderScoreData } = await admin
      .from("pro_round_scores")
      .select("event_id, rider_id, total_points")
      .in("event_id", lockedIds)
      .in("rider_id", teamRiderIds);

    for (const row of (riderScoreData ?? []) as RiderScoreRow[]) {
      riderPoints.set(`${row.event_id}:${row.rider_id}`, row.total_points);
    }
  }

  const rankHistory = await getTeamRankHistory(team.id, SEASON);
  const lastRank =
    rankHistory.length > 0 ? rankHistory[rankHistory.length - 1] : null;

  const scoredRounds = Array.from(teamScores.values());
  const bestRound = Math.max(0, ...scoredRounds.map((s) => s.total_points));
  const totalPoints = lastRank?.cumulativePoints ?? 0;

  const latestLock = lockedEvents[lockedEvents.length - 1];
  const currentLineup = rosterAt(rosterRows, latestLock.picks_close_at);
  const currentSalaryTotal = currentLineup.reduce(
    (sum, r) => sum + r.purchase_price,
    0
  );

  // Newest round first for the history list.
  const roundsNewestFirst = [...lockedEvents].reverse();

  function changesBefore(event: EventRow) {
    const idx = lockedEvents.findIndex((e) => e.id === event.id);
    // Changes before the first lock were pre-season edits — not shown.
    if (idx <= 0) return [];

    const from = new Date(lockedEvents[idx - 1].picks_close_at).getTime();
    const to = new Date(event.picks_close_at).getTime();

    const groups = new Map<string, { out: RosterRow[]; in: RosterRow[] }>();
    const touch = (key: string) => {
      if (!groups.has(key)) groups.set(key, { out: [], in: [] });
      return groups.get(key)!;
    };

    for (const r of rosterRows) {
      const addedMs = new Date(r.added_at).getTime();
      if (addedMs > from && addedMs <= to) touch(r.added_at).in.push(r);

      if (r.removed_at) {
        const removedMs = new Date(r.removed_at).getTime();
        if (removedMs > from && removedMs <= to) touch(r.removed_at).out.push(r);
      }
    }

    return Array.from(groups.entries())
      .sort((a, b) => new Date(a[0]).getTime() - new Date(b[0]).getTime())
      .map(([, g]) => g);
  }

  return (
    <main className="min-h-screen bg-black px-4 py-10 text-white sm:px-6">
      <div className="mx-auto max-w-7xl">
        <Navbar />
      </div>

      <div className="mx-auto mt-8 max-w-3xl">
        {header}

        <section className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-neutral-800 bg-neutral-800 sm:grid-cols-4">
          <div className="bg-neutral-900 p-5">
            <p className="text-xs font-bold uppercase tracking-widest text-neutral-500">
              Position
            </p>
            <p className="mt-2 text-2xl font-black">
              {lastRank ? getPositionLabel(lastRank.rank) : "—"}
            </p>
            {lastRank && (
              <p className="mt-1 text-xs text-neutral-600">
                of {lastRank.leagueSize}
              </p>
            )}
          </div>
          <div className="bg-neutral-900 p-5">
            <p className="text-xs font-bold uppercase tracking-widest text-neutral-500">
              Total Points
            </p>
            <p className="mt-2 text-2xl font-black text-orange-500">{totalPoints}</p>
          </div>
          <div className="bg-neutral-900 p-5">
            <p className="text-xs font-bold uppercase tracking-widest text-neutral-500">
              Rounds
            </p>
            <p className="mt-2 text-2xl font-black">{scoredRounds.length}</p>
          </div>
          <div className="bg-neutral-900 p-5">
            <p className="text-xs font-bold uppercase tracking-widest text-neutral-500">
              Best Round
            </p>
            <p className="mt-2 text-2xl font-black">{bestRound} pts</p>
          </div>
        </section>

        <section className="mt-6 overflow-hidden rounded-3xl border border-orange-500/40 bg-neutral-900">
          <div className="border-b border-neutral-800 bg-orange-500/10 px-6 py-5">
            <p className="text-xs font-black uppercase tracking-[0.3em] text-orange-500">
              Current Lineup
            </p>
            <h2 className="mt-2 text-xl font-black uppercase">
              Locked for {latestLock.venue}
            </h2>
            <p className="mt-1 text-xs text-neutral-400">
              Round {latestLock.round_number} · locked{" "}
              {formatDateTime(latestLock.picks_close_at)} ·{" "}
              {team.manufacturer ?? "—"} · ${currentSalaryTotal.toFixed(1)}M
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 p-4 sm:grid-cols-5">
            {currentLineup.map((row) => (
              <RiderCard
                key={row.rider_id}
                row={row}
                points={
                  teamScores.has(latestLock.id)
                    ? (riderPoints.get(`${latestLock.id}:${row.rider_id}`) ?? 0)
                    : null
                }
              />
            ))}
          </div>

          <p className="border-t border-neutral-800 px-6 py-3 text-xs text-neutral-500">
            Lineups are shown as they were when picks locked. Changes made for
            the next round appear once that round locks.
          </p>
        </section>

        <section className="mt-6 rounded-3xl border border-neutral-800 bg-neutral-950 p-6">
          <p className="text-xs font-black uppercase tracking-widest text-neutral-500">
            Season Progression
          </p>
          <SeasonProgression rounds={rankHistory} />
        </section>

        <section className="mt-6 overflow-hidden rounded-3xl border border-neutral-800 bg-neutral-900">
          <div className="border-b border-neutral-800 bg-black/30 px-6 py-5">
            <h2 className="text-xl font-black uppercase">Round History</h2>
            <p className="mt-1 text-sm text-neutral-500">
              The lineup and points at each locked round.
            </p>
          </div>

          <div className="divide-y divide-neutral-800">
            {roundsNewestFirst.map((event) => {
              const score = teamScores.get(event.id);
              const lineup = rosterAt(rosterRows, event.picks_close_at);
              const changes = changesBefore(event);

              return (
                <article key={event.id} className="px-6 py-5">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-xs font-black uppercase tracking-widest text-orange-500">
                        {event.series} · Round {event.round_number}
                      </p>
                      <h3 className="mt-1 truncate text-lg font-black">
                        {event.venue}
                      </h3>
                    </div>

                    <div className="shrink-0 text-right">
                      {score ? (
                        <>
                          <p className="text-3xl font-black text-orange-500">
                            {score.total_points}
                          </p>
                          <p className="text-xs font-bold uppercase tracking-widest text-neutral-500">
                            Points
                          </p>
                        </>
                      ) : (
                        <p className="text-xs font-bold uppercase tracking-widest text-neutral-500">
                          Awaiting results
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
                    {lineup.map((row) => (
                      <RiderCard
                        key={row.rider_id}
                        row={row}
                        points={
                          score
                            ? (riderPoints.get(`${event.id}:${row.rider_id}`) ?? 0)
                            : null
                        }
                      />
                    ))}
                  </div>

                  {score && (
                    <p className="mt-3 text-xs text-neutral-500">
                      Riders {score.rider_points_total} · Manufacturer bonus{" "}
                      {score.manufacturer_bonus}
                    </p>
                  )}

                  {changes.length > 0 && (
                    <div className="mt-3 rounded-xl border border-neutral-800 bg-black/30 px-4 py-3">
                      <p className="text-[10px] font-black uppercase tracking-widest text-neutral-500">
                        Transfers before this round
                      </p>
                      <ul className="mt-1 space-y-0.5 text-sm">
                        {changes.map((g, i) => (
                          <li key={i} className="text-neutral-300">
                            <span className="text-red-400">
                              {g.out.map((r) => riderInfo(r).full_name).join(", ") || "—"}
                            </span>{" "}
                            →{" "}
                            <span className="text-green-400">
                              {g.in.map((r) => riderInfo(r).full_name).join(", ") || "—"}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      </div>
    </main>
  );
}
