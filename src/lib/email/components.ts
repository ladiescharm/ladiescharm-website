// -*- coding: utf-8 -*-
/**
 * Ladies Charm — shared email layout & components.
 * TypeScript port of emails/base.py — kept in sync by hand. If you change a
 * color, font, or the header/footer here, mirror the change in base.py (or
 * vice versa) so the Python-generated preview templates and the emails we
 * actually send never drift apart.
 */

export const LOGO_URL = "https://ladiescharm.com/logo-light-transparent.png";
export const LOGO_URL_BLACK = "https://ladiescharm.com/logo-dark-transparent.png";
export const LOGO_URL_COLOR = "https://ladiescharm.com/logo-light-transparent.png";
export const SITE_URL = "https://ladiescharm.com";
export const YEAR = String(new Date().getFullYear());

export const COLORS = {
  blush: "#F9E8E0",
  rose: "#D4728C",
  champagne: "#F5EBE0",
  velvet: "#8B3A62",
  ivory: "#FFFBF7",
  charcoal: "#2D2A2E",
  muted: "#8a8589",
  hairline: "#F0DDD3",
} as const;

/** Minimal three-bead motif under the header — a quiet nod to the
 * beads/findings product line, kept small so it reads as a hairline rather
 * than a decoration. */
const BEAD_RULE = `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:14px 0 0 0;">
<div style="width:5px;height:5px;background-color:${COLORS.rose};transform:rotate(45deg);display:inline-block;margin:0 6px;"></div>
<div style="width:5px;height:5px;background-color:${COLORS.rose};transform:rotate(45deg);display:inline-block;margin:0 6px;"></div>
<div style="width:5px;height:5px;background-color:${COLORS.rose};transform:rotate(45deg);display:inline-block;margin:0 6px;"></div>
</td></tr></table>
`;

export function eyebrow(text: string, color: string = COLORS.rose): string {
  return `<p style="margin:0 0 12px 0;font-family:Helvetica,Arial,sans-serif;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${color};font-weight:bold;">${text}</p>`;
}

export function heading(text: string, size: string = "24px"): string {
  return `<h1 style="margin:0 0 16px 0;font-family:Georgia,'Times New Roman',serif;font-size:${size};line-height:1.3;color:${COLORS.velvet};font-weight:normal;">${text}</h1>`;
}

export function subheading(text: string): string {
  return `<h2 style="margin:30px 0 12px 0;font-family:Georgia,'Times New Roman',serif;font-size:17px;line-height:1.4;color:${COLORS.velvet};font-weight:normal;">${text}</h2>`;
}

export function paragraph(text: string, color: string = COLORS.charcoal, size: string = "15px"): string {
  return `<p style="margin:0 0 18px 0;font-family:Helvetica,Arial,sans-serif;font-size:${size};line-height:1.7;color:${color};">${text}</p>`;
}

export function smallMuted(text: string): string {
  return `<p style="margin:0 0 8px 0;font-family:Helvetica,Arial,sans-serif;font-size:13px;line-height:1.6;color:${COLORS.muted};">${text}</p>`;
}

export function button(text: string, href: string, fullWidth: boolean = false): string {
  return `
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 26px 0;${fullWidth ? "width:100%;" : ""}">
<tr><td ${fullWidth ? 'align="center"' : ""} style="border-radius:8px;background-color:${COLORS.rose};">
<a href="${href}" target="_blank" style="display:inline-block;padding:14px 30px;font-family:Helvetica,Arial,sans-serif;font-size:14px;font-weight:bold;letter-spacing:0.4px;color:${COLORS.ivory};text-decoration:none;border-radius:8px;">${text}</a>
</td></tr></table>
`;
}

export function secondaryLink(text: string, href: string): string {
  return `<p style="margin:0 0 18px 0;font-family:Helvetica,Arial,sans-serif;font-size:14px;"><a href="${href}" style="color:${COLORS.velvet};text-decoration:underline;">${text}</a></p>`;
}

export function divider(): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 28px 0;"><tr><td style="border-top:1px solid ${COLORS.hairline};font-size:0;line-height:0;">&nbsp;</td></tr></table>`;
}

export function cardOpen(bg: string = COLORS.ivory, pad: string = "22px 24px"): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:${bg};border:1px solid ${COLORS.hairline};border-radius:10px;margin:0 0 26px 0;"><tr><td style="padding:${pad};">`;
}

export function cardClose(): string {
  return "</td></tr></table>";
}

export function dataRow(label: string, value: string, boldValue: boolean = false, valueColor: string = COLORS.charcoal): string {
  const weight = boldValue ? "bold" : "normal";
  return `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:11px;">
<tr>
<td style="font-family:Helvetica,Arial,sans-serif;font-size:13px;color:${COLORS.muted};padding:2px 0;">${label}</td>
<td align="right" style="font-family:Helvetica,Arial,sans-serif;font-size:13px;color:${valueColor};font-weight:${weight};padding:2px 0;">${value}</td>
</tr></table>`;
}

export function lineItem(name: string, meta: string, price: string): string {
  return `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:16px;">
<tr>
<td style="font-family:Helvetica,Arial,sans-serif;font-size:14px;color:${COLORS.charcoal};padding:2px 0;">
${name}<br><span style="font-size:12px;color:${COLORS.muted};">${meta}</span>
</td>
<td align="right" valign="top" style="font-family:Helvetica,Arial,sans-serif;font-size:14px;color:${COLORS.charcoal};padding:2px 0;white-space:nowrap;">${price}</td>
</tr></table>`;
}

