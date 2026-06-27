export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  image: string;
  parentId: string | null;
  sortOrder: number;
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

export interface Product {
  id: string;
  name: string;
  slug: string;
  description: string;
  price: number;
  compareAtPrice?: number;
  categoryId: string;
  categorySlug: string;
  images: string[];
  isFeatured: boolean;
  isNew: boolean;
  inStock: boolean;
  stockQuantity: number;
  sku: string;
  tags: string[];
  customizations: CustomizationOption[];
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
