-- ============================================================================
-- Consolidated DB check constraints for Ladies Charm Store
--
-- This file consolidates every CHECK / partial-UNIQUE rule that lives in
-- docs/supabase_schema.sql (originally inline in CREATE TABLE) plus the
-- stock & catalog integrity checks added later, expressed uniformly as
-- ALTER TABLE ... ADD CONSTRAINT statements so they can be re-applied on top
-- of any existing database.
--
-- Patterns used:
--   * NOT VALID + VALIDATE  → checks we're confident existing data already
--                             satisfies (non-negative numbers, stock).
--   * NOT VALID only        → checks where historical rows may predate the
--                             rule; they enforce on new writes but skip the
--                             full scan so the migration can't be blocked.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1) Checks originally inline in docs/supabase_schema.sql
-- ----------------------------------------------------------------------------

-- Product review ratings must be 1..5 stars.
ALTER TABLE public.product_reviews
  ADD CONSTRAINT product_reviews_rating_check
  CHECK (rating >= 1 AND rating <= 5) NOT VALID;

ALTER TABLE public.product_reviews
  VALIDATE CONSTRAINT product_reviews_rating_check;

-- Cart line-item quantities must be positive.
ALTER TABLE public.cart_items
  ADD CONSTRAINT cart_items_quantity_check
  CHECK (quantity > 0) NOT VALID;

ALTER TABLE public.cart_items
  VALIDATE CONSTRAINT cart_items_quantity_check;

-- Daraz token store holds exactly one row (id forced to 1).
ALTER TABLE public.daraz_tokens
  ADD CONSTRAINT daraz_tokens_id_check
  CHECK (id = 1) NOT VALID;

ALTER TABLE public.daraz_tokens
  VALIDATE CONSTRAINT daraz_tokens_id_check;

-- Daraz WhatsApp messages flow in one direction only.
ALTER TABLE public.daraz_messages
  ADD CONSTRAINT daraz_messages_direction_check
  CHECK (direction IN ('in', 'out')) NOT VALID;

ALTER TABLE public.daraz_messages
  VALIDATE CONSTRAINT daraz_messages_direction_check;

-- ----------------------------------------------------------------------------
-- 2) Stock & order data-integrity checks (defense-in-depth for overselling)
--    Applied in app code too (src/lib/stock.ts decrements atomically), but
--    these make it PHYSICALLY impossible for stock to go negative or for an
--    order to carry invalid values.
-- ----------------------------------------------------------------------------

-- Stock can never go below zero. NULL is allowed on products — variant-carrying
-- products track stock on product_variants only (see trigger below), so a NULL
-- product row signals "no product-level stock; look at the variants".
ALTER TABLE public.products
  ADD CONSTRAINT products_stock_nonnegative
  CHECK (stock >= 0 OR stock IS NULL) NOT VALID;

ALTER TABLE public.products
  VALIDATE CONSTRAINT products_stock_nonnegative;

ALTER TABLE public.product_variants
  ADD CONSTRAINT product_variants_stock_nonnegative
  CHECK (stock >= 0) NOT VALID;

ALTER TABLE public.product_variants
  VALIDATE CONSTRAINT product_variants_stock_nonnegative;

-- Sales counts (units sold) can never go negative.
ALTER TABLE public.products
  ADD CONSTRAINT products_sales_count_nonnegative
  CHECK (sales_count >= 0) NOT VALID;

ALTER TABLE public.products
  VALIDATE CONSTRAINT products_sales_count_nonnegative;

-- Orders must never carry negative totals/amounts (blocks buggy checkout or a
-- tampered payload from recording a free/negative order).
ALTER TABLE public.orders
  ADD CONSTRAINT orders_amounts_nonnegative
  CHECK (
    subtotal >= 0
    AND shipping_cost >= 0
    AND discount_amount >= 0
    AND total >= 0
  ) NOT VALID;

ALTER TABLE public.orders
  VALIDATE CONSTRAINT orders_amounts_nonnegative;

