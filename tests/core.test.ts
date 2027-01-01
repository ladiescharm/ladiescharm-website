import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  allocateDiscount,
  orderTotals,
  pickBestDiscount,
} from "../src/lib/discount-math.ts";
import {
  formatSalePercent,
  getItemPricing,
  getSaleUnitPrice,
  getStoreSaleTotals,
} from "../src/lib/item-pricing.ts";
import {
  InvalidTransitionError,
  applyPostexCascade,
  computeAdminManualStatusPatch,
  getPostexCustomerStatusLabel,
  guardAdminManualPaymentStatus,
  type OrderStatus,
  type PaymentStatus,
} from "../src/lib/order-state-machine.ts";
import { listingItem } from "../src/lib/listing.ts";
import { productCardData } from "../src/lib/product-card.ts";
import { searchProducts } from "../src/lib/search.ts";
import {
  DEFAULT_COURIER_NOTES,
  DEFAULT_SHIPPING_CONFIG,
  calculateCartWeightKg,
  calculateShippingCost,
  courierNotes,
  mergeShippingConfig,
} from "../src/lib/shipping.ts";
import type { CartItem, Product } from "../src/lib/types.ts";
import {
  NEW_ARRIVAL_WINDOW_MS,
  filterNewArrivalsWithFallback,
} from "../src/lib/utils.ts";

function makeProduct(overrides: Partial<Product> & { id: number; name: string }): Product {
  return {
    slug: `product-${overrides.id}`,
    product_description: null,
    highlights: null,
    price: 500,
    cost: null,
    weight: 0.2,
    weight_unit: "kg",
    length: null,
    width: null,
    height: null,
    dimension_unit: "cm",
    daraz_id: null,
    category_id: 1,
    images: [],
    hidden: false,
    inStock: true,
    stockQuantity: 10,
    sku: `SKU-${overrides.id}`,
    salesCount: 0,
    physicalSalesCount: 0,
    tags: [],
    customizations: [],
    variants: [],
    ...overrides,
  };
}

function makeCartItem(product: Product, variantId: number | null, quantity = 1): CartItem {
  return {
    id: `item-${product.id}-${variantId ?? 0}`,
    product,
    variantId,
    quantity,
    customizations: {},
    specialNote: "",
    cartItemId: `${product.id}__v${variantId ?? 0}`,
  };
}

describe("discount-math", () => {
  it("picks coupon when strictly greater, sale on ties, null when both zero", () => {
    assert.equal(pickBestDiscount(300, 200), "coupon");
    assert.equal(pickBestDiscount(200, 200), "sale");
    assert.equal(pickBestDiscount(0, 150), "sale");
    assert.equal(pickBestDiscount(0, 0), null);
  });

  it("caps orderTotals discount to subtotal and never goes below zero", () => {
    assert.deepEqual(orderTotals(1000, 150, 250), { discount: 250, total: 900 });
    assert.deepEqual(orderTotals(1000, 150, 5000), { discount: 1000, total: 150 });
    assert.deepEqual(orderTotals(1000, 0, -50), { discount: 0, total: 1000 });
  });

  it("allocates discounts proportionally in whole paisa with exact sum", () => {
    const shares = allocateDiscount([100, 200, 300], 100);
    const totalAllocated = shares.reduce((sum, val) => sum + val, 0);
    assert.equal(Math.round(totalAllocated * 100), 10000);
    assert.ok(shares[2] > shares[1] && shares[1] > shares[0]);

    const capped = allocateDiscount([100, 100], 500);
    assert.deepEqual(capped, [100, 100]);

    assert.deepEqual(allocateDiscount([], 50), []);
    assert.deepEqual(allocateDiscount([100, 200], 0), [0, 0]);
  });
});

describe("item-pricing", () => {
  it("resolves variant price when selected and falls back to product price", () => {
    const product = makeProduct({
      id: 1,
      name: "Pearl Bracelet",
      price: 500,
      variants: [
        {
          id: 101,
          product_id: 1,
          price: 650,
          cost: null,
          weight: 0.1,
          weight_unit: "kg",
          length: null,
          width: null,
          height: null,
          dimension_unit: "cm",
          stock: 5,
          sku: "PB-101",
          options: { Color: "Gold" },
          images: [],
        },
      ],
    });

    assert.deepEqual(getItemPricing(makeCartItem(product, 101)), { effectivePrice: 650 });
    assert.deepEqual(getItemPricing(makeCartItem(product, null)), { effectivePrice: 500 });
    assert.deepEqual(getItemPricing(makeCartItem(product, 999)), { effectivePrice: 500 });
  });

  it("computes charm-rounded sale unit prices and never increases price", () => {
    const salePrice = getSaleUnitPrice(1000, 20);
    assert.ok(salePrice < 1000);
    assert.ok(salePrice % 10 === 5 || salePrice % 10 === 9);
    assert.equal(getSaleUnitPrice(500, 0), 500);
    assert.equal(getSaleUnitPrice(500, -10), 500);
  });

  it("formats sale percentages cleanly to one decimal when needed", () => {
    assert.equal(formatSalePercent(20), "20");
    assert.equal(formatSalePercent(12.5), "12.5");
  });

  it("computes store sale totals consistently across multiple lines", () => {
    const res = getStoreSaleTotals(
      [
        { unitPrice: 500, quantity: 2 },
        { unitPrice: 1200, quantity: 1 },
      ],
      20
    );
    assert.equal(res.subtotal, 2200);
    assert.equal(res.total, res.subtotal - res.discount);
    assert.equal(res.lines[0].discountedTotal, res.lines[0].discountedUnit * 2);
    assert.equal(res.lines[1].discountedTotal, res.lines[1].discountedUnit);
  });
});

