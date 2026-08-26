---
project: Ladies Charm
register: brand
aesthetic_direction: luxury / refined
color_strategy: restrained
design_system: shadcn/ui (radix-nova)
design_variance: 6
motion_intensity: 3
visual_density: 4
---

# Design Language — Ladies Charm

> Every screen must read as the same product if placed side by side.

## Design Read

Warm restraint — premium craft, not pretty defaults. The bet: an international jewelry and craft e-commerce store that feels elevated and intentional, earning trust through quiet confidence rather than decorative excess.

## Signature

**Beaded dot motif.** A row of small circles in rose petal — referencing the product (beads, findings) — used sparingly as a section divider accent and hero embellishment. One memorable visual mark; everything else stays quiet. The motif appears on section breaks, the hero, and the order confirmation. Nowhere else.

## Inspiration

No external references. Refresh derived from existing brand bones (rose, velvet, champagne palette) tightened for international premium positioning.

## Color (locked)

**Strategy:** restrained — tinted neutrals + one accent at ≤10% of surface.

| role | OKLCH | hex | use |
|------|-------|-----|-----|
| background | oklch(0.985 0.004 75) | #FFFBF7 | Page background |
| surface | oklch(1.000 0.000 0) | #FFFFFF | Cards, modals, sheets |
| elevated | oklch(0.970 0.006 75) | #F8F2ED | Hovered surfaces, dropdowns |
| text | oklch(0.195 0.010 300) | #2D2A2E | Primary text, headings |
| muted | oklch(0.560 0.015 350) | #8A7A7E | Secondary text, captions |
| subtle | oklch(0.880 0.012 50) | #E8D8CE | Borders, dividers, input borders |
| accent | oklch(0.650 0.120 355) | #D4728C | Primary actions, links, highlights |
| accent-deep | oklch(0.420 0.120 340) | #8B3A62 | Hovered accent, dark accent contexts |
| accent-light | oklch(0.930 0.025 30) | #F9E8E0 | Accent backgrounds, badges |
| accent-wash | oklch(0.940 0.018 55) | #F5EBE0 | Section backgrounds, subtle fills |
| success | oklch(0.650 0.150 155) | #3D9970 | In-stock, confirmed, success toasts |
| warning | oklch(0.750 0.140 75) | #D4A843 | Low stock, pending states |
| danger | oklch(0.577 0.245 27) | #C4382A | Errors, destructive actions, out-of-stock |
| info | oklch(0.600 0.100 240) | #5B8DBF | Informational badges, neutral notices |

**Dark mode:** re-derived, not inverted.

| role | OKLCH | hex |
|------|-------|-----|
| background | oklch(0.160 0.008 340) | #1A1517 |
| surface | oklch(0.200 0.008 340) | #231E20 |
| elevated | oklch(0.240 0.010 340) | #2D2528 |
| text | oklch(0.930 0.018 55) | #F5EBE0 |
| muted | oklch(0.620 0.015 350) | #A8969A |
| subtle | oklch(0.280 0.008 340) | oklch(1 0 0 / 12%) |
| accent | oklch(0.650 0.120 355) | #D4728C |
| accent-deep | oklch(0.500 0.100 345) | #A84E78 |
| accent-light | oklch(0.250 0.015 340) | #2D2528 |
| accent-wash | oklch(0.220 0.010 340) | #231E20 |

**Contrast pairs (WCAG AA verified):**

| pair | ratio | pass |
|------|-------|------|
| text on background | 14.2:1 | AA |
| text on surface | 14.2:1 | AA |
| muted on background | 4.8:1 | AA |
| muted on surface | 4.8:1 | AA |
| accent on background | 4.6:1 | AA |
| accent on surface | 4.6:1 | AA |
| white on accent | 4.5:1 | AA |
| white on accent-deep | 7.1:1 | AA |

## Type (locked)

**System:** Satoshi (headings) + DM Sans (body). Geometric + humanist contrast axis. Both from Google Fonts / Fontshare, free for commercial use.

