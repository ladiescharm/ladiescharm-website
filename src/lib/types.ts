import type { ImageTags } from '@/lib/variant-tags';

export type WeightUnit = 'kg' | 'g';

export type DimensionUnit = 'cm' | 'm' | 'mm' | 'in';

/** Channel for Daraz product-sync "asks" and message records — WhatsApp quote-reply vs in-app web modal. */
export type DarazChannel = 'whatsapp' | 'web';

/** Where a Daraz finding sits in the admin review flow. */
export type DarazCardStatus = 'asked' | 'listed' | 'discarded' | 'error';

/** A single Daraz finding as sent over the sync SSE stream / review API — shared by the API routes and the sync popup. */
export interface DarazReviewCard {
  darazId: string;
  message?: string;
  previewPng?: string | null;
  status: DarazCardStatus;
  product?: Product | null;
}
export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  parent_id: number | null;
  sort_order: number;
  hidden: boolean;
}

export interface CustomizationOption {
  type: "color" | "size" | "material";
  label: string;
  options: {
    value: string;
    label: string;
    hex?: string; // for color swatches
  }[];
  isRequired: boolean;
  // Mirrors product_options.has_images — which option GROUPS (e.g. Color,
  // Design) get an image picker in the admin panel and a variant-image
  // block in the gallery. A group like Size normally stays false.
  hasImages: boolean;
}

export interface ProductVariant {
  id: number;
  product_id: number;
  price: number;
  cost: number | null;
  weight: number | null;
  weight_unit: WeightUnit;
  length: number | null;
  width: number | null;
  height: number | null;
  dimension_unit: DimensionUnit;
  stock: number;
  sku: string;
  options: Record<string, string>; // e.g. { "Color": "Red", "Size": "XL" } — assembled by joining variant_options -> product_option_values -> product_options
  // Sourced from variant_images. Populated only when this variant's
  // combination of has_images=true option values (e.g. Color + Design,
  // ignoring Size) has photos uploaded for it in the admin panel. Every
  // sibling variant sharing that same sub-combination carries an identical
  // list, since the admin only uploads once per image-relevant combo.
  images: string[];
  // Admin-tagged differentiation points for shared photos (variant_images
  // tag_x/tag_y). Keyed by image URL; values are fractions (0..1) of that
  // image's own width/height. Only present for images this variant tagged.
  imageTags?: ImageTags;
}

export interface Product {
  id: number;
  created_at?: string;
  name: string;
  slug: string;
  product_description: string | null;
  highlights: string | null; // maps directly to products.highlights (text column)
  price: number; // Lowest variant price for display
  cost: number | null;
  weight: number | null;
  weight_unit: WeightUnit;
  length: number | null;
  width: number | null;
  height: number | null;
  dimension_unit: DimensionUnit;
  daraz_id: number | null;
  whatsapp_pushed_at?: string | null; // set once the product is on the WhatsApp catalog
  category_id: number | null;
  categorySlug?: string;
  categoryName?: string;
  images: string[]; // Product-level gallery, from product_images ordered by sort_order. This is the BASE set shown regardless of selection.
  // Variant-level images now live on each entry in `variants[].images` —
  // see ProductVariant. The gallery groups variants by their combination of
  // has_images=true option values (skipping non-image groups like Size) and
  // appends each unique image set after `images`, in the order encountered.
  hidden: boolean;
  inStock: boolean; // Based on variants stock > 0
  stockQuantity: number; // Sum of variants stock
  sku: string; // Base SKU or first variant SKU
  salesCount: number; // Display total = products.sales_count (web orders) + daraz_sales_count (imported) + physical_sales_count (boost) — number of units sold
  physicalSalesCount: number; // products.physical_sales_count (boosted) — the physical "sold" bump shown to shoppers
  tags: string[];
  dimensions_at_variant_level?: boolean;
  customizations: CustomizationOption[];
  variants: ProductVariant[];
}

export interface SelectedCustomizations {
  color?: string;
  size?: string;
  material?: string;
}

export interface CartItem {
  /** UUID of the cart_items row in Supabase. Empty string for optimistic items not yet persisted. */
  id: string;
  product: Product;
  /** Null for products with no variants. */
  variantId: number | null;
  quantity: number;
  /** Derived from variant.options for display (e.g. { color: "Red", size: "XL" }). */
  customizations: SelectedCustomizations;
  specialNote: string;
  /** Client-side deduplication key: `${productId}__v${variantId ?? 0}` */
  cartItemId: string;
}


/** Sidebar/header view-model: a category plus its children (recursively nested). */
export interface CategoryWithSubs extends Category {
  subs: CategoryWithSubs[];
}

/** Shared manual-order form row (the merged Manual Order tool). */
export interface ManualOrderRow {
  id: string;
  name: string;
  price: string;
  quantity: string;
  customText?: string;
}

export interface Address {
  id: number;
  title: string;
  full_name: string;
  phone: string;
  email: string;
  address_line_1: string;
  city: string;
  state: string;
  postal_code: string | null;
  country: string;
  is_default: boolean;
}

export interface Testimonial {
  id: string;
  name: string;
  location: string;
  rating: number;
  comment: string;
  link?: string;
  fromDaraz?: boolean;
}