describe("shipping", () => {
  it("calculates cart weight using variant override, unit conversion, and fallback", () => {
    const p1 = makeProduct({ id: 1, name: "P1", weight: 250, weight_unit: "g" });
    const p2 = makeProduct({
      id: 2,
      name: "P2",
      weight: 1,
      weight_unit: "kg",
      variants: [
        {
          id: 21,
          product_id: 2,
          price: 400,
          cost: null,
          weight: 500,
          weight_unit: "g",
          length: null,
          width: null,
          height: null,
          dimension_unit: "cm",
          stock: 3,
          sku: "P2-21",
          options: {},
          images: [],
        },
      ],
    });
    const p3 = makeProduct({ id: 3, name: "P3", weight: null });

    const weight = calculateCartWeightKg([
      makeCartItem(p1, null, 2),
      makeCartItem(p2, 21, 1),
      makeCartItem(p3, null, 1),
    ]);
    assert.equal(weight, 1.5);
  });

  it("computes zone rates, slab rounding, packaging toggle, discount tier, and free threshold", () => {
    const lahore = calculateShippingCost({
      cartSubtotal: 1000,
      weightKg: 0.4,
      destCity: "Lahore",
      destProvince: "Punjab",
    });
    assert.equal(lahore.zone, "within_city");
    assert.equal(lahore.baseRate, 100);
    assert.equal(lahore.packagingCost, 0);
    assert.equal(lahore.total, 157);
    assert.equal(lahore.isFreeShipping, false);

    const lahorePackaged = calculateShippingCost({
      cartSubtotal: 1000,
      weightKg: 0.4,
      destCity: "Lahore",
      destProvince: "Punjab",
      isFragile: true,
      config: { ...DEFAULT_SHIPPING_CONFIG, chargePackagingCost: true },
    });
    assert.equal(lahorePackaged.flyerSize, "medium");
    assert.equal(lahorePackaged.packagingCost, 23);
    assert.equal(lahorePackaged.total, 184);

    const rawalpindiHeavy = calculateShippingCost({
      cartSubtotal: 1000,
      weightKg: 1.2,
      destCity: "Rawalpindi",
      destProvince: "Punjab",
    });
    assert.equal(rawalpindiHeavy.zone, "same_province");
    assert.equal(rawalpindiHeavy.baseRate, 245);

    const karachiHalfOff = calculateShippingCost({
      cartSubtotal: 3200,
      weightKg: 0.5,
      destCity: "Karachi",
      destProvince: "Sindh",
    });
    assert.equal(karachiHalfOff.zone, "cross_province");
    assert.equal(karachiHalfOff.discountRate, 0.5);
    assert.equal(karachiHalfOff.total, 138);

    const free = calculateShippingCost({
      cartSubtotal: 4000,
      weightKg: 1.2,
      destCity: "Karachi",
      destProvince: "Sindh",
    });
    assert.equal(free.isFreeShipping, true);
    assert.equal(free.total, 0);
  });

  it("deep-merges partial shipping config and deduplicates courier notes", () => {
    const merged = mergeShippingConfig({
      freeShippingThreshold: 5000,
      rates: { within_city: { tier1: 120, tier2: 130, additionalSlab: 60 } } as typeof DEFAULT_SHIPPING_CONFIG.rates,
    });
    assert.equal(merged.freeShippingThreshold, 5000);
    assert.equal(merged.rates.within_city.tier1, 120);
    assert.equal(merged.rates.cross_province.tier1, 175);

    assert.equal(courierNotes(null), DEFAULT_COURIER_NOTES);
    assert.equal(courierNotes(`${DEFAULT_COURIER_NOTES} Ring bell.`), `${DEFAULT_COURIER_NOTES} Ring bell.`);
    assert.equal(courierNotes("Fragile box"), `${DEFAULT_COURIER_NOTES} Fragile box`);
  });
});

