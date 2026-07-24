import { Resend } from "resend";
import type { EmailCategory } from "./categories";

let resendClient: Resend | null = null;

function getResend(): Resend | null {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn("[Email] RESEND_API_KEY is not set — emails will not be sent.");
    return null;
  }
  if (!resendClient) resendClient = new Resend(apiKey);
  return resendClient;
}

/** One address per sender persona from emails/README.md. Swap the domain
 * here if ladiescharm.com's sending domain ever changes in Resend. */
export const SENDERS = {
  noreply: "Ladies Charm <noreply@ladiescharm.com>",
  auth: "Ladies Charm Auth <auth@ladiescharm.com>",
  support: "Ladies Charm Support <support@ladiescharm.com>",
  disputes: "Ladies Charm Disputes <disputes@ladiescharm.com>",
  contact: "Ladies Charm <contact@ladiescharm.com>",
  admin: "Ladies Charm Admin <admin@ladiescharm.com>",
} as const;

/** Comma-separated ADMIN_EMAILS from .env.local, as a clean array. */
export function getAdminEmails(): string[] {
  return (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim())
    .filter(Boolean);
}

export interface SendEmailParams {
  from: string;
  to: string | string[];
  subject: string;
  html: string;
  replyTo?: string;
  /** Which admin-toggleable category this send belongs to (see
   * lib/email/categories.ts) — checked against the store's per-category
   * settings below before anything goes out through Resend. */
  category: EmailCategory;
}

/**
 * Fire-and-forget-safe email sender. Deliberately never throws — a failed
 * or misconfigured email send should never break checkout, order status
 * updates, or any other app flow that calls it. Failures are logged so
 * they're visible in server/Vercel function logs.
 */
export async function sendEmail(params: SendEmailParams): Promise<{ success: boolean; error?: string }> {
  // Dynamic import (not a static one) to match the existing pattern this
  // codebase already uses for other admin/actions.ts settings pulled into
  // non-admin code paths (see api/checkout/route.ts's getAutoBookPostExSetting
  // import) — keeps lib/email/ from statically depending on the app/ layer.
  const { getEmailTogglesSetting } = await import("@/app/admin/actions");
  const toggles = await getEmailTogglesSetting();
  if (!toggles[params.category]) {
    return { success: false, error: `"${params.category}" emails are disabled in admin settings` };
  }

  const resend = getResend();
  if (!resend) return { success: false, error: "RESEND_API_KEY not configured" };
  if (!params.to || (Array.isArray(params.to) && params.to.length === 0)) {
    return { success: false, error: "No recipient" };
  }

  try {
    const { error } = await resend.emails.send({
      from: params.from,
      to: params.to,
      subject: params.subject,
      html: params.html,
      replyTo: params.replyTo,
    });
    if (error) {
      console.error("[Email] Resend error:", error);
      return { success: false, error: error.message };
    }
    return { success: true };
  } catch (err) {
    console.error("[Email] Unexpected send failure:", err);
    return { success: false, error: err instanceof Error ? err.message : "Unknown error" };
  }
}
