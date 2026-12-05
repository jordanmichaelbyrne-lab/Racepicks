// Run from the repo root:  node apply-loading-logo.mjs
// Creates one shared loading component and points every loading.tsx at it.
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { dirname } from "node:path";

const component = `export default function LoadingGate() {
  return (
    <main className="fixed inset-0 z-[9999] flex min-h-screen items-center justify-center bg-black text-white">
      <div className="w-full max-w-sm px-8 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/logos/mxgatepicks-loading-logo.png"
          alt="MX Gatepicks"
          className="mx-auto w-full max-w-[18rem]"
        />

        <div className="mt-10 h-1.5 overflow-hidden rounded-full bg-zinc-900">
          <div className="racepicks-loading-bar h-full rounded-full bg-orange-500" />
        </div>
      </div>
    </main>
  );
}
`;

const page = `import LoadingGate from "@/app/components/LoadingGate";

export default function Loading() {
  return <LoadingGate />;
}
`;

const files = [
  "app/loading.tsx",
  "app/account/loading.tsx",
  "app/admin/loading.tsx",
  "app/admin/results/loading.tsx",
  "app/admin/standings/loading.tsx",
  "app/banter/groups/[groupId]/loading.tsx",
  "app/banter/loading.tsx",
  "app/banter/posts/[postId]/loading.tsx",
  "app/competitions/[competitionId]/loading.tsx",
  "app/leaderboard/[userId]/loading.tsx",
  "app/leaderboard/loading.tsx",
  "app/picks/loading.tsx",
  "app/pro/how-to-play/loading.tsx",
  "app/pro/loading.tsx",
  "app/results/loading.tsx",
  "app/workshop/loading.tsx",
];

if (!existsSync("app") || !existsSync("package.json")) {
  console.error("Run this from C:\\Projects\\Racepicks\\racepicks (the folder with package.json).");
  process.exit(1);
}

mkdirSync("app/components", { recursive: true });
writeFileSync("app/components/LoadingGate.tsx", component);
console.log("wrote app/components/LoadingGate.tsx");

for (const f of files) {
  if (!existsSync(dirname(f))) {
    console.log("skipped (folder missing): " + f);
    continue;
  }
  writeFileSync(f, page);
  console.log("wrote " + f);
}
console.log("Done.");