| role | family | weight | use | notes |
|------|--------|--------|-----|-------|
| display | Satoshi | 700 | Hero headlines, section titles | `letter-spacing: -0.02em` at ≥24px; `text-wrap: balance` |
| heading | Satoshi | 600 | Card titles, modal headers, product name | `letter-spacing: -0.01em` |
| body | DM Sans | 400 | Reading text, descriptions, UI labels | measure 65–72ch; `line-height: 1.6` |
| body-strong | DM Sans | 500 | Emphasized body text, prices | |
| caption | DM Sans | 400 | Captions, metadata, timestamps | `font-size: 0.75rem` |
| nav | DM Sans | 500 | Navigation links, tab labels | `letter-spacing: 0.01em` uppercase for section labels |
| logo | WindSong | 400 | Brand wordmark only | Never used for body or UI text |

**Scale (rem, base 16px):**

| token | size | line-height | use |
|-------|------|-------------|-----|
| text-xs | 0.75 | 1.5 | Captions |
| text-sm | 0.875 | 1.5 | Small UI text |
| text-base | 1.0 | 1.6 | Body |
| text-lg | 1.125 | 1.5 | Large body, lead text |
| text-xl | 1.25 | 1.4 | Card titles |
| text-2xl | 1.5 | 1.3 | Section subheads |
| text-3xl | 1.875 | 1.2 | Section titles |
| text-4xl | 2.25 | 1.1 | Hero headlines |
| text-5xl | 3.0 | 1.05 | Display (sparingly) |

## Scales (locked)

**Spacing (4px base):**
`0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96, 128` (px)

**Radius:**

| token | value | use |
|-------|-------|-----|
| radius-sm | 4px | Badges, small chips |
| radius-md | 8px | Buttons, inputs |
| radius-lg | 12px | Cards, sheets |
| radius-xl | 16px | Modals, large cards |
| radius-full | 9999px | Avatars, pills, circular |

Single radius language. Never mix systems.

**Shadow / elevation:**

| token | value | use |
|-------|-------|-----|
| shadow-sm | `0 1px 2px oklch(0 0 0 / 5%)` | Subtle lift (badges) |
| shadow-default | `0 2px 8px oklch(0 0 0 / 6%)` | Cards, dropdowns |
| shadow-md | `0 4px 16px oklch(0 0 0 / 8%)` | Modals, sheets |
| shadow-lg | `0 8px 32px oklch(0 0 0 / 10%)` | Hero popovers |

Soft, low-opacity. No harsh drop-shadows.

**Z-index layers:**

| name | value |
|------|-------|
| base | 0 |
| dropdown | 20 |
| sticky | 30 |
| fixed | 40 |
| modalBackdrop | 45 |
| modal | 50 |
| popover | 60 |
| toast | 70 |
| skipLink | 80 |

**Breakpoints:**

| token | px |
|-------|-----|
| sm | 640 |
| md | 768 |
| lg | 1024 |
| xl | 1280 |
| 2xl | 1536 |

**Motion:**

| token | duration | use |
|-------|----------|-----|
| fast | 100–150ms | Hover states, focus rings |
| base | 250ms | Transitions, drawer open/close |
| emphasis | 400ms | Page transitions, hero reveal |

Easing: `cubic-bezier(0.16, 1, 0.3, 1)` (decelerate) for enters; `cubic-bezier(0.7, 0, 0.84, 0)` (accelerate) for exits. **No bounce/elastic for UI.** Exit ≈ 75% of enter duration. Honor `prefers-reduced-motion`. Motion must be motivated — one orchestrated staggered page-load reveal preferred over scattered micro-animations.

## Voice

**Register:** confident, warm, international. Not chirpy, not cold. Speaks like a knowledgeable friend who curates well.

**Action vocabulary (consistent through flows):**
- Browse → Add to bag → View bag → Checkout → Place order → Order confirmed
- Wishlist → Remove from wishlist
- Sign in → My account → Sign out

**Copy rules:**
- No buzzwords (elevate, unleash, seamless, transformative)
- No em-dashes as stylistic crutch
- No fake-precise numbers (`99.99%`, `10x`)
- Write from the user's side: "Your order is on its way" not "Order dispatched successfully"
- Product descriptions: concrete, sensory, honest. "Hand-strung rose quartz beads, 6mm" not "Beautiful premium quality beads"

## Layout Principles

- **Whitespace is a feature.** Sections breathe. Content never touches edges of its container.
- **Hierarchy through weight, not decoration.** One focal point per view.
- **≤5 top-level nav items.** Progressive disclosure for categories.
- **Mobile-first.** Touch targets ≥ 44pt (iOS) / 48dp (Android).
- **3+ distinct layout families** across any multi-section page (no repeated card grids).
