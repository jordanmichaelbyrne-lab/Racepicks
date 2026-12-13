import Link from "next/link";
import Navbar from "@/app/components/Navbar";

// Locked 2027 scoring values. If any scoring table in the database is ever
// changed, update the matching table on this page too.

const SX_POINTS = [
  100, 90, 82, 76, 70, 65, 60, 56, 52, 48, 44, 40, 36, 32, 28, 24, 20, 16, 12,
  8, 5, 3,
];

const MX_POINTS = [
  100, 90, 82, 76, 70, 65, 60, 56, 52, 48, 45, 42, 39, 36, 33, 30, 27, 24, 21,
  18, 16, 14,
];

const EVENT_WEIGHTS = [
  { event: "Supercross", r1: "–", r2: "–", r3: "–", overall: "100%", mult: "×1" },
  { event: "Triple Crown", r1: "20%", r2: "20%", r3: "20%", overall: "40%", mult: "×1" },
  { event: "Pro Motocross", r1: "25%", r2: "25%", r3: "–", overall: "50%", mult: "×1" },
  { event: "SMX Playoff 1", r1: "25%", r2: "25%", r3: "–", overall: "50%", mult: "×1" },
  { event: "SMX Playoff 2", r1: "25%", r2: "25%", r3: "–", overall: "50%", mult: "×1.5" },
  { event: "SMX Final", r1: "25%", r2: "25%", r3: "–", overall: "50%", mult: "×2" },
];

const CHALLENGER_BONUS = [
  { finish: "1st – 3rd", bonus: 24 },
  { finish: "4th – 5th", bonus: 20 },
  { finish: "6th – 7th", bonus: 16 },
  { finish: "8th – 10th", bonus: 10 },
  { finish: "11th – 15th", bonus: 6 },
];

const MANUFACTURER_BONUS = [
  { finish: "1st", a: "+3", b: "+4", c: "+5", d: "+6" },
  { finish: "2nd – 3rd", a: "+2", b: "+3", c: "+4", d: "+5" },
  { finish: "4th – 5th", a: "+1", b: "+2", c: "+3", d: "+4" },
  { finish: "6th – 10th", a: "–", b: "+1", c: "+2", d: "+3" },
  { finish: "11th – 15th", a: "–", b: "–", c: "+1", d: "+1" },
];

const CHAMPIONSHIP_BONUS = [
  { finish: "1st", sxmx: 100, smx: 150 },
  { finish: "2nd", sxmx: 80, smx: 120 },
  { finish: "3rd", sxmx: 65, smx: 100 },
  { finish: "4th", sxmx: 50, smx: 80 },
  { finish: "5th", sxmx: 40, smx: 65 },
  { finish: "6th – 10th", sxmx: 25, smx: 40 },
  { finish: "11th – 15th", sxmx: 10, smx: 20 },
  { finish: "16th – 20th", sxmx: 5, smx: 10 },
];

function Section({
  title,
  subtitle,
  children,
  open = false,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  open?: boolean;
}) {
  return (
    <details
      open={open}
      className="group rounded-2xl border border-zinc-800 bg-zinc-950 open:border-orange-500/30"
    >
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-5 sm:p-6">
        <div>
          <h2 className="text-xl font-black text-white sm:text-2xl">{title}</h2>
          <p className="mt-1 text-sm text-zinc-500">{subtitle}</p>
        </div>
        <span className="shrink-0 text-2xl font-black text-orange-500 transition group-open:rotate-45">
          +
        </span>
      </summary>
      <div className="border-t border-zinc-800 p-5 leading-7 text-zinc-300 sm:p-6">
        {children}
      </div>
    </details>
  );
}

