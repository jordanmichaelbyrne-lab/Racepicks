import { createClient } from "@/app/lib/supabase/server";

export type TransferWindow = {
  // True whenever a swap is allowed — either the normal weekly window
  // (tokens apply) or the pre-season free-edit period.
  isOpen: boolean;
  // True only in the pre-season free-edit period: from the end of the
  // previous season until the Monday of the first race week of the
  // next season. Swaps cost no tokens.
  isPreseason: boolean;
  windowStart: Date | null;
  windowEnd: Date | null;
  eventVenue: string | null;
  eventSeason: number | null;
};

// Finds the Monday of the same week as a given date (matches Monday
// salary adjustment day). Uses UTC day-of-week math to stay
// consistent regardless of server timezone.
function getMondayOfWeek(date: Date): Date {
  const d = new Date(date);
  const day = d.getUTCDay(); // 0 = Sunday, 1 = Monday, ... 6 = Saturday
  const diff = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diff);
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

// The transfer window for the CURRENT round: opens Monday of that
// round's week, closes at the exact same time normal MX Gatepicks picks
// close for that event.
//
// PRE-SEASON RULE: if the next event is the first event of its season
// (no completed events yet in that season), then from now until the
// Monday of that race week, teams can be edited freely — no tokens.
// This runs from the end of one season to the start of the next, every
// year, with no dates hard-coded.
export async function getCurrentTransferWindow(): Promise<TransferWindow> {
  const supabase = await createClient();

  const { data: openEvent } = await supabase
    .from("events")
    .select("venue, picks_close_at, season")
    .eq("status", "open")
    .order("race_date", { ascending: true })
    .limit(1)
    .maybeSingle();

  let event = openEvent;

  if (!event) {
    const { data: upcomingEvent } = await supabase
      .from("events")
      .select("venue, picks_close_at, season")
      .eq("status", "upcoming")
      .order("race_date", { ascending: true })
      .limit(1)
      .maybeSingle();

    event = upcomingEvent;
  }

  if (!event) {
    return {
      isOpen: false,
      isPreseason: false,
      windowStart: null,
      windowEnd: null,
      eventVenue: null,
      eventSeason: null,
    };
  }

  const windowEnd = new Date(event.picks_close_at);
  const windowStart = getMondayOfWeek(windowEnd);
  const now = new Date();

  // Pre-season = nothing completed yet in the next event's season, and
  // the race-week Monday hasn't arrived.
  let isPreseason = false;
  if (event.season != null && now < windowStart) {
    const { count } = await supabase
      .from("events")
      .select("id", { count: "exact", head: true })
      .eq("season", event.season)
      .eq("status", "completed");

    isPreseason = (count ?? 0) === 0;
  }

  const inNormalWindow = now >= windowStart && now <= windowEnd;

  return {
    isOpen: isPreseason || inNormalWindow,
    isPreseason,
    windowStart,
    windowEnd,
    eventVenue: event.venue,
    eventSeason: event.season ?? null,
  };
}
