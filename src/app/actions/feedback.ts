"use server";

import { sendEmail, SENDERS, getFeedbackEmails } from "@/lib/email/client";
import { siteFeedbackTemplate } from "@/lib/email/templates/admin";

/**
 * Sends developer feedback from the Footer to every address in
 * FEEDBACK_EMAILS — and only those, never ADMIN_EMAILS. Uses its own
 * "siteFeedback" email category so the admin's "New Order Alert" toggle
 * can't silently kill feedback (it can be disabled in Admin → Settings →
 * General → Notifications and defaults to on).
 */
export async function sendFeedback(formData: FormData): Promise<{ ok?: boolean; error?: string }> {
  const name = (formData.get("name") as string || "").trim();
  const contact = (formData.get("email") as string || "").trim();
  const message = (formData.get("message") as string || "").trim();

  if (!message) return { error: "Please write a message." };

  const to = getFeedbackEmails();
  if (to.length === 0) {
    console.warn("[Feedback] FEEDBACK_EMAILS not configured — nothing to send to.");
    return { error: "Feedback is not configured yet." };
  }

  const { subject, html } = siteFeedbackTemplate({
    name,
    replyTo: contact || undefined,
    message,
  });

  const result = await sendEmail({
    from: SENDERS.contact,
    to,
    subject,
    html,
    replyTo: contact || undefined,
    category: "siteFeedback",
  });

  if (!result.success) {
    console.error("[Feedback] Send failed:", result.error);
    return { error: "Could not send your message. Please email support directly." };
  }
  return { ok: true };
}