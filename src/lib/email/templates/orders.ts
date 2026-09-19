import {
  eyebrow, heading, subheading, paragraph, smallMuted, button, secondaryLink,
  divider, cardOpen, cardClose, dataRow, lineItem, alertBox, renderEmail,
  COLORS, formatPKR, formatOrderDate,
} from "../components";

/** Shared by every template below — swap here if the domain ever changes. */

export interface EmailOrderItem {
  name: string;
  meta: string;
  price: number;
}

export interface OrderConfirmationParams {
  customerName: string;
  orderNumber: string;
  orderDateIso: string;
  paymentMethodLabel: string;
  items: EmailOrderItem[];
  subtotal: number;
  shippingCost: number;
  /** PKR taken off the goods subtotal (coupon or store-wide sale); 0/omitted hides the row. */
  discountAmount?: number;
  /** Coupon code or sale name, shown next to the discount row. */
  discountLabel?: string;
  total: number;
  shippingAddressHtml: string;
  trackUrl: string;
}

export function orderConfirmationTemplate(p: OrderConfirmationParams) {
  const discountRow =
    (p.discountAmount ?? 0) > 0
      ? dataRow(
          p.discountLabel ? `Discount (${p.discountLabel})` : "Discount",
          `− ${formatPKR(p.discountAmount as number)}`
        )
      : "";
  const itemsHtml = p.items.map((i) => lineItem(i.name, i.meta, formatPKR(i.price))).join("");
  const body =
    eyebrow("Order Confirmed") +
    heading(`Thank you for your order, ${p.customerName}`) +
    paragraph("We're preparing your pieces with care. You'll get another email the moment your order ships.") +
    cardOpen() +
    dataRow("Order number", `#${p.orderNumber}`) +
    dataRow("Order date", formatOrderDate(p.orderDateIso)) +
    dataRow("Payment method", p.paymentMethodLabel) +
    cardClose() +
    subheading("Order summary") +
    itemsHtml +
    divider() +
    dataRow("Subtotal", formatPKR(p.subtotal)) +
    discountRow +
    dataRow("Shipping", formatPKR(p.shippingCost)) +
    dataRow("Total", formatPKR(p.total), true, COLORS.velvet) +
    button("Track Your Order", p.trackUrl) +
    subheading("Delivery address") +
    paragraph(p.shippingAddressHtml) +
    smallMuted("Questions about this order? Reach out to support@ladiescharm.com.");

  return {
    subject: `Your Ladies Charm order #${p.orderNumber} is confirmed`,
    html: renderEmail(
      "Thank you for your order — here's everything you need to know.",
      "Order Confirmed",
      body
    ),
  };
}

export interface OrderDeliveredParams {
  customerName: string;
  orderNumber: string;
  /** Points customers at their orders list to leave a review or start a
   * return — there's no dedicated per-order page in the app yet, both the
   * "Leave a Review" and "Start a return" flows live as row actions on
   * /profile/orders (see WriteReviewButton.tsx / ReturnOrderButton.tsx). */
  ordersUrl: string;
}

/** TS port of emails/noreply/03-order-delivered.html (see generate.py). */
export function orderDeliveredTemplate(p: OrderDeliveredParams) {
  const body =
    eyebrow("Delivered") +
    heading(`It's arrived, ${p.customerName}`) +
    paragraph(`Order #${p.orderNumber} was delivered today. We hope every piece feels as lovely in hand as it looked on screen.`) +
    button("Leave a Review", p.ordersUrl) +
    divider() +
    subheading("Something not quite right?") +
    paragraph("If an item arrived damaged or isn't what you expected, we'll make it right within 3 days of delivery.") +
    secondaryLink("Start a return or exchange →", p.ordersUrl);

  return {
    subject: "Delivered! Enjoy your Ladies Charm pieces ✧",
    html: renderEmail(
      "Your order has arrived. We'd love to know what you think.",
      "Order Delivered",
      body
    ),
  };
}

export interface OrderShippedParams {
  customerName: string;
  orderNumber: string;
  trackingNumber: string;
  trackUrl: string;
  shippingAddressHtml: string;
}

/** TS port of emails/noreply/02-order-shipped.html (see generate.py). */
export function orderShippedTemplate(p: OrderShippedParams) {
  const body =
    eyebrow("On Its Way") +
    heading("Your order has shipped") +
    paragraph(`Good news, ${p.customerName} — order #${p.orderNumber} left our studio and is on its way to you.`) +
    cardOpen() +
    dataRow("Courier", "PostEx") +
    dataRow("Tracking number", p.trackingNumber) +
    dataRow("Estimated delivery", "2–5 business days, depending on your city") +
    cardClose() +
    button("Track Package", p.trackUrl) +
    subheading("Shipping to") +
    paragraph(p.shippingAddressHtml) +
    smallMuted("Someone should be available to receive the package, as most items are shipped in protective jewelry boxes.");

  return {
    subject: `Your order is on its way ✧ #${p.orderNumber}`,
    html: renderEmail(
      "Your Ladies Charm order has shipped and is headed your way.",
      "Order Shipped",
      body
    ),
  };
}

export interface PaymentFailedParams {
  orderNumber: string;
  retryUrl: string;
}

/** TS port of emails/noreply/05-payment-failed.html (see generate.py). */
export function paymentFailedTemplate(p: PaymentFailedParams) {
  const body =
    eyebrow("Payment Issue", COLORS.charcoal) +
    heading("We couldn't complete your payment") +
    paragraph(`Your card was declined while placing order #${p.orderNumber}, so nothing was charged and your items are still saved in your cart.`) +
    alertBox("Common causes: insufficient funds, incorrect CVV, or your bank blocking online transactions. You can try again with the same or a different card.") +
    button("Retry Payment", p.retryUrl) +
    smallMuted("If this keeps happening, write to support@ladiescharm.com and we'll help you complete the order manually.");

  return {
    subject: "We couldn't process payment for your order",
    html: renderEmail(
      "There was an issue with your payment — no charge was made.",
      "Payment Failed",
      body
    ),
  };
}
