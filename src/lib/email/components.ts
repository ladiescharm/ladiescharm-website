// -*- coding: utf-8 -*-
/**
 * Ladies Charm — shared email layout & components.
 * TypeScript port of emails/base.py — kept in sync by hand. If you change a
 * color, font, or the header/footer here, mirror the change in base.py (or
 * vice versa) so the Python-generated preview templates and the emails we
 * actually send never drift apart.
 */

export const LOGO_URL = "https://ladiescharm.com/logo.png";
export const SITE_URL = "https://ladiescharm.com";
export const YEAR = String(new Date().getFullYear());

export const COLORS = {
  blush: "#F9E8E0",
  rose: "#D4728C",
  champagne: "#F5EBE0",
  velvet: "#8B3A62",
  ivory: "#FFFBF7",
  charcoal: "#2D2A2E",
} as const;

const BEAD_RULE = `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:18px 0 0 0;">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="font-size:0;line-height:0;">
<div style="width:6px;height:6px;background-color:#D4728C;transform:rotate(45deg);display:inline-block;margin:0 5px;"></div>
<div style="width:6px;height:6px;background-color:#D4728C;transform:rotate(45deg);display:inline-block;margin:0 5px;opacity:0.6;"></div>
<div style="width:6px;height:6px;background-color:#D4728C;transform:rotate(45deg);display:inline-block;margin:0 5px;opacity:0.35;"></div>
<div style="width:6px;height:6px;background-color:#D4728C;transform:rotate(45deg);display:inline-block;margin:0 5px;opacity:0.6;"></div>
<div style="width:6px;height:6px;background-color:#D4728C;transform:rotate(45deg);display:inline-block;margin:0 5px;"></div>
</td></tr></table>
</td></tr></table>
`;

export function eyebrow(text: string, color: string = COLORS.rose): string {
  return `<p style="margin:0 0 12px 0;font-family:Helvetica,Arial,sans-serif;font-size:11px;letter-spacing:2.5px;text-transform:uppercase;color:${color};font-weight:bold;">${text}</p>`;
}

export function heading(text: string, size: string = "24px"): string {
  return `<h1 style="margin:0 0 18px 0;font-family:Georgia,'Times New Roman',serif;font-size:${size};line-height:1.3;color:#8B3A62;font-weight:normal;">${text}</h1>`;
}

export function subheading(text: string): string {
  return `<h2 style="margin:28px 0 10px 0;font-family:Georgia,'Times New Roman',serif;font-size:17px;line-height:1.4;color:#8B3A62;font-weight:normal;">${text}</h2>`;
}

export function paragraph(text: string, color: string = COLORS.charcoal, size: string = "15px"): string {
  return `<p style="margin:0 0 16px 0;font-family:Helvetica,Arial,sans-serif;font-size:${size};line-height:1.65;color:${color};">${text}</p>`;
}

export function smallMuted(text: string): string {
  return `<p style="margin:0 0 8px 0;font-family:Helvetica,Arial,sans-serif;font-size:13px;line-height:1.6;color:#8a8589;">${text}</p>`;
}

export function button(text: string, href: string, fullWidth: boolean = false): string {
  return `
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px 0;${fullWidth ? "width:100%;" : ""}">
<tr><td ${fullWidth ? 'align="center"' : ""} style="border-radius:6px;background-color:#D4728C;">
<a href="${href}" target="_blank" style="display:inline-block;padding:14px 32px;font-family:Helvetica,Arial,sans-serif;font-size:14px;font-weight:bold;letter-spacing:0.5px;color:#FFFBF7;text-decoration:none;border-radius:6px;">${text}</a>
</td></tr></table>
`;
}

export function secondaryLink(text: string, href: string): string {
  return `<p style="margin:0 0 16px 0;font-family:Helvetica,Arial,sans-serif;font-size:14px;"><a href="${href}" style="color:#8B3A62;text-decoration:underline;">${text}</a></p>`;
}

export function divider(): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="border-top:1px solid #F5EBE0;font-size:0;line-height:0;padding:0;">&nbsp;</td></tr></table><div style="height:24px;line-height:24px;font-size:0;">&nbsp;</div>`;
}

export function cardOpen(bg: string = COLORS.champagne, pad: string = "24px"): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:${bg};border-radius:8px;margin:0 0 24px 0;"><tr><td style="padding:${pad};">`;
}

export function cardClose(): string {
  return "</td></tr></table>";
}

