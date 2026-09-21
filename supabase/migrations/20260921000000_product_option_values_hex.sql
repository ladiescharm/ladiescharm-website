-- Exact swatch color for an option value (e.g. Color = "Wisteria" -> #a87dc2).
-- Set from the color picker in the admin product form; the storefront paints
-- product-card and product-page swatches with it. NULL = no explicit color, in
-- which case the storefront doesn't guess one from the name; it shows the
-- variant's own photo instead.
--
-- Additive and nullable: existing rows and old code keep working.
alter table public.product_option_values
  add column if not exists hex text;

alter table public.product_option_values
  drop constraint if exists product_option_values_hex_format;

alter table public.product_option_values
  add constraint product_option_values_hex_format
  check (hex is null or hex ~* '^#[0-9a-f]{6}$');
