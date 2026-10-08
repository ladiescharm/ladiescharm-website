"use client";
import { formatPrice } from "@/lib/utils";

import { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { ProductRow } from "@/components/ui/ProductRow";
import { getItemPricing, getStoreSaleTotals } from "@/lib/item-pricing";
import { pickBestDiscount } from "@/lib/discount-math";
import { useCart } from "@/components/cart/CartProvider";
import { createClient } from "@/utils/supabase/client";
import { User } from "@supabase/supabase-js";
import { toast } from "sonner";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { ShimmerButton } from "@/components/ui/ShimmerButton";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { ShippingBreakdownInfo } from "@/components/checkout/ShippingBreakdownInfo";
import {
  ContactShippingDetails,
  type ContactShippingRef,
  type ResolvedShipping,
} from "@/components/checkout/ContactShippingDetails";
import {
  DEFAULT_SHIPPING_CONFIG,
  DEFAULT_COURIER_NOTES,
  mergeShippingConfig,
  calculateShippingCost,
  calculateCartWeightKg,
  type ShippingConfig,
} from "@/lib/shipping";
import {
  ArrowLeft,
  Banknote,
  ShoppingBag,
  Loader2,
  CreditCard,
  Tag,
  Percent,
  CheckCircle2,
  X,
} from "lucide-react";
import {
  validateCouponCode,
  isCouponExhausted,
  getSignupDiscount,
  getLiveStoreSale,
  type CouponValidationResult,
} from "@/app/actions/coupons";

const paymentMethods = [
  {
    id: "cod",
    label: "Cash on Delivery",
    desc: "Pay when your order arrives",
    icon: Banknote,
  },
  {
    id: "rapidpay",
    label: "Pay Online",
    desc: "Pay online with Card, JazzCash, Easypaisa, Bank & Raast",
    icon: CreditCard,
  },
] as const;

export default function CheckoutPage() {
  const { items, isLoading: cartLoading } = useCart();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [paymentMethod, setPaymentMethod] = useState<string>("cod");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSavingAddress, setIsSavingAddress] = useState(false);

  // Which cart items the shopper wants to actually order this time. When the
  // cart page forwarded its selection (via `?items=<cartItemId>`), start with
  // that; otherwise everything is selected (the old "order the whole cart"
  // behavior). Each item can be unchecked in the Order Summary below. No
  // realtime cross-tab sync — `items` won't change out from under this page
  // on its own, so removed items just drop out of `selectedItems` below.
  const [selectedItemIds, setSelectedItemIds] = useState<Set<string>>(() => {
    const forwarded = searchParams.getAll("items");
    if (forwarded.length > 0) {
      const valid = new Set(
        forwarded.filter((id) => items.some((i) => i.cartItemId === id))
      );
      if (valid.size > 0) return valid;
    }
    return new Set(items.map((i) => i.cartItemId));
  });

  const toggleItemSelected = (cartItemId: string) => {
    setSelectedItemIds((prev) => {
      const next = new Set(prev);
      if (next.has(cartItemId)) next.delete(cartItemId);
      else next.add(cartItemId);
      return next;
    });
  };

  const selectedItems = items.filter((i) => selectedItemIds.has(i.cartItemId));

  // Edge fade (same trick as the /shop filter chips) only while the item list
  // actually overflows — masking a short list would fade a row that isn't cut
  // off. Content height changes as selections/quantities change, so observe it.
  const itemsListRef = useRef<HTMLDivElement>(null);
  const [itemsOverflow, setItemsOverflow] = useState(false);
  useEffect(() => {
    const el = itemsListRef.current;
    if (!el) return;
    const check = () => setItemsOverflow(el.scrollHeight > el.clientHeight + 1);
    check();
    const observer = new ResizeObserver(check);
    observer.observe(el);
    for (const child of Array.from(el.children)) observer.observe(child);
    return () => observer.disconnect();
  }, [items]);

  const subtotal = selectedItems.reduce(
    (sum, item) => sum + getItemPricing(item).effectivePrice * item.quantity,
    0
  );
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
    notes: DEFAULT_COURIER_NOTES,
  });

  const [user, setUser] = useState<User | null>(null);
  const isAnonymous = Boolean(user?.is_anonymous);
  const supabase = createClient();

  const [shippingConfig, setShippingConfig] = useState<ShippingConfig>(DEFAULT_SHIPPING_CONFIG);

  const contactShippingRef = useRef<ContactShippingRef>(null);

  // Live mirror of the shared ContactShippingDetails fields (used for the
  // shipping cost estimate + coupon checks). Kept in sync via onResolve.
  const [resolved, setResolved] = useState<ResolvedShipping>({
    name: "",
    phone: "",
    email: "",
    address_line_1: "",
    city: "",
    state: "",
    postal_code: "",
  });

  const handleResolve = useCallback((r: ResolvedShipping) => {
    setResolved(r);
    setFormData((prev) => ({ ...prev, name: r.name, phone: r.phone, email: r.email }));
  }, [setResolved, setFormData]);

  // Load PostEx shipping settings dynamically
  useEffect(() => {
    fetch("/api/shipping/cities")
      .then((res) => res.json())
      .then((data) => {
        if (data.shippingConfig) {
          setShippingConfig(mergeShippingConfig(data.shippingConfig));
        }
      })
      .catch((err) => console.error("[Checkout] Error loading shipping settings:", err));
  }, []);

  // Coupon Code State
  const [couponInput, setCouponInput] = useState(() => {
    if (typeof window === "undefined") return "";
    try {
      return localStorage.getItem("applied_promo_code") || "";
    } catch {
      return "";
    }
  });
  const [appliedCoupon, setAppliedCoupon] = useState<CouponValidationResult | null>(null);
  const [isValidatingCoupon, setIsValidatingCoupon] = useState(false);
  const [signupDiscount, setSignupDiscount] = useState<{
    code: string;
    discountPercent: number;
    isActive: boolean;
    maxUsesPerUser: number;
  } | null>(null);
  const [storeSale, setStoreSale] = useState<{
    name: string;
    discountPercent: number;
    endsAt: string;
  } | null>(null);
  const [isSignupDiscountExhausted, setIsSignupDiscountExhausted] = useState(false);

  const signupCode = signupDiscount?.code ?? null;

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        setUser(data.user);
      }
    });
  }, [supabase]);

  // Load the DB-driven signup reward + store-wide sale configs (the old
  // CHARM15 / sale copy is no longer hardcoded).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [sd, ss] = await Promise.all([
        getSignupDiscount().catch(() => null),
        getLiveStoreSale().catch(() => null),
      ]);
      if (cancelled) return;
      setSignupDiscount(sd);
      setStoreSale(ss);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Check if the signup reward is exhausted for this user/email/phone
  useEffect(() => {
    if (!signupCode) return;
    isCouponExhausted({
      code: signupCode,
      userId: user?.id,
      email: formData.email,
      phone: formData.phone,
    }).then((exhausted) => {
      setIsSignupDiscountExhausted(exhausted);
    });
  }, [signupCode, user?.id, formData.email, formData.phone]);

  // Keep an applied coupon in sync with the selected items: re-validate
  // (recomputes discountAmount) whenever the subtotal changes, and drop it
  // entirely when no items are selected anymore.
  const appliedCouponCode = appliedCoupon?.code;
  useEffect(() => {
    if (!appliedCouponCode) return;
    if (subtotal <= 0) return;
    let cancelled = false;
    validateCouponCode({
      code: appliedCouponCode,
      subtotal,
      userId: user?.id,
      email: formData.email,
      phone: formData.phone,
      isAnonymous: Boolean(user?.is_anonymous),
    }).then((res) => {
      if (cancelled) return;
      if (res.valid) {
        setAppliedCoupon((prev) => (prev?.code === res.code ? res : prev));
      } else {
        setAppliedCoupon(null);
      }
    }).catch(() => {
      if (!cancelled) setAppliedCoupon(null);
    });
    return () => {
      cancelled = true;
    };
  }, [appliedCouponCode, subtotal, user?.id, user?.is_anonymous, formData.email, formData.phone]);

  // Determine currently selected city/province from the shared address section
  const currentCity = resolved.city;
  const currentProvince = resolved.state;

  const cartWeightKg = calculateCartWeightKg(selectedItems);
  // Shipping is only calculable once the shopper has picked a city; before
  // that it stays undefined (shown as "—", not a guessed default).
  const hasDestination = Boolean(currentCity.trim()) && selectedItems.length > 0;
  const shippingBreakdown = hasDestination
    ? calculateShippingCost({
      cartSubtotal: subtotal,
      weightKg: cartWeightKg,
      destCity: currentCity,
      destProvince: currentProvince,
      config: shippingConfig,
    })
    : null;

  // When no items are selected the coupon cannot apply — derive the effective
  // coupon during render instead of setting state from an effect.
  const effectiveCoupon = subtotal <= 0 ? null : appliedCoupon;

  const shippingCost = shippingBreakdown?.total ?? 0;

  // No stacking: a coupon and the store-wide sale never combine — whichever
  // takes more off wins (a tie goes to the sale). /api/checkout applies the
  // same rule, so what's shown here is what's charged.
  const saleLines = selectedItems.map((item) => ({
    unitPrice: getItemPricing(item).effectivePrice,
    quantity: item.quantity,
  }));
  const couponDiscount = effectiveCoupon?.valid ? (effectiveCoupon.discountAmount || 0) : 0;
  const fullSaleTotals = getStoreSaleTotals(saleLines, storeSale?.discountPercent ?? 0);
  const winner = pickBestDiscount(couponDiscount, fullSaleTotals.discount);
  const couponApplied = winner === "coupon";
  const couponBeatenBySale = Boolean(effectiveCoupon?.valid) && winner === "sale";
  const storeSaleTotals = winner === "sale" ? fullSaleTotals : getStoreSaleTotals(saleLines, 0);
  const storeSaleDiscount = storeSaleTotals.discount;
  const saleUnitByCartItem = new Map(
    selectedItems.map((item, i) => [item.cartItemId, storeSaleTotals.lines[i].discountedUnit])
  );
  const appliedCouponDiscount = couponApplied ? couponDiscount : 0;
  const discountAmount = appliedCouponDiscount + storeSaleDiscount;
  const discountLabel = couponApplied
    ? effectiveCoupon!.code!
    : storeSale && storeSaleDiscount > 0
      ? storeSale.name
      : null;
  const total = Math.max(0, subtotal + shippingCost - discountAmount);

  const handleApplyCoupon = async (codeToApply?: string) => {
    const targetCode = (codeToApply || couponInput).trim();
    if (!targetCode) {
      toast.error("Please enter a coupon code.");
      return;
    }

    setIsValidatingCoupon(true);
    try {
      const res = await validateCouponCode({
        code: targetCode,
        subtotal,
        userId: user?.id,
        email: formData.email,
        phone: formData.phone,
        isAnonymous: Boolean(user?.is_anonymous),
      });

      if (res.valid) {
        setAppliedCoupon(res);
        try {
          localStorage.setItem("applied_promo_code", res.code!);
        } catch { }
      } else {
        setAppliedCoupon(null);
        toast.error(res.message || "Invalid coupon code.");
      }
    } catch (err) {
      toast.error("Could not validate coupon code.");
      console.error(err);
    } finally {
      setIsValidatingCoupon(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput("");
    try {
      localStorage.removeItem("applied_promo_code");
    } catch { }
  };

  const handleInputChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
    >
  ) => {
    setFormData((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (selectedItems.length === 0) {
      toast.error("Select at least one item from your cart to order.");
      return;
    }

    setIsSubmitting(true);
    try {
      // Resolve the shipping address; the shared component also syncs it to
      // the account when the shopper opted to save it.
      const resolvedShipping = await contactShippingRef.current!.persistAndResolve();
      const shipping = { address: resolvedShipping.address_line_1, city: resolvedShipping.city, state: resolvedShipping.state };

      const orderId = `LC-${Date.now()}`;

      // Stash which cart items this order actually covers, so the success
      // page removes only those from the cart instead of clearing
      // everything — sessionStorage survives the full-page navigation
      // below (including the round trip to rapidpay's gateway and back).
      try {
        sessionStorage.setItem(
          "lc_ordered_cart_item_ids",
          JSON.stringify(selectedItems.map((i) => i.cartItemId))
        );
      } catch {
        // Non-fatal — success page just falls back to clearing the whole cart.
      }

      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: total,
          phone: formData.phone,
          email: formData.email || "noemail@example.com",
          orderId,
          formData: { ...formData, ...shipping },
          items: selectedItems,
          paymentMethod,
          couponCode: effectiveCoupon?.valid ? effectiveCoupon.code : undefined,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error ?? "Could not process order.");
      }

      if (paymentMethod === "rapidpay" && data.redirectUrl) {
        window.location.href = data.redirectUrl;
      } else if (paymentMethod === "cod") {
        window.location.href = `/order/success?order_id=${orderId}&payment_method=cod`;
      } else {
        throw new Error("Invalid response from server.");
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Order placement failed."
      );
      setIsSubmitting(false);
    }
    return;
  };

  if (cartLoading) {
    return (
      <div className="min-h-screen bg-background">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
          <div className="h-4 w-28 bg-muted/40 rounded animate-pulse mb-6" />
          <div className="h-8 w-40 bg-muted/60 rounded-lg animate-pulse mb-8" />
          <div className="grid lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2 space-y-6">
              {[1, 2, 3].map((i) => (
                <div key={i} className="bg-card rounded-2xl border border-border/50 p-6 space-y-4">
                  <div className="h-5 w-44 bg-muted/60 rounded animate-pulse" />
                  <div className="space-y-3">
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div className="h-10 bg-muted/40 rounded-lg animate-pulse" />
                      <div className="h-10 bg-muted/40 rounded-lg animate-pulse" />
                    </div>
                    <div className="h-10 bg-muted/40 rounded-lg animate-pulse" />
                  </div>
                </div>
              ))}
            </div>
            <div>
              <div className="bg-card rounded-2xl border border-border/50 p-6 space-y-4 sticky top-36">
                <div className="h-5 w-32 bg-muted/60 rounded animate-pulse" />
                {[1, 2, 3].map((i) => (
                  <div key={i} className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-lg bg-muted/40 animate-pulse shrink-0" />
                    <div className="flex-1 space-y-2">
                      <div className="h-4 w-full bg-muted/40 rounded animate-pulse" />
                      <div className="h-3 w-16 bg-muted/40 rounded animate-pulse" />
                    </div>
                  </div>
                ))}
                <div className="border-t border-border/50 pt-4 space-y-2">
                  <div className="h-4 w-full bg-muted/40 rounded animate-pulse" />
                  <div className="h-4 w-3/4 bg-muted/40 rounded animate-pulse" />
                  <div className="h-5 w-1/2 bg-muted/60 rounded animate-pulse mt-3" />
                </div>
                <div className="h-12 w-full bg-muted/40 rounded-xl animate-pulse" />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center bg-background">
        <Empty>
          <EmptyMedia variant="icon">
            <ShoppingBag className="size-4" />
          </EmptyMedia>
          <EmptyHeader>
            <EmptyTitle>Nothing to check out</EmptyTitle>
            <EmptyDescription>Add some items to your cart first.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Link href="/shop">
              <ShimmerButton>
                <ArrowLeft className="w-4 h-4 mr-2" />
                Browse Products
              </ShimmerButton>
            </Link>
          </EmptyContent>
        </Empty>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
        <Link
          href="/cart"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary transition-colors mb-6"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Cart
        </Link>

        <h1 className="font-heading text-3xl font-bold text-foreground mb-8">
          Checkout
        </h1>

        {(!user || isAnonymous) && (
          <div className="bg-muted/20 border border-primary/20 rounded-xl p-4 mb-8 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <h3 className="font-bold text-foreground font-heading">Have an account?</h3>
              <p className="text-sm text-muted-foreground">Log in for a faster checkout experience and to track your order.</p>
            </div>
            <Link href="/login?redirect=/checkout" className="shrink-0">
              <ShimmerButton className="py-2! px-4! text-sm">
                Log in
              </ShimmerButton>
            </Link>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="grid lg:grid-cols-3 gap-8">
            {/* Left: Form */}
            <div className="lg:col-span-2 space-y-8 min-w-0">
{/* Contact & Shipping */}
          <div className="bg-card rounded-2xl border border-border/50 p-6">
            <h2 className="font-heading text-lg font-bold text-foreground mb-4">
              Contact & Shipping Information
            </h2>
            <ContactShippingDetails
              user={user}
              ref={contactShippingRef}
              onResolve={handleResolve}
              onSavingChange={setIsSavingAddress}
            />
          </div>

          {/* Order Notes */}
              <div className="bg-card rounded-2xl border border-border/50 p-6">
                <h2 className="font-heading text-lg font-bold text-foreground mb-4">
                  Order Notes
                </h2>
                <Label htmlFor="notes">Special instructions (optional)</Label>
                <Textarea
                  id="notes"
                  name="notes"
                  value={formData.notes}
                  onChange={handleInputChange}
                  placeholder="Any special instructions for delivery..."
                  className="mt-1.5 bg-card resize-none"
                  rows={2}
                />
              </div>

              {/* Payment Method */}
              <div className="bg-card rounded-2xl border border-border/50 p-6">
                <h2 className="font-heading text-lg font-bold text-foreground mb-4">
                  Payment Method
                </h2>
                <div className="grid sm:grid-cols-2 gap-3">
                  {paymentMethods.map((method) => (
                    <button
                      key={method.id}
                      type="button"
                      onClick={() => {
                        setPaymentMethod(method.id);
                      }}
                      className={`flex items-center gap-3 p-4 rounded-xl border text-left transition-all ${paymentMethod === method.id
                        ? "border-primary bg-primary/5 ring-1 ring-primary/20"
                        : "border-border hover:border-primary/30"
                        }`}
                    >
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${paymentMethod === method.id
                          ? "bg-primary/10"
                          : "bg-muted/50"
                          }`}
                      >
                        <method.icon
                          className={`w-5 h-5 ${paymentMethod === method.id
                            ? "text-primary"
                            : "text-muted-foreground"
                            }`}
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-medium text-foreground">
                            {method.label}
                          </p>

                        </div>
                        <p className="text-xs text-muted-foreground">
                          {method.desc}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Right: Order Summary */}
            <div className="min-w-0">
              <div className="sticky top-36 bg-card rounded-2xl border border-border/50 p-6">
                <h2 className="font-heading text-lg font-bold text-foreground mb-4 flex items-center justify-between">
                  Order Summary
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedItemIds(
                          selectedItemIds.size === items.length
                            ? new Set()
                            : new Set(items.map((i) => i.cartItemId))
                        )
                      }
                      className="text-xs font-medium text-primary hover:underline font-sans"
                    >
                      {selectedItemIds.size === items.length ? "Deselect all" : "Select all"}
                    </button>
                  )}
                </h2>

                {/* Items */}
                <div
                  ref={itemsListRef}
                  className={`space-y-3 max-h-60 overflow-y-auto mb-4 ${itemsOverflow
                    ? "mask-[linear-gradient(to_bottom,transparent,black_16px,black_calc(100%-16px),transparent)]"
                    : ""}`}
                >
                  {items.map((item) => {
                    const isSelected = selectedItemIds.has(item.cartItemId);
                    return (
                      <ProductRow
                        key={item.cartItemId}
                        item={item}
                        salePrice={saleUnitByCartItem.get(item.cartItemId)}
                        variant="compact"
                        selected={isSelected}
                        onSelectedChange={() => toggleItemSelected(item.cartItemId)}
                        muted={!isSelected}
                        quantity={item.quantity}
                      />
                    );
                  })}
                </div>

                {selectedItems.length === 0 && (
                  <p className="text-xs text-destructive mb-4 -mt-2">
                    Select at least one item to place this order.
                  </p>
                )}

                <Separator className="my-4" />

                {/* Coupon Code Section */}
                <div className="mb-4 space-y-2">
                  <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-primary" /> Coupon Code
                  </label>

                  {effectiveCoupon?.valid ? (
                    <div className="flex items-center justify-between p-2.5 rounded-lg bg-success-soft border border-success-border text-xs">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
                        <div>
                          <span className="font-mono font-bold text-success uppercase">{effectiveCoupon.code}</span>
                          <span className="text-success ml-1.5 font-medium">
                            {couponBeatenBySale
                              ? `(not applied — ${storeSale?.name ?? "the store sale"} saves you more)`
                              : `(-${formatPrice(appliedCouponDiscount)})`}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleRemoveCoupon}
                        className="text-muted-foreground hover:text-destructive p-1 transition-colors"
                        title="Remove Coupon"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <Input
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                        placeholder="e.g. ABCXYZ"
                        disabled={subtotal <= 0}
                        className="h-9 text-xs uppercase font-mono bg-card disabled:opacity-50"
                      />
                      <button
                        type="button"
                        onClick={() => handleApplyCoupon()}
                        disabled={isValidatingCoupon || !couponInput.trim() || subtotal <= 0}
                        className="px-3.5 py-1.5 text-xs font-medium bg-primary text-white hover:bg-velvet rounded-lg disabled:opacity-50 transition-colors shrink-0 flex items-center gap-1"
                      >
                        {isValidatingCoupon ? <Loader2 className="w-3 h-3 animate-spin" /> : "Apply"}
                      </button>
                    </div>
                  )}

                  {signupDiscount?.isActive && !effectiveCoupon && !isSignupDiscountExhausted && (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          if (isAnonymous) {
                            router.push(`/register?redirect=${encodeURIComponent("/checkout")}`);
                            return;
                          }
                          setCouponInput(signupDiscount.code);
                          handleApplyCoupon(signupDiscount.code);
                        }}
                        disabled={subtotal <= 0}
                        className="inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1 rounded-full bg-primary/10 hover:bg-primary/15 text-primary text-xs font-medium transition-colors border border-primary/20 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <span className="text-[10px] font-semibold text-primary/80">
                          {isAnonymous ? "Sign up to get" : "Apply"}
                        </span>
                        <span className="font-mono font-bold uppercase tracking-wider">{signupDiscount.code}</span>
                        <span className="text-[10px] font-semibold text-primary/80">for {signupDiscount.discountPercent}% OFF?</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Subtotal</span>
                    <span>{formatPrice(subtotal)}</span>
                  </div>
                  {discountAmount > 0 && (
                    <div className="flex justify-between text-success font-medium">
                      <span className="inline-flex items-center gap-1">
                        <Percent className="w-3.5 h-3.5" /> Discount ({discountLabel})
                      </span>
                      <span>-{formatPrice(discountAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between items-center">
                    <span className="text-muted-foreground inline-flex items-center gap-1.5">
                      Shipping
                      {shippingBreakdown && !shippingBreakdown.isFreeShipping && (
                        <ShippingBreakdownInfo breakdown={shippingBreakdown} />
                      )}
                    </span>
                    <span>
                      {!shippingBreakdown ? (
                        <span className="text-muted-foreground">—</span>
                      ) : shippingBreakdown.isFreeShipping ? (
                        <span className="text-success font-semibold">Free</span>
                      ) : (
                        formatPrice(shippingBreakdown.total)
                      )}
                    </span>
                  </div>
                  <Separator />
                  <div className="flex justify-between text-base font-bold pt-1">
                    <span>Total</span>
                    <span className="text-primary">
                      {formatPrice(total)}
                    </span>
                  </div>
                </div>

                <ShimmerButton
                  size="lg"
                  className="w-full mt-6"
                  type="submit"
                  disabled={isSubmitting || selectedItems.length === 0}
                >
                  {isSubmitting ? (
                    <span className="flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      {isSavingAddress
                        ? "Saving address…"
                        : paymentMethod === "rapidpay"
                          ? "Redirecting to payment…"
                          : "Placing order…"}
                    </span>
                  ) : paymentMethod === "rapidpay" ? (
                    `Pay ${formatPrice(total)} via RapidPay`
                  ) : (
                    `Place Order — ${formatPrice(total)}`
                  )}
                </ShimmerButton>

                <p className="text-[11px] text-muted-foreground text-center mt-3">
                  By placing your order, you agree to our{" "}
                  <Link
                    href="/policies/terms"
                    className="text-primary hover:underline"
                  >
                    Terms & Conditions
                  </Link>
                </p>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
