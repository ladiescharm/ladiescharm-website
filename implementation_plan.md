# Ladies Charm — Ecommerce Jewelry & Craft Store

A premium ecommerce experience for a jewelry and craft store offering beads, jewelry, accessories, and jewelry making findings. Built with Next.js 16 (App Router), shadcn UI (Radix Nova), Tailwind CSS v4, and prepared for Supabase integration.

---

## Design Direction

### Subject & Audience
**Ladies Charm** sells jewelry, beads, accessories, and craft findings — primarily to women who enjoy both wearing and making jewelry. The audience skews creative, detail-oriented, and values both beauty and practicality. The page's job: make browsing feel like entering a curated boutique, not a warehouse.

### Color Palette (6 named colors)
| Name | Hex | Usage |
|------|-----|-------|
| **Blush** | `#F9E8E0` | Warm background, hero sections |
| **Rose Petal** | `#D4728C` | Primary accent — CTAs, active states |
| **Champagne** | `#F5EBE0` | Card backgrounds, soft containers |
| **Velvet** | `#8B3A62` | Headings, hover states, emphasis |
| **Ivory** | `#FFFBF7` | Page background |
| **Charcoal** | `#2D2A2E` | Body text, footer |

### Typography
- **Display**: `Playfair Display` — A high-contrast serif with romantic, editorial character. Used for hero headlines and section titles only.
- **Body**: `DM Sans` — A geometric sans-serif that reads clean and modern at body sizes. Pairs well with Playfair's drama.
- Tight letter-spacing on headings, generous line-height on body copy.

### Layout Concept
```
┌──────────────────────────────────────────────┐
│  HEADER: Logo (center) · Nav · Icons (cart)  │
├──────────────────────────────────────────────┤
│  ANNOUNCEMENT BAR (sliding text)             │
├──────────────────────────────────────────────┤
│  HERO: Full-width image with overlaid text   │
│  "Adorn Your Story" — subtle parallax feel   │
│  CTA button with shimmer animation           │
├──────────────────────────────────────────────┤
│  CATEGORY CARDS (4 columns, hover lift)      │
│  Beads · Jewelry · Accessories · Findings    │
├──────────────────────────────────────────────┤
│  FEATURED PRODUCTS (Carousel/Grid)           │
├──────────────────────────────────────────────┤
│  WHY CHOOSE US (icon badges in a ribbon)     │
│  8 trust signals in 2-row grid               │
├──────────────────────────────────────────────┤
│  NEW ARRIVALS (Staggered grid)               │
├──────────────────────────────────────────────┤
│  TESTIMONIALS                                │
├──────────────────────────────────────────────┤
│  NEWSLETTER SIGNUP                           │
├──────────────────────────────────────────────┤
│  FOOTER: Links · Payment · Shipping          │
└──────────────────────────────────────────────┘
```

### Signature Element
**Shimmer CTA buttons** — The primary call-to-action buttons feature a diagonal light sweep animation on hover, like light catching a gemstone. This connects directly to the jewelry subject matter without being kitschy.
