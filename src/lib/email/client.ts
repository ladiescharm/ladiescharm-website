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

/** Comma-separated FEEDBACK_EMAILS from .env.local — the only addresses the
 * footer feedback form sends to. Deliberately no fallback to ADMIN_EMAILS:
 * if it isn't configured, feedback fails loudly rather than spilling the
 * owner's mailbox elsewhere. */
export function getFeedbackEmails(): string[] {
  return (process.env.FEEDBACK_EMAILS || "")
    .split(",")
    .map((e) => e.trim())
    .filter(Boolean);
}

/** Comma-separated ORDER_EMAILS from .env.local — the addresses that receive
 * order/product notifications (a subset of ADMIN_EMAILS). Falls back to
 * ADMIN_EMAILS when not configured. */
export function getOrderEmails(): string[] {
  const orderEmails = (process.env.ORDER_EMAILS || "")
    .split(",")
    .map((e) => e.trim())
    .filter(Boolean);
  return orderEmails.length > 0 ? orderEmails : getAdminEmails();
}

/** When false, order/product notification emails (the new-order admin alert)
 * are skipped entirely. Defaults to true so existing setups keep working. */
export function allowOrderEmails(): boolean {
  return (process.env.ALLOW_ORDER_EMAILS ?? "true").toLowerCase() !== "false";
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

export interface SubscribeToAudienceParams {
  email: string;
  firstName?: string;
}

/**
 * Adds an email to the store's Resend segment (RESEND_AUDIENCE_ID) so it can
 * receive newsletter Broadcasts later. Called from two entry points — the
 * Footer newsletter form (app/actions/newsletter.ts) and account creation
 * (app/(auth)/actions.ts's signup()) — both funnel into this one segment.
 *
 * Contacts are global in Resend now (keyed by email across the whole
 * project), so a returning email already exists as a contact even if it's
 * never been in this segment before — `contacts.create` fails for those,
 * so we fall back to `contacts.segments.add` to attach the existing contact
 * to the segment instead. Deliberately never throws, same as sendEmail().
 */
export async function subscribeToAudience(params: SubscribeToAudienceParams): Promise<{ success: boolean; error?: string }> {
  const audienceId = process.env.RESEND_AUDIENCE_ID;
  if (!audienceId) {
    console.warn("[Email] RESEND_AUDIENCE_ID is not set — newsletter/signup subscriptions will not be recorded.");
    return { success: false, error: "RESEND_AUDIENCE_ID not configured" };
  }

  const resend = getResend();
  if (!resend) return { success: false, error: "RESEND_API_KEY not configured" };

  const email = params.email.trim().toLowerCase();
  if (!email) return { success: false, error: "No email provided" };

  try {
    const { error } = await resend.contacts.create({
      email,
      firstName: params.firstName,
      segments: [{ id: audienceId }],
    });

    if (!error) return { success: true };

    // Most likely cause: this email is already a global Contact (e.g. they
    // subscribed once before, or already have an account) — just attach the
    // existing contact to this segment instead of failing outright.
    const { error: addError } = await resend.contacts.segments.add({ email, segmentId: audienceId });
    if (addError) {
      console.error("[Email] Resend audience subscribe error:", addError);
      return { success: false, error: addError.message };
    }
    return { success: true };
  } catch (err) {
    console.error("[Email] Unexpected audience subscribe failure:", err);
    return { success: false, error: err instanceof Error ? err.message : "Unknown error" };
  }
}
