/**
 * Standalone email template preview generator.
 * Renders every TS email template with sample data and writes one HTML
 * file per template into email-previews/, plus an index.html to browse
 * them all side by side.
 *
 * Run with:  npx tsx scripts/preview-emails.ts
 * Then open: email-previews/index.html in a browser.
 */

import { writeFileSync, mkdirSync, existsSync, readdirSync } from "fs";
import { join } from "path";

import {
  confirmationTemplate, inviteTemplate, magicLinkTemplate,
  emailChangeTemplate, recoveryTemplate, reauthenticationTemplate,
  securityNotificationTemplates,
} from "../src/lib/email/templates/auth";
import {
  orderConfirmationTemplate, orderDeliveredTemplate,
  orderShippedTemplate, paymentFailedTemplate,
} from "../src/lib/email/templates/orders";
import { newOrderAdminAlertTemplate, siteFeedbackTemplate } from "../src/lib/email/templates/admin";
import { promotionTemplate, abandonedCartTemplate, backInStockTemplate, welcomeTemplate } from "../src/lib/email/templates/marketing";

const OUT_DIR = join(process.cwd(), "email-previews");
if (!existsSync(OUT_DIR)) mkdirSync(OUT_DIR, { recursive: true });

/** Supabase auth emails ship with literal {{ .Var }} tokens — swap in
 * sample values so the preview reads like a real send. */
function fillAuthTokens(html: string): string {
  return html
    .replaceAll("{{ .ConfirmationURL }}", "https://ladiescharm.com/auth/confirm?token=sample")
    .replaceAll("{{ .Token }}", "482913")
    .replaceAll("{{ .NewEmail }}", "new-email@example.com")
    .replaceAll("{{ .OldEmail }}", "old-email@example.com")
    .replaceAll("{{ .Email }}", "email@example.com")
    .replaceAll("{{ .OldPhone }}", "+924212345678")
    .replaceAll("{{ .Phone }}", "+923001234567")
    .replaceAll("{{ .FactorType }}", "TOTP")
    .replaceAll("{{ .Provider }}", "Google");
}

const sampleAddress = "Ayesha Khan<br>House 12, Street 4, DHA Phase 5<br>Lahore, Punjab 54000<br>Pakistan";

const sampleItems = [
  { name: "Rose Quartz Drop Earrings", meta: "Rose gold plated", price: 2400 },
  { name: "Beaded Charm Bracelet", meta: "Adjustable, blush", price: 1800 },
  { name: "Pearl Cluster Ring", meta: "Size 7", price: 1500 },
];

