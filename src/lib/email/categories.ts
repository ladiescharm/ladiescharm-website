/**
 * Canonical list of email categories the store sends, each independently
 * toggleable from Admin → Settings → General → Notifications. Deliberately
 * a plain module (no "use server", no Resend import) so it's safe to import
 * from anywhere — the admin settings UI (client component), the settings
 * server actions, and lib/email/client.ts's sendEmail() all share this one
 * source of truth instead of drifting apart.
 */

export const EMAIL_CATEGORIES = [
  "orderConfirmation",
  "orderShipped",
  "orderDelivered",
  "paymentFailed",
  "newOrderAdminAlert",
  "siteFeedback",
] as const;

export type EmailCategory = (typeof EMAIL_CATEGORIES)[number];

export type EmailToggles = Record<EmailCategory, boolean>;

export const DEFAULT_EMAIL_TOGGLES: EmailToggles = {
  orderConfirmation: true,
  orderShipped: true,
  orderDelivered: true,
  paymentFailed: true,
  newOrderAdminAlert: true,
  siteFeedback: true,
};

export const EMAIL_CATEGORY_INFO: Record<EmailCategory, { label: string; hint: string }> = {
  orderConfirmation: {
    label: "Order Confirmation",
    hint: "Sent to the customer the moment their order is placed (COD) or payment is confirmed (online).",
  },
  orderShipped: {
    label: "Order Shipped",
    hint: "Sent to the customer when PostEx marks the order as picked up / in transit.",
  },
  orderDelivered: {
    label: "Order Delivered",
    hint: "Sent to the customer when PostEx marks the order as delivered.",
  },
  paymentFailed: {
    label: "Payment Failed",
    hint: "Sent to the customer when an online payment attempt fails.",
  },
  newOrderAdminAlert: {
    label: "New Order Alert (Admin)",
    hint: "Sent to every address in ORDER_EMAILS (falls back to ADMIN_EMAILS, gated by ALLOW_ORDER_EMAILS) whenever a new order comes in.",
  },
  siteFeedback: {
    label: "Site Feedback",
    hint: "Sent to every address in FEEDBACK_EMAILS when someone submits the feedback form in the Footer.",
  },
};
