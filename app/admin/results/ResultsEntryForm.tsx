"use client";

import { useState } from "react";
import { previewResults, publishAllResults } from "./publish-actions";
import {
  EVENT_TYPE_LABELS,
  slotsForEventType,
  slotNeedsHoleshot,
  slotLabel,
  type PreviewRow,
} from "./formats";

type Props = {
  eventId: string;
  wildcardPosition: number;
  proAvailable: boolean; // false for 2026 and earlier events
  initialFormat: string;
  riders: { id: string; label: string }[]; // confirmed entry list (tipping)
  alreadyPublished: boolean;
};

const box = "rounded-2xl border border-neutral-800 bg-neutral-950 p-6";
const field =
  "mt-2 w-full rounded-xl border border-neutral-700 bg-black px-4 py-3 outline-none focus:border-orange-500";
const label = "text-xs font-semibold uppercase tracking-widest text-neutral-400";

export default function ResultsEntryForm(p: Props) {
  const [format, setFormat] = useState(p.proAvailable ? p.initialFormat : "none");
  const [inputs, setInputs] = useState<Record<string, { url: string; text: string }>>({});
  const [preview, setPreview] = useState<Record<string, PreviewRow[]> | null>(null);
  const [holeshots, setHoleshots] = useState<Record<string, string>>({});
  const [tipping, setTipping] = useState({ first: "", second: "", third: "", wildcard: "" });
  const [ack, setAck] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<null | "check" | "publish">(null);

  const isPro = p.proAvailable && format !== "none" && format !== "";
  const slots = isPro ? slotsForEventType(format) : [];
  const holeshotSlots = slots.filter((s) => slotNeedsHoleshot(format, s));

  const unmatched = preview
    ? Object.entries(preview).flatMap(([slot, rows]) =>
        rows.filter((r) => !r.riderId).map((r) => `${slotLabel(format, slot)} P${r.position} ${r.name}`)
      )
    : [];

  const tippingIds = [tipping.first, tipping.second, tipping.third, tipping.wildcard];
  const tippingOk = tippingIds.every(Boolean) && new Set(tippingIds).size === 4;
  const holeshotsOk = holeshotSlots.every((s) => holeshots[s]);
  const proReady = !isPro || (preview !== null && holeshotsOk && (unmatched.length === 0 || ack));
  const canPublish = tippingOk && proReady && busy === null;

  async function check() {
    setError(null);
    setBusy("check");
    try {
      const res = await previewResults({ eventType: format, slots: inputs });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setPreview(res.slots);
      setAck(false);

      const hs: Record<string, string> = {};
      for (const s of slotsForEventType(format)) {
        if (!slotNeedsHoleshot(format, s)) continue;
        const r = res.slots[s]?.find((x) => x.holeshot && x.riderId);
        if (r?.riderId) hs[s] = r.riderId;
      }
      setHoleshots(hs);

      const overall = res.slots["overall"] ?? [];
      const allowed = new Set(p.riders.map((r) => r.id));
      const pick = (n: number) => {
        const id = overall.find((r) => r.position === n && r.riderId)?.riderId ?? "";
        return allowed.has(id) ? id : "";
      };
      setTipping({
        first: pick(1),
        second: pick(2),
        third: pick(3),
        wildcard: pick(p.wildcardPosition),
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }

  async function publish() {
    const msg = p.alreadyPublished
      ? "Update this round's results and rescore everyone? Player emails will NOT be sent again."
      : "Publish these results? This scores the tipping game AND Pro, updates the leaderboards, emails ALL players, and opens the next round. Everything on screen is correct?";
    if (!window.confirm(msg)) return;

    setError(null);
    setBusy("publish");
    try {
      const slotPayload: Record<string, { riderId: string; position: number }[]> = {};
      if (isPro && preview) {
        for (const [slot, rows] of Object.entries(preview)) {
          slotPayload[slot] = rows
            .filter((r) => r.riderId)
            .map((r) => ({ riderId: r.riderId as string, position: r.position }));
        }
      }
      const res = await publishAllResults({
        eventId: p.eventId,
        eventType: isPro ? format : null,
        slots: slotPayload,
        holeshots,
        tipping,
      });
      if (res && "error" in res) setError(res.error);
    } catch (e) {
      // A successful publish redirects; anything landing here is a real failure.
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }

  const tippingFields: [keyof typeof tipping, string][] = [
    ["first", "1st Place"],
    ["second", "2nd Place"],
    ["third", "3rd Place"],
    ["wildcard", `Wildcard — ${p.wildcardPosition}th Place`],
  ];

  return (
    <div className="mt-8 space-y-6">
      {p.proAvailable && (
        <section className={box}>
          <p className="text-xs font-black uppercase tracking-[0.3em] text-orange-500">
            Step 1 · Format
          </p>
          <select
            value={format}
            onChange={(e) => {
              setFormat(e.target.value);
              setPreview(null);
            }}
            className={field}
          >
            <option value="">Select format…</option>
            {Object.entries(EVENT_TYPE_LABELS).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
            <option value="none">Tipping game only (no Pro scoring)</option>
          </select>
        </section>
      )}

      {isPro && (
        <section className={box}>
          <p className="text-xs font-black uppercase tracking-[0.3em] text-orange-500">
            Step 2 · Enter the full results
          </p>
          <p className="mt-2 text-sm text-neutral-400">
            For each result, paste a Racer X link <strong>or</strong> paste the order as
            &quot;1. Name&quot; lines. Put a * after a name to mark the holeshot.
          </p>

          {slots.map((slot) => (
            <div key={slot} className="mt-5 rounded-xl border border-neutral-800 p-4">
              <p className="font-black">{slotLabel(format, slot)}</p>
              <input
                type="url"
                placeholder="https://racerxonline.com/…"
                value={inputs[slot]?.url ?? ""}
                onChange={(e) =>
                  setInputs({ ...inputs, [slot]: { url: e.target.value, text: inputs[slot]?.text ?? "" } })
                }
                className={field}
              />
              <textarea
                rows={5}
                placeholder={"…or paste:\n1. Jett Lawrence\n2. Chase Sexton\n3. Cooper Webb"}
                value={inputs[slot]?.text ?? ""}
                onChange={(e) =>
                  setInputs({ ...inputs, [slot]: { url: inputs[slot]?.url ?? "", text: e.target.value } })
                }
                className={`${field} font-mono text-sm`}
              />
            </div>
          ))}

          <button
            type="button"
            onClick={check}
            disabled={busy !== null}
            className="mt-5 w-full rounded-xl border border-orange-500 px-6 py-4 font-black uppercase text-orange-500 transition hover:bg-orange-500 hover:text-black disabled:opacity-60"
          >
            {busy === "check" ? "Checking…" : "Check results (nothing is saved yet)"}
          </button>
        </section>
      )}

      {isPro && preview && (
        <section className={box}>
          <p className="text-xs font-black uppercase tracking-[0.3em] text-orange-500">
            Step 3 · Review
          </p>

          {Object.entries(preview).map(([slot, rows]) => (
            <div key={slot} className="mt-4">
              <p className="font-black">
                {slotLabel(format, slot)}{" "}
                <span className="text-sm font-bold text-neutral-500">
                  — {rows.filter((r) => r.riderId).length} riders matched
                </span>
              </p>
              <p className="mt-1 text-xs text-neutral-400">
                {rows
                  .filter((r) => r.riderId)
                  .slice(0, 5)
                  .map((r) => `${r.position}. ${r.name}`)
                  .join("  ·  ")}
                {rows.length > 5 ? "  …" : ""}
              </p>
            </div>
          ))}

          {unmatched.length > 0 && (
            <div className="mt-5 rounded-xl border border-orange-500/40 bg-orange-500/10 p-4">
              <p className="font-black text-orange-400">These names couldn&apos;t be matched:</p>
              <p className="mt-1 text-sm text-orange-200/80">{unmatched.join("  |  ")}</p>
              <p className="mt-2 text-xs text-neutral-400">
                They score nothing. Fix the spelling to match the Pro Rider Manager and press
                Check again, or tick below to carry on without them.
              </p>
              <label className="mt-3 flex items-center gap-2 text-sm font-bold">
                <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
                I&apos;ve checked — carry on without them
              </label>
            </div>
          )}

          <div className="mt-6 rounded-xl border border-orange-500/30 bg-orange-500/5 p-4">
            <p className="text-xs font-black uppercase tracking-widest text-orange-400">
              Holeshot winners ({holeshotSlots.length})
            </p>
            {holeshotSlots.map((slot) => (
              <div key={slot} className="mt-3">
                <label className={label}>
                  {holeshotSlots.length > 1
                    ? `Holeshot — ${slotLabel(format, slot)}`
                    : "Holeshot winner"}
                </label>
                <select
                  value={holeshots[slot] ?? ""}
                  onChange={(e) => setHoleshots({ ...holeshots, [slot]: e.target.value })}
                  className={field}
                >
                  <option value="">Select rider…</option>
                  {(preview[slot] ?? [])
                    .filter((r) => r.riderId)
                    .map((r) => (
                      <option key={r.riderId} value={r.riderId as string}>
                        P{r.position} — {r.name}
                      </option>
                    ))}
                </select>
              </div>
            ))}
          </div>
        </section>
      )}

      {(format === "none" || !p.proAvailable || preview) && (
        <section className={box}>
          <p className="text-xs font-black uppercase tracking-[0.3em] text-orange-500">
            {isPro ? "Step 4" : "Step 2"} · Tipping game result
          </p>
          {isPro && (
            <p className="mt-2 text-sm text-neutral-400">
              Filled in from the Official {slots.length === 1 ? "result" : "Overall"}. Change
              anything that looks wrong.
            </p>
          )}
          {tippingFields.map(([key, text]) => (
            <div key={key} className="mt-4">
              <label className={label}>{text}</label>
              <select
                value={tipping[key]}
                onChange={(e) => setTipping({ ...tipping, [key]: e.target.value })}
                className={`${field} text-lg font-bold`}
              >
                <option value="">Select rider</option>
                {p.riders.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </section>
      )}

      {error && (
        <div className="rounded-xl border border-red-900 bg-red-950/40 px-5 py-4 text-sm font-semibold text-red-400">
          {error}
        </div>
      )}

      {(format === "none" || !p.proAvailable || preview) && (
        <button
          type="button"
          onClick={publish}
          disabled={!canPublish}
          className="w-full rounded-xl bg-orange-500 px-7 py-4 font-black uppercase text-black transition hover:bg-orange-400 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {busy === "publish"
            ? "Publishing and scoring…"
            : p.alreadyPublished
              ? "Update results and rescore"
              : isPro
                ? "Publish & score — tipping game + Pro"
                : "Publish & score — tipping game"}
        </button>
      )}
    </div>
  );
}