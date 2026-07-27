import {
  eyebrow, heading, paragraph, button, secondaryLink, divider, codeBox,
  smallMuted, lineItem, renderEmail, COLORS, formatPKR,
} from "../components";
import type { EmailOrderItem } from "./orders";

// ── Sale / announcement ──────────────────────────────────────────────────

export interface PromotionParams {
  /** Small uppercase label above the headline, e.g. "New Arrivals", "Sale". */
  eyebrowText: string;
  headline: string;
  bodyText: string;
  /** Optional hero/banner image — full-width, sits above the body copy. */
  imageUrl?: string;
  /** Optional discount code shown in a dashed box. */
  discountCode?: string;
  ctaLabel: string;
  ctaUrl: string;
  secondaryLabel?: string;
  secondaryUrl?: string;
  /** Small print below a divider — sale window, exclusions, etc. */
  finePrint?: string;
}

/** General-purpose marketing/promotional email — sales, new drops,
 * restocks, seasonal campaigns. Swap in copy + a CTA per send; nothing
 * here is order- or account-specific like the transactional templates. */
export function promotionTemplate(p: PromotionParams) {
  const imageHtml = p.imageUrl
    ? `<img src="${p.imageUrl}" width="520" alt="" style="display:block;width:100%;max-width:520px;height:auto;border-radius:10px;margin:0 0 26px 0;">`
    : "";
  const secondaryHtml = p.secondaryLabel && p.secondaryUrl
    ? secondaryLink(p.secondaryLabel, p.secondaryUrl)
    : "";
  const finePrintHtml = p.finePrint
    ? divider() + smallMuted(p.finePrint)
    : "";

  const body =
    eyebrow(p.eyebrowText) +
    heading(p.headline, "26px") +
    imageHtml +
    paragraph(p.bodyText) +
    (p.discountCode ? codeBox(p.discountCode) : "") +
    button(p.ctaLabel, p.ctaUrl, true) +
    secondaryHtml +
    finePrintHtml;

  return {
    subject: p.headline,
    html: renderEmail(p.bodyText, p.headline, body, { showUnsubscribe: true }),
  };
}

// ── Abandoned cart ────────────────────────────────────────────────────────

export interface AbandonedCartParams {
  customerName: string;
  items: EmailOrderItem[];
  cartUrl: string;
  discountCode?: string;
}

/** Nudge for a saved-but-unpurchased cart. Keep it low-pressure — this is
 * a reminder, not a hard sell. */
export function abandonedCartTemplate(p: AbandonedCartParams) {
  const itemsHtml = p.items.map((i) => lineItem(i.name, i.meta, formatPKR(i.price))).join("");

  const body =
    eyebrow("Still Thinking It Over?") +
    heading(`You left something behind, ${p.customerName}`) +
    paragraph("Your picks are still saved — a couple of pieces are running low, so we've held them for a little while longer.") +
    itemsHtml +
    (p.discountCode ? codeBox(p.discountCode) : "") +
    button("Complete Your Order", p.cartUrl, true) +
    smallMuted("Already checked out? You can disregard this note.");

  return {
    subject: "You left something in your cart ✧",
    html: renderEmail(
      "Your saved items are waiting — come back and complete your order.",
      "Items Waiting",
      body
    ),
  };
}

// ── Back in stock ─────────────────────────────────────────────────────────

export interface BackInStockParams {
  customerName?: string;
  productName: string;
  productImageUrl?: string;
  productUrl: string;
  price?: number;
}

export function backInStockTemplate(p: BackInStockParams) {
  const imageHtml = p.productImageUrl
    ? `<img src="${p.productImageUrl}" width="240" alt="${p.productName}" style="display:block;margin:0 auto 22px auto;width:240px;max-width:60%;height:auto;border-radius:10px;">`
    : "";
  const priceHtml = p.price !== undefined ? paragraph(formatPKR(p.price), COLORS.velvet, "16px") : "";
  const greeting = p.customerName ? `${p.customerName}, the` : "The";

  const body =
    eyebrow("Back In Stock") +
    heading(p.productName) +
    imageHtml +
    paragraph(`${greeting} piece you were waiting for is back — and it tends to sell out quickly.`) +
    priceHtml +
    button("Shop Now", p.productUrl, true);

  return {
    subject: `${p.productName} is back in stock`,
    html: renderEmail(`${p.productName} just came back in stock.`, "Back In Stock", body),
  };
}

// ── Welcome ───────────────────────────────────────────────────────────────

export interface WelcomeParams {
  customerName: string;
  discountCode?: string;
  shopUrl: string;
}

export function welcomeTemplate(p: WelcomeParams) {
  const offerHtml = p.discountCode
    ? paragraph("Here's a little something for your first order:") + codeBox(p.discountCode)
    : "";

  const body =
    eyebrow("Welcome") +
    heading(`Welcome to Ladies Charm, ${p.customerName}`) +
    paragraph("We make jewelry, beads, and findings for people who like to put things together themselves — thank you for joining us.") +
    offerHtml +
    button("Start Shopping", p.shopUrl, true) +
    divider() +
    smallMuted("Questions before you order? Just reply to this email.");

  return {
    subject: "Welcome to Ladies Charm ✧",
    html: renderEmail(
      "Thanks for joining — here's a little something for your first order.",
      "Welcome",
      body
    ),
  };
}
