# -*- coding: utf-8 -*-
"""
Ladies Charm — shared email layout & components.
Design tokens:
  Blush     #F9E8E0  outer canvas
  Rose Petal#D4728C  primary accent / CTAs
  Champagne #F5EBE0  card / data-row backgrounds
  Velvet    #8B3A62  headings, header bar, emphasis
  Ivory     #FFFBF7  card background
  Charcoal  #2D2A2E  body text, footer
Type: Georgia (serif, display/headings) + Helvetica/Arial (sans, body/data) — both email-safe.
Signature element: a small repeating diamond (rotated square) rule under the header,
  standing in for a strand of beads — echoes the beads/findings/jewelry product world,
  and reappears identically on every template as the one consistent brand beat.
"""

LOGO_URL = "https://ladiescharm.com/logo.png"
SITE_URL = "https://ladiescharm.com"
YEAR = "2026"

COLORS = {
    "blush": "#F9E8E0",
    "rose": "#D4728C",
    "champagne": "#F5EBE0",
    "velvet": "#8B3A62",
    "ivory": "#FFFBF7",
    "charcoal": "#2D2A2E",
}

BEAD_RULE = """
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
"""

def eyebrow(text, color="#D4728C"):
    return f"""<p style="margin:0 0 12px 0;font-family:Helvetica,Arial,sans-serif;font-size:11px;letter-spacing:2.5px;text-transform:uppercase;color:{color};font-weight:bold;">{text}</p>"""

def heading(text, size="24px"):
    return f"""<h1 style="margin:0 0 18px 0;font-family:Georgia,'Times New Roman',serif;font-size:{size};line-height:1.3;color:#8B3A62;font-weight:normal;">{text}</h1>"""

def subheading(text):
    return f"""<h2 style="margin:28px 0 10px 0;font-family:Georgia,'Times New Roman',serif;font-size:17px;line-height:1.4;color:#8B3A62;font-weight:normal;">{text}</h2>"""

def paragraph(text, color="#2D2A2E", size="15px"):
    return f"""<p style="margin:0 0 16px 0;font-family:Helvetica,Arial,sans-serif;font-size:{size};line-height:1.65;color:{color};">{text}</p>"""

def small_muted(text):
    return f"""<p style="margin:0 0 8px 0;font-family:Helvetica,Arial,sans-serif;font-size:13px;line-height:1.6;color:#8a8589;">{text}</p>"""

def button(text, href, full_width=False):
    width_attr = 'style="display:block;text-align:center;"' if full_width else 'style="display:inline-block;"'
    return f"""
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px 0;{ 'width:100%;' if full_width else '' }">
<tr><td {'align="center"' if full_width else ''} style="border-radius:6px;background-color:#D4728C;">
<a href="{href}" target="_blank" style="display:inline-block;padding:14px 32px;font-family:Helvetica,Arial,sans-serif;font-size:14px;font-weight:bold;letter-spacing:0.5px;color:#FFFBF7;text-decoration:none;border-radius:6px;">{text}</a>
</td></tr></table>
"""

def secondary_link(text, href):
    return f"""<p style="margin:0 0 16px 0;font-family:Helvetica,Arial,sans-serif;font-size:14px;"><a href="{href}" style="color:#8B3A62;text-decoration:underline;">{text}</a></p>"""

def divider():
    return """<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="border-top:1px solid #F5EBE0;font-size:0;line-height:0;padding:0;">&nbsp;</td></tr></table><div style="height:24px;line-height:24px;font-size:0;">&nbsp;</div>"""

def card_open(bg="#F5EBE0", pad="24px"):
    return f"""<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:{bg};border-radius:8px;margin:0 0 24px 0;"><tr><td style="padding:{pad};">"""

def card_close():
    return "</td></tr></table>"

def data_row(label, value, bold_value=False, value_color="#2D2A2E"):
    weight = "bold" if bold_value else "normal"
    return f"""
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:10px;">
<tr>
<td style="font-family:Helvetica,Arial,sans-serif;font-size:13px;color:#8a8589;padding:2px 0;">{label}</td>
<td align="right" style="font-family:Helvetica,Arial,sans-serif;font-size:13px;color:{value_color};font-weight:{weight};padding:2px 0;">{value}</td>
</tr></table>"""

def line_item(name, meta, price):
    return f"""
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:14px;">
<tr>
<td style="font-family:Helvetica,Arial,sans-serif;font-size:14px;color:#2D2A2E;padding:2px 0;">
{name}<br><span style="font-size:12px;color:#8a8589;">{meta}</span>
</td>
<td align="right" valign="top" style="font-family:Helvetica,Arial,sans-serif;font-size:14px;color:#2D2A2E;padding:2px 0;white-space:nowrap;">{price}</td>
</tr></table>"""

