-- NOT APPLIED

-- ==========================================================
-- ROW LEVEL SECURITY POLICIES
-- ==========================================================
-- Assumptions:
--
-- 1. The admin panel writes to catalog/order/promotion tables using the
--    Supabase SERVICE ROLE key (server-side only). The service role
--    bypasses RLS entirely, so those tables intentionally have NO
--    insert/update/delete policies for `anon`/`authenticated` -- only
--    SELECT policies for the public storefront.
--
-- 2. Every visitor is authenticated -- registered users normally, guests
--    via Supabase anonymous sign-in. There is no unauthenticated
--    "anon"-role checkout path and no session_id concept anywhere in
--    this schema; `auth.uid()` is always available once someone starts
--    shopping. Anonymous accounts that later sign up keep the same
--    `auth.uid()` (Supabase identity linking), so no data migration
--    logic lives in this schema.
--
-- 3. The whole promotions engine (promotions, promotion_codes,
--    promotion_conditions, promotion_bogo_rules, promotion_usage,
--    order_applied_promotions) is fully locked down -- no direct
--    select/write for anon/authenticated. Validate a code from the
--    client via validate_promotion_code(), and record a usage via
--    record_promotion_usage() -- both SECURITY DEFINER RPCs defined
--    above. A `select *` on promotions would otherwise leak every
--    active code and its rules to any visitor.
--
-- 4. Anonymous accounts have full parity with permanent accounts:
--    reviews, saved addresses, and every payment method are open to
--    both. `public.is_permanent_user()` is defined but currently
--    unused -- kept around for when you add the sign-up discount idea
--    (or anything else that should be gated to real accounts later).
--
-- 5. If an inactive anonymous auth.users row is later pruned, its
--    cart/cart_items/addresses/reviews cascade-delete (nothing of
--    lasting value), but its past orders/order_items are preserved
--    with `orders.customer_id` set to NULL -- order history is never
--    lost, just detached from a customer record.
-- ==========================================================

-- --------------------------------------------------------
-- 2. ADDRESS BOOK
-- --------------------------------------------------------
create policy user_addresses_select on public.user_addresses
for select to authenticated
using (auth.uid() = auth_user_id);

create policy user_addresses_insert on public.user_addresses
for insert to authenticated
with check (auth.uid() = auth_user_id);

create policy user_addresses_update on public.user_addresses
for update to authenticated
using (auth.uid() = auth_user_id)
with check (auth.uid() = auth_user_id);

create policy user_addresses_delete on public.user_addresses
for delete to authenticated
using (auth.uid() = auth_user_id);

-- --------------------------------------------------------
-- 3. PRODUCT CATALOG -- public read-only, writes via service role
-- --------------------------------------------------------
create policy categories_select on public.categories
for select to anon, authenticated
using (true);

create policy products_select on public.products
for select to anon, authenticated
using (true);

create policy product_images_select on public.product_images
for select to anon, authenticated
using (true);

create policy product_options_select on public.product_options
for select to anon, authenticated
using (true);

create policy product_option_values_select on public.product_option_values
for select to anon, authenticated
using (true);

create policy option_value_images_select on public.option_value_images
for select to anon, authenticated
using (true);

create policy product_variants_select on public.product_variants
for select to anon, authenticated
using (true);

create policy variant_options_select on public.variant_options
for select to anon, authenticated
using (true);

-- --------------------------------------------------------
-- 4. PROMOTIONS & DISCOUNTS -- fully locked, validate/record via RPC
-- --------------------------------------------------------
-- Intentionally no policies on: promotions, promotion_codes,
-- promotion_conditions, promotion_bogo_rules, promotion_usage,
-- order_applied_promotions.

grant execute on function public.validate_promotion_code(text, uuid, real) to anon, authenticated;
grant execute on function public.record_promotion_usage(bigint, bigint, uuid, bigint, real) to authenticated;

-- --------------------------------------------------------
-- 5. ORDERS & CHECKOUT
-- --------------------------------------------------------
create policy orders_select on public.orders
for select to authenticated
using (auth.uid() = customer_id);

-- Every order is placed by an authenticated user (registered or
-- anonymous) -- both can use any payment method.
create policy orders_insert on public.orders
for insert to authenticated
with check (customer_id = auth.uid());

-- No update/delete policy: status/payment changes are admin- or
-- webhook-driven via the service role.

create policy order_items_select on public.order_items
for select to authenticated
using (
  exists (
    select 1 from public.orders o
    where o.id = order_items.order_id
      and o.customer_id = auth.uid()
  )
);

create policy order_items_insert on public.order_items
for insert to authenticated
with check (
  exists (
    select 1 from public.orders o
    where o.id = order_items.order_id
      and o.customer_id = auth.uid()
  )
);

-- No update/delete: order lines are immutable once placed.

