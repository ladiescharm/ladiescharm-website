-- --------------------------------------------------------
-- FUNCTIONS & TRIGGERS
-- --------------------------------------------------------

-- Auto-create a profile row when a new auth user signs up.
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id)
  values (new.id);
  return new;
end;
$$ language plpgsql security definer;

-- Trigger on auth.users (auth schema, not public).
-- create trigger on_auth_user_created
--   after insert on auth.users
--   for each row execute procedure public.handle_new_user();

-- When a variant is written with a stock value, null out the product-level
-- stock so it's clear stock is tracked at the variant level.
create or replace function public.enforce_product_stock_null_when_variants()
returns trigger as $$
begin
  update public.products
  set stock = NULL
  where id = NEW.product_id;
  return NEW;
end;
$$ language plpgsql;

-- One-shot recompute of products.sales_count from DELIVERED web orders,
-- resetting every product to its derived value (0 for products with no
-- delivered sales). Daraz/physical sales live in their own columns and are
-- untouched here. Single-call replacement for the N+2 client loop.

create or replace function public.recalculate_product_sales()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  touched integer;
  untouched integer;
begin
  update products p
  set sales_count = coalesce(sold.units, 0)
  from (
    select oi.product_id, sum(oi.quantity)::int as units
    from order_items oi
    join orders o on o.id = oi.order_id
    where o.status = 'delivered'
    group by oi.product_id
  ) sold
  where p.id = sold.product_id;

  get diagnostics touched = row_count;

  update products p
  set sales_count = 0
  where not exists (
    select 1
    from order_items oi
    join orders o on o.id = oi.order_id
    where o.status = 'delivered'
      and oi.product_id = p.id
  );

  get diagnostics untouched = row_count;

  return touched + untouched;
end
$$;

revoke all on function public.recalculate_product_sales() from public;
grant execute on function public.recalculate_product_sales() to service_role;

-- --------------------------------------------------------
-- COUPON USAGE COUNTING
-- The single definition of "this order used the coupon": settled orders, plus
-- pending ones from the last hour (matches clearPendingOrdersOlderThanOneHour,
-- which deletes older abandoned pending orders). Called only by the service role.
-- --------------------------------------------------------
create or replace function public.order_counts_for_coupon(
  p_status public.order_status,
  p_created_at timestamp with time zone
)
returns boolean
language sql
stable
as $$
  select p_status in ('confirmed', 'processing', 'shipped', 'delivered')
      or (p_status = 'pending' and p_created_at > now() - interval '1 hour');
$$;

-- total = redemptions by anyone, per_user = redemptions by the same customer
-- (matched on user id, e-mail (case-insensitive) or phone).
create or replace function public.coupon_use_counts(
  p_code text,
  p_user uuid default null,
  p_email text default null,
  p_phone text default null
)
returns table (total bigint, per_user bigint)
language sql
stable
as $$
  select
    count(*)::bigint,
    (count(*) filter (
      where (p_user is not null and o.customer_id = p_user)
         or (nullif(btrim(p_email), '') is not null and lower(o.contact_email) = lower(btrim(p_email)))
         or (nullif(btrim(p_phone), '') is not null and o.contact_phone = btrim(p_phone))
    ))::bigint
  from public.order_discounts od
  join public.orders o on o.id = od.order_id
  where od.kind = 'coupon'
    and od.code = upper(btrim(p_code))
    and public.order_counts_for_coupon(o.status, o.created_at);
$$;

create or replace function public.coupon_usage_by_code()
returns table (code text, uses bigint)
language sql
stable
as $$
  select od.code, count(*)::bigint
  from public.order_discounts od
  join public.orders o on o.id = od.order_id
  where od.kind = 'coupon'
    and public.order_counts_for_coupon(o.status, o.created_at)
  group by od.code;
$$;

revoke all on function public.order_counts_for_coupon(public.order_status, timestamp with time zone) from public, anon, authenticated;
revoke all on function public.coupon_use_counts(text, uuid, text, text) from public, anon, authenticated;
revoke all on function public.coupon_usage_by_code() from public, anon, authenticated;
grant execute on function public.order_counts_for_coupon(public.order_status, timestamp with time zone) to service_role;
grant execute on function public.coupon_use_counts(text, uuid, text, text) to service_role;
grant execute on function public.coupon_usage_by_code() to service_role;
