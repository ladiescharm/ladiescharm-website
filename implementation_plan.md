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

---

## Supabase Schema (For Later Setup)

> [!IMPORTANT]
> The app will use **sample data** from local TypeScript files for now. Below is the schema you'll create in Supabase when ready.

### Tables

```sql
-- Categories (supports 2-level hierarchy)
CREATE TABLE categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  description TEXT,
  image_url TEXT,
  parent_id UUID REFERENCES categories(id) ON DELETE SET NULL,
  sort_order INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Products
CREATE TABLE products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  description TEXT,
  price NUMERIC(10,2) NOT NULL,
  compare_at_price NUMERIC(10,2),  -- for "was" price / sale
  category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
  images TEXT[] DEFAULT '{}',       -- array of image URLs
  is_featured BOOLEAN DEFAULT false,
  is_new BOOLEAN DEFAULT false,
  in_stock BOOLEAN DEFAULT true,
  stock_quantity INT DEFAULT 0,
  sku TEXT,
  daraz_id TEXT,
  tags TEXT[] DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Product Customization Options
CREATE TABLE product_customizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID REFERENCES products(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('color', 'size', 'material')),
  label TEXT NOT NULL,
  options JSONB NOT NULL DEFAULT '[]',
  -- e.g. [{"value": "gold", "label": "Gold", "hex": "#FFD700"}, ...]
  is_required BOOLEAN DEFAULT false,
  sort_order INT DEFAULT 0
);

-- Orders
CREATE TABLE orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_name TEXT NOT NULL,
  customer_email TEXT,
  customer_phone TEXT NOT NULL,
  shipping_address TEXT NOT NULL,
  city TEXT NOT NULL,
  notes TEXT,                      -- special instructions
  payment_method TEXT NOT NULL CHECK (payment_method IN (
    'cod', 'bank_transfer', 'jazzcash', 'easypaisa'
  )),
  subtotal NUMERIC(10,2) NOT NULL,
  shipping_cost NUMERIC(10,2) NOT NULL,
  total NUMERIC(10,2) NOT NULL,
  status TEXT DEFAULT 'pending' CHECK (status IN (
    'pending', 'confirmed', 'shipped', 'delivered', 'cancelled'
  )),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Order Items
CREATE TABLE order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID REFERENCES orders(id) ON DELETE CASCADE,
  product_id UUID REFERENCES products(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  quantity INT NOT NULL DEFAULT 1,
  price NUMERIC(10,2) NOT NULL,
  customizations JSONB DEFAULT '{}',
  -- e.g. {"color": "Gold", "size": "Medium", "material": "Sterling Silver"}
  special_note TEXT                 -- per-item custom instructions
);

-- Reviews (optional future)
CREATE TABLE reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID REFERENCES products(id) ON DELETE CASCADE,
  customer_name TEXT NOT NULL,
  rating INT CHECK (rating >= 1 AND rating <= 5),
  comment TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);
```

### Row Level Security
- Products, Categories: public read
- Orders: insert for anyone (guest checkout), read/update restricted to admin
- Reviews: public read, insert for anyone

---

## Proposed Changes

### 1. Design System & Configuration

#### [MODIFY] [globals.css](file:///home/abd/Documents/abd-codespace/React/ladiescharm-store/src/app/globals.css)
- Replace default shadcn neutral palette with Ladies Charm palette (Blush, Rose Petal, Champagne, Velvet, Ivory, Charcoal)
- Add CSS custom properties for the palette
- Define shimmer animation keyframes
- Add font variables for Playfair Display and DM Sans

#### [MODIFY] [layout.tsx](file:///home/abd/Documents/abd-codespace/React/ladiescharm-store/src/app/layout.tsx)
- Replace Geist fonts with Playfair Display (display) and DM Sans (body)
- Add metadata for SEO (title, description, open graph)
- Wrap children with Header and Footer components

#### [MODIFY] [next.config.ts](file:///home/abd/Documents/abd-codespace/React/ladiescharm-store/next.config.ts)
- Add image domains for placeholder images (picsum.photos, images.unsplash.com)

---

### 2. Sample Data

#### [NEW] [src/lib/data/categories.ts](file:///home/abd/Documents/abd-codespace/React/ladiescharm-store/src/lib/data/categories.ts)
- All 4 main categories with subcategories
- Beads → Glass, Plastic, Acrylic, Crystal, Seed, Wooden, Metal, Pearl
- Jewelry → Sets, Bangles, Bracelets, Necklaces, Earrings, Rings, Anklets
- Accessories → Belts, Charms, Keychains, Hair Accessories, Scarves, Bags
- Findings → Clasps, Jump Rings, Ear Wires, Crimp Beads, Head Pins, Chains, Bead Caps, Toggles

#### [NEW] [src/lib/data/products.ts](file:///home/abd/Documents/abd-codespace/React/ladiescharm-store/src/lib/data/products.ts)
- ~30 sample products across all categories
- Each with name, slug, price, compare_at_price, images, customization options, tags
- Realistic product names and descriptions for a Pakistani jewelry store