-- No policies on order_applied_promotions: written by the service role
-- alongside orders/order_items during checkout, read only by the admin
-- panel. A customer views their own applied discounts via orders.total
-- and orders.discount_amount instead of querying this table directly.

-- --------------------------------------------------------
-- profiles
-- --------------------------------------------------------
create policy profiles_select on public.profiles
for select to authenticated
using (auth.uid() = id);

create policy profiles_insert on public.profiles
for insert to authenticated
with check (auth.uid() = id);

create policy profiles_update on public.profiles
for update to authenticated
using (auth.uid() = id)
with check (auth.uid() = id);

-- No delete policy: profile row is removed automatically by the
-- `on delete cascade` from auth.users.
--
-- `segment` is intentionally left updatable by the customer here since
-- no wholesale/VIP approval flow exists yet. If you add one later, move
-- `segment` to a column-privilege lockdown (same pattern as
-- product_reviews below) so customers can't self-upgrade to "wholesale"
-- pricing.

-- --------------------------------------------------------
-- 6. PRODUCT REVIEWS
-- --------------------------------------------------------
create policy product_reviews_select on public.product_reviews
for select to anon, authenticated
using (status = 'approved'::review_status or auth.uid() = auth_user_id);

-- A user can only create a review as themselves, and it must start
-- 'pending' -- they can't self-approve on insert.
create policy product_reviews_insert on public.product_reviews
for insert to authenticated
with check (auth.uid() = auth_user_id and status = 'pending'::review_status);

create policy product_reviews_update on public.product_reviews
for update to authenticated
using (auth.uid() = auth_user_id)
with check (auth.uid() = auth_user_id);

create policy product_reviews_delete on public.product_reviews
for delete to authenticated
using (auth.uid() = auth_user_id);

-- RLS is row-level only, so it can't stop a user from editing their own
-- `status`/`helpful_count`/`is_verified_purchase` on update. Lock those
-- columns down with column privileges (moderation stays admin/service
-- role only):
revoke update on public.product_reviews from authenticated;
grant update (rating, title, comment) on public.product_reviews to authenticated;

create policy review_images_select on public.review_images
for select to anon, authenticated
using (
  exists (
    select 1 from public.product_reviews pr
    where pr.id = review_images.review_id
      and (pr.status = 'approved'::review_status or pr.auth_user_id = auth.uid())
  )
);

create policy review_images_insert on public.review_images
for insert to authenticated
with check (
  exists (
    select 1 from public.product_reviews pr
    where pr.id = review_images.review_id
      and pr.auth_user_id = auth.uid()
  )
);

create policy review_images_delete on public.review_images
for delete to authenticated
using (
  exists (
    select 1 from public.product_reviews pr
    where pr.id = review_images.review_id
      and pr.auth_user_id = auth.uid()
  )
);

-- --------------------------------------------------------
-- 7. SHOPPING CART -- every cart is an authenticated (real or
-- anonymous) user's cart, so this fully replaces the old
-- guest/session_id RPC workaround.
-- --------------------------------------------------------
create policy carts_select on public.carts
for select to authenticated
using (auth.uid() = auth_user_id);

create policy carts_insert on public.carts
for insert to authenticated
with check (auth.uid() = auth_user_id);

create policy carts_update on public.carts
for update to authenticated
using (auth.uid() = auth_user_id)
with check (auth.uid() = auth_user_id);

create policy carts_delete on public.carts
for delete to authenticated
using (auth.uid() = auth_user_id);

create policy cart_items_select on public.cart_items
for select to authenticated
using (
  exists (
    select 1 from public.carts c
    where c.id = cart_items.cart_id
      and c.auth_user_id = auth.uid()
  )
);

create policy cart_items_insert on public.cart_items
for insert to authenticated
with check (
  exists (
    select 1 from public.carts c
    where c.id = cart_items.cart_id
      and c.auth_user_id = auth.uid()
  )
);

create policy cart_items_update on public.cart_items
for update to authenticated
using (
  exists (
    select 1 from public.carts c
    where c.id = cart_items.cart_id
      and c.auth_user_id = auth.uid()
  )
)
with check (
  exists (
    select 1 from public.carts c
    where c.id = cart_items.cart_id
      and c.auth_user_id = auth.uid()
  )
);

create policy cart_items_delete on public.cart_items
for delete to authenticated
using (
  exists (
    select 1 from public.carts c
    where c.id = cart_items.cart_id
      and c.auth_user_id = auth.uid()
  )
);

-- --------------------------------------------------------
-- OPTIONAL: let a customer cancel their own still-pending order.
-- Uncomment if you want this instead of cancellation being admin-only.
-- --------------------------------------------------------
-- grant update (status) on public.orders to authenticated;
--
-- create policy orders_cancel on public.orders
-- for update to authenticated
-- using (auth.uid() = customer_id and status = 'pending'::order_status)
-- with check (auth.uid() = customer_id and status = 'cancelled'::order_status);