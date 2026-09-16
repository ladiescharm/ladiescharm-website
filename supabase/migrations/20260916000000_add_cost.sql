-- Cost = admin-only buying cost for margin math. Mirrors price (nullable,
-- nonnegative) but is never exposed to the storefront.

alter table public.products add column cost real;
alter table public.product_variants add column cost real;

alter table public.products
  add constraint products_cost_nonnegative check (cost is null or cost >= 0);

alter table public.product_variants
  add constraint product_variants_cost_nonnegative check (cost is null or cost >= 0);