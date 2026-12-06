import type { Metadata } from "next";
import { Suspense } from "react";
import { requireTwoFactorUser } from "@/lib/auth";
import { AppHeader } from "../../app-header";
import { ProfileView } from "../../profile-view";
import { myProfile, saveProfile } from "./actions";

export const metadata: Metadata = { title: "Profile · Budget Manager" };

async function YourProfile() {
  await requireTwoFactorUser();
  const profile = await myProfile();
  if (!profile) return null;
  return <ProfileView profile={profile} action={saveProfile} />;
}

export default function ProfilePage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 sm:py-10">
      <AppHeader />
      <h1 className="mt-6 text-xl font-semibold">Profile</h1>
      <p className="mt-2 text-sm text-black/60 dark:text-white/60">Your name and photo, shown in your bubble.</p>
      <Suspense fallback={<p className="mt-6 text-sm text-white/50">Loading…</p>}>
        <YourProfile />
      </Suspense>
    </main>
  );
}
