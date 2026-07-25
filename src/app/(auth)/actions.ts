"use server";

import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { subscribeToAudience } from "@/lib/email/client";

export async function login(formData: FormData) {
  const email = formData.get("email") as string;
  const password = formData.get("password") as string;
  const redirectTo = formData.get("redirectTo") as string | null;

  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    return { error: error.message };
  }

  redirect(redirectTo || "/");
}

export async function signup(formData: FormData) {
  const email = formData.get("email") as string;
  const password = formData.get("password") as string;
  const name = formData.get("name") as string;

  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: name,
      },
    },
  });

  if (error) {
    return { error: error.message };
  }

  // New customers join the same Resend segment as the Footer newsletter
  // form, so they can receive newsletter Broadcasts later. Never throws
  // (see subscribeToAudience's docstring) — a failed subscribe never blocks
  // account creation.
  await subscribeToAudience({ email, firstName: name });

  // Usually we'd want to redirect them to a page telling them to check their email, 
  // but if email confirmation is off, they will be logged in.
  redirect("/");
}

export async function signInWithGoogle(redirectTo?: string) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  // We need to pass the base URL so Supabase knows where to redirect
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000';
  const callbackUrl = new URL('/auth/callback', baseUrl);

  if (redirectTo) {
    callbackUrl.searchParams.set('next', redirectTo);
  }

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: callbackUrl.toString(),
    },
  });

  if (error) {
    return { error: error.message };
  }

  if (data.url) {
    redirect(data.url);
  }
}

export async function logout() {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  await supabase.auth.signOut();
  redirect("/");
}
