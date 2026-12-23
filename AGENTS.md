# AGENTS.md — Ladies Charm Store

## Quick Start

```bash
pnpm dev          # dev server on :3000
pnpm build        # production build
pnpm lint         # eslint (next/core-web-vitals + typescript)
pnpm knip         # unused exports/imports detector
```

No test framework. No typecheck script — `pnpm build` catches type errors.

## Stack

- **Next.js 16** (App Router, Server Actions, `serverActions.bodySizeLimit: 10mb`)
- **React 19** + `babel-plugin-react-compiler`
- **Supabase** (auth + database + storage) via `@supabase/ssr` + `@supabase/supabase-js`
- **shadcn/ui** (radix-nova style) + **Tailwind CSS 4** (`@tailwindcss/postcss`)
- **TypeScript** strict, path alias `@/*` → `./src/*`
- **pnpm** (workspace with sharp/unrs-resolver builds allowed)

## Project Structure

```
src/
  app/              # Next.js App Router pages
    (auth)/         # auth group (login, register)
    admin/          # admin dashboard (server-only, RLS-gated)
    api/            # API routes (checkout, shipping cities, webhook)
    cart/           # cart page
    category/       # product listing with filters
    checkout/       # checkout flow (client component)
    order/          # order success/details
    product/[slug]/ # product detail (server + client split)
    profile/        # user account pages
    webhook/        # payment gateway webhooks
    actions/        # Server Actions (addresses, coupons, admin)
  components/
    ui/             # shadcn/ui primitives + custom (ProductCard, CategoryCard, ShimmerButton)
    layout/         # Header, Footer, HeroCarousel, AnnouncementBar, ThemeProvider
    cart/           # CartProvider, CartDrawer
    checkout/       # checkout-specific components
    admin/          # admin dashboard components
  hooks/            # custom React hooks
  lib/              # data fetchers, types, utils, email templates
  utils/            # Supabase client/server factories
  types/            # TypeScript type definitions
supabase/
  migrations/       # SQL migrations (apply manually)
scripts/            # One-off data scripts (CSV import, schema parsing, email previews)
docs/               # Business docs, implementation plans, SQL schemas
```

## Key Conventions

- **Server Components by default.** Only add `"use client"` when the component needs interactivity.
- **Server Actions** live in `src/app/actions/`. Use them for mutations (addresses, coupons, admin).
- **Data fetching** in `src/lib/data/` — server-side functions called from page components.
- **Supabase auth:** anonymous sessions for guest carts (via CartProvider). Never treat `is_anonymous` users as logged in.
- **RLS enforced.** All Supabase queries go through Row Level Security. Admin pages check `isAdminUser()` server-side.
- **Image domains:** `static-01.daraz.pk`, `images.unsplash.com`, `kwiktggzomprfhkzcllx.supabase.co`
- **Currency:** PKR via `formatPrice()` in `src/lib/utils.ts`.
- **Theming:** light/dark via `next-themes`. Tokens in `src/app/globals.css` (CSS custom properties).

## Design System

Lock file: `.ulpi/design/DESIGN.md` — **read this first** on any UI work.

- Brand colors: Rose Petal `#D4728C`, Velvet `#8B3A62`, Blush `#F9E8E0`, Champagne `#F5EBE0`, Ivory `#FFFBF7`, Charcoal `#2D2A2E`
- Fonts: Playfair Display (heading), DM Sans (body), WindSong (logo only)
- shadcn/ui components in `src/components/ui/` — extend via CSS variables, don't modify component internals
- Icons: **Lucide** (`lucide-react`). Social icons: `react-icons/fa`.

## Gotchas

- **No `.env` in repo.** `.env.local` is gitignored. Copy from deployment or set up Supabase locally.
- **`pnpm-workspace.yaml`** allows specific native builds (`sharp`, `unrs-resolver`). Don't add new native deps without updating it.
- **knip ignores:** `scripts/**`, `src/components/ui/**`, `src/components/data-grid/**`, some email template files. These are allowed to have unused exports.
- **Checkout is fully client-side.** `src/app/checkout/page.tsx` is a `"use client"` component that calls `/api/checkout`.
- **PostEx shipping:** cities loaded dynamically from `/api/shipping/cities`. Province list is hardcoded in `src/lib/shipping.ts`.
- **Admin auth:** checked via `isAdminUser()` in server components. Admin pages are not publicly listed.
- **Server action body limit:** 10mb (set in `next.config.ts`). Important for file uploads.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
