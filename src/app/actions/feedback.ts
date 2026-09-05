"use server";

import { sendEmail, SENDERS, getAdminEmails } from "@/lib/email/client";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Sends developer feedback from the Footer to every ADMIN_EMAILS address.
 * Reuses the "newOrderAdminAlert" email toggle (admin notifications) so no
 * new category plumbing is needed.
 */
export async function sendFeedback(formData: FormData): Promise<{ ok?: boolean; error?: string }> {
  const name = (formData.get("name") as string || "").trim();
  const contact = (formData.get("email") as string || "").trim();
  const message = (formData.get("message") as string || "").trim();

  if (!message) return { error: "Please write a message." };

  const to = getAdminEmails();
  if (to.length === 0) {
    console.warn("[Feedback] ADMIN_EMAILS not configured — nothing to send to.");
    return { error: "Feedback is not configured yet." };
  }

  const preview = message.slice(0, 60) + (message.length > 60 ? "…" : "");
  const result = await sendEmail({
    from: SENDERS.contact,
    to,
    subject: `Website Feedback: ${preview}`,
    replyTo: contact || undefined,
    category: "newOrderAdminAlert",
    html: `
      <div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.6;color:#2D2A2E">
        <h2 style="color:#8B3A62;margin-bottom:12px">Website Feedback</h2>
        <p><strong>Name:</strong> ${escapeHtml(name || "—")}</p>
        ${contact ? `<p><strong>Reply-to:</strong> ${escapeHtml(contact)}</p>` : ""}
        <p><strong>Message:</strong></p>
        <p style="white-space:pre-wrap;background:#F9E8E0;border-radius:8px;padding:12px">${escapeHtml(message)}</p>
      </div>
    `,
  });

  if (!result.success) {
    console.error("[Feedback] Send failed:", result.error);
    return { error: "Could not send your message. Please email support directly." };
  }
  return { ok: true };
}