export default function ProScoringPage() {
  return (
    <main className="min-h-screen bg-black text-white">
      <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
        <Navbar />

        <section className="py-10 sm:py-14">
          <p className="text-sm font-black uppercase tracking-[0.35em] text-orange-500">
            MX Gatepicks Pro
          </p>
          <h1 className="mt-4 text-5xl font-black tracking-tight sm:text-6xl">
            Scoring
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-8 text-zinc-400">
            Every point explained. Tap a section to open it.
          </p>

          <div className="mt-8 rounded-3xl border border-orange-500/30 bg-orange-500/10 p-6 sm:p-8">
            <p className="text-xs font-black uppercase tracking-[0.3em] text-orange-400">
              The short version
            </p>
            <ul className="mt-4 space-y-3 text-zinc-200">
              <li>
                <strong className="text-white">1.</strong> Each of your 5 riders
                scores <strong>finishing points</strong> from the official
                result. A win is worth 100.
              </li>
              <li>
                <strong className="text-white">2.</strong> Challenger riders earn
                a <strong>Challenger bonus</strong> on top, up to +24.
              </li>
              <li>
                <strong className="text-white">3.</strong> Every holeshot is{" "}
                <strong>+10</strong>.
              </li>
              <li>
                <strong className="text-white">4.</strong> In the SMX Playoffs,
                finishing points and the Challenger bonus are multiplied (×1,
                ×1.5, ×2). Holeshots are not.
              </li>
              <li>
                <strong className="text-white">5.</strong> Your chosen
                manufacturer adds a small bonus each round.
              </li>
              <li>
                <strong className="text-white">6.</strong> Season-end
                championship bonuses reward the best finishers in the SX, MX and
                SMX championships.
              </li>
            </ul>
          </div>

          <div className="mt-8 space-y-4">
            <Section
              title="Finishing points"
              subtitle="Points for where a rider finishes"
              open
            >
              <p>
                Supercross and Triple Crown rounds use the Supercross table.
                Pro Motocross and the SMX Playoffs use the Motocross table. The
                Motocross table rewards riders further down the order because
                the Motocross field is bigger.
              </p>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[320px] text-sm">
                  <thead>
                    <tr className="border-b border-zinc-800 text-left text-xs uppercase tracking-widest text-zinc-500">
                      <th className="py-2 pr-4">Finish</th>
                      <th className="py-2 pr-4 text-right">
                        Supercross / Triple Crown
                      </th>
                      <th className="py-2 text-right">Motocross / SMX</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-900">
                    {SX_POINTS.map((sx, i) => (
                      <tr key={i}>
                        <td className="py-1.5 pr-4 font-bold text-zinc-400">
                          {i + 1}
                        </td>
                        <td className="py-1.5 pr-4 text-right font-black text-white">
                          {sx}
                        </td>
                        <td className="py-1.5 text-right font-black text-orange-400">
                          {MX_POINTS[i]}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-4 text-sm text-zinc-500">
                Motocross keeps going past 22nd: 23rd scores 13 and the points
                drop by one for each place down to 34th (2), then 1 point each
                from 35th to 40th.
              </p>
            </Section>

            <Section
              title="How each round is weighted"
              subtitle="Races vs the overall result"
            >
              <p>
                Some rounds have more than one race. Each race and the official
                overall result count for a share of the round, and the shares
                always add up to 100%.
              </p>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[460px] text-sm">
                  <thead>
                    <tr className="border-b border-zinc-800 text-left text-xs uppercase tracking-widest text-zinc-500">
                      <th className="py-2 pr-4">Round</th>
                      <th className="py-2 pr-4 text-right">Race 1</th>
                      <th className="py-2 pr-4 text-right">Race 2</th>
                      <th className="py-2 pr-4 text-right">Race 3</th>
                      <th className="py-2 pr-4 text-right">Overall</th>
                      <th className="py-2 text-right">Multiplier</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-900">
                    {EVENT_WEIGHTS.map((row) => (
                      <tr key={row.event}>
                        <td className="py-1.5 pr-4 font-bold text-white">
                          {row.event}
                        </td>
                        <td className="py-1.5 pr-4 text-right">{row.r1}</td>
                        <td className="py-1.5 pr-4 text-right">{row.r2}</td>
                        <td className="py-1.5 pr-4 text-right">{row.r3}</td>
                        <td className="py-1.5 pr-4 text-right">{row.overall}</td>
                        <td className="py-1.5 text-right font-black text-orange-400">
                          {row.mult}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-4 text-sm text-zinc-500">
                If there&apos;s an official classified result, it&apos;s scored
                exactly as classified. There are no extra penalties for a DNF,
                and no result means no score for that part of the round.
              </p>
            </Section>

            <Section
              title="Challenger bonus"
              subtitle="Extra points for Challenger riders, up to +24"
            >
              <p>
                Challenger riders get a bonus on top of their finishing points,
                because they usually finish further back than Factory riders.
                The same table is used in Supercross and Motocross.
              </p>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[260px] text-sm">
                  <thead>
                    <tr className="border-b border-zinc-800 text-left text-xs uppercase tracking-widest text-zinc-500">
                      <th className="py-2 pr-4">Finish</th>
                      <th className="py-2 text-right">Bonus</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-900">
                    {CHALLENGER_BONUS.map((row) => (
                      <tr key={row.finish}>
                        <td className="py-1.5 pr-4 font-bold text-white">
                          {row.finish}
                        </td>
                        <td className="py-1.5 text-right font-black text-orange-400">
                          +{row.bonus}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-4">
                In rounds with more than one race, the bonus is split across the
                races using the same percentages as finishing points. That means
                the <strong>most a Challenger can earn from this bonus is +24 in
                any round</strong>, whether it&apos;s a Supercross, Triple Crown or
                Motocross round.
              </p>
            </Section>

            <Section
              title="Holeshot bonus"
              subtitle="+10 for every holeshot"
            >
              <p>
                A rider who takes the holeshot earns <strong>+10</strong> for
                each race they take it in. A Triple Crown sweep of all three
                holeshots is worth +30. The holeshot bonus is never multiplied,
                not even in the SMX Playoffs.
              </p>
            </Section>

            <Section
              title="SMX Playoff multipliers"
              subtitle="×1, ×1.5 and ×2"
            >
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-zinc-800 bg-black p-5">
                  <p className="text-xs font-bold uppercase tracking-widest text-zinc-500">
                    Playoff 1
                  </p>
                  <p className="mt-2 text-3xl font-black">×1</p>
                </div>
                <div className="rounded-2xl border border-orange-500/30 bg-orange-500/5 p-5">
                  <p className="text-xs font-bold uppercase tracking-widest text-orange-500">
                    Playoff 2
                  </p>
                  <p className="mt-2 text-3xl font-black">×1.5</p>
                </div>
                <div className="rounded-2xl border border-orange-500 bg-orange-500 p-5 text-black">
                  <p className="text-xs font-black uppercase tracking-widest">
                    Final
                  </p>
                  <p className="mt-2 text-3xl font-black">×2</p>
                </div>
              </div>
              <p className="mt-4">
                The multiplier applies to <strong>finishing points</strong> and
                the <strong>Challenger bonus</strong>. It does{" "}
                <strong>not</strong> apply to holeshots, the manufacturer bonus
                or the championship bonuses. SMX Playoffs use the Motocross
                finishing points table.
              </p>
            </Section>

            <Section
              title="Manufacturer bonus"
              subtitle="A small bonus for the brand you pick"
            >
              <p>
                You pick one manufacturer for the whole season. Each round, the{" "}
                <strong>best-finishing rider of that brand in the official
                overall result</strong> earns your team a bonus. Only one bonus
                counts per round, and the bonuses don&apos;t stack. The less
                dominant the brand, the bigger the reward.
              </p>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[420px] text-sm">
                  <thead>
                    <tr className="border-b border-zinc-800 text-left text-xs uppercase tracking-widest text-zinc-500">
                      <th className="py-2 pr-4">Best finish</th>
                      <th className="py-2 pr-4 text-right">Tier A</th>
                      <th className="py-2 pr-4 text-right">Tier B</th>
                      <th className="py-2 pr-4 text-right">Tier C</th>
                      <th className="py-2 text-right">Tier D</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-900">
                    {MANUFACTURER_BONUS.map((row) => (
                      <tr key={row.finish}>
                        <td className="py-1.5 pr-4 font-bold text-white">
                          {row.finish}
                        </td>
                        <td className="py-1.5 pr-4 text-right">{row.a}</td>
                        <td className="py-1.5 pr-4 text-right">{row.b}</td>
                        <td className="py-1.5 pr-4 text-right">{row.c}</td>
                        <td className="py-1.5 text-right">{row.d}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ul className="mt-4 space-y-1 text-sm text-zinc-400">
                <li>
                  <strong className="text-white">Tier A:</strong> Honda, Yamaha,
                  KTM
                </li>
                <li>
                  <strong className="text-white">Tier B:</strong> Kawasaki,
                  Husqvarna, Suzuki
                </li>
                <li>
                  <strong className="text-white">Tier C:</strong> Ducati, Triumph
                </li>
                <li>
                  <strong className="text-white">Tier D:</strong> Beta, GasGas
                </li>
              </ul>
            </Section>

            <Section
              title="Championship bonuses"
              subtitle="Season-end bonuses for SX, MX and SMX"
            >
              <p>
                At the end of each championship there are bonus points for the
                top finishers. The Supercross and Motocross championships share
                one table, and the SMX Playoffs championship is worth more.
              </p>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[300px] text-sm">
                  <thead>
                    <tr className="border-b border-zinc-800 text-left text-xs uppercase tracking-widest text-zinc-500">
                      <th className="py-2 pr-4">Finish</th>
                      <th className="py-2 pr-4 text-right">SX / MX</th>
                      <th className="py-2 text-right">SMX</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-900">
                    {CHAMPIONSHIP_BONUS.map((row) => (
                      <tr key={row.finish}>
                        <td className="py-1.5 pr-4 font-bold text-white">
                          {row.finish}
                        </td>
                        <td className="py-1.5 pr-4 text-right font-black">
                          +{row.sxmx}
                        </td>
                        <td className="py-1.5 text-right font-black text-orange-400">
                          +{row.smx}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Section>

            <Section
              title="A worked example"
              subtitle="One Challenger, one Motocross round"
            >
              <p>
                A Challenger rider finishes <strong>2nd in Moto 1</strong>,{" "}
                <strong>4th in Moto 2</strong> and <strong>3rd overall</strong>,
                and takes the holeshot in Moto 1.
              </p>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[320px] text-sm">
                  <thead>
                    <tr className="border-b border-zinc-800 text-left text-xs uppercase tracking-widest text-zinc-500">
                      <th className="py-2 pr-4">Part</th>
                      <th className="py-2 pr-4">Working</th>
                      <th className="py-2 text-right">Points</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-900">
                    <tr>
                      <td className="py-1.5 pr-4 font-bold text-white">
                        Finishing points
                      </td>
                      <td className="py-1.5 pr-4 text-zinc-400">
                        90 × 25% + 76 × 25% + 82 × 50%
                      </td>
                      <td className="py-1.5 text-right font-black">82.5</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 pr-4 font-bold text-white">
                        Challenger bonus
                      </td>
                      <td className="py-1.5 pr-4 text-zinc-400">
                        24 × 25% + 20 × 25% + 24 × 50%
                      </td>
                      <td className="py-1.5 text-right font-black">23</td>
                    </tr>
                    <tr>
                      <td className="py-1.5 pr-4 font-bold text-white">
                        Holeshot
                      </td>
                      <td className="py-1.5 pr-4 text-zinc-400">Moto 1</td>
                      <td className="py-1.5 text-right font-black">10</td>
                    </tr>
                    <tr>
                      <td className="py-2 pr-4 font-black text-orange-400">
                        Round total
                      </td>
                      <td className="py-2 pr-4 text-zinc-400">
                        (82.5 + 23) rounded + 10
                      </td>
                      <td className="py-2 text-right text-lg font-black text-orange-400">
                        116
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p className="mt-4 text-sm text-zinc-500">
                In the SMX Final the same result would be (82.5 + 23) × 2 = 211,
                plus the 10 holeshot points, for 221. Your team&apos;s round
                score adds up your 5 riders, plus your manufacturer bonus.
              </p>
            </Section>
          </div>

          <div className="mt-10 flex flex-col items-center gap-3 text-center">
            <Link
              href="/pro/how-to-play"
              className="text-sm font-black text-orange-500 transition hover:text-orange-400"
            >
              Read the full rules →
            </Link>
            <Link
              href="/pro/team"
              className="rounded-full bg-orange-500 px-7 py-3 font-black text-black transition hover:bg-orange-400"
            >
              Back to MX Gatepicks Pro
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}