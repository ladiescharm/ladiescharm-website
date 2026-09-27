/**
 * PostEx Shipping Calculator — pricing engine.
 *
 * Implements the rules from "PostEx Shipping Calculator: Developer Logic &
 * Implementation Guide": three delivery zones, 0.5kg weight slabs, a fuel
 * surcharge applied to the base rate only, optional packaging (flyer size +
 * fragile sticker), and a single seller-registered sales tax rate applied last.
 *
 * Pure/isomorphic on purpose — no server-only imports — so it can run
 * client-side in the checkout page (instant price updates as the customer
 * types) as well as server-side if ever needed. All money values are plain
 * numbers in PKR; `fuelSurchargeRate` and `taxRate` are decimals
 * (0.35 = 35%), not percentages.
 */

/**
 * The minimal cart-line shape `calculateCartWeightKg` actually reads — lets
 * server-side callers (checkout route, which rebuilds lines with DB weights)
 * pass a leaner structure than the full persisted CartItem. Any real
 * CartItem satisfies it, so nothing else changes.
 */
export interface CartWeightLine {
  product: {
    id: number;
    weight?: number | null;
    weight_unit?: string | null;
    variants?: { id: number; weight?: number | null; weight_unit?: string | null }[];
  };
  variantId: number | null;
  quantity: number;
}

// ── Provinces ────────────────────────────────────────────────────────────────
// Single source of truth for province names used across address forms,
// the warehouse-province setting, and zone comparisons.
export const PROVINCES = [
  "Punjab",
  "Sindh",
  "Khyber Pakhtunkhwa",
  "Balochistan",
  "Islamabad Capital Territory",
  "Gilgit-Baltistan",
  "Azad Kashmir",
] as const;

export type Province = (typeof PROVINCES)[number];

// ── Zones ────────────────────────────────────────────────────────────────────

export type ShippingZone = "within_city" | "same_province" | "cross_province";

export const ZONE_LABELS: Record<ShippingZone, string> = {
  within_city: "Within-City",
  same_province: "Same Province",
  cross_province: "Province to Province",
};

/**
 * Zone is derived from the customer's own address fields (city + the
 * province they picked from the dropdown) compared against the warehouse's
 * city/province — no separate city→province lookup table is needed since
 * every address form here already collects province directly.
 */
function determineShippingZone(
  destCity: string,
  destProvince: string,
  config: Pick<ShippingConfig, "warehouseCity" | "warehouseProvince">
): ShippingZone {
  const sameCity =
    destCity.trim().toLowerCase() === config.warehouseCity.trim().toLowerCase();
  if (sameCity) return "within_city";

  const sameProvince =
    destProvince.trim().toLowerCase() === config.warehouseProvince.trim().toLowerCase();
  return sameProvince ? "same_province" : "cross_province";
}

// ── Rate table ───────────────────────────────────────────────────────────────

export interface ShippingRateTier {
  /** 0.0kg – 0.5kg */
  tier1: number;
  /** >0.5kg – 1.0kg */
  tier2: number;
  /** Per additional 0.5kg slab above 1.0kg, rounded up */
  additionalSlab: number;
}

export type FlyerSize = "small" | "medium" | "large" | "xl";

export interface FlyerPrices {
  small: number;
  medium: number;
  large: number;
  xl: number;
}

/** Cart weight (kg) breakpoints used to auto-pick a flyer size at checkout. */
export interface FlyerWeightThresholdsKg {
  /** Up to this weight → small */
  small: number;
  /** Up to this weight → medium */
  medium: number;
  /** Up to this weight → large; anything heavier → xl */
  large: number;
}

export interface ShippingConfig {
  warehouseCity: string;
  warehouseProvince: Province | string;
  freeShippingThreshold: number;
  fuelSurchargeRate: number; // decimal, e.g. 0.35
  upfrontPaymentFee: number;
  rates: Record<ShippingZone, ShippingRateTier>;
  flyerPrices: FlyerPrices;
  flyerWeightThresholdsKg: FlyerWeightThresholdsKg;
  fragileStickerPrice: number;
  /** When false, packaging (flyer + fragile sticker) is free — customers
   *  are never charged for it, regardless of weight or fragile flag.
   *  When true (default), it's charged and billed exactly like before:
   *  folded into the shipping subtotal, taxed, and waived/discounted
   *  along with delivery by the free-shipping and mid-tier thresholds. */
  chargePackagingCost: boolean;
  /**
   * Single PST/GST decimal rate (e.g. 0.16 = 16%), not a per-province map —
   * PostEx rates are exclusive of tax and the seller charges sales tax based
   * on where the *business* is registered (warehouseProvince), not the
   * customer's destination. Applied on top of delivery + surcharge +
   * packaging, same as before.
   */
  taxRate: number;
  /**
   * Cart subtotal (PKR) at or above which shipping is partially discounted
   * by SHIPPING_DISCOUNT_RATE (fixed at 50% off) — a mid-tier below
   * `freeShippingThreshold` (e.g. 2000 → 50% off, 3000 → fully free).
   * Ignored once the cart already qualifies for free shipping. Set to 0
   * (or above freeShippingThreshold) to disable this tier.
   */
  discountShippingThreshold: number;
}

