// Profiles remembered on this device, so the sign-in page can show a bubble
// for each person who has signed in here before. Kept only in this browser
// (localStorage): the sign-in page itself is public and never lists anyone.
import { cleanProfileName, isProfilePhoto, type Profile } from "./profile";

const KEY = "budget-manager:saved-profiles";
const MAX = 4;

export type SavedProfile = Profile & { email: string };

const listeners = new Set<() => void>();

// For useSyncExternalStore: the raw stored list, which only changes when the
// list does, and a way to hear about changes (here or in another tab).
export function subscribeSavedProfiles(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function savedProfilesSnapshot(): string {
  try {
    return localStorage.getItem(KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

export function parseSavedProfiles(raw: string): SavedProfile[] {
  try {
    const list: unknown = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return list
      .filter((p): p is SavedProfile => typeof p?.email === "string" && /^[^@\s]+@[^@\s]+$/.test(p.email))
      .map((p) => ({ email: p.email, name: cleanProfileName(p.name), photo: isProfilePhoto(p.photo) ? p.photo : null }))
      .slice(0, MAX);
  } catch {
    return [];
  }
}

const read = () => parseSavedProfiles(savedProfilesSnapshot());

function write(list: SavedProfile[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX)));
  } catch {
    // Private browsing or full storage: the bubbles just don't show.
  }
  listeners.forEach((l) => l());
}

// Puts this person first, replacing their older copy.
export function rememberProfile(profile: SavedProfile) {
  const email = profile.email.toLowerCase();
  write([{ ...profile, email }, ...read().filter((p) => p.email.toLowerCase() !== email)]);
}

export function forgetProfile(email: string) {
  write(read().filter((p) => p.email.toLowerCase() !== email.toLowerCase()));
}
