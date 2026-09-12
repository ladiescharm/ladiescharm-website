# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Two equally important audiences, both across Pakistan:

1. **Shoppers — women buying ready-made jewelry**: bangles, earrings,
   necklaces, Afghan/sets, wedding & mehndi/party wear, accessories. Buying
   for themselves or as gifts; price-conscious, trust-driven.
2. **Makers — jewelry crafters, beginner to professional**: buying beads,
   findings, clasps, tools and supplies for DIY jewelry making. This is
   confirmed as equal weight — the "wearing AND making in one place" duality
   is the product concept.

## Product Purpose

A direct-to-consumer e-commerce store for premium women's jewelry,
accessories, and jewelry-making supplies, delivered nationwide in Pakistan.
Shoppers can browse a catalog, choose variants (size/color/material), order
with Cash on Delivery or the RapidGateway online payment (card, account,
raast, wallet), and receive physical goods via 3PL courier.

## Positioning

The one Pakistani online destination that serves both sides of the same
passion: ready-to-wear jewelry for the woman who wears it, and beads,
findings and supplies for the hands that make it. Fast nationwide delivery,
COD + online payment, and real buyer reviews (site + imported Daraz).

## Operating Context

- Nationwide delivery via third-party courier; transit 3–7 days; tracking ID
  emailed at dispatch; COD + online payment at checkout.
- Orders are Confirmed the moment checkout succeeds; payment status updates
  separately via payment webhook.
- Returns: 3-day window from delivery, unused/unworn, self-ship back (no
  reverse pickup); refunds manually initiated via bank transfer, JazzCash, or
  Easypaisa regardless of original payment method. Customized items and
  opened bead/finding packaging are non-returnable.
- Customers can self-cancel only before processing begins.
- Physical stalls at bazaars/events are occasional; the website is the main
  storefront. Online storefront is the primary operating context.

## Capabilities and Constraints

- Product variants with option groups (size/color/material) and variant-level
  pricing, stock, images.
- Guest carts via anonymous Supabase sessions; real users get persisted carts.
  Anonymous sessions are never treated as logged in.
- Wishlist, product reviews (on-site + imported Daraz reviews), review
  summaries, sales counts, search (MiniSearch) with filters and pagination on
  category pages.
- Admin dashboard (server-only, RLS-gated) for products, orders, categories,
  coupons, settings, and Daraz product import/sync.
- PostEx shipping with dynamically loaded cities; PKR pricing via formatPrice().
- SEO assets exist: sitemap.xml, robots.txt, per-page metadata, JSON-LD
  (Product/Breadcrumb/Organization), metadataBase + canonicals.
- Vercel Analytics wired in.
- Server action body limit 10mb. RLS enforced on all Supabase queries.

## Brand Commitments

- Name: **Ladies Charm**. NTN: H025514-8. Registered address: House 172,
  Q Block, Al Rehman Garden, Lahore District, Punjab.
- Contact: contact@ladiescharm.com, 03000437299, WhatsApp +92 321 8865127.
- Socials: Instagram @ladies_charm__, Daraz shop https://www.daraz.pk/shop/6ribznjt
- Voice: warm, gift-culture, Urdu-English (Roman Urdu testimonials), small-
  business friendly ("we reply within 24 hours", "Mon–Sat 10am–8pm").
- Logo: /logo.png. Established design tokens (Rose Petal/Velvet/Blush/Champagne/
  Ivory/Charcoal palette; Playfair Display, DM Sans, WindSong) exist as a
  committed system — no visual world changes were discussed or approved.

## Evidence on Hand

- docs/business_use_case_document.md — business identity, payment/refund/
  fulfillment process, return policy. (PDF + JSON variants in docs/)
- docs/order_status_flow.md, docs/postex.md — order state machine and
  courier integration.
- Real buyer testimonials hardcoded on the homepage (Daraz-sourced).
- Real product catalog, review data (website + Daraz), sales counts in Supabase
  (live, RLS-gated).
- Absences — must not be fabricated: no blog/guides section, no published
  DESIGN.md, no case studies or press page.

## Product Principles

1. Serve wearers and makers as equals — never optimize one audience's journey
   at the other's expense.
2. Trust is the currency: COD availability, real reviews, transparent returns,
   and the gift/extra-bonus culture customers already celebrate.
3. Real over invented: real products, real PKR prices, real reviews, real
   testimonials. Never fabricate social proof or claims.
4. Nationwide reach with local warmth: Lahore roots, nationwide 3PL, bilingual
   Urdu-English friendliness.
5. Quality at a fair price — every order inspected, packed with care, and the
   team reachable within a day.