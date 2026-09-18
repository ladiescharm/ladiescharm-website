-- One-shot recompute of products.sales_count from DELIVERED web orders,
-- resetting every product to its derived value (0 for products with no
-- delivered sales). Daraz/fake sales live in their own columns and are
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