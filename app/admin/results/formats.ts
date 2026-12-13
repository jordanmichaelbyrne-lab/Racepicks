// Shared helpers for the combined results screen (no "use server" here,
// so both the page, the client form and the server actions can import it).

// Pro scoring only exists from this season. Earlier events are tipping-only,
// so 2026 results can never be touched by the Pro side.
export const PRO_SEASON = 2027;

export const EVENT_TYPE_LABELS: Record<string, string> = {
  sx: "Supercross (single race)",
  triple_crown: "Triple Crown SX (3 races + overall)",
  mx: "Pro Motocross (2 motos + overall)",
  smx_playoff_1: "SMX Playoff 1 — single race (×1)",
  smx_playoff_2: "SMX Playoff 2 — single race (×1.5)",
  smx_playoff_3: "SMX Championship Final — 2 motos + overall (×2)",
};

export function slotsForEventType(eventType: string): string[] {
  if (eventType === "triple_crown") return ["race_1", "race_2", "race_3", "overall"];
  if (eventType === "mx" || eventType === "smx_playoff_3") {
    return ["race_1", "race_2", "overall"];
  }
  return ["overall"]; // sx, smx_playoff_1, smx_playoff_2
}

// A holeshot belongs to an actual RACE. In single-race formats "overall"
// IS the race. In multi-race formats the holeshot is picked per race/moto
// (Triple Crown = 3, Motocross = 2, SMX Final = 2) and never on "overall",
// so it can't be double counted.
export function slotNeedsHoleshot(eventType: string, slot: string): boolean {
  if (slot !== "overall") return true;
  return slotsForEventType(eventType).length === 1;
}

export function slotLabel(eventType: string, slot: string): string {
  const single = slotsForEventType(eventType).length === 1;
  if (slot === "overall") return single ? "Race result" : "Official Overall";
  if (eventType === "triple_crown") {
    return slot === "race_1" ? "Race 1" : slot === "race_2" ? "Race 2" : "Race 3";
  }
  return slot === "race_1" ? "Moto 1" : "Moto 2";
}

export function guessFormat(series: string): string {
  const s = series.toLowerCase();
  if (s.includes("smx")) return "";
  if (s.includes("motocross") || s === "mx") return "mx";
  if (s.includes("supercross") || s === "sx") return "sx";
  return "";
}

export type PreviewRow = {
  position: number;
  name: string;
  riderId: string | null;
  holeshot: boolean;
};

export type PreviewResponse =
  | { ok: true; slots: Record<string, PreviewRow[]> }
  | { ok: false; error: string };