describe("order-state-machine", () => {
  it("keeps payment_status aligned on manual order status updates", () => {
    assert.deepEqual(
      computeAdminManualStatusPatch(
        { status: "shipped", payment_method: "cod", payment_status: "pending" },
        "delivered"
      ),
      { status: "delivered", payment_status: "paid" }
    );

    assert.deepEqual(
      computeAdminManualStatusPatch(
        { status: "confirmed", payment_method: "rapidpay", payment_status: "paid" },
        "cancelled_by_admin"
      ),
      { status: "cancelled_by_admin", payment_status: "refund_pending" }
    );

    assert.throws(
      () =>
        computeAdminManualStatusPatch(
          { status: "confirmed", payment_method: "cod", payment_status: "pending" },
          "invalid_status" as OrderStatus
        ),
      InvalidTransitionError
    );
  });

  it("validates manual payment status overrides", () => {
    assert.deepEqual(guardAdminManualPaymentStatus("paid"), { payment_status: "paid" });
    assert.deepEqual(guardAdminManualPaymentStatus("refunded"), { payment_status: "refunded" });
    assert.throws(
      () => guardAdminManualPaymentStatus("bogus" as PaymentStatus),
      InvalidTransitionError
    );
  });

  it("cascades PostEx codes onto order, payment, and return statuses", () => {
    const picked = applyPostexCascade(
      { status: "processing", payment_method: "cod", payment_status: "pending", postex_status: "Booked" },
      15,
      false
    );
    assert.equal(picked.status, "shipped");
    assert.equal(picked.postex_status, "Picked By PostEx");

    const deliveredCod = applyPostexCascade(
      { status: "shipped", payment_method: "cod", payment_status: "pending", postex_status: "Out For Delivery" },
      5,
      false
    );
    assert.equal(deliveredCod.status, "delivered");
    assert.equal(deliveredCod.payment_status, "paid");

    const rtoPrepaid = applyPostexCascade(
      { status: "shipped", payment_method: "rapidpay", payment_status: "paid", postex_status: "Out For Return" },
      6,
      false
    );
    assert.equal(rtoPrepaid.status, "returned");
    assert.equal(rtoPrepaid.payment_status, "refund_pending");

    const completedReturn = applyPostexCascade(
      { status: "return_requested", payment_method: "cod", payment_status: "paid", postex_status: "Out For Return" },
      6,
      true
    );
    assert.equal(completedReturn.status, "returned");
    assert.equal(completedReturn.return_status, "completed");

    assert.throws(
      () =>
        applyPostexCascade(
          { status: "delivered", payment_method: "cod", payment_status: "paid", postex_status: "Delivered" },
          15,
          false
        ),
      InvalidTransitionError
    );
  });

  it("maps PostEx courier labels to customer-friendly strings", () => {
    assert.equal(getPostexCustomerStatusLabel("Unbooked"), "At Merchant Warehouse");
    assert.equal(getPostexCustomerStatusLabel("En-Route to Karachi warehouse"), "In Transit Between Hubs");
    assert.equal(getPostexCustomerStatusLabel(null), null);
  });
});

describe("searchProducts", () => {
  const catalog: Product[] = [
    makeProduct({ id: 1, name: "Synthetic Pearl Necklace", categoryName: "Necklaces", tags: ["pearl"] }),
    makeProduct({ id: 2, name: "8mm Crackle Beads for Necklace and Bracelet Making", categoryName: "Beads", tags: ["beads"] }),
    makeProduct({ id: 3, name: "Kundan Jhumka Earrings", categoryName: "Earrings" }),
    makeProduct({ id: 4, name: "Classic Pearl Studs", categoryName: "Earrings" }),
    makeProduct({ id: 5, name: "Gold Lobster Clasp Lock", categoryName: "Findings" }),
  ];

  it("returns full catalog for empty queries and ranks primary titles above craft phrases", () => {
    assert.equal(searchProducts(catalog, "").length, catalog.length);
    const necklaceHits = searchProducts(catalog, "necklace");
    assert.equal(necklaceHits[0]?.id, 1);
  });

  it("expands synonyms asymmetrically", () => {
    const earringHits = searchProducts(catalog, "earrings");
    assert.ok(earringHits.some((p) => p.id === 3));
    assert.ok(earringHits.some((p) => p.id === 4));

    const jhumkaHits = searchProducts(catalog, "jhumka");
    assert.deepEqual(
      jhumkaHits.map((p) => p.id),
      [3]
    );
  });

  it("supports fuzzy typos and multi-word OR fallback", () => {
    const typoHits = searchProducts(catalog, "necklce");
    assert.ok(typoHits.some((p) => p.id === 1));

    const multiWordFallback = searchProducts(catalog, "jhumka lobster");
    assert.ok(multiWordFallback.some((p) => p.id === 3));
    assert.ok(multiWordFallback.some((p) => p.id === 5));
  });
});