/** Fixed percentage off shipping once a cart hits discountShippingThreshold — not admin-configurable, only the threshold is. */
export const SHIPPING_DISCOUNT_RATE = 0.5;

/**
 * Courier instructions every order ships with. Prefilled into the checkout
 * "Order Notes" box so the shopper sees (and can edit) what the courier will
 * get, and used as the fallback for PostEx transaction notes when they clear
 * the box. Single source of truth for both sides.
 */
export const DEFAULT_COURIER_NOTES =
  "Call the customer before delivering. Allow the customer to open the package before payment.";

/**
 * The courier instructions for an order: what the customer actually wrote,
 * with the default line added only when it's missing. Orders booked before
 * the checkout prefill (and admin-created ones) store just an add-on, so
 * appending unconditionally would send the default twice.
 */
export function courierNotes(notes?: string | null): string {
  const extra = (notes ?? "").trim();
  return extra.includes(DEFAULT_COURIER_NOTES)
    ? extra
    : [DEFAULT_COURIER_NOTES, extra].filter(Boolean).join(" ");
}

/** Matches the rate table + constants given in the developer guide. */
export const DEFAULT_SHIPPING_CONFIG: ShippingConfig = {
  warehouseCity: "Lahore",
  warehouseProvince: "Punjab",
  freeShippingThreshold: 4000,
  fuelSurchargeRate: 0.35,
  upfrontPaymentFee: 0,
  rates: {
    within_city: { tier1: 100, tier2: 110, additionalSlab: 50 },
    same_province: { tier1: 165, tier2: 175, additionalSlab: 70 },
    cross_province: { tier1: 175, tier2: 185, additionalSlab: 80 },
  },
  flyerPrices: { small: 13, medium: 16, large: 20, xl: 24 },
  flyerWeightThresholdsKg: { small: 0.3, medium: 0.6, large: 1.2 },
  fragileStickerPrice: 7,
  chargePackagingCost: false,
  taxRate: 0.16,
  discountShippingThreshold: 3000,
};

/**
 * Deep-merges a partial/legacy config (e.g. loaded from store_settings,
 * possibly missing keys an admin hasn't touched yet) over the defaults, so
 * new fields added later never crash on old saved settings.
 */
export function mergeShippingConfig(partial: Partial<ShippingConfig> | null | undefined): ShippingConfig {
  if (!partial) return DEFAULT_SHIPPING_CONFIG;
  return {
    ...DEFAULT_SHIPPING_CONFIG,
    ...partial,
    rates: {
      within_city: { ...DEFAULT_SHIPPING_CONFIG.rates.within_city, ...partial.rates?.within_city },
      same_province: { ...DEFAULT_SHIPPING_CONFIG.rates.same_province, ...partial.rates?.same_province },
      cross_province: { ...DEFAULT_SHIPPING_CONFIG.rates.cross_province, ...partial.rates?.cross_province },
    },
    flyerPrices: { ...DEFAULT_SHIPPING_CONFIG.flyerPrices, ...partial.flyerPrices },
    flyerWeightThresholdsKg: { ...DEFAULT_SHIPPING_CONFIG.flyerWeightThresholdsKg, ...partial.flyerWeightThresholdsKg },
  };
}

// ── Weight tiers ─────────────────────────────────────────────────────────────

/**
 * Base delivery rate for a given weight + zone. Every fraction of 0.5kg
 * above 1.0kg is rounded UP to the next full slab (e.g. 1.2kg → 1 slab).
 */
function calculateBaseRate(weightKg: number, zone: ShippingZone, config: ShippingConfig = DEFAULT_SHIPPING_CONFIG): number {
  const tiers = config.rates[zone];
  const weight = Math.max(0, weightKg);

  if (weight <= 0.5) return tiers.tier1;
  if (weight <= 1.0) return tiers.tier2;

  const additionalSlabs = Math.ceil((weight - 1.0) / 0.5);
  return tiers.tier2 + additionalSlabs * tiers.additionalSlab;
}

// ── Cart weight ──────────────────────────────────────────────────────────────

function toKg(weight: number, unit: "kg" | "g"): number {
  return unit === "g" ? weight / 1000 : weight;
}

/**
 * Total shipment weight in kg. Falls back to `fallbackPerItemKg` for any
 * item missing weight data entirely, so an incomplete product catalog
 * doesn't silently undercharge — admins should still fill in real weights.
 */
