"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveTeamEdit } from "./actions";
import ConfirmModal from "@/app/components/ConfirmModal";
import {
  SALARY_CAP,
  TEAM_SIZE,
  planPairing,
  validateTeam,
  type FreeReason,
  type PlanOut,
} from "@/app/pro/lib/teamEdit";

type EditorRider = {
  rider_id: string;
  full_name: string;
  race_number: number | null;
  classification: string;
  salary: number;
  onTeam: boolean;
  notRacing: boolean;
  purchasePrice: number | null;
  freeReason: FreeReason | null;
  trend: { direction: "up" | "down" | "flat" | "none"; changePercent: number | null };
};

function formatDeadline(iso: string) {
  return new Intl.DateTimeFormat("en-AU", {
    weekday: "long",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Australia/Brisbane",
  }).format(new Date(iso));
}

export default function TeamEditor({
  teamId,
  season,
  riders,
  currentIds,
  tokensRemaining,
  isPreseason,
  deadlineIso,
}: {
  teamId: string;
  season: number;
  riders: EditorRider[];
  currentIds: string[];
  tokensRemaining: { factory: number; challenger: number };
  isPreseason: boolean;
  deadlineIso: string | null;
}) {
  const router = useRouter();
  const [selectedIds, setSelectedIds] = useState<string[]>(currentIds);
  const [filter, setFilter] = useState<"all" | "factory" | "challenger">("all");
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const [isPending, startTransition] = useTransition();

  const ridersById = useMemo(
    () => new Map(riders.map((r) => [r.rider_id, r])),
    [riders]
  );

  const selected = selectedIds
    .map((id) => ridersById.get(id))
    .filter((r): r is EditorRider => Boolean(r));

  const totalCost = selected.reduce((sum, r) => sum + r.salary, 0);
  const remaining = SALARY_CAP - totalCost;
  const factoryCount = selected.filter((r) => r.classification === "factory").length;
  const challengerCount = selected.filter((r) => r.classification === "challenger").length;

  const structureValid =
    selected.length !== TEAM_SIZE ||
    (factoryCount >= 2 && factoryCount <= 3 && challengerCount >= 2 && challengerCount <= 3);

  const currentSet = new Set(currentIds);
  const selectedSet = new Set(selectedIds);

  const outRiders = currentIds
    .filter((id) => !selectedSet.has(id))
    .map((id) => ridersById.get(id))
    .filter((r): r is EditorRider => Boolean(r));

  const inRiders = selectedIds
    .filter((id) => !currentSet.has(id))
    .map((id) => ridersById.get(id))
    .filter((r): r is EditorRider => Boolean(r));

  const plan = useMemo(() => {
    if (outRiders.length === 0 || outRiders.length !== inRiders.length) return null;

    const outs: PlanOut[] = outRiders.map((r) => ({
      riderId: r.rider_id,
      name: r.full_name,
      classification: r.classification,
      salary: r.salary,
      purchasePrice: r.purchasePrice ?? r.salary,
      freeReason: isPreseason ? null : r.freeReason,
    }));

    const ins = inRiders.map((r) => ({
      riderId: r.rider_id,
      name: r.full_name,
      classification: r.classification,
      salary: r.salary,
    }));

    return planPairing(
      outs,
      ins,
      isPreseason
        ? { factory: Number.MAX_SAFE_INTEGER, challenger: Number.MAX_SAFE_INTEGER }
        : tokensRemaining
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedIds]);

  const tokenCost = !isPreseason && plan ? { factory: plan.factory, challenger: plan.challenger } : null;
  const overTokens = !isPreseason && plan ? !plan.feasible : false;

  function toggleRider(riderId: string, salary: number) {
    setError(null);
    setSelectedIds((current) => {
      if (current.includes(riderId)) return current.filter((id) => id !== riderId);
      if (current.length >= TEAM_SIZE) return current;
      const cost = current.reduce((s, id) => s + (ridersById.get(id)?.salary ?? 0), 0);
      if (cost + salary > SALARY_CAP + 1e-9) return current;
      return [...current, riderId];
    });
  }

  function resetChanges() {
    setSelectedIds(currentIds);
    setError(null);
  }

  const visibleRiders = riders
    .filter((r) => filter === "all" || r.classification === filter)
    .filter((r) => r.full_name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => b.salary - a.salary);

  function handleSaveClick() {
    if (selected.length !== TEAM_SIZE) {
      setError(`Select exactly ${TEAM_SIZE} riders.`);
      return;
    }
    const invalid = validateTeam(
      selected.map((r) => r.classification),
      totalCost
    );
    if (invalid) {
      setError(invalid);
      return;
    }
    if (outRiders.length === 0) {
      setError("No changes to save — your team is the same.");
      return;
    }
    if (overTokens) {
      setError("You don't have enough transfer tokens for these changes.");
      return;
    }
    setError(null);
    setShowConfirm(true);
  }

  function handleConfirmed() {
    startTransition(async () => {
      const result = await saveTeamEdit(teamId, season, selectedIds);

      if (result.success) {
        router.push("/pro/team");
        router.refresh();
      } else {
        setShowConfirm(false);
        setError(result.error ?? "Something went wrong.");
      }
    });
  }

  const tokenSummary = isPreseason
    ? "no tokens (free pre-season edit)"
    : tokenCost
      ? `${tokenCost.factory} Factory + ${tokenCost.challenger} Challenger token(s)`
      : "";

  return (
    <div data-no-pull>
      <div
        className={`mb-6 rounded-2xl border p-4 ${
          isPreseason ? "border-green-500/40 bg-green-500/10" : "border-neutral-800 bg-neutral-950"
        }`}
      >
        {isPreseason ? (
          <p className="text-sm font-black text-green-400">
            🛠 Pre-season — change as many riders as you like, no tokens used.
            {deadlineIso ? ` Normal transfers start ${formatDeadline(deadlineIso)}.` : ""}
          </p>
        ) : (
          <p className="text-sm font-bold text-neutral-300">
            Transfer window open
            {deadlineIso ? ` — closes ${formatDeadline(deadlineIso)}` : ""}. Tokens left:{" "}
            <span className="text-orange-400">
              {tokensRemaining.factory} Factory · {tokensRemaining.challenger} Challenger
            </span>
          </p>
        )}
      </div>

      <div className="sticky top-4 z-20 mb-6 rounded-2xl border border-orange-500 bg-black/95 p-5 shadow-lg backdrop-blur">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-neutral-500">Selected</p>
            <p className="text-2xl font-black">
              {selected.length} / {TEAM_SIZE}
            </p>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-neutral-500">Spent</p>
            <p className="text-2xl font-black text-orange-500">${totalCost.toFixed(1)}M</p>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-neutral-500">Remaining</p>
            <p className={`text-2xl font-black ${remaining < 0 ? "text-red-400" : "text-green-400"}`}>
              ${remaining.toFixed(1)}M
            </p>
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-neutral-500">Structure</p>
            <p className={`text-2xl font-black ${structureValid ? "text-green-400" : "text-red-400"}`}>
              {factoryCount}F / {challengerCount}C
            </p>
          </div>
        </div>

        {selected.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2 border-t border-neutral-800 pt-4">
            {selected.map((r) => (
              <button
                key={r.rider_id}
                type="button"
                onClick={() => toggleRider(r.rider_id, r.salary)}
                className="flex items-center gap-2 rounded-full border border-orange-500/40 bg-orange-500/10 px-3 py-1.5 text-xs font-bold text-orange-300 transition hover:border-red-500 hover:text-red-400"
              >
                {r.full_name} · ${r.salary.toFixed(1)}M
                <span>✕</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {(outRiders.length > 0 || inRiders.length > 0) && (
        <div className="mb-6 rounded-2xl border border-neutral-800 bg-neutral-950 p-5">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-black uppercase tracking-widest text-neutral-500">
              Your changes
            </p>
            <button
              type="button"
              onClick={resetChanges}
              className="rounded-full border border-neutral-700 px-3 py-1 text-xs font-black text-neutral-300 transition hover:border-orange-500 hover:text-orange-400"
            >
              Reset
            </button>
          </div>

          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-red-400">Out</p>
              <ul className="mt-1 space-y-0.5 text-sm">
                {outRiders.map((r) => (
                  <li key={r.rider_id} className="text-neutral-300">
                    {r.full_name}{" "}
                    <span className="text-xs text-neutral-500">({r.classification})</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-green-400">In</p>
              <ul className="mt-1 space-y-0.5 text-sm">
                {inRiders.length === 0 ? (
                  <li className="text-neutral-500">Pick {outRiders.length} rider(s) to come in</li>
                ) : (
                  inRiders.map((r) => (
                    <li key={r.rider_id} className="text-neutral-300">
                      {r.full_name}{" "}
                      <span className="text-xs text-neutral-500">({r.classification})</span>
                    </li>
                  ))
                )}
              </ul>
            </div>
          </div>

          {!isPreseason && tokenCost && (
            <div
              className={`mt-4 rounded-xl border px-4 py-3 text-sm font-bold ${
                overTokens
                  ? "border-red-500/40 bg-red-500/10 text-red-300"
                  : "border-orange-500/30 bg-orange-500/10 text-orange-300"
              }`}
            >
              Cost: {tokenCost.factory} Factory + {tokenCost.challenger} Challenger token(s)
              {overTokens
                ? ` — you only have ${tokensRemaining.factory} Factory and ${tokensRemaining.challenger} Challenger left.`
                : ` — leaves you ${tokensRemaining.factory - tokenCost.factory} Factory and ${
                    tokensRemaining.challenger - tokenCost.challenger
                  } Challenger.`}
            </div>
          )}
        </div>
      )}

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex gap-2">
          {(["all", "factory", "challenger"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`rounded-full px-4 py-2 text-xs font-black uppercase transition ${
                filter === f
                  ? "bg-orange-500 text-black"
                  : "border border-neutral-700 text-neutral-400 hover:border-orange-500"
              }`}
            >
              {f}
            </button>
          ))}
        </div>
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search riders…"
          className="rounded-xl border border-neutral-700 bg-black px-4 py-2 text-sm outline-none focus:border-orange-500"
        />
      </div>

      <div className="overflow-hidden rounded-2xl border border-neutral-800">
        <div className="max-h-[500px] divide-y divide-neutral-800 overflow-y-auto">
          {visibleRiders.map((rider) => {
            const isSelected = selectedSet.has(rider.rider_id);
            const wouldExceedCap = !isSelected && totalCost + rider.salary > SALARY_CAP + 1e-9;
            const isFull = !isSelected && selected.length >= TEAM_SIZE;
            const disabled = wouldExceedCap || isFull;

            return (
              <button
                key={rider.rider_id}
                type="button"
                onClick={() => toggleRider(rider.rider_id, rider.salary)}
                disabled={disabled}
                className={`flex w-full items-center justify-between gap-3 px-5 py-3 text-left transition ${
                  isSelected
                    ? "bg-orange-500/10"
                    : disabled
                      ? "cursor-not-allowed bg-neutral-950 opacity-40"
                      : "bg-neutral-950 hover:bg-neutral-900"
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="w-10 shrink-0 font-black text-neutral-500">
                    #{rider.race_number ?? "—"}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-black">{rider.full_name}</p>
                    <p className="text-xs">
                      <span
                        className={
                          rider.classification === "factory" ? "text-white" : "text-orange-400"
                        }
                      >
                        {rider.classification}
                      </span>
                      {rider.onTeam && (
                        <span className="ml-2 rounded-full bg-neutral-800 px-2 py-0.5 text-[10px] font-bold text-neutral-300">
                          On your team
                        </span>
                      )}
                      {rider.notRacing && (
                        <span className="ml-2 rounded-full bg-red-500/15 px-2 py-0.5 text-[10px] font-bold text-red-300">
                          Not racing in {season}
                        </span>
                      )}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <span className="font-black text-orange-500">${rider.salary.toFixed(1)}M</span>
                  {rider.trend.direction === "up" && (
                    <span className="rounded-full bg-green-500/15 px-2 py-0.5 text-[10px] font-black text-green-400">
                      ▲ {Math.abs(rider.trend.changePercent ?? 0).toFixed(1)}%
                    </span>
                  )}
                  {rider.trend.direction === "down" && (
                    <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-[10px] font-black text-red-400">
                      ▼ {Math.abs(rider.trend.changePercent ?? 0).toFixed(1)}%
                    </span>
                  )}
                  {isSelected && <span className="text-green-400">✓</span>}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-2xl border border-red-500/30 bg-red-500/10 p-4">
          <p className="text-sm font-bold text-red-400">{error}</p>
        </div>
      )}

      <button
        type="button"
        onClick={handleSaveClick}
        disabled={isPending}
        className="mt-6 w-full rounded-full bg-orange-500 px-7 py-4 font-black uppercase text-black transition hover:bg-orange-400 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isPending ? (
          <span className="flex items-center justify-center gap-3">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
            Saving Changes…
          </span>
        ) : (
          "Save Changes"
        )}
      </button>

      {showConfirm && (
        <ConfirmModal
          title="Save Team Changes?"
          warning={
            isPreseason
              ? "This is a free pre-season change — no tokens used. You can keep editing until normal transfers start."
              : `This will permanently use ${tokenSummary}. This action cannot be undone.`
          }
          confirmLabel="Yes, Save Changes"
          isPending={isPending}
          onCancel={() => setShowConfirm(false)}
          onConfirm={handleConfirmed}
          details={
            <div className="space-y-2">
              {plan?.pairs.map((pair) => (
                <div key={pair.out.riderId} className="flex justify-between gap-3">
                  <span className="font-bold text-red-400">{pair.out.name}</span>
                  <span className="text-neutral-500">→</span>
                  <span className="text-right font-bold text-green-400">{pair.in.name}</span>
                </div>
              ))}
              <div className="flex justify-between border-t border-neutral-800 pt-2">
                <span className="font-bold text-neutral-500">Tokens Used</span>
                <span className="font-bold text-orange-400">{tokenSummary}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-bold text-neutral-500">New Team Value</span>
                <span className="font-bold text-orange-400">${totalCost.toFixed(1)}M</span>
              </div>
              <div className="flex justify-between">
                <span className="font-bold text-neutral-500">Structure</span>
                <span className="font-bold">
                  {factoryCount}F / {challengerCount}C
                </span>
              </div>
            </div>
          }
        />
      )}
    </div>
  );
}
