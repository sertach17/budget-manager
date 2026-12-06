// A person's profile: the name and photo shown in their bubble on the
// settings menu and, on devices where they've signed in, on the sign-in page.

export type Profile = {
  name: string;
  email: string | null;
  // A small square JPEG as a data URL, or null for an initials bubble.
  photo: string | null;
};

export const PROFILE_NAME_MAX = 40;
// A 160 by 160 JPEG is about 10 to 20 thousand characters as a data URL.
export const PROFILE_PHOTO_MAX = 60_000;
export const PROFILE_PHOTO_SIZE = 160;

const PHOTO = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/;

export function cleanProfileName(value: unknown): string {
  return String(value ?? "").trim().replace(/\s+/g, " ").slice(0, PROFILE_NAME_MAX);
}

export function isProfilePhoto(value: unknown): value is string {
  return typeof value === "string" && value.length <= PROFILE_PHOTO_MAX && PHOTO.test(value);
}

// "Ana María" -> "AM"; no name -> the first letter of the email; else "?".
export function profileInitials(name: string, email: string | null): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length) return (words[0][0] + (words.length > 1 ? words[words.length - 1][0] : "")).toUpperCase();
  return email ? email[0].toUpperCase() : "?";
}

// The name to show: the one they picked, or the part of the email before @.
export function profileLabel(profile: Pick<Profile, "name" | "email">): string {
  return profile.name || (profile.email ? profile.email.split("@")[0] : "You");
}