export function calculateCartWeightKg(items: CartWeightLine[], fallbackPerItemKg = 0.5): number {
  return items.reduce((total, item) => {
    const variant = item.variantId
      ? item.product.variants?.find((v) => v.id === item.variantId)
      : null;
    const rawWeight = variant?.weight ?? item.product.weight;
    const unit = (variant?.weight_unit ?? item.product.weight_unit ?? "kg") as "kg" | "g";
    const perUnitKg = rawWeight != null ? toKg(rawWeight, unit) : fallbackPerItemKg;
    return total + perUnitKg * item.quantity;
  }, 0);
}

// ── Flyer auto-selection ────────────────────────────────────────────────────

function selectFlyerSize(weightKg: number, thresholds: FlyerWeightThresholdsKg = DEFAULT_SHIPPING_CONFIG.flyerWeightThresholdsKg): FlyerSize {
  if (weightKg <= thresholds.small) return "small";
  if (weightKg <= thresholds.medium) return "medium";
  if (weightKg <= thresholds.large) return "large";
  return "xl";
}

// ── Full calculation ─────────────────────────────────────────────────────────

export interface ShippingCostBreakdown {
  zone: ShippingZone;
  weightKg: number;
  baseRate: number;
  fuelSurcharge: number;
  fuelSurchargeRate: number;
  flyerSize: FlyerSize;
  flyerCost: number;
  isFragile: boolean;
  fragileCost: number;
  /** 0 whenever config.chargePackagingCost is false — otherwise flyerCost + fragileCost. */
  packagingCost: number;
  upfrontPaymentFee: number;
  subtotalBeforeTax: number;
  taxRate: number;
  salesTax: number;
  /** Decimal rate applied to the discount, e.g. 0.5 = 50% off. */
  discountRate: number;
  /** PKR knocked off the shipping charge by the discount tier, if any. */
  discountAmount: number;
  /** Final amount to charge — 0 whenever free-shipping threshold is met. */
  total: number;
  isFreeShipping: boolean;
}

export function calculateShippingCost(params: {
  cartSubtotal: number;
  weightKg: number;
  destCity: string;
  destProvince: string;
  isFragile?: boolean;
  config?: ShippingConfig;
}): ShippingCostBreakdown {
  const config = params.config ?? DEFAULT_SHIPPING_CONFIG;
  const zone = determineShippingZone(params.destCity, params.destProvince, config);
  const baseRate = calculateBaseRate(params.weightKg, zone, config);

  // Fuel surcharge applies to the base delivery rate only — not to
  // packaging or the (currently nil) upfront payment fee.
  const fuelSurcharge = baseRate * config.fuelSurchargeRate;

  const flyerSize = selectFlyerSize(params.weightKg, config.flyerWeightThresholdsKg);
  const flyerCost = config.flyerPrices[flyerSize];
  const isFragile = Boolean(params.isFragile);
  const fragileCost = isFragile ? config.fragileStickerPrice : 0;
  // Packaging is free (0) whenever the admin has turned off packaging
  // charges entirely — otherwise it's the usual flyer + fragile-sticker cost.
  const packagingCost = config.chargePackagingCost ? flyerCost + fragileCost : 0;

  const subtotalBeforeTax = baseRate + fuelSurcharge + packagingCost + config.upfrontPaymentFee;

  // Tax is charged based on where the business is registered
  // (config.taxRate), not the customer's destination province.
  const taxRate = config.taxRate;
  const salesTax = subtotalBeforeTax * taxRate;

  const isFreeShipping = params.cartSubtotal >= config.freeShippingThreshold;

  // Mid-tier shipping discount — a cart subtotal between the discount
  // threshold and the free-shipping threshold gets a percentage knocked off
  // the ENTIRE shipping charge (delivery + fuel surcharge + packaging + tax
  // combined), applied last. E.g. 2000 → 50% off, 3000 → fully free.
  // Skipped once the cart already qualifies for free shipping outright.
  const qualifiesForShippingDiscount =
    !isFreeShipping && params.cartSubtotal >= config.discountShippingThreshold;
  const discountRate = qualifiesForShippingDiscount ? SHIPPING_DISCOUNT_RATE : 0;
  const preDiscountTotal = subtotalBeforeTax + salesTax;
  const discountAmount = preDiscountTotal * discountRate;

  // Final charge is rounded up to the nearest whole PKR (e.g. 5.1 → 6) so the
  // customer is never charged a fraction of a rupee. Breakdown fields above
  // (baseRate, fuelSurcharge, packagingCost, salesTax, discountAmount) are
  // left unrounded for transparency in the popover.
  const total = isFreeShipping ? 0 : Math.ceil(preDiscountTotal - discountAmount);

  return {
    zone,
    weightKg: params.weightKg,
    baseRate,
    fuelSurcharge,
    fuelSurchargeRate: config.fuelSurchargeRate,
    flyerSize,
    flyerCost,
    isFragile,
    fragileCost,
    packagingCost,
    upfrontPaymentFee: config.upfrontPaymentFee,
    subtotalBeforeTax,
    taxRate,
    salesTax,
    discountRate,
    discountAmount,
    total,
    isFreeShipping,
  };
}
