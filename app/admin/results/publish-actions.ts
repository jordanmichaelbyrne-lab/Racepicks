"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import * as cheerio from "cheerio";
import { createClient } from "@/app/lib/supabase/server";
import { calculateProRoundScores } from "../pro-results/scoring-engine";
import { saveResults } from "./actions";
import {
  PRO_SEASON,
  slotsForEventType,
  slotNeedsHoleshot,
  type PreviewResponse,
  type PreviewRow,
} from "./formats";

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

  return { supabase, userId: user.id, userEmail: user.email ?? null };
}

// Lower-case, strip accents and punctuation so "Hunter Lawrence" matches
// "hunter  lawrence" and names with accents still match.
function norm(name: string) {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function parsePaste(text: string) {
  const out: { position: number; name: string; holeshot: boolean }[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const holeshot = line.includes("*");
    const clean = line.replace(/\*/g, "").trim();
    const m = clean.match(/^(\d+)[.)\s,]+(.+)$/);
    if (!m) continue;
    const position = Number.parseInt(m[1], 10);
    const name = m[2].trim();
    if (Number.isFinite(position) && name) out.push({ position, name, holeshot });
  }
  return out;
}

async function fetchRacerX(url: string) {
  const response = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (MXGatepicksBot)" },
  });
  if (!response.ok) throw new Error(`Racer X returned ${response.status}`);
  const $ = cheerio.load(await response.text());
  const out: { position: number; name: string; holeshot: boolean }[] = [];
  $("table tr").each((_, row) => {
    const cells = $(row).find("td");
    if (cells.length < 2) return;
    const position = Number.parseInt($(cells[0]).text().trim(), 10);
    const name = $(cells[1]).text().trim();
    if (Number.isFinite(position) && name) out.push({ position, name, holeshot: false });
  });
  return out;
}

// STEP 1 — reads the pasted / linked results and shows what matched.
// Writes NOTHING to the database.
export async function previewResults(input: {
  eventType: string;
  slots: Record<string, { url: string; text: string }>;
}): Promise<PreviewResponse> {
  try {
    const { supabase } = await requireAdmin();
    const slotNames = slotsForEventType(input.eventType);

    const { data: riders, error } = await supabase
      .from("riders")
      .select("id, full_name")
      .eq("pro_eligible", true)
      .eq("is_active", true);
    if (error) return { ok: false, error: error.message };

    const byName = new Map((riders ?? []).map((r) => [norm(r.full_name), r.id]));
    const result: Record<string, PreviewRow[]> = {};

    for (const slot of slotNames) {
      const src = input.slots[slot] ?? { url: "", text: "" };
      const url = (src.url ?? "").trim();
      let parsed: { position: number; name: string; holeshot: boolean }[];
      try {
        parsed = url ? await fetchRacerX(url) : parsePaste(src.text ?? "");
      } catch (e) {
        return {
          ok: false,
          error: `${slot}: couldn't read that link (${e instanceof Error ? e.message : "unknown error"}).`,
        };
      }
      if (parsed.length === 0) {
        return {
          ok: false,
          error: `No results found for "${slot}". Paste lines like "1. Jett Lawrence" or add a Racer X link.`,
        };
      }

      const seen = new Set<string>();
      result[slot] = parsed
        .sort((a, b) => a.position - b.position)
        .map((p) => {
          let riderId = byName.get(norm(p.name)) ?? null;
          if (riderId && seen.has(riderId)) riderId = null; // duplicate name — flag it
          if (riderId) seen.add(riderId);
          return { position: p.position, name: p.name, riderId, holeshot: p.holeshot };
        });
    }

    return { ok: true, slots: result };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Something went wrong." };
  }
}

