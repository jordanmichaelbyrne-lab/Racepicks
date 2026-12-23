// Shared rules for the "Edit team" screen. Pure functions only — used by
// BOTH the browser (live token cost / validation) and the server action
// (the authoritative check), so the two can never disagree.

export const SALARY_CAP = 31.0;
export const TEAM_SIZE = 5;
export const MIN_PER_CLASS = 2;
export const MAX_PER_CLASS = 3;
export const FACTORY_TOKEN_LIMIT = 3;
export const CHALLENGER_TOKEN_LIMIT = 5;

export type FreeReason = "injury" | "smx_non_qualification" | "not_racing";

export type PlanRider = {
  riderId: string;
  name: string;
  classification: string;
  salary: number;
};

export type PlanOut = PlanRider & {
  purchasePrice: number;
  freeReason: FreeReason | null;
};

export type PlanPair = {
  out: PlanOut;
  in: PlanRider;
  factory: number;
  challenger: number;
};

export type PairingResult = {
  pairs: PlanPair[];
  factory: number;
  challenger: number;
  feasible: boolean;
};

// Same token rules as a single transfer:
//  - free rider out (injury / not racing / missed SMX): no tokens
//  - same class swap: 1 token of that class
//  - structure change: 1 Factory + 1 Challenger
function pairCost(out: PlanOut, inn: PlanRider) {
  if (out.freeReason) return { factory: 0, challenger: 0 };
  if (out.classification === inn.classification) {
    return out.classification === "factory"
      ? { factory: 1, challenger: 0 }
      : { factory: 0, challenger: 1 };
  }
  return { factory: 1, challenger: 1 };
}

function permutations<T>(items: T[]): T[][] {
  if (items.length <= 1) return [items];
  const result: T[][] = [];
  items.forEach((item, i) => {
    const rest = [...items.slice(0, i), ...items.slice(i + 1)];
    for (const p of permutations(rest)) result.push([item, ...p]);
  });
  return result;
}

// Matches each rider going out with a rider coming in so that the fewest
// tokens are used (and the result fits within what's left, if possible).
export function planPairing(
  outs: PlanOut[],
  ins: PlanRider[],
  remaining: { factory: number; challenger: number }
): PairingResult {
  if (outs.length === 0 || outs.length !== ins.length) {
    return { pairs: [], factory: 0, challenger: 0, feasible: true };
  }

  let best: PairingResult | null = null;

  for (const perm of permutations(ins)) {
    let factory = 0;
    let challenger = 0;

    const pairs = outs.map((out, i) => {
      const cost = pairCost(out, perm[i]);
      factory += cost.factory;
      challenger += cost.challenger;
      return { out, in: perm[i], ...cost };
    });

    const feasible =
      factory <= remaining.factory && challenger <= remaining.challenger;

    const better =
      !best ||
      (feasible && !best.feasible) ||
      (feasible === best.feasible &&
        factory + challenger < best.factory + best.challenger);

    if (better) best = { pairs, factory, challenger, feasible };
  }

  return best ?? { pairs: [], factory: 0, challenger: 0, feasible: true };
}

// Whole-team check: 5 riders, 2-3 of each class, under the cap.
export function validateTeam(
  classifications: string[],
  totalCost: number
): string | null {
  if (classifications.length !== TEAM_SIZE) {
    return `Select exactly ${TEAM_SIZE} riders.`;
  }

  const factory = classifications.filter((c) => c === "factory").length;
  const challenger = classifications.filter((c) => c === "challenger").length;

  if (
    factory < MIN_PER_CLASS ||
    factory > MAX_PER_CLASS ||
    challenger < MIN_PER_CLASS ||
    challenger > MAX_PER_CLASS
  ) {
    return `Invalid team structure: ${factory} Factory / ${challenger} Challenger. Must be 2-3 of each.`;
  }

  if (totalCost > SALARY_CAP + 1e-9) {
    return `Team costs $${totalCost.toFixed(1)}M, over the $${SALARY_CAP.toFixed(1)}M cap.`;
  }

  return null;
}
