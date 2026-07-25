"use server";

import { subscribeToAudience } from "@/lib/email/client";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Footer "Newsletter" form submit handler — adds the email to the Resend
 * audience/segment (see lib/email/client.ts's subscribeToAudience) used for
 * newsletter Broadcasts. Same destination segment as account signup
 * (app/(auth)/actions.ts), just a second entry point for people who don't
 * want to create an account.
 */
export async function subscribeToNewsletter(
  formData: FormData
): Promise<{ success: boolean; error?: string }> {
  const email = ((formData.get("email") as string | null) ?? "").trim();

  if (!EMAIL_RE.test(email)) {
    return { success: false, error: "Enter a valid email address." };
  }

  const result = await subscribeToAudience({ email });
  if (!result.success) {
    return { success: false, error: "Something went wrong — please try again." };
  }

  return { success: true };
}