#### [NEW] [src/lib/types.ts](file:///home/abd/Documents/abd-codespace/React/ladiescharm-store/src/lib/types.ts)
- TypeScript interfaces: `Category`, `Product`, `CartItem`, `Order`, `CustomizationOption`

---

### 3. Shared Components

#### [NEW] [src/components/layout/Header.tsx](file:///home/abd/Documents/abd-codespace/React/ladiescharm-store/src/components/layout/Header.tsx)
- Announcement bar with sliding text ("Free shiLeaguepping on orders over Rs. 3000")
- Logo centered, navigation links, search icon, cart icon with badge
- Mobile hamburger menu with slide-out drawer
- Sticky on scroll with backdrop blur

#### [NEW] [src/components/layout/Footer.tsx](file:///home/abd/Documents/abd-codespace/React/ladiescharm-store/src/components/layout/Footer.tsx)
- 4-column grid: About, Useful Links, Payment Methods, Shipping Partners
- Payment method logos (COD, Bank Transfer, JazzCash, Easypaisa)
- Shipping partner logos (Leopard Courier, PostEx)
- Copyright: "© 2026. All Rights reserved by Ladies Charm."

#### [NEW] [src/components/layout/MobileNav.tsx](file:///home/abd/Documents/abd-codespace/React/ladiescharm-store/src/components/layout/MobileNav.tsx)
- Off-canvas mobile navigation with category accordion

#### [NEW] [src/components/ui/ProductCard.tsx](file:///home/abd/Documents/abd-codespace/React/ladiescharm-store/src/components/ui/ProductCard.tsx)
- Product image with hover zoom effect
- Name, price (with sale price strikethrough), "New" badge
- Quick-view / Add to cart button on hover

#### [NEW] [src/components/ui/CategoryCard.tsx](file:///home/abd/Documents/abd-codespace/React/ladiescharm-store/src/components/ui/CategoryCard.tsx)
- Image with overlay gradient
- Category name with elegant serif typography
- Hover lift with shadow

#### [NEW] [src/components/ui/ShimmerButton.tsx](file:///home/abd/Documents/abd-codespace/React/ladiescharm-store/src/components/ui/ShimmerButton.tsx)
- The signature shimmer CTA button with light sweep animation

#### [NEW] [src/components/ui/AnnouncementBar.tsx](file:///home/abd/Documents/abd-codespace/React/ladiescharm-store/src/components/ui/AnnouncementBar.tsx)
- Sliding marquee with store announcements

#### [NEW] [src/components/cart/CartDrawer.tsx](file:///home/abd/Documents/abd-codespace/React/ladiescharm-store/src/components/cart/CartDrawer.tsx)
- Slide-out cart drawer from right side
- List items, quantities, customization details, subtotal
- Proceed to checkout button

#### [NEW] [src/components/cart/CartProvider.tsx](file:///home/abd/Documents/abd-codespace/React/ladiescharm-store/src/components/cart/CartProvider.tsx)
- React Context for cart state management
- Add, remove, update quantity, clear cart
- Persist to localStorage

---

### 4. Home Page

#### [MODIFY] [src/app/page.tsx](file:///home/abd/Documents/abd-codespace/React/ladiescharm-store/src/app/page.tsx)
Complete redesign with the following sections:

1. **Hero Section** — Full-width with generated hero image, "Adorn Your Story" headline in Playfair Display, shimmer CTA
2. **Shop by Category** — 4 elegant cards for Beads, Jewelry, Accessories, Findings
3. **Featured Products** — Horizontal scrolling product cards
4. **Why Choose Us** — 8 trust badges in a grid (Nationwide Delivery, Premium Quality, etc.)
5. **New Arrivals** — Staggered grid of new products
6. **Testimonials** — Customer quotes in elegant cards
7. **Newsletter Signup** — Email capture with blush gradient background

---

### 5. Category & Product Pages

#### [NEW] [src/app/category/[slug]/page.tsx](file:///home/abd/Documents/abd-codespace/React/ladiescharm-store/src/app/category/[slug]/page.tsx)
- Category page with sidebar filter (subcategories, price range)
- Product grid with responsive columns
- Breadcrumb navigation
- Sort options (price, newest, name)

#### [NEW] [src/app/product/[slug]/page.tsx](file:///home/abd/Documents/abd-codespace/React/ladiescharm-store/src/app/product/[slug]/page.tsx)
- Product image gallery (thumbnails + main image)
- Product details (name, price, description)
- **Customization panel**: Color picker, Size selector, Material dropdown
- **Special notes textarea** for custom requests
- Quantity selector
- Add to cart with selected customizations
- Related products section

---

### 6. Cart & Checkout

#### [NEW] [src/app/cart/page.tsx](file:///home/abd/Documents/abd-codespace/React/ladiescharm-store/src/app/cart/page.tsx)
- Full cart view with item details and customizations
- Quantity adjusters, remove buttons
- Order summary sidebar

#### [NEW] [src/app/checkout/page.tsx](file:///home/abd/Documents/abd-codespace/React/ladiescharm-store/src/app/checkout/page.tsx)
- Customer information form (name, phone, email, address, city)
- Payment method selection (COD, Bank Transfer, JazzCash, Easypaisa)
- Order summary
- Place order button
- Order confirmation on success

