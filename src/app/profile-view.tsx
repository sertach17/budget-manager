"use client";

import { useActionState, useRef, useState } from "react";
import { PROFILE_NAME_MAX, PROFILE_PHOTO_MAX, PROFILE_PHOTO_SIZE, type Profile } from "@/lib/profile";
import { ProfileBubble } from "./profile-bubble";

export type ProfileFormState = { ok: boolean; message: string } | null;

// Turns a picked picture into a small square JPEG: the middle of the
// picture, 160 by 160, as a data URL that fits in the database row.
async function squarePhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    if (!side) throw new Error("empty");
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = PROFILE_PHOTO_SIZE;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas");
    ctx.drawImage(
      img,
      (img.naturalWidth - side) / 2,
      (img.naturalHeight - side) / 2,
      side,
      side,
      0,
      0,
      PROFILE_PHOTO_SIZE,
      PROFILE_PHOTO_SIZE,
    );
    for (const quality of [0.85, 0.7, 0.5]) {
      const data = canvas.toDataURL("image/jpeg", quality);
      if (data.length <= PROFILE_PHOTO_MAX) return data;
    }
    throw new Error("too big");
  } finally {
    URL.revokeObjectURL(url);
  }
}

// The Profile page: your name and photo. Your bubble shows on the settings
// menu, and on the sign-in page of phones and computers where you've signed
// in, so you can tap it instead of typing your email.
export function ProfileView({
  profile,
  action,
  demo = false,
}: {
  profile: Profile;
  action: (prev: ProfileFormState, form: FormData) => Promise<ProfileFormState>;
  demo?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  const [name, setName] = useState(profile.name);
  const [photo, setPhoto] = useState<string | null>(profile.photo);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);

  async function pick(file: File | undefined) {
    if (!file) return;
    setPhotoError(null);
    try {
      setPhoto(await squarePhoto(file));
    } catch {
      setPhotoError("That picture couldn't be read. Try a JPEG or PNG.");
    } finally {
      if (picker.current) picker.current.value = "";
    }
  }

  return (
    <form action={formAction} className="mt-6 space-y-5 rounded-2xl border border-line bg-white/[0.03] p-5">
      <div className="flex items-center gap-4">
        <ProfileBubble profile={{ name, email: profile.email, photo }} size={72} />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => picker.current?.click()}
            className="pressable rounded-xl border border-line bg-white/[0.04] px-3 py-2 text-sm font-medium hover:bg-white/[0.08]"
          >
            {photo ? "Change photo" : "Add a photo"}
          </button>
          {photo ? (
            <button
              type="button"
              onClick={() => setPhoto(null)}
              className="pressable rounded-xl px-3 py-2 text-sm font-medium text-white/60 hover:bg-white/[0.06]"
            >
              Remove photo
            </button>
          ) : null}
          <input ref={picker} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => pick(e.target.files?.[0])} />
        </div>
      </div>
      {photoError ? (
        <p role="alert" className="text-sm text-red-400">
          {photoError}
        </p>
      ) : null}
      <input type="hidden" name="photo" value={photo ?? ""} />
      <label className="block space-y-1">
        <span className="text-sm">Name</span>
        <input
          name="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={PROFILE_NAME_MAX}
          autoComplete="name"
          placeholder="Your name"
          className="w-full rounded-lg border border-white/20 bg-transparent px-3 py-2 outline-none focus:border-emerald-500"
        />
      </label>
      {profile.email ? <p className="text-sm text-white/50">Signed in as {profile.email}</p> : null}
      <div className="flex items-center gap-3">
        <button type="submit" disabled={pending} className="btn-primary pressable rounded-xl px-4 py-2.5 font-medium disabled:opacity-50">
          {pending ? "Saving…" : "Save"}
        </button>
        {state ? (
          <p role="status" className={`text-sm ${state.ok ? "text-emerald-400" : "text-red-400"}`}>
            {state.message}
          </p>
        ) : null}
      </div>
      <p className="text-xs text-white/45">
        {demo
          ? "In the demo, nothing is saved."
          : "Your bubble shows on the sign-in page only on phones and computers where you've signed in. Tap × on the sign-in page to forget a device."}
      </p>
    </form>
  );
}