// STEP 2 — saves the Pro results, scores Pro, then publishes + scores the
// tipping game (which also emails players the first time, and opens the
// next round — exactly like the old Race Results page did).
export async function publishAllResults(input: {
  eventId: string;
  eventType: string | null; // null = tipping game only
  slots: Record<string, { riderId: string; position: number }[]>;
  holeshots: Record<string, string>;
  tipping: { first: string; second: string; third: string; wildcard: string };
}): Promise<{ error: string } | void> {
  let proSummary = "";

  try {
    const { supabase, userId, userEmail } = await requireAdmin();
    const { eventId, eventType, tipping } = input;

    const picked = [tipping.first, tipping.second, tipping.third, tipping.wildcard];
    if (picked.some((p) => !p)) return { error: "Please select all four tipping positions." };
    if (new Set(picked).size !== 4) return { error: "Each tipping rider can only be used once." };

    const { data: event, error: eventError } = await supabase
      .from("events")
      .select("id, season")
      .eq("id", eventId)
      .single();
    if (eventError || !event) return { error: "Event not found." };

    if (eventType) {
      if (event.season < PRO_SEASON) {
        return { error: "Pro scoring only applies from the 2027 season. This event is tipping-only." };
      }

      const slotNames = slotsForEventType(eventType);
      const rows: {
        event_id: string;
        result_slot: string;
        rider_id: string;
        finishing_position: number;
        status: string;
        had_holeshot: boolean;
        updated_at: string;
      }[] = [];

      for (const slot of slotNames) {
        const list = input.slots[slot] ?? [];
        if (list.length === 0) return { error: `No results entered for ${slot}.` };

        const needsHoleshot = slotNeedsHoleshot(eventType, slot);
        const holeshotRider = input.holeshots[slot] ?? "";
        if (needsHoleshot && !holeshotRider) {
          return { error: `Pick the holeshot winner for ${slot}.` };
        }

        const used = new Set<string>();
        for (const r of list) {
          if (used.has(r.riderId)) continue;
          used.add(r.riderId);
          rows.push({
            event_id: eventId,
            result_slot: slot,
            rider_id: r.riderId,
            finishing_position: r.position,
            status: "classified",
            // Never on "overall" in multi-race formats.
            had_holeshot: needsHoleshot && r.riderId === holeshotRider,
            updated_at: new Date().toISOString(),
          });
        }
        if (needsHoleshot && !used.has(holeshotRider)) {
          return { error: `The holeshot rider for ${slot} isn't in that result.` };
        }
      }

      const { error: configError } = await supabase
        .from("pro_event_config")
        .upsert(
          { event_id: eventId, event_type: eventType, updated_at: new Date().toISOString() },
          { onConflict: "event_id" }
        );
      if (configError) return { error: configError.message };

      // Replace this event's Pro results with exactly what was reviewed.
      const { error: clearError } = await supabase
        .from("pro_race_results")
        .delete()
        .eq("event_id", eventId);
      if (clearError) return { error: clearError.message };

      const { error: insertError } = await supabase.from("pro_race_results").insert(rows);
      if (insertError) return { error: insertError.message };

      const { error: auditError } = await supabase.from("pro_audit_log").insert({
        admin_user_id: userId,
        admin_email: userEmail,
        action_type: "results_imported_manual",
        event_id: eventId,
        details: { via: "combined_results_screen", event_type: eventType, rows: rows.length },
      });
      if (auditError) console.error("Audit log insert failed:", auditError);

      const scored = await calculateProRoundScores(eventId, event.season);
      if (!scored.success) {
        return {
          error: `Pro scoring failed: ${scored.error}. The tipping game has NOT been published yet.`,
        };
      }
      proSummary = `${scored.ridersScored} riders, ${scored.teamsScored} teams`;
    }

    // Tipping game — validates, saves, scores, emails (first time only),
    // rolls over to the next round, then redirects.
    const fd = new FormData();
    fd.set("event_id", eventId);
    fd.set("first_rider_id", tipping.first);
    fd.set("second_rider_id", tipping.second);
    fd.set("third_rider_id", tipping.third);
    fd.set("wildcard_rider_id", tipping.wildcard);

    revalidatePath("/admin/results");
    revalidatePath("/admin/pro-results");
    revalidatePath("/pro/leaderboard");

    await saveResults(fd); // always ends in a redirect
  } catch (e) {
    // saveResults finishes with redirect(), which works by throwing — let it through.
    const digest = (e as { digest?: unknown })?.digest;
    if (typeof digest === "string" && digest.startsWith("NEXT_REDIRECT")) throw e;

    const message = e instanceof Error ? e.message : "Something went wrong.";
    return {
      error: proSummary
        ? `Pro scores were saved (${proSummary}), but the tipping game failed: ${message}`
        : message,
    };
  }
}