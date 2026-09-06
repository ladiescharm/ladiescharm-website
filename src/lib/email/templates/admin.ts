import {
  eyebrow, heading, cardOpen, cardClose, dataRow, quoteBox, button, renderEmail,
  COLORS, formatPKR,
} from "../components";

/** HTML-escape user-supplied values before they reach a template. */
function esc(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export interface NewOrderAdminAlertParams {
  orderNumber: string;
  customerName: string;
  itemsCount: number;
  total: number;
  paymentSummary: string;
  dashboardUrl: string;
}

/** TS port of emails/admin/01-new-order-alert.html (see generate.py). */
export function newOrderAdminAlertTemplate(p: NewOrderAdminAlertParams) {
  const body =
    eyebrow("New Order", COLORS.velvet) +
    heading("New order placed") +
    cardOpen() +
    dataRow("Order number", `#${p.orderNumber}`) +
    dataRow("Customer", p.customerName) +
    dataRow("Items", String(p.itemsCount)) +
    dataRow("Total", formatPKR(p.total), true, COLORS.velvet) +
    dataRow("Payment", p.paymentSummary) +
    cardClose() +
    button("View in Dashboard", p.dashboardUrl);

  return {
    subject: `New order received — #${p.orderNumber} (${formatPKR(p.total)})`,
    html: renderEmail("A new order just came in.", "New Order", body, {
      showUnsubscribe: false,
    }),
  };
}

export interface SiteFeedbackParams {
  name: string;
  replyTo?: string;
  message: string;
}

/** Footer feedback from the website, sent to FEEDBACK_EMAILS. All text
 * fields are escaped here so the email can never carry markup from the
 * sender. */
export function siteFeedbackTemplate(p: SiteFeedbackParams) {
  const preview = p.message.replace(/\s+/g, " ").trim();
  const previewTrunc = preview.slice(0, 60) + (preview.length > 60 ? "…" : "");

  const body =
    eyebrow("Website Feedback", COLORS.velvet) +
    heading("New feedback received") +
    cardOpen() +
    dataRow("Name", esc(p.name || "—")) +
    (p.replyTo ? dataRow("Reply-to", esc(p.replyTo)) : "") +
    cardClose() +
    quoteBox(esc(p.message));

  return {
    subject: `Website Feedback: ${previewTrunc}`,
    html: renderEmail("New website feedback received.", "Website Feedback", body, {
      showUnsubscribe: false,
    }),
  };
}