-- A discount can never exceed the goods subtotal on an order.
ALTER TABLE public.orders
  ADD CONSTRAINT orders_discount_within_subtotal
  CHECK (discount_amount <= subtotal) NOT VALID;

-- Order line items must have positive quantity and non-negative prices.
ALTER TABLE public.order_items
  ADD CONSTRAINT order_items_quantity_positive
  CHECK (quantity > 0) NOT VALID;

ALTER TABLE public.order_items
  VALIDATE CONSTRAINT order_items_quantity_positive;

ALTER TABLE public.order_items
  ADD CONSTRAINT order_items_prices_nonnegative
  CHECK (unit_price >= 0 AND total_price >= 0) NOT VALID;

ALTER TABLE public.order_items
  VALIDATE CONSTRAINT order_items_prices_nonnegative;

-- ----------------------------------------------------------------------------
-- 3) Catalog & review integrity checks
-- ----------------------------------------------------------------------------

-- Product-level dimensions are the "shared" set. When the product opts into
-- variant-level dimensions, no value may remain at the product level or a
-- stray leftover would leak in as a false shared value (the admin form
-- deliberately writes NULLs in this case — see ProductFormShared.tsx).
ALTER TABLE public.products
  ADD CONSTRAINT products_no_dims_when_variant_level
  CHECK (
    NOT dimensions_at_variant_level
    OR (weight IS NULL AND length IS NULL AND width IS NULL AND height IS NULL)
  ) NOT VALID;

-- Prices and physical measurements can never be negative.
ALTER TABLE public.products
  ADD CONSTRAINT products_measurements_nonnegative
  CHECK (
    (price IS NULL OR price >= 0)
    AND (weight IS NULL OR weight >= 0)
    AND (length IS NULL OR length >= 0)
    AND (width IS NULL OR width >= 0)
    AND (height IS NULL OR height >= 0)
  ) NOT VALID;

ALTER TABLE public.products
  VALIDATE CONSTRAINT products_measurements_nonnegative;

ALTER TABLE public.product_variants
  ADD CONSTRAINT product_variants_measurements_nonnegative
  CHECK (
    (price IS NULL OR price >= 0)
    AND (weight IS NULL OR weight >= 0)
    AND (length IS NULL OR length >= 0)
    AND (width IS NULL OR width >= 0)
    AND (height IS NULL OR height >= 0)
  ) NOT VALID;

ALTER TABLE public.product_variants
  VALIDATE CONSTRAINT product_variants_measurements_nonnegative;

-- Helpful counts and image sort orders can never go negative.
ALTER TABLE public.product_reviews
  ADD CONSTRAINT product_reviews_helpful_count_nonnegative
  CHECK (helpful_count >= 0) NOT VALID;

ALTER TABLE public.product_reviews
  VALIDATE CONSTRAINT product_reviews_helpful_count_nonnegative;

ALTER TABLE public.product_images
  ADD CONSTRAINT product_images_sort_order_nonnegative
  CHECK (sort_order >= 0) NOT VALID;

ALTER TABLE public.product_images
  VALIDATE CONSTRAINT product_images_sort_order_nonnegative;

ALTER TABLE public.variant_images
  ADD CONSTRAINT variant_images_sort_order_nonnegative
  CHECK (sort_order >= 0) NOT VALID;

ALTER TABLE public.variant_images
  VALIDATE CONSTRAINT variant_images_sort_order_nonnegative;

ALTER TABLE public.review_images
  ADD CONSTRAINT review_images_sort_order_nonnegative
  CHECK (sort_order >= 0) NOT VALID;

ALTER TABLE public.review_images
  VALIDATE CONSTRAINT review_images_sort_order_nonnegative;

-- ----------------------------------------------------------------------------
-- 4) Entity & workflow integrity checks
-- ----------------------------------------------------------------------------

