import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/app/lib/supabase/server";
import AdminSubmitButton from "../components/AdminSubmitButton";
import CalculateScoresButton from "../pro-results/CalculateScoresButton";
import { scoreEvent } from "./actions";
import ResultsEntryForm from "./ResultsEntryForm";
import { PRO_SEASON, guessFormat } from "./formats";

type Event = {
  id: string;
  series: string;
  season: number;
  round_number: number;
  venue: string;
  wildcard_position: number;
  status: string;
  race_date: string;
};

type PageProps = {
  searchParams: Promise<{
    event?: string;
    all?: string;
    saved?: string;
    resubmitted?: string;
    recalculated?: string;
    published?: string;
  }>;
};

export default async function AdminResultsPage({ searchParams }: PageProps) {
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

  const { data: eventData, error: eventsError } = await supabase
    .from("events")
    .select("id, series, season, round_number, venue, wildcard_position, status, race_date")
    .order("race_date", { ascending: true });
  if (eventsError) console.error("Event loading error:", eventsError);

  const events = (eventData ?? []) as Event[];
  const showAll = params.all === "1";

  // Only upcoming (not yet published) events — unless "show completed" is
  // ticked, or you've just published the one you're looking at.
  const visibleEvents = events.filter(
    (e) => showAll || e.status !== "completed" || e.id === params.event
  );

  const selectedEvent =
    visibleEvents.find((e) => e.id === params.event) ?? visibleEvents[0];

  let riders: { id: string; label: string }[] = [];
  let existingResult = false;
  let initialFormat = "";
  let proRiderCount = 0;
  let proTeamCount = 0;

  if (selectedEvent) {
    const { data: entryData, error: entriesError } = await supabase
      .from("event_entries")
      .select("rider:riders (id, full_name, race_number, team_name)")
      .eq("event_id", selectedEvent.id)
      .eq("confirmed", true);
    if (entriesError) console.error("Entry-list loading error:", entriesError);

    type R = { id: string; full_name: string; race_number: number | null; team_name: string | null };
    riders = (entryData ?? [])
      .flatMap((entry) => {
        const r = entry.rider as R | R[] | null;
        return Array.isArray(r) ? r : r ? [r] : [];
      })
      .sort(
        (a, b) =>
          (a.race_number ?? Number.MAX_SAFE_INTEGER) - (b.race_number ?? Number.MAX_SAFE_INTEGER)
      )
      .map((r) => ({
        id: r.id,
        label: `#${r.race_number ?? "—"} — ${r.full_name}${r.team_name ? ` — ${r.team_name}` : ""}`,
      }));

    const { data: resultData } = await supabase
      .from("results")
      .select("event_id")
      .eq("event_id", selectedEvent.id)
      .maybeSingle();
    existingResult = Boolean(resultData);

    if (selectedEvent.season >= PRO_SEASON) {
      const { data: cfg } = await supabase
        .from("pro_event_config")
        .select("event_type")
        .eq("event_id", selectedEvent.id)
        .maybeSingle();
      initialFormat = cfg?.event_type ?? guessFormat(selectedEvent.series);

      const { count: rc } = await supabase
        .from("pro_round_scores")
        .select("id", { count: "exact", head: true })
        .eq("event_id", selectedEvent.id);
      proRiderCount = rc ?? 0;

      const { count: tc } = await supabase
        .from("pro_team_round_scores")
        .select("id", { count: "exact", head: true })
        .eq("event_id", selectedEvent.id);
      proTeamCount = tc ?? 0;
    }
  }

  const proAvailable = Boolean(selectedEvent && selectedEvent.season >= PRO_SEASON);

  return (
    <main className="min-h-screen bg-black px-4 py-10 text-white sm:px-6">
      <div className="mx-auto max-w-4xl">
        <Link
          href="/admin"
          className="text-sm font-semibold text-neutral-400 transition hover:text-orange-500"
        >
          ← Back to admin dashboard
        </Link>

        <header className="mt-8">
          <p className="text-xs font-bold uppercase tracking-[0.3em] text-orange-500">
            Race Control
          </p>
          <h1 className="mt-3 text-4xl font-black uppercase sm:text-6xl">Race Results</h1>
          <p className="mt-3 text-sm text-neutral-400">
            One screen for the tipping game and MX Gatepicks Pro.
          </p>
        </header>

        {params.saved === "true" && params.resubmitted !== "true" && (
          <div className="mt-8 rounded-xl border border-green-900 bg-green-950/40 px-5 py-4 text-sm font-semibold text-green-400">
            Results published successfully. Players have been emailed and the round has been
            scored.
          </div>
        )}
        {params.published === "true" && params.resubmitted !== "true" && (
          <div className="mt-8 rounded-xl border border-green-900 bg-green-950/40 px-5 py-4 text-sm font-semibold text-green-400">
            ✓ Published. The tipping game is scored, players have been emailed and the next
            round is open.
            {proRiderCount > 0 && ` Pro: ${proRiderCount} riders and ${proTeamCount} teams scored.`}
          </div>
        )}
        {params.resubmitted === "true" && (
          <div className="mt-8 rounded-xl border border-blue-900 bg-blue-950/40 px-5 py-4 text-sm font-semibold text-blue-400">
            Results updated and rescored. This event was already published, so player emails
            were <strong>not</strong> sent again.
            {proRiderCount > 0 && ` Pro: ${proRiderCount} riders and ${proTeamCount} teams scored.`}
          </div>
        )}
        {params.recalculated === "true" && (
          <div className="mt-8 rounded-xl border border-orange-900 bg-orange-950/40 px-5 py-4 text-sm font-semibold text-orange-400">
            Round scored successfully. The championship standings have been updated.
          </div>
        )}

        {events.length === 0 ? (
          <section className="mt-10 rounded-2xl border border-neutral-800 bg-neutral-950 p-10 text-center">
            <h2 className="text-2xl font-black uppercase">No events found</h2>
            <p className="mt-3 text-sm text-neutral-400">Create an event before entering results.</p>
          </section>
        ) : (
          <>
            <section className="mt-10 rounded-2xl border border-neutral-800 bg-neutral-950 p-6">
              <form method="get" className="flex flex-col gap-4 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <label
                    htmlFor="event"
                    className="text-xs font-semibold uppercase tracking-widest text-neutral-400"
                  >
                    Select Event
                  </label>
                  <select
                    id="event"
                    name="event"
                    defaultValue={selectedEvent?.id}
                    className="mt-2 w-full rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-3 outline-none transition focus:border-orange-500"
                  >
                    {visibleEvents.map((event) => (
                      <option key={event.id} value={event.id}>
                        {event.season} {event.series} · Round {event.round_number} · {event.venue}
                        {event.status === "completed" ? " (published)" : ""}
                      </option>
                    ))}
                  </select>
                  <label className="mt-3 flex items-center gap-2 text-xs text-neutral-400">
                    <input type="checkbox" name="all" value="1" defaultChecked={showAll} />
                    Also show completed events
                  </label>
                </div>
                <button
                  type="submit"
                  className="rounded-xl border border-orange-500 px-6 py-3 font-bold text-orange-500 transition hover:bg-orange-500 hover:text-black"
                >
                  Load Event
                </button>
              </form>
            </section>

            {!selectedEvent ? (
              <section className="mt-8 rounded-2xl border border-neutral-800 bg-neutral-950 p-8 text-center text-sm text-neutral-400">
                No upcoming events. Tick &quot;Also show completed events&quot; to see past rounds.
              </section>
            ) : (
              <section className="mt-8">
                <p className="text-xs font-bold uppercase tracking-widest text-orange-500">
                  {selectedEvent.series} · Round {selectedEvent.round_number}
                </p>
                <h2 className="mt-2 text-3xl font-black uppercase">{selectedEvent.venue}</h2>
                <p className="mt-2 text-sm text-neutral-500">
                  {riders.length} confirmed riders on the tipping entry list
                </p>
                {selectedEvent.status === "completed" && (
                  <p className="mt-3 inline-block rounded-full border border-green-500/40 bg-green-500/10 px-4 py-1 text-xs font-black uppercase tracking-wider text-green-400">
                    ✓ Results already published for this round
                  </p>
                )}

                {riders.length === 0 ? (
                  <div className="mt-8 rounded-xl border border-neutral-800 p-8 text-center">
                    <h3 className="text-xl font-bold">No published entry list</h3>
                    <p className="mt-2 text-sm text-neutral-400">
                      Publish the event entry list before entering results.
                    </p>
                  </div>
                ) : (
                  <>
                    <ResultsEntryForm
                      key={selectedEvent.id}
                      eventId={selectedEvent.id}
                      wildcardPosition={selectedEvent.wildcard_position}
                      proAvailable={proAvailable}
                      initialFormat={initialFormat}
                      riders={riders}
                      alreadyPublished={selectedEvent.status === "completed" || existingResult}
                    />

                    {existingResult && (
                      <section className="mt-10 rounded-2xl border border-neutral-800 bg-neutral-950 p-6">
                        <p className="text-xs font-black uppercase tracking-[0.3em] text-neutral-500">
                          Re-score without changing results
                        </p>
                        <form action={scoreEvent} className="mt-4">
                          <input type="hidden" name="event_id" value={selectedEvent.id} />
                          <AdminSubmitButton
                            pendingText="Recalculating scores…"
                            className="w-full rounded-xl border border-orange-500 px-7 py-4 font-black uppercase text-orange-500 transition hover:bg-orange-500 hover:text-black"
                          >
                            Recalculate tipping scores
                          </AdminSubmitButton>
                        </form>
                        {proAvailable && proRiderCount > 0 && (
                          <div className="mt-4 flex items-center justify-between gap-4">
                            <p className="text-sm text-neutral-400">
                              Pro: {proRiderCount} riders, {proTeamCount} teams scored.
                            </p>
                            <CalculateScoresButton
                              eventId={selectedEvent.id}
                              season={selectedEvent.season}
                            />
                          </div>
                        )}
                      </section>
                    )}
                  </>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}