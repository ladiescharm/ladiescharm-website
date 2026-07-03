"use server";

import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";

export async function updateProfile(formData: FormData) {
  const name = formData.get("name") as string;
  const phone = formData.get("phone") as string;

  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not logged in" };

  // Update auth metadata for name
  const { error: authError } = await supabase.auth.updateUser({
    data: { full_name: name }
  });

  if (authError) return { error: authError.message };

  // Update profiles table for phone
  const { error: profileError } = await supabase
    .from('profiles')
    .update({ phone_number: phone })
    .eq('id', user.id);

  if (profileError) {
    // If table doesn't exist yet, we silently ignore to not break the UI while the user hasn't run the SQL
    console.error("Profile update error", profileError);
  }

  revalidatePath("/profile");
  return { success: true };
}

export async function updatePassword(formData: FormData) {
  const password = formData.get("password") as string;
  const confirmPassword = formData.get("confirmPassword") as string;

  if (password !== confirmPassword) {
    return { error: "Passwords do not match" };
  }

  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  const { error } = await supabase.auth.updateUser({ password });

  if (error) return { error: error.message };

  return { success: true };
}

export async function updateNotifications(formData: FormData) {
  const email = formData.get("email") === "on";
  const sms = formData.get("sms") === "on";
  const marketing = formData.get("marketing") === "on";

  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not logged in" };

  // We could also store this in user_metadata if profiles table isn't ready
  const { error } = await supabase
    .from('profiles')
    .upsert({
      id: user.id,
      email_notifications: email,
      sms_notifications: sms,
      marketing_notifications: marketing,
      updated_at: new Date().toISOString()
    });

  if (error) {
    console.error("Notifications update error", error);
    // fallback to metadata just in case
    await supabase.auth.updateUser({
      data: { notifications: { email, sms, marketing } }
    });
  }

  revalidatePath("/profile/notifications");
  return { success: true };
}
