# Ladies Charm — Transactional Email Templates

25 ready-to-send HTML email templates covering all 6 sender addresses. All templates share one
layout (`base.py`) so the brand feels identical everywhere — only the content changes.

## Design system
- **Palette:** Blush `#F9E8E0` canvas · Rose Petal `#D4728C` CTAs/accents · Champagne `#F5EBE0` cards
  · Velvet `#8B3A62` headings/header bar · Ivory `#FFFBF7` card surface · Charcoal `#2D2A2E` body/footer
- **Type:** Georgia serif for headings (matches the brand's existing script/serif identity), Helvetica/Arial
  for body & data — both render reliably across email clients (no web-font loading required).
- **Signature element:** a 5-diamond "bead strand" rule under the logo, present on every template — a small
  nod to the beads/findings product line, repeated consistently as the one brand beat that ties every email together.
- **Layout:** 600px centered card, Velvet header with logo, Ivory body, Champagne info-cards for structured
  data (orders, tickets, cases), Charcoal footer with unsubscribe/preferences links where required by law
  (marketing/noreply mail) and omitted on strictly transactional/security mail (auth, admin-internal).

## File map

| Sender | Folder | Templates |
|---|---|---|
| `noreply@ladiescharm.com` | `noreply/` | Order confirmation, shipped, delivered, cancelled, payment failed, discount code, back-in-stock, abandoned cart |
| `auth@ladiescharm.com` | `auth/` | Verify email, welcome, password reset, password changed, OTP login code |
| `support@ladiescharm.com` | `support/` | Ticket received, ticket reply, ticket resolved |
| `disputes@ladiescharm.com` | `disputes/` | Dispute received, resolved (refund approved), resolved (refund denied) |
| `contact@ladiescharm.com` | `contact/` | Auto-reply to customer, internal notification to team |
| `admin@ladiescharm.com` | `admin/` | New order, low stock, new review, new dispute (internal alerts) |

## Using these
Each `.html` file is fully self-contained (inline styles, table-based layout, MSO/Outlook conditionals,
a hidden preheader) — safe to drop into Resend, Nodemailer, Supabase Edge Functions, or any ESP as-is.

Placeholder data (order numbers, names, amounts, links) is illustrative — swap with real values via your
templating step, e.g.:
```js
const html = template.replace('#LC10482', order.id).replace('Ayesha', customer.firstName);
```
Or regenerate everything from source: edit the content blocks in `generate.py` (uses the reusable
components in `base.py` — `heading()`, `card_open()/data_row()`, `button()`, `code_box()`, etc.) and re-run:
```bash
python3 generate.py
```
This keeps every template consistent if you ever change a color, font, or the header/footer.

## Notes
- `logo.png` is referenced at `https://ladiescharm.com/logo.png` — swap for a hosted, absolute HTTPS URL.
- Auth and internal admin emails omit the unsubscribe footer (not required for transactional/security mail).
- Marketing-adjacent mail (discount code, back-in-stock, abandoned cart) includes it, as recommended practice.
