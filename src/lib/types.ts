export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  parent_id: number | null;
  sort_order: number;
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
}

export interface Product {
  id: number;
  name: string;
  slug: string;
  main_description: string | null;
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
  category_id: number | null;
  categorySlug?: string;
  images: string[]; // Product-level gallery, from product_images ordered by sort_order. This is the BASE set shown regardless of selection.
  optionImages?: Record<string, string[]>; // Keyed by option VALUE (e.g. "Silver"), populated only for option types where product_options.has_images = true. Sourced from option_value_images via product_option_values. When a value with entries here is selected, its images are APPENDED after `images` in the gallery (not swapped), and the UI scrolls to that appended section.
  is_featured: boolean;
  is_new: boolean;
  inStock: boolean; // Based on variants stock > 0
  stockQuantity: number; // Sum of variants stock
  sku: string; // Base SKU or first variant SKU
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
  product: Product;
  quantity: number;
  customizations: SelectedCustomizations;
  specialNote: string;
  cartItemId: string; // unique per product+customization combo
}

export interface Order {
  id: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: string;
  city: string;
  notes: string;
  paymentMethod: "cod" | "bank_transfer" | "jazzcash" | "easypaisa";
  subtotal: number;
  shippingCost: number;
  total: number;
  status: "pending" | "confirmed" | "shipped" | "delivered" | "cancelled";
  items: CartItem[];
  createdAt: string;
}

export interface Testimonial {
  id: string;
  name: string;
  location: string;
  rating: number;
  comment: string;
}