-- A category can never be its own parent (would break recursive tree walk).
ALTER TABLE public.categories
  ADD CONSTRAINT categories_no_self_parent
  CHECK (parent_id IS NULL OR parent_id <> id) NOT VALID;

-- An order has at most one cancellation and one return request. The app
-- already guards this in code (order-state-machine + profile/orders/actions:
-- a cancelled order is terminal, one return per order is documented); these
-- constraints make a duplicate row impossible even via a buggy path.
ALTER TABLE public.cancellations
  ADD CONSTRAINT cancellations_unique_order_id UNIQUE (order_id);

ALTER TABLE public.returns
  ADD CONSTRAINT returns_unique_order_id UNIQUE (order_id);

alter table public.products
  add constraint products_cost_nonnegative check (cost is null or cost >= 0);

alter table public.product_variants
  add constraint product_variants_cost_nonnegative check (cost is null or cost >= 0);

-- ----------------------------------------------------------------------------
-- 5) Discount system (discount_codes, order_discounts, order_items)
-- ----------------------------------------------------------------------------

-- Promo codes: a real, positive value; percentages capped at 100; sane limits.
-- NOT VALID only — codes created before these rules may break them; new writes
-- are enforced. To fully validate once the data is clean:
--   ALTER TABLE public.discount_codes VALIDATE CONSTRAINT <name>;
-- Find offenders first, e.g.
--   SELECT id, code, discount_type, discount_value FROM public.discount_codes
--   WHERE discount_value IS NULL OR discount_value <= 0
--      OR (discount_type = 'percentage' AND discount_value > 100);
ALTER TABLE public.discount_codes
  ADD CONSTRAINT discount_codes_value_required
  CHECK (discount_value IS NOT NULL AND discount_value > 0) NOT VALID;

ALTER TABLE public.discount_codes
  ADD CONSTRAINT discount_codes_percentage_at_most_100
  CHECK (discount_type <> 'percentage' OR discount_value <= 100) NOT VALID;

ALTER TABLE public.discount_codes
  ADD CONSTRAINT discount_codes_min_order_value_nonnegative
  CHECK (min_order_value IS NULL OR min_order_value >= 0) NOT VALID;

-- usage_limit = total redemptions by everyone; max_uses_per_user = per customer.
ALTER TABLE public.discount_codes
  ADD CONSTRAINT discount_codes_usage_limit_positive
  CHECK (usage_limit IS NULL OR usage_limit > 0) NOT VALID;

ALTER TABLE public.discount_codes
  ADD CONSTRAINT discount_codes_max_uses_per_user_positive
  CHECK (max_uses_per_user IS NULL OR max_uses_per_user > 0) NOT VALID;

-- The signup reward is a single row: the one flagged requires_account.
CREATE UNIQUE INDEX IF NOT EXISTS discount_codes_single_signup_reward
  ON public.discount_codes USING btree (requires_account) WHERE requires_account;

-- Ledger: one row per order per kind (coupon | sale | manual), real code, no
-- negative amounts.
ALTER TABLE public.order_discounts
  ADD CONSTRAINT order_discounts_code_nonempty
  CHECK (length(btrim(code)) > 0) NOT VALID;

ALTER TABLE public.order_discounts
  VALIDATE CONSTRAINT order_discounts_code_nonempty;

ALTER TABLE public.order_discounts
  ADD CONSTRAINT order_discounts_amount_nonnegative
  CHECK (amount >= 0) NOT VALID;

ALTER TABLE public.order_discounts
  VALIDATE CONSTRAINT order_discounts_amount_nonnegative;

ALTER TABLE public.order_discounts
  ADD CONSTRAINT order_discounts_order_id_kind_key UNIQUE (order_id, kind);

-- A line's share of the order discount can't be negative or exceed the line.
ALTER TABLE public.order_items
  ADD CONSTRAINT order_items_discount_within_total
  CHECK (discount_amount >= 0 AND discount_amount <= total_price) NOT VALID;

ALTER TABLE public.order_items
  VALIDATE CONSTRAINT order_items_discount_within_total;
