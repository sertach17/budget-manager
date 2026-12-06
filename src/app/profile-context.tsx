"use client";

import { createContext, useContext, useMemo, useState } from "react";
import type { Profile } from "@/lib/profile";

// The demo's made-up profile, so the demo's Profile page can change the
// bubble on its settings menu. The signed-in site reads the real profile
// from the database instead and has no provider.

type DemoProfileState = { profile: Profile; setProfile: (p: Profile) => void };

const DemoProfileContext = createContext<DemoProfileState | null>(null);

export const DEMO_PROFILE: Profile = { name: "Alex Rivera", email: "alex@example.com", photo: null };

export function DemoProfileProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<Profile>(DEMO_PROFILE);
  const value = useMemo(() => ({ profile, setProfile }), [profile]);
  return <DemoProfileContext.Provider value={value}>{children}</DemoProfileContext.Provider>;
}

// Null outside the demo.
export function useDemoProfile() {
  return useContext(DemoProfileContext);
}
