import {
  eyebrow, heading, cardOpen, cardClose, dataRow, button, renderEmail,
  COLORS, formatPKR,
} from "../components";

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
      headerBg: COLORS.velvet,
      showUnsubscribe: false,
    }),
  };
}
