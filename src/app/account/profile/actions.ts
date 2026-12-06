"use server";

import { revalidatePath } from "next/cache";
import { requireTwoFactorUser } from "@/lib/auth";
import { cleanProfileName, isProfilePhoto, type Profile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";

export type ProfileFormState = { ok: boolean; message: string } | null;

// The signed-in person's profile, for their bubble on the settings menu.
// Null when nobody has passed two-factor, rather than sending them to sign
// in, because the menu asks for it in the background.
export async function myProfile(): Promise<Profile | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims || data.claims.aal !== "aal2") return null;
  const email = typeof data.claims.email === "string" ? data.claims.email.toLowerCase() : null;
  const { data: row } = await supabase.from("profiles").select("display_name, photo").maybeSingle();
  return {
    name: cleanProfileName(row?.display_name),
    email,
    photo: isProfilePhoto(row?.photo) ? row.photo : null,
  };
}

// Saves your name and photo. An empty photo field removes the photo.
export async function saveProfile(_prev: ProfileFormState, form: FormData): Promise<ProfileFormState> {
  const { userId, supabase } = await requireTwoFactorUser();
  const name = cleanProfileName(form.get("name"));
  const photoField = String(form.get("photo") ?? "");
  if (photoField && !isProfilePhoto(photoField)) return { ok: false, message: "That photo couldn't be used. Try another one." };

  const { error } = await supabase
    .from("profiles")
    .upsert({ user_id: userId, display_name: name || null, photo: photoField || null, updated_at: new Date().toISOString() });
  if (error) return { ok: false, message: "Couldn't save. Try again." };

  revalidatePath("/account/profile");
  return { ok: true, message: "Saved." };
}
