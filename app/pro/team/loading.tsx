export default function Loading() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-black text-white">
      <div className="flex flex-col items-center gap-4">
        <span className="h-10 w-10 animate-spin rounded-full border-4 border-orange-500 border-t-transparent" />
        <p className="text-xs font-bold uppercase tracking-[0.3em] text-neutral-500">
          Loading…
        </p>
      </div>
    </main>
  );
}