describe("filterNewArrivalsWithFallback", () => {
  it("returns only recent items when products exist within the new-arrival window", () => {
    const now = Date.now();
    const items = [
      makeProduct({ id: 1, name: "Recent 1", created_at: new Date(now - 2 * 86_400_000).toISOString() }),
      makeProduct({ id: 2, name: "Old 1", created_at: new Date(now - NEW_ARRIVAL_WINDOW_MS - 86_400_000).toISOString() }),
      makeProduct({ id: 3, name: "Recent 2", created_at: new Date(now - 5 * 86_400_000).toISOString() }),
    ];

    const res = filterNewArrivalsWithFallback(items, 8);
    assert.deepEqual(
      res.map((p) => p.id),
      [1, 3]
    );
  });

  it("falls back to the latest 8 entries sorted newest-first when no recent items exist", () => {
    const baseMs = Date.now() - NEW_ARRIVAL_WINDOW_MS - 10 * 86_400_000;
    const oldItems = Array.from({ length: 12 }, (_, idx) =>
      makeProduct({
        id: idx + 1,
        name: `Old ${idx + 1}`,
        created_at: new Date(baseMs - (11 - idx) * 86_400_000).toISOString(),
      })
    );

    const res = filterNewArrivalsWithFallback(oldItems, 8);
    assert.equal(res.length, 8);
    assert.deepEqual(
      res.map((p) => p.id),
      [12, 11, 10, 9, 8, 7, 6, 5]
    );

    const shortList = oldItems.slice(0, 3);
    assert.deepEqual(
      filterNewArrivalsWithFallback(shortList, 8).map((p) => p.id),
      [3, 2, 1]
    );
  });
});

describe("storefront listings", () => {
  it("uses the same price, stock, and sales for ranking and rendering cards", () => {
    const row = {
      id: 1, created_at: "2026-12-01", stock: 7, price: 500,
      sales_count: 2, daraz_sales_count: 4, physical_sales_count: 6,
    };
    assert.deepEqual(listingItem({ ...row, product_variants: [] }), {
      id: 1, created_at: row.created_at, stockQuantity: 7, price: 500, inStock: true, salesCount: 12,
    });
    const item = listingItem({
      ...row,
      product_variants: [{ price: 0, stock: 0 }, { price: 700, stock: 3 }, { price: 650, stock: 2 }],
    });
    assert.equal(item.price, 650);
    assert.equal(item.stockQuantity, 5);
    assert.equal(item.inStock, true);
    assert.equal(listingItem({ ...row, product_variants: [{ price: null, stock: 0 }] }).inStock, false);
  });

  it("preserves tag coordinates and distinct color counts while sending four previews", () => {
    const names = ["Black", "Red", "Orange", "Blue", "Green"];
    const hexes = ["#000000", "#ff0000", "#ff8800", "#0000ff", "#00ff00"];
    const product = makeProduct({
      id: 1, name: "Beads", product_description: "long description",
      customizations: [{
        type: "color", label: "Color", isRequired: true, hasImages: true,
        options: names.map((value, i) => ({ value, label: value, hex: hexes[i] })),
      }],
      variants: [...names, "Black"].map((Color, id) => ({
        id, product_id: 1, stock: 2, sku: String(id), price: 300, cost: 200,
        weight: 12, weight_unit: "g", dimension_unit: "cm", height: null, length: null, width: null,
        options: { Color }, images: ["shared.jpg", "other.jpg"],
        imageTags: { "shared.jpg": { x: 0.1 * id, y: 0.2 } },
      })),
    });
    const card = productCardData(product);
    assert.equal(card.variantCount, 6);
    assert.equal(card.colorCount, 5);
    assert.equal(card.colors.length, 4);
    assert.equal(card.image, "shared.jpg");
    assert.deepEqual(card.colors[0].tag, { x: 0, y: 0.2 });
    assert.equal(card.cartProduct, null);

    const single = productCardData({ ...product, variants: [product.variants[1]] }).cartProduct;
    assert.ok(single);
    assert.equal(single.variants[0].weight, 12);
    assert.equal(single.variants[0].stock, 2);
    assert.equal(single.variants[0].options.Color, "Red");
    assert.equal(getItemPricing(makeCartItem(single, 1)).effectivePrice, 300);
    assert.equal(single.product_description, null);
    assert.equal(single.variants[0].cost, null);
    assert.deepEqual(single.variants[0].images, ["shared.jpg"]);
  });
});