def code_box(code):
    return f"""
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 24px 0;"><tr>
<td align="center" style="background-color:#FFFBF7;border:1.5px dashed #D4728C;border-radius:8px;padding:18px;">
<span style="font-family:Georgia,'Times New Roman',serif;font-size:26px;letter-spacing:6px;color:#8B3A62;">{code}</span>
</td></tr></table>"""

def alert_box(text, bg="#F5EBE0", border="#D4728C"):
    return f"""
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px 0;"><tr>
<td style="background-color:{bg};border-left:3px solid {border};border-radius:4px;padding:14px 18px;font-family:Helvetica,Arial,sans-serif;font-size:13px;line-height:1.6;color:#2D2A2E;">{text}</td></tr></table>"""

def quote_box(text, attribution=None):
    attr_html = f'<p style="margin:8px 0 0 0;font-family:Helvetica,Arial,sans-serif;font-size:12px;color:#8a8589;">{attribution}</p>' if attribution else ""
    return f"""
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px 0;"><tr>
<td style="background-color:#FFFBF7;border:1px solid #F5EBE0;border-radius:8px;padding:18px 20px;">
<p style="margin:0;font-family:Georgia,'Times New Roman',serif;font-style:italic;font-size:14px;line-height:1.6;color:#2D2A2E;">&ldquo;{text}&rdquo;</p>
{attr_html}
</td></tr></table>"""

def header_html(header_bg="#8B3A62"):
    return f"""
<tr><td style="background-color:{header_bg};padding:30px 40px 22px 40px;text-align:center;">
<img src="{LOGO_URL}" width="132" alt="Ladies Charm" style="display:block;margin:0 auto;border:0;outline:none;max-width:132px;height:auto;">
</td></tr>
<tr><td style="background-color:#FFFBF7;">{BEAD_RULE}</td></tr>
"""

def footer_html(footer_note=None, show_unsubscribe=True):
    note_html = f'<p style="margin:0 0 12px 0;font-family:Helvetica,Arial,sans-serif;font-size:11px;line-height:1.6;color:#c9b8c2;">{footer_note}</p>' if footer_note else ""
    unsub = """<a href="https://ladiescharm.com/account/notifications" style="color:#c9b8c2;text-decoration:underline;">Manage email preferences</a> &nbsp;&middot;&nbsp; <a href="https://ladiescharm.com/unsubscribe" style="color:#c9b8c2;text-decoration:underline;">Unsubscribe</a>""" if show_unsubscribe else ""
    return f"""
<tr><td style="background-color:#2D2A2E;padding:32px 40px;text-align:center;">
<p style="margin:0 0 6px 0;font-family:Georgia,'Times New Roman',serif;font-size:15px;color:#F9E8E0;">Ladies Charm</p>
<p style="margin:0 0 16px 0;font-family:Helvetica,Arial,sans-serif;font-size:12px;color:#c9b8c2;">Jewelry, beads &amp; findings &middot; Lahore, Pakistan</p>
{note_html}
<p style="margin:0 0 10px 0;font-family:Helvetica,Arial,sans-serif;font-size:11px;color:#8f8a90;">{unsub}</p>
<p style="margin:0;font-family:Helvetica,Arial,sans-serif;font-size:11px;color:#6f6a70;">&copy; {YEAR} Ladies Charm. All rights reserved.</p>
</td></tr>
"""

def render_email(preheader, title, body_html, header_bg="#8B3A62", footer_note=None, show_unsubscribe=True):
    return f"""<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<title>{title}</title>
<!--[if mso]>
<noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript>
<![endif]-->
<style>
  body, table, td {{ font-family: Helvetica, Arial, sans-serif; }}
  @media only screen and (max-width:600px) {{
    .lc-container {{ width:100% !important; }}
    .lc-px {{ padding-left:22px !important; padding-right:22px !important; }}
  }}
</style>
</head>
<body style="margin:0;padding:0;background-color:#F9E8E0;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:#F9E8E0;">{preheader}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#F9E8E0;">
<tr><td align="center" style="padding:36px 16px;">
<table role="presentation" class="lc-container" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:600px;background-color:#FFFBF7;border-radius:14px;overflow:hidden;">
{header_html(header_bg)}
<tr><td class="lc-px" style="padding:38px 40px 8px 40px;">
{body_html}
</td></tr>
{footer_html(footer_note, show_unsubscribe)}
</table>
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:600px;"><tr><td style="padding:18px 10px;text-align:center;font-family:Helvetica,Arial,sans-serif;font-size:11px;color:#b98e9d;">Ladies Charm &middot; Lahore, Punjab, Pakistan</td></tr></table>
</td></tr>
</table>
</body>
</html>"""
