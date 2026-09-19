-- ============================================================
-- Row Level Security for the Ladies Charm storefront.
-- Apply after 0001_all_checks.sql.
--
-- Model:
--   * Public catalog (products + their options/variants/images/categories)
--     is readable by anon and authenticated.
--   * Each user can only access their own rows on user-scoped tables
--     (addresses, cart, wishlist, orders, returns, cancellations, profiles,
--     own product_reviews).
--   * Order-scoped tables (order_items, orders, returns) are gated through
--     the owning order's customer_id.
--   * Admin-only tables (daraz_*, store_settings, discount_*, review_images)
--     get RLS enabled with NO anon/authenticated policies — the service_role
--     client (createAdminClient) bypasses RLS, so admin flows keep working
--     while the publishable key can no longer touch them.
--
-- NOTE: the `whatsmeow_*` tables belong to the embedded WhatsApp library and
-- are left untouched (out of scope, not business data).
--
-- Apply with: psql <this file>   (or run through the Supabase dashboard/MCP)
-- ============================================================

-- ────────────────────────────────────────────────────────────────
-- 1. Public read-only catalog
-- ────────────────────────────────────────────────────────────────

alter table public.categories enable row level security;
create policy categories_read on public.categories
  for select to anon, authenticated using (true);

alter table public.products enable row level security;
create policy products_read on public.products
  for select to anon, authenticated using (true);

alter table public.product_images enable row level security;
create policy product_images_read on public.product_images
  for select to anon, authenticated using (true);

alter table public.product_options enable row level security;
create policy product_options_read on public.product_options
  for select to anon, authenticated using (true);

alter table public.product_option_values enable row level security;
create policy product_option_values_read on public.product_option_values
  for select to anon, authenticated using (true);

alter table public.product_variants enable row level security;
create policy product_variants_read on public.product_variants
  for select to anon, authenticated using (true);

alter table public.variant_options enable row level security;
create policy variant_options_read on public.variant_options
  for select to anon, authenticated using (true);

alter table public.variant_images enable row level security;
create policy variant_images_read on public.variant_images
  for select to anon, authenticated using (true);

-- ────────────────────────────────────────────────────────────────
-- 2. User-owned tables
-- ────────────────────────────────────────────────────────────────

-- Addresses: full CRUD on own rows only.
alter table public.user_addresses enable row level security;
create policy user_addresses_select on public.user_addresses
  for select to authenticated using ((select auth.uid()) = auth_user_id);
create policy user_addresses_insert on public.user_addresses
  for insert to authenticated with check ((select auth.uid()) = auth_user_id);
create policy user_addresses_update on public.user_addresses
  for update to authenticated using ((select auth.uid()) = auth_user_id)
  with check ((select auth.uid()) = auth_user_id);
create policy user_addresses_delete on public.user_addresses
  for delete to authenticated using ((select auth.uid()) = auth_user_id);

-- Cart: one row per user, read + (implicitly) insert.
alter table public.carts enable row level security;
create policy carts_select on public.carts
  for select to authenticated using ((select auth.uid()) = auth_user_id);
create policy carts_insert on public.carts
  for insert to authenticated with check ((select auth.uid()) = auth_user_id);

-- Cart items: gated by the owner of the parent cart.
alter table public.cart_items enable row level security;
create policy cart_items_select on public.cart_items
  for select to authenticated using (
    exists (select 1 from public.carts
            where carts.id = cart_items.cart_id
              and carts.auth_user_id = (select auth.uid()))
  );
create policy cart_items_insert on public.cart_items
  for insert to authenticated with check (
    exists (select 1 from public.carts
            where carts.id = cart_items.cart_id
              and carts.auth_user_id = (select auth.uid()))
  );
create policy cart_items_update on public.cart_items
  for update to authenticated using (
    exists (select 1 from public.carts
            where carts.id = cart_items.cart_id
              and carts.auth_user_id = (select auth.uid()))
  );
create policy cart_items_delete on public.cart_items
  for delete to authenticated using (
    exists (select 1 from public.carts
            where carts.id = cart_items.cart_id
              and carts.auth_user_id = (select auth.uid()))
  );

-- Wishlist.
alter table public.wishlist_items enable row level security;
create policy wishlist_items_select on public.wishlist_items
  for select to authenticated using ((select auth.uid()) = auth_user_id);
create policy wishlist_items_insert on public.wishlist_items
  for insert to authenticated with check ((select auth.uid()) = auth_user_id);
create policy wishlist_items_delete on public.wishlist_items
  for delete to authenticated using ((select auth.uid()) = auth_user_id);

-- Orders: customers read their own and can self-serve status changes
-- (cancel / request return). Inserts are admin-only (checkout route).
alter table public.orders enable row level security;
create policy orders_select on public.orders
  for select to authenticated using ((select auth.uid()) = customer_id);
create policy orders_update_own on public.orders
  for update to authenticated using ((select auth.uid()) = customer_id)
  with check ((select auth.uid()) = customer_id);

-- Order items: readable via the owning order. (order_item INSERT is admin.)
alter table public.order_items enable row level security;
create policy order_items_select on public.order_items
  for select to authenticated using (
    exists (select 1 from public.orders
            where orders.id = order_items.order_id
              and orders.customer_id = (select auth.uid()))
  );

-- Returns: customers see returns on their orders and can request one.
alter table public.returns enable row level security;
create policy returns_select on public.returns
  for select to authenticated using (
    exists (select 1 from public.orders
            where orders.id = returns.order_id
              and orders.customer_id = (select auth.uid()))
  );
create policy returns_insert on public.returns
  for insert to authenticated with check ((select auth.uid()) = customer_id);

-- Cancellations: customers can file one against their order.
alter table public.cancellations enable row level security;
create policy cancellations_insert on public.cancellations
  for insert to authenticated with check ((select auth.uid()) = customer_id);

-- Profiles: users read + upsert only their own.
alter table public.profiles enable row level security;
create policy profiles_select on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy profiles_insert on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);
create policy profiles_update on public.profiles
  for update to authenticated using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Product reviews: users can see their own review and submit one.
-- Public display of approved reviews goes through the service_role client,
-- so no anon policy is needed here.
alter table public.product_reviews enable row level security;
create policy product_reviews_select_own on public.product_reviews
  for select to authenticated using ((select auth.uid()) = auth_user_id);
create policy product_reviews_insert_own on public.product_reviews
  for insert to authenticated with check ((select auth.uid()) = auth_user_id);

-- ────────────────────────────────────────────────────────────────
-- 3. Admin-only tables (RLS on, no anon/authenticated policy).
--    service_role bypasses RLS so the admin client keeps working.
-- ────────────────────────────────────────────────────────────────

alter table public.store_settings enable row level security;
alter table public.daraz_tokens enable row level security;
alter table public.daraz_ids enable row level security;
alter table public.daraz_messages enable row level security;
alter table public.instagram_tokens enable row level security;
alter table public.discount_codes enable row level security;
alter table public.order_discounts enable row level security;
alter table public.store_sales enable row level security;
alter table public.review_images enable row level security;

-- Note: discount tables (discount_codes, order_discounts, store_sales) are
-- admin-only — RLS enabled with no policies. Storefront reads/writes go through
-- the service-role client (see getLiveStoreSale/getSignupDiscount/validateCouponCode).
-- Usage limits are counted by the coupon_use_counts / coupon_usage_by_code SQL
-- functions, whose EXECUTE is revoked from anon/authenticated (service_role only).
-- The signup reward is the discount_codes row flagged requires_account.