const templates: Record<string, { subject: string; html: string }> = {
  "auth-01-confirm-signup": { ...confirmationTemplate, html: fillAuthTokens(confirmationTemplate.html) },
  "auth-02-invite": { ...inviteTemplate, html: fillAuthTokens(inviteTemplate.html) },
  "auth-03-magic-link": { ...magicLinkTemplate, html: fillAuthTokens(magicLinkTemplate.html) },
  "auth-04-email-change": { ...emailChangeTemplate, html: fillAuthTokens(emailChangeTemplate.html) },
  "auth-05-password-reset": { ...recoveryTemplate, html: fillAuthTokens(recoveryTemplate.html) },
  "auth-06-reauthentication": { ...reauthenticationTemplate, html: fillAuthTokens(reauthenticationTemplate.html) },

  ...Object.fromEntries(
    Object.entries(securityNotificationTemplates()).map(([key, tpl]) => [
      `auth-sec-${key}`,
      { ...tpl, html: fillAuthTokens(tpl.html) },
    ])
  ),

  "order-01-confirmation": orderConfirmationTemplate({
    customerName: "Ayesha",
    orderNumber: "10482",
    orderDateIso: "2026-07-20T00:00:00.000Z",
    paymentMethodLabel: "Cash on Delivery",
    items: sampleItems,
    subtotal: 5700,
    shippingCost: 250,
    total: 5950,
    shippingAddressHtml: sampleAddress,
    trackUrl: "https://ladiescharm.com/order/10482",
  }),

  "order-02-shipped": orderShippedTemplate({
    customerName: "Ayesha",
    orderNumber: "10482",
    trackingNumber: "PX88427193PK",
    trackUrl: "https://ladiescharm.com/order/10482",
    shippingAddressHtml: sampleAddress,
  }),

  "order-03-delivered": orderDeliveredTemplate({
    customerName: "Ayesha",
    orderNumber: "10482",
    ordersUrl: "https://ladiescharm.com/profile/orders",
  }),

  "order-05-payment-failed": paymentFailedTemplate({
    orderNumber: "10482",
    retryUrl: "https://ladiescharm.com/checkout/retry/10482",
  }),

  "admin-01-new-order-alert": newOrderAdminAlertTemplate({
    orderNumber: "10482",
    customerName: "Ayesha Khan",
    itemsCount: 3,
    total: 5950,
    paymentSummary: "COD · Unpaid",
    dashboardUrl: "https://ladiescharm.com/admin/orders/10482",
  }),

  "admin-02-site-feedback": siteFeedbackTemplate({
    name: "Ayesha Khan",
    replyTo: "ayesha@example.com",
    message: "Love the new drop earrings! Was wondering if you offer custom sizing for bracelets?",
  }),

  "marketing-01-sale": promotionTemplate({
    eyebrowText: "For 48 Hours Only",
    headline: "20% off everything",
    bodyText: "Our biggest sale of the season is here — every earring, bracelet, and ring in the studio, discounted through Sunday night.",
    discountCode: "CHARM20",
    ctaLabel: "Shop the Sale",
    ctaUrl: "https://ladiescharm.com/collections/sale",
    secondaryLabel: "Browse new arrivals →",
    secondaryUrl: "https://ladiescharm.com/collections/new",
    finePrint: "Offer valid through July 29, 2026. Discount applies at checkout and cannot be combined with other codes.",
  }),

  "marketing-02-abandoned-cart": abandonedCartTemplate({
    customerName: "Ayesha",
    items: sampleItems.slice(0, 2),
    cartUrl: "https://ladiescharm.com/cart",
    discountCode: "COMEBACK10",
  }),

  "marketing-03-back-in-stock": backInStockTemplate({
    customerName: "Ayesha",
    productName: "Rose Quartz Drop Earrings",
    productUrl: "https://ladiescharm.com/product/rose-quartz-drop-earrings",
    price: 2400,
  }),

  "marketing-04-welcome": welcomeTemplate({
    customerName: "Ayesha",
    discountCode: "WELCOME10",
    shopUrl: "https://ladiescharm.com/shop",
  }),
};

const links: string[] = [];
for (const [name, tpl] of Object.entries(templates)) {
  writeFileSync(join(OUT_DIR, `${name}.html`), tpl.html, "utf-8");
  links.push(`<li><a href="${name}.html" target="preview">${name}</a><span class="subj">${tpl.subject}</span></li>`);
}

// Any standalone html already sitting in OUT_DIR (drafts, samples) belongs
// in the browse index too, even though it isn't a generated template.
for (const file of readdirSync(OUT_DIR).sort()) {
  if (!file.endsWith(".html") || file === "index.html") continue;
  if (Object.hasOwn(templates, file.replace(/\.html$/, ""))) continue;
  links.push(`<li><a href="${file}" target="preview">${file.replace(/\.html$/, "")}</a></li>`);
}

const indexHtml = `<!DOCTYPE html>
<html><head><meta charset="UTF-8"><title>Email previews</title>
<style>
  body{margin:0;display:flex;height:100vh;font-family:system-ui,sans-serif;}
  nav{width:300px;overflow-y:auto;border-right:1px solid #ddd;padding:16px;box-sizing:border-box;}
  nav h1{font-size:15px;margin:0 0 12px 0;}
  nav ul{list-style:none;margin:0;padding:0;}
  nav li{margin-bottom:2px;}
  nav a{display:block;padding:8px 10px;border-radius:6px;text-decoration:none;color:#222;font-size:13px;}
  nav a:hover{background:#F5EBE0;}
  .subj{display:block;font-size:11px;color:#888;padding:0 10px 6px 10px;}
  iframe{flex:1;border:0;}
</style></head>
<body>
<nav><h1>Ladies Charm — email previews</h1><ul>${links.join("\n")}</ul></nav>
<iframe name="preview" src="${Object.keys(templates)[0]}.html"></iframe>
</body></html>`;

writeFileSync(join(OUT_DIR, "index.html"), indexHtml, "utf-8");

console.log(`\nWrote ${Object.keys(templates).length} template previews + index.html to:\n${OUT_DIR}\n`);
