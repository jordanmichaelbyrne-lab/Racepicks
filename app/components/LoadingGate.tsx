export default function LoadingGate() {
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
