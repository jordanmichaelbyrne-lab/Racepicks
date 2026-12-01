import Link from "next/link";
import Navbar from "../components/Navbar";

export const metadata = {
  title: "Delete your account | MX Gatepicks",
  description:
    "How to delete your MX Gatepicks account and what happens to your data.",
};

export default function DeleteAccountInfoPage() {
  return (
    <main className="min-h-screen bg-black text-white">
      <div className="mx-auto max-w-3xl px-6 py-8">
        <Navbar />

        <section className="py-12">
          <p className="text-sm font-black uppercase tracking-[0.3em] text-orange-500">
            MX Gatepicks
          </p>

          <h1 className="mt-4 text-4xl font-black sm:text-5xl">
            Delete your account
          </h1>

          <p className="mt-5 text-lg leading-8 text-zinc-400">
            You can permanently delete your MX Gatepicks account and
            associated data at any time, in the app or on the website.
          </p>

          <h2 className="mt-10 text-2xl font-black">How to delete</h2>
          <ol className="mt-4 list-decimal space-y-2 pl-6 leading-7 text-zinc-300">
            <li>Log in to MX Gatepicks (app or mxgatepicks.com).</li>
            <li>
              Open your <strong>Workshop</strong> page.
            </li>
            <li>
              Click <strong>Delete Account</strong>.
            </li>
            <li>
              Type <strong>DELETE</strong> to confirm, then click{" "}
              <strong>Permanently Delete</strong>.
            </li>
          </ol>

          <p className="mt-4 leading-7 text-zinc-400">
            Can&apos;t log in? Email{" "}
            <a
              href="mailto:support@mxgatepicks.com"
              className="font-bold text-orange-500"
            >
              support@mxgatepicks.com
            </a>{" "}
            from the address you registered with and we will delete the
            account for you.
          </p>

          <h2 className="mt-10 text-2xl font-black">What is deleted</h2>
          <ul className="mt-4 list-disc space-y-2 pl-6 leading-7 text-zinc-300">
            <li>Your email address and login. The account is disabled and can never be signed in to again.</li>
            <li>Your name, display name and profile photo.</li>
            <li>Your favourite rider and manufacturer.</li>
            <li>Your Pro access.</li>
          </ul>

          <h2 className="mt-10 text-2xl font-black">What is kept</h2>
          <p className="mt-4 leading-7 text-zinc-300">
            So that leaderboards, past results and Banter discussions stay
            accurate for other players, your past picks, scores, team
            entries and Banter posts are kept but are no longer linked to
            you. They appear under a generic name such as &quot;Deleted
            User&quot;. If you also want specific Banter posts or comments
            removed, email{" "}
            <a
              href="mailto:support@mxgatepicks.com"
              className="font-bold text-orange-500"
            >
              support@mxgatepicks.com
            </a>{" "}
            and we will remove them. Deletion is immediate and cannot be
            undone.
          </p>

          <div className="mt-10">
            <Link
              href="/workshop"
              className="rounded-full bg-orange-500 px-8 py-4 font-black text-black transition hover:bg-orange-400"
            >
              Go to Workshop
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}