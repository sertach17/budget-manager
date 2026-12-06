"use client";

import { useActionState, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { forgetProfile, parseSavedProfiles, savedProfilesSnapshot, subscribeSavedProfiles } from "@/lib/saved-profiles";
import { profileLabel } from "@/lib/profile";
import { ProfileBubble } from "../profile-bubble";
import { signIn, type LoginState } from "./actions";
import { buttonClass, ErrorText, inputClass } from "../ui";

const initialState: LoginState = { error: null };

// Bubbles for the people who have signed in on this device. Tapping one fills
// in their email; × forgets them here. Nothing shows on a new device.
function SavedProfiles({ chosen, onPick }: { chosen: string; onPick: (email: string) => void }) {
  // Nothing on the server, where no device is known.
  const raw = useSyncExternalStore(subscribeSavedProfiles, savedProfilesSnapshot, () => "[]");
  const people = useMemo(() => parseSavedProfiles(raw), [raw]);
  if (people.length === 0) return null;
  return (
    <div className="mb-6">
      <p className="mb-3 text-sm text-black/60 dark:text-white/60">Who&apos;s signing in?</p>
      <ul className="flex flex-wrap gap-4">
        {people.map((p) => {
          const picked = p.email === chosen;
          const label = profileLabel(p);
          return (
            <li key={p.email} className="relative">
              <button
                type="button"
                onClick={() => onPick(p.email)}
                aria-pressed={picked}
                className="pressable flex w-20 flex-col items-center gap-1.5 rounded-2xl p-1.5"
              >
                <ProfileBubble
                  profile={p}
                  size={60}
                  className={picked ? "ring-[3px] ring-emerald-400" : "opacity-90"}
                />
                <span className="w-full truncate text-center text-xs font-medium">{label}</span>
              </button>
              <button
                type="button"
                aria-label={`Forget ${label} on this device`}
                onClick={() => {
                  forgetProfile(p.email);
                  if (picked) onPick("");
                }}
                className="absolute right-0 top-0 flex h-6 w-6 items-center justify-center rounded-full border border-white/15 bg-[#171b2b] text-xs text-white/70 hover:text-white"
              >
                ×
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function LoginForm() {
  const [state, formAction, pending] = useActionState(signIn, initialState);
  const [email, setEmail] = useState("");
  const password = useRef<HTMLInputElement>(null);
  return (
    <>
      <SavedProfiles
        chosen={email}
        onPick={(picked) => {
          setEmail(picked);
          if (picked) password.current?.focus();
        }}
      />
      <form action={formAction} className="space-y-4">
        <label className="block space-y-1">
          <span className="text-sm">Email</span>
          <input
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
          />
        </label>
        <label className="block space-y-1">
          <span className="text-sm">Password</span>
          <input
            ref={password}
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className={inputClass}
          />
        </label>
        <ErrorText message={state.error} />
        <button type="submit" disabled={pending} className={buttonClass}>
          {pending ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </>
  );
}