export function dataRow(label: string, value: string, boldValue: boolean = false, valueColor: string = COLORS.charcoal): string {
  const weight = boldValue ? "bold" : "normal";
  return `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:10px;">
<tr>
<td style="font-family:Helvetica,Arial,sans-serif;font-size:13px;color:#8a8589;padding:2px 0;">${label}</td>
<td align="right" style="font-family:Helvetica,Arial,sans-serif;font-size:13px;color:${valueColor};font-weight:${weight};padding:2px 0;">${value}</td>
</tr></table>`;
}

export function lineItem(name: string, meta: string, price: string): string {
  return `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:14px;">
<tr>
<td style="font-family:Helvetica,Arial,sans-serif;font-size:14px;color:#2D2A2E;padding:2px 0;">
${name}<br><span style="font-size:12px;color:#8a8589;">${meta}</span>
</td>
<td align="right" valign="top" style="font-family:Helvetica,Arial,sans-serif;font-size:14px;color:#2D2A2E;padding:2px 0;white-space:nowrap;">${price}</td>
</tr></table>`;
}

export function codeBox(code: string): string {
  return `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 24px 0;"><tr>
<td align="center" style="background-color:#FFFBF7;border:1.5px dashed #D4728C;border-radius:8px;padding:18px;">
<span style="font-family:Georgia,'Times New Roman',serif;font-size:26px;letter-spacing:6px;color:#8B3A62;">${code}</span>
</td></tr></table>`;
}

export function alertBox(text: string, bg: string = COLORS.champagne, border: string = COLORS.rose): string {
  return `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px 0;"><tr>
<td style="background-color:${bg};border-left:3px solid ${border};border-radius:4px;padding:14px 18px;font-family:Helvetica,Arial,sans-serif;font-size:13px;line-height:1.6;color:#2D2A2E;">${text}</td></tr></table>`;
}

export function quoteBox(text: string, attribution?: string): string {
  const attrHtml = attribution
    ? `<p style="margin:8px 0 0 0;font-family:Helvetica,Arial,sans-serif;font-size:12px;color:#8a8589;">${attribution}</p>`
    : "";
  return `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px 0;"><tr>
<td style="background-color:#FFFBF7;border:1px solid #F5EBE0;border-radius:8px;padding:18px 20px;">
<p style="margin:0;font-family:Georgia,'Times New Roman',serif;font-style:italic;font-size:14px;line-height:1.6;color:#2D2A2E;">&ldquo;${text}&rdquo;</p>
${attrHtml}
</td></tr></table>`;
}

function headerHtml(headerBg: string = COLORS.velvet): string {
  return `
<tr><td style="background-color:${headerBg};padding:30px 40px 22px 40px;text-align:center;">
<img src="${LOGO_URL}" width="132" alt="Ladies Charm" style="display:block;margin:0 auto;border:0;outline:none;max-width:132px;height:auto;">
</td></tr>
<tr><td style="background-color:#FFFBF7;">${BEAD_RULE}</td></tr>
`;
}

function footerHtml(footerNote?: string, showUnsubscribe: boolean = true): string {
  const noteHtml = footerNote
    ? `<p style="margin:0 0 12px 0;font-family:Helvetica,Arial,sans-serif;font-size:11px;line-height:1.6;color:#c9b8c2;">${footerNote}</p>`
    : "";
  const unsub = showUnsubscribe
    ? `<a href="https://ladiescharm.com/profile/notifications" style="color:#c9b8c2;text-decoration:underline;">Manage email preferences</a>`
    : "";
  return `
<tr><td style="background-color:#2D2A2E;padding:32px 40px;text-align:center;">
<p style="margin:0 0 6px 0;font-family:Georgia,'Times New Roman',serif;font-size:15px;color:#F9E8E0;">Ladies Charm</p>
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
<body style="margin:0;padding:0;background-color:#F9E8E0;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:#F9E8E0;">${preheader}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#F9E8E0;">
<tr><td align="center" style="padding:36px 16px;">
<table role="presentation" class="lc-container" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:600px;background-color:#FFFBF7;border-radius:14px;overflow:hidden;">
${headerHtml(headerBg)}
<tr><td class="lc-px" style="padding:38px 40px 8px 40px;">
${bodyHtml}
</td></tr>
${footerHtml(footerNote, showUnsubscribe)}
</table>
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:600px;"><tr><td style="padding:18px 10px;text-align:center;font-family:Helvetica,Arial,sans-serif;font-size:11px;color:#b98e9d;">Ladies Charm &middot; Lahore, Punjab, Pakistan</td></tr></table>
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