---

### 7. Static Pages

#### [NEW] [src/app/about/page.tsx](file:///home/abd/Documents/abd-codespace/React/ladiescharm-store/src/app/about/page.tsx)
#### [NEW] [src/app/contact/page.tsx](file:///home/abd/Documents/abd-codespace/React/ladiescharm-store/src/app/contact/page.tsx)
#### [NEW] [src/app/policies/privacy/page.tsx](file:///home/abd/Documents/abd-codespace/React/ladiescharm-store/src/app/policies/privacy/page.tsx)
#### [NEW] [src/app/policies/terms/page.tsx](file:///home/abd/Documents/abd-codespace/React/ladiescharm-store/src/app/policies/terms/page.tsx)
#### [NEW] [src/app/policies/shipping/page.tsx](file:///home/abd/Documents/abd-codespace/React/ladiescharm-store/src/app/policies/shipping/page.tsx)
#### [NEW] [src/app/policies/returns/page.tsx](file:///home/abd/Documents/abd-codespace/React/ladiescharm-store/src/app/policies/returns/page.tsx)

---

### 8. shadcn Components to Install

```bash
pnpm dlx shadcn@latest add badge card input label select separator sheet textarea dialog dropdown-menu accordion scroll-area
```

---

## Open Questions

> [!IMPORTANT]
> **Currency**: I'll use **PKR (Rs.)** throughout. Correct?

> [!IMPORTANT]
> **Product images**: I'll generate hero/category images with AI and use placeholder colored boxes for individual product images (since we're using sample data). Is that approach okay, or would you prefer I use stock images from unsplash?

> [!IMPORTANT]
> **Search functionality**: Should I add a search feature on this initial build, or is browsing by category sufficient for now?

---

## Verification Plan

### Automated
```bash
pnpm build     # Verify the project builds with no TypeScript errors
pnpm lint      # Check for linting issues
```

### Manual
- Run `pnpm dev` and verify:
  - Home page renders with all sections
  - Category navigation works
  - Product detail page shows customization options
  - Cart operations (add, update quantity, remove)
  - Checkout form validation
  - Responsive on mobile viewport (375px)
  - All links in footer navigate correctly

---

## Phase 2: Supabase Data Integration (Proposed)

### Goal
Replace the local mock data (in `src/lib/data/`) with real database fetching using the `supabase_schema.sql` schema. This requires mapping the complex product variant database schema to the simpler frontend data models, or updating the frontend components to handle variants.

### Open Questions
> [!IMPORTANT]
> **Category Schema:** The current `supabase_schema.sql` lacks fields required by the frontend layout (e.g., `parent_id` for subcategories, `image_url` for category cards, `description`, and `sort_order`). Should I update the `supabase_schema.sql` to include these fields so the UI works as intended?
> 
> **Product Variants on UI:** The new schema stores price, stock, and SKU inside `product_variants`, whereas the frontend `ProductCard` expects a single base price. I propose displaying the lowest variant price (or default variant price) on the Product Card, and building a variant selector on the Product Page. Does that sound good?

### Proposed Changes

#### 1. Schema Updates
- **[MODIFY] `supabase_schema.sql`**: Add `parent_id`, `image_url`, `description`, and `sort_order` to the `categories` table.

#### 2. Data Access Layer
- **[MODIFY] `src/lib/data/categories.ts`**: Replace mock array with async functions that use `createClient()` from `src/utils/supabase/server` to query the `categories` table.
- **[MODIFY] `src/lib/data/products.ts`**: Replace mock array with async functions. 
  - `getProducts()`: Fetch products joined with their minimum variant price, total stock, and a primary image.
  - `getProductBySlug(slug)`: Fetch the product with all its `product_options`, `product_option_values`, `product_variants`, and `option_value_images` to reconstruct the `Product` type the UI expects.

#### 3. Frontend Component Adaptations
- **[MODIFY] `src/components/layout/Header.tsx`**: Since this is a client component, we cannot directly await server functions inside the render body. I will convert it to receive `categories` as a prop from `src/app/layout.tsx`.
- **[MODIFY] `src/app/layout.tsx`**: Fetch `categories` here and pass them to the `Header`.
- **[MODIFY] `src/app/page.tsx`**: Update to await async functions for categories and featured products.
- **[MODIFY] `src/app/category/[slug]/page.tsx`**: Await the data fetching functions.
- **[MODIFY] `src/app/product/[slug]/page.tsx`**: Update to await data and handle the new dynamic prices and stock limits based on the selected variant.
- **[MODIFY] `src/lib/types.ts`**: Update `Product` interface to reflect variant data correctly (e.g. adding a `variants` array so the client can find prices when options change).

### Verification Plan
- Run `pnpm dev` and ensure no TypeScript errors exist due to the async nature of the new data layer.
- Verify the header still displays the categories correctly.
- Ensure the product card displays the correct default price.
- Ensure the product detail page correctly swaps prices when different variants are selected.
