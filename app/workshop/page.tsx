import { redirect } from "next/navigation";
import Link from "next/link";
import Navbar from "../components/Navbar";
import { createClient } from "../lib/supabase/server";
import DeleteAccountButton from "./DeleteAccountButton";
import PasswordForm from "./PasswordForm";
import ProfileForm from "./ProfileForm";
import SignOutButton from "./SignOutButton";
import AvatarUpload from "./AvatarUpload";

type Profile = {
  display_name: string | null;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  role: string | null;
  created_at: string | null;
};

function formatJoinedDate(date: string | null) {
  if (!date) {
    return "MX Gatepicks Member";
  }

  return `Joined ${new Intl.DateTimeFormat("en-AU", {
    month: "long",
    year: "numeric",
    timeZone: "Australia/Brisbane",
  }).format(new Date(date))}`;
}

function getMetadataString(
  metadata: Record<string, unknown>,
  key: string
) {
  const value = metadata[key];

  return typeof value === "string" ? value.trim() : "";
}

export default async function WorkshopPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select(
      `
        display_name,
        first_name,
        last_name,
        avatar_url,
        role,
        created_at
      `
    )
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    throw new Error(profileError.message);
  }

  const typedProfile = profile as Profile | null;
  const metadata = user.user_metadata as Record<string, unknown>;

  const displayName: string =
    typedProfile?.display_name?.trim() ||
    getMetadataString(metadata, "display_name") ||
    user.email?.split("@")[0] ||
    "MX Gatepicks Player";

  const firstName: string =
    typedProfile?.first_name?.trim() ||
    getMetadataString(metadata, "first_name");

  const lastName: string =
    typedProfile?.last_name?.trim() ||
    getMetadataString(metadata, "last_name");

  const memberLabel =
    typedProfile?.role === "admin"
      ? "MX Gatepicks Administrator"
      : "MX Gatepicks Member";

  const joinedLabel = formatJoinedDate(
    typedProfile?.created_at ?? user.created_at ?? null
  );

  return (
    <main className="min-h-screen bg-black text-white">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        <Navbar />

        <section className="py-12 sm:py-16">
          <div className="max-w-3xl">
            <p className="text-sm font-black uppercase tracking-[0.35em] text-orange-500">
              Account Setup
            </p>

            <h1 className="mt-4 text-5xl font-black tracking-tight sm:text-6xl md:text-7xl">
              Workshop
            </h1>

            <p className="mt-5 max-w-2xl text-lg leading-8 text-zinc-400">
              Manage your MX Gatepicks profile, account security and
              membership settings.
            </p>
          </div>

          <section className="mt-10 overflow-hidden rounded-3xl border border-zinc-800 bg-zinc-950">
            <div className="relative overflow-hidden p-7 sm:p-10">
              <div className="absolute inset-x-0 top-0 h-1 bg-orange-500" />

              <div className="flex flex-col items-center gap-6 text-center sm:flex-row sm:text-left">
                <AvatarUpload
                  userId={user.id}
                  displayName={displayName}
                  currentAvatarUrl={typedProfile?.avatar_url ?? null}
                />

                <div className="min-w-0">
                  <p className="text-xs font-black uppercase tracking-[0.3em] text-orange-500">
                    Rider Card
                  </p>

                  <h2 className="mt-3 break-words text-4xl font-black tracking-tight sm:text-5xl">
                    {displayName}
                  </h2>

                  <p className="mt-3 font-bold text-zinc-300">
                    {memberLabel}
                  </p>

                  <p className="mt-1 text-sm text-zinc-500">
                    {joinedLabel}
                  </p>
                </div>
              </div>
            </div>
          </section>

          <div className="mt-8 grid gap-6 lg:grid-cols-2">
            <ProfileForm
              userId={user.id}
              initialDisplayName={displayName}
              initialFirstName={firstName}
              initialLastName={lastName}
              email={user.email ?? "No email address"}
            />

            <PasswordForm />

            <section className="rounded-3xl border border-zinc-800 bg-zinc-950 p-7 sm:p-8">
              <div className="flex items-start justify-between gap-5">
                <div>
                  <p className="text-xs font-black uppercase tracking-[0.3em] text-orange-500">
                    MX Gatepicks
                  </p>

                  <h2 className="mt-3 text-3xl font-black">
                    How to Play
                  </h2>
                </div>

                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-orange-500/10 text-2xl">
                  📖
                </div>
              </div>

              <p className="mt-5 leading-7 text-zinc-400">
                A refresher on scoring, the wildcard position, and
                how the weekly pick cycle works.
              </p>

              <Link
                href="/how-to-play"
                className="mt-6 block w-full rounded-full border border-orange-500 px-6 py-3 text-center font-black text-orange-500 transition hover:bg-orange-500 hover:text-black"
              >
                Read the Rules
              </Link>

              <Link
                href="/pro/how-to-play"
                className="mt-3 block text-center text-sm font-bold text-zinc-500 transition hover:text-orange-500"
              >
                New: How MX Gatepicks Pro Works →
              </Link>
            </section>

            <section className="rounded-3xl border border-zinc-800 bg-zinc-950 p-7 sm:p-8">
              <div className="flex items-start justify-between gap-5">
                <div>
                  <p className="text-xs font-black uppercase tracking-[0.3em] text-orange-500">
                    MX Gatepicks
                  </p>

                  <h2 className="mt-3 text-3xl font-black">
                    MX Gatepicks Pro
                  </h2>
                </div>

                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-orange-500/10 text-2xl">
                  🏁
                </div>
              </div>

              <div className="mt-7 rounded-2xl border border-orange-500/30 bg-orange-500/10 p-6">
                <p className="text-xs font-black uppercase tracking-[0.25em] text-orange-400">
                  Now Live · Free in 2027
                </p>

                <p className="mt-3 text-3xl font-black">
                  Team Manager
                </p>

                <p className="mt-3 leading-7 text-zinc-400">
                  Build a five-rider fantasy team, manage a salary cap,
                  and compete in a separate season-long championship
                  alongside your regular MX Gatepicks picks.
                </p>
              </div>

              <Link
                href="/pro"
                className="mt-6 block w-full rounded-full bg-orange-500 px-6 py-3 text-center font-black text-black transition hover:bg-orange-400"
              >
                Build Your Pro Team
              </Link>
            </section>

            <section className="rounded-3xl border border-zinc-800 bg-zinc-950 p-7 sm:p-8">
              <div className="flex items-start justify-between gap-5">
                <div>
                  <p className="text-xs font-black uppercase tracking-[0.3em] text-orange-500">
                    MX Gatepicks
                  </p>

                  <h2 className="mt-3 text-3xl font-black">
                    Legal
                  </h2>
                </div>

                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-orange-500/10 text-2xl">
                  📄
                </div>
              </div>

              <p className="mt-5 leading-7 text-zinc-400">
                Review the terms you agreed to and how we handle your
                personal information.
              </p>

              <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                <Link
                  href="/terms"
                  className="flex-1 rounded-full border border-orange-500 px-6 py-3 text-center font-black text-orange-500 transition hover:bg-orange-500 hover:text-black"
                >
                  Terms &amp; Conditions
                </Link>

                <Link
                  href="/privacy"
                  className="flex-1 rounded-full border border-orange-500 px-6 py-3 text-center font-black text-orange-500 transition hover:bg-orange-500 hover:text-black"
                >
                  Privacy Policy
                </Link>
              </div>
            </section>

            <section className="rounded-3xl border border-zinc-800 bg-zinc-950 p-7 sm:p-8">
              <div className="flex items-start justify-between gap-5">
                <div>
                  <p className="text-xs font-black uppercase tracking-[0.3em] text-orange-500">
                    Session
                  </p>

                  <h2 className="mt-3 text-3xl font-black">
                    Account Access
                  </h2>
                </div>

                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-orange-500/10 text-2xl">
                  🚪
                </div>
              </div>

              <p className="mt-5 leading-7 text-zinc-400">
                Sign out of MX Gatepicks on this device. Your picks and
                account information will remain safely stored.
              </p>

              <SignOutButton />
            </section>
          </div>

          <section className="mt-8 rounded-3xl border border-red-500/30 bg-red-500/5 p-7 sm:p-8">
            <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
              <div>
                <p className="text-xs font-black uppercase tracking-[0.3em] text-red-400">
                  Danger Zone
                </p>

                <h2 className="mt-3 text-3xl font-black">
                  Delete Account
                </h2>

                <p className="mt-3 max-w-2xl leading-7 text-zinc-400">
                  Permanently delete your MX Gatepicks login, profile and
                  access to this account. This action cannot be undone.
                </p>
              </div>

              <DeleteAccountButton />
            </div>
          </section>

          <div className="mt-8 text-center">
            <Link
              href="/account"
              className="inline-flex items-center gap-2 font-black text-zinc-400 transition hover:text-orange-500"
            >
              <span>←</span>
              <span>Back to Player Dashboard</span>
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}