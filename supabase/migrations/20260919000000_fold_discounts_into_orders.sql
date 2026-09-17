-- ============================================================================
-- Fold discount attribution + usage counting into the orders table.
--
-- The dedicated ledgers (promo_code_uses, signup_reward_uses, order_discounts)
-- and the "collected codes" table (user_discounts) turned out to be more
-- machinery than the store needs. Every discount we care about already lands
-- on the order as discount_amount — the only missing bit was "which code/sale".
--
-- New model (3 discount tables, zero ledgers):
--   * discount_codes  — promo coupons only.
--   * signup_rewards  — singleton. The welcome code.
--   * store_sales     — singleton. The storewide sale.
--   * orders.discount_code — snapshot of the code/sale that was applied.
--     Usage limits (discount_codes.usage_limit, signup_rewards.max_uses_per_user)
--     are now counted by `orders` rows with a matching discount_code.
-- ============================================================================

alter table public.orders
  add column if not exists discount_code text; -- which code/storewide source was applied

-- Backfill from the old breakdown ledger so historical orders keep attribution.
update public.orders o
set discount_code = od.name
from public.order_discounts od
where od.order_id = o.id
  and o.discount_code is null;

drop table if exists public.promo_code_uses;
drop table if exists public.signup_reward_uses;
drop table if exists public.order_discounts;
drop table if exists public.user_discounts;