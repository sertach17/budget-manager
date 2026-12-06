import { profileInitials, profileLabel, type Profile } from "@/lib/profile";

// A round picture of a person: their photo, or their initials on a colored
// circle. Used on the settings menu, the Profile page and the sign-in page.
export function ProfileBubble({
  profile,
  size = 40,
  className = "",
}: {
  profile: Pick<Profile, "name" | "email" | "photo">;
  size?: number;
  className?: string;
}) {
  const label = profileLabel(profile);
  const style = { width: size, height: size };
  if (profile.photo) {
    return (
      // A data URL, so next/image has nothing to optimize.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={profile.photo} alt={label} style={style} className={`shrink-0 rounded-full object-cover ring-2 ring-white/15 ${className}`} />
    );
  }
  return (
    <span
      role="img"
      aria-label={label}
      style={{ ...style, fontSize: Math.round(size * 0.38) }}
      className={`flex shrink-0 items-center justify-center rounded-full bg-linear-to-br from-violet-500 via-sky-500 to-emerald-400 font-semibold text-white ring-2 ring-white/15 ${className}`}
    >
      {profileInitials(profile.name, profile.email)}
    </span>
  );
}