export function codeBox(code: string): string {
  return `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 26px 0;"><tr>
<td align="center" style="background-color:${COLORS.ivory};border:1.5px dashed ${COLORS.rose};border-radius:10px;padding:20px;">
<span style="font-family:Georgia,'Times New Roman',serif;font-size:26px;letter-spacing:6px;color:${COLORS.velvet};">${code}</span>
</td></tr></table>`;
}

export function alertBox(text: string, bg: string = COLORS.champagne, border: string = COLORS.rose): string {
  return `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 26px 0;"><tr>
<td style="background-color:${bg};border-left:3px solid ${border};border-radius:6px;padding:16px 18px;font-family:Helvetica,Arial,sans-serif;font-size:13px;line-height:1.65;color:${COLORS.charcoal};">${text}</td></tr></table>`;
}

export function quoteBox(text: string, attribution?: string): string {
  const attrHtml = attribution
    ? `<p style="margin:8px 0 0 0;font-family:Helvetica,Arial,sans-serif;font-size:12px;color:${COLORS.muted};">${attribution}</p>`
    : "";
  return `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 26px 0;"><tr>
<td style="background-color:${COLORS.ivory};border:1px solid ${COLORS.hairline};border-radius:10px;padding:20px 22px;">
<p style="margin:0;font-family:Georgia,'Times New Roman',serif;font-style:italic;font-size:14px;line-height:1.65;color:${COLORS.charcoal};">&ldquo;${text}&rdquo;</p>
${attrHtml}
</td></tr></table>`;
}

function headerHtml(headerBg: string = COLORS.velvet): string {
  return `
<tr><td style="background-color:${headerBg};padding:32px 40px 26px 40px;text-align:center;">
<img src="${LOGO_URL}" width="118" alt="Ladies Charm" style="display:block;margin:0 auto;border:0;outline:none;max-width:118px;height:auto;">
</td></tr>
<tr><td style="background-color:${COLORS.ivory};padding-bottom:2px;">${BEAD_RULE}</td></tr>
`;
}

function footerHtml(footerNote?: string, showUnsubscribe: boolean = true): string {
  const noteHtml = footerNote
    ? `<p style="margin:0 0 14px 0;font-family:Helvetica,Arial,sans-serif;font-size:11px;line-height:1.6;color:#c9b8c2;">${footerNote}</p>`
    : "";
  const unsub = showUnsubscribe
    ? `<a href="https://ladiescharm.com/profile/notifications" style="color:#c9b8c2;text-decoration:underline;">Manage email preferences</a>`
    : "";
  return `
<tr><td style="background-color:${COLORS.charcoal};padding:30px 40px;text-align:center;">
<p style="margin:0 0 6px 0;font-family:Georgia,'Times New Roman',serif;font-size:15px;color:${COLORS.blush};">Ladies Charm</p>
<p style="margin:0 0 16px 0;font-family:Helvetica,Arial,sans-serif;font-size:12px;color:#c9b8c2;">Jewelry, beads &amp; findings &middot; Lahore, Pakistan</p>
${noteHtml}
<p style="margin:0 0 10px 0;font-family:Helvetica,Arial,sans-serif;font-size:11px;color:#8f8a90;">${unsub}</p>
<p style="margin:0;font-family:Helvetica,Arial,sans-serif;font-size:11px;color:#6f6a70;">&copy; ${YEAR} Ladies Charm. All rights reserved.</p>
</td></tr>
`;
}

export interface RenderEmailOptions {
  headerBg?: string;
  footerNote?: string;
  showUnsubscribe?: boolean;
}

/** Wraps a body fragment (built from the components above) in the full
 * 600px branded email shell — the direct TS equivalent of base.py's
 * render_email(). Returns ready-to-send HTML. */
export function renderEmail(
  preheader: string,
  title: string,
  bodyHtml: string,
  options: RenderEmailOptions = {}
): string {
  const { headerBg = COLORS.velvet, footerNote, showUnsubscribe = true } = options;
  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<title>${title}</title>
<!--[if mso]>
<noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript>
<![endif]-->
<style>
  body, table, td { font-family: Helvetica, Arial, sans-serif; }
  @media only screen and (max-width:600px) {
    .lc-container { width:100% !important; }
    .lc-px { padding-left:22px !important; padding-right:22px !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background-color:${COLORS.blush};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:${COLORS.blush};">${preheader}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:${COLORS.blush};">
<tr><td align="center" style="padding:40px 16px;">
<table role="presentation" class="lc-container" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:600px;background-color:${COLORS.ivory};border-radius:14px;overflow:hidden;">
${headerHtml(headerBg)}
<tr><td class="lc-px" style="padding:38px 40px 6px 40px;">
${bodyHtml}
</td></tr>
${footerHtml(footerNote, showUnsubscribe)}
</table>
</td></tr>
</table>
</body>
</html>`;
}

// ── Small formatting helpers used across templates ──────────────────────────

export function formatPKR(amount: number): string {
  return `Rs ${Math.round(amount).toLocaleString("en-PK")}`;
}

export function formatOrderDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}
