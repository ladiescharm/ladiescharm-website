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
  special_price: number | null;
  weight: number | null;
  weight_unit: 'kg' | 'g';
  length: number | null;
  width: number | null;
  height: number | null;
  dimension_unit: 'cm' | 'm' | 'mm';
  stock: number;
  sku: string;
  availability: boolean; // false = exists but disabled ("Out of stock"); a combo with NO row at all is a separate, absence-based case the UI derives itself
  options: Record<string, string>; // e.g. { "Color": "Red", "Size": "XL" } — assembled by joining variant_options -> product_option_values -> product_options
  // Sourced from variant_images. Populated only when this variant's
  // combination of has_images=true option values (e.g. Color + Design,
  // ignoring Size) has photos uploaded for it in the admin panel. Every
  // sibling variant sharing that same sub-combination carries an identical
  // list, since the admin only uploads once per image-relevant combo.
  images: string[];
}

export interface Product {
  id: number;
  name: string;
  slug: string;
  product_description: string | null;
  highlights: string | null; // maps directly to products.highlights (text column)
  price: number; // Lowest variant price for display
  special_price: number | null;
  weight: number | null;
  weight_unit: 'kg' | 'g';
  length: number | null;
  width: number | null;
  height: number | null;
  dimension_unit: 'cm' | 'm' | 'mm';
  compareAtPrice?: number;
  daraz_id: number | null;
  category_id: number | null;
  categorySlug?: string;
  images: string[]; // Product-level gallery, from product_images ordered by sort_order. This is the BASE set shown regardless of selection.
  // Variant-level images now live on each entry in `variants[].images` —
  // see ProductVariant. The gallery groups variants by their combination of
  // has_images=true option values (skipping non-image groups like Size) and
  // appends each unique image set after `images`, in the order encountered.
  is_featured: boolean;
  is_new: boolean;
  inStock: boolean; // Based on variants stock > 0
  stockQuantity: number; // Sum of variants stock
  sku: string; // Base SKU or first variant SKU
  tags: string[];
  sales_count: number;
  average_rating: number;
  review_count: number;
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

export interface Order {
  id: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: string;
  city: string;
  notes: string;
  paymentMethod: "cod" | "rapidpay";
  subtotal: number;
  shippingCost: number;
  total: number;
  status: "pending" | "confirmed" | "processing" | "shipped" | "delivered" | "cancelled_by_admin" | "cancelled_by_customer" | "return_requested" | "returned";
  items: CartItem[];
  createdAt: string;
}

export interface Address {
  id: number;
  title: string;
  full_name: string;
  phone: string;
  email: string;
  address_line_1: string;
  address_line_2: string | null;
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