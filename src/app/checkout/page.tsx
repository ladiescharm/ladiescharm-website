"use client";
import { formatPrice, toTitleCase } from "@/lib/utils";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { ProductImage } from "@/components/ui/ProductImage";
import { useCart } from "@/components/cart/CartProvider";
import { createClient } from "@/utils/supabase/client";
import { User } from "@supabase/supabase-js";
import { toast } from "sonner";
import { ShimmerButton } from "@/components/ui/ShimmerButton";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Combobox,
  ComboboxInput,
  ComboboxContent,
  ComboboxList,
  ComboboxItem,
  ComboboxEmpty,
} from "@/components/ui/combobox";
import { ShippingBreakdownInfo } from "@/components/checkout/ShippingBreakdownInfo";
import { getAddresses, addAddress, updateAddress, type AddressInput } from "@/app/actions/addresses";
import type { Address } from "@/lib/types";
import {
  PROVINCES,
  DEFAULT_SHIPPING_CONFIG,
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
  MapPin,
  Plus,
  Star,
  Pencil,
  Tag,
  Percent,
  CheckCircle2,
  X,
} from "lucide-react";
import { validateCouponCode, isCouponExhausted, collectDiscountCode, type CouponValidationResult } from "@/app/actions/coupons";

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

const emptyAddressForm = {
  title: "Home",
  address_line_1: "",
  city: "",
  state: "",
  postal_code: "",
};

function SearchSelect({
  id,
  items,
  value,
  onChange,
  placeholder,
  disabled,
  emptyText,
}: {
  id?: string;
  items: readonly string[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  emptyText?: string;
}) {
  return (
    <Combobox
      items={[...items]}
      value={value || null}
      onValueChange={(v) => onChange(v === null ? "" : String(v))}
      itemToStringLabel={(v) => toTitleCase(String(v))}
      itemToStringValue={(v) => String(v)}
    >
      <ComboboxInput
        id={id}
        placeholder={placeholder}
        disabled={disabled}
        className="mt-1.5 h-10 w-full"
      />
      <ComboboxContent align="start">
        <ComboboxEmpty>{emptyText ?? "No matching option"}</ComboboxEmpty>
        <ComboboxList>
          {(item) => (
            <ComboboxItem key={item} value={item}>
              {toTitleCase(item)}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}

export default function CheckoutPage() {
  const { items, isLoading: cartLoading } = useCart();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [paymentMethod, setPaymentMethod] = useState<string>("cod");
  const [isSubmitting, setIsSubmitting] = useState(false);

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
  const subtotal = selectedItems.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0
  );
  const [cities, setCities] = useState<string[]>([]);
  const [citiesLoading, setCitiesLoading] = useState(true);
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
    notes: "",
  });

  const [user, setUser] = useState<User | null>(null);
  const isAnonymous = Boolean(user?.is_anonymous);
  const supabase = createClient();

  const [shippingConfig, setShippingConfig] = useState<ShippingConfig>(DEFAULT_SHIPPING_CONFIG);

  // Load PostEx Operational Delivery Cities & Shipping Settings dynamically
  useEffect(() => {
    fetch("/api/shipping/cities")
      .then((res) => res.json())
      .then((data) => {
        if (data.cities && Array.isArray(data.cities) && data.cities.length > 0) {
          setCities(data.cities);
        }
        if (data.shippingConfig) {
          setShippingConfig(mergeShippingConfig(data.shippingConfig));
        }
      })
      .catch((err) => console.error("[Checkout] Error loading delivery cities:", err))
      .finally(() => setCitiesLoading(false));
  }, []);

  // Saved addresses
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [addressesLoading, setAddressesLoading] = useState(false);
  const [selectedAddressId, setSelectedAddressId] = useState<number | "new">("new");
  const [addressForm, setAddressForm] = useState(emptyAddressForm);
  const [saveAddress, setSaveAddress] = useState(true);
  const [setAsDefault, setSetAsDefault] = useState(false);
  const [isSavingAddress, setIsSavingAddress] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState<number | null>(null);

  // Coupon Code State
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<CouponValidationResult | null>(null);
  const [isValidatingCoupon, setIsValidatingCoupon] = useState(false);
  const [isCharm15Exhausted, setIsCharm15Exhausted] = useState(false);
  const [hasCollectedCharm15, setHasCollectedCharm15] = useState<boolean | null>(null);

  // Check if CHARM15 is exhausted for this user/email/phone
  useEffect(() => {
    isCouponExhausted({
      code: "CHARM15",
      userId: user?.id,
      email: formData.email,
      phone: formData.phone,
    }).then((exhausted) => {
      setIsCharm15Exhausted(exhausted);
    });
  }, [user?.id, formData.email, formData.phone]);

  // Keep an applied coupon in sync with the selected items: re-validate
  // (recomputes discountAmount) whenever the subtotal changes, and drop it
  // entirely when no items are selected anymore.
  const appliedCouponCode = appliedCoupon?.code;
  useEffect(() => {
    if (!appliedCouponCode) return;
    if (subtotal <= 0) {
      setAppliedCoupon(null);
      return;
    }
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
  }, [appliedCouponCode, subtotal, user?.id, formData.email, formData.phone]);

  // Auto-apply promo code if set from referral ?r=c or saved in localStorage
  useEffect(() => {
    try {
      const savedCode = localStorage.getItem("applied_promo_code");
      if (savedCode) {
        setCouponInput(savedCode);
      }
    } catch (e) {
      // ignore
    }
  }, []);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        setUser(data.user);

        // Has this user already collected CHARM15 (RLS-gated to own rows)?
        supabase.from("user_discounts").select("code").eq("code", "CHARM15").maybeSingle()
          .then(({ data: collected }) => setHasCollectedCharm15(Boolean(collected)));

        // Load data from profile if it exists
        supabase.from('profiles').select('*').eq('id', data.user.id).single()
          .then(({ data: profileData }) => {
            setFormData(prev => ({
              ...prev,
              name: data.user!.user_metadata?.full_name || prev.name,
              email: data.user!.email || prev.email,
              phone: profileData?.phone_number || prev.phone,
            }));
          });

        // Load saved addresses
        setAddressesLoading(true);
        getAddresses()
          .then((data) => {
            setAddresses(data as Address[]);
            const defaultAddr = data.find((a) => a.is_default) ?? data[0];
            if (defaultAddr) {
              setSelectedAddressId(defaultAddr.id);
              setSaveAddress(false);
              setFormData((prev) => ({
                ...prev,
                name: prev.name || defaultAddr.full_name || prev.name,
                phone: prev.phone || defaultAddr.phone || prev.phone,
                email: prev.email || defaultAddr.email || prev.email,
              }));
            }
          })
          .finally(() => setAddressesLoading(false));
      }
    });
  }, [supabase]);

  // Determine currently selected city/province from active address or address form
  const currentCity = selectedAddressId !== "new"
    ? (addresses.find((a) => a.id === selectedAddressId)?.city || "")
    : addressForm.city;
  const currentProvince = selectedAddressId !== "new"
    ? (addresses.find((a) => a.id === selectedAddressId)?.state || "")
    : addressForm.state;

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

  const shippingCost = shippingBreakdown?.total ?? 0;
  const discountAmount = appliedCoupon?.valid ? (appliedCoupon.discountAmount || 0) : 0;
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
        } catch (e) { }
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

  const handleCollectAndApply = async (code: string) => {
    if (!hasCollectedCharm15) {
      const res = await collectDiscountCode(code);
      if (res?.error) {
        toast.error(res.error);
        return;
      }
      setHasCollectedCharm15(true);
    }
    handleApplyCoupon(code);
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput("");
    try {
      localStorage.removeItem("applied_promo_code");
    } catch (e) { }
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

  const handleAddressFormChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    setAddressForm((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  const startNewAddress = () => {
    setEditingAddressId(null);
    setAddressForm(emptyAddressForm);
    setSetAsDefault(false);
    setSaveAddress(true);
    setSelectedAddressId("new");
  };

  const startEditAddress = (addr: Address) => {
    setEditingAddressId(addr.id);
    setAddressForm({
      title: addr.title,
      address_line_1: addr.address_line_1,
      city: addr.city,
      state: addr.state,
      postal_code: addr.postal_code || "",
    });
    setSetAsDefault(addr.is_default);
    setSelectedAddressId("new");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (selectedItems.length === 0) {
      toast.error("Select at least one item from your cart to order.");
      return;
    }

    if (
      selectedAddressId === "new" &&
      (!addressForm.address_line_1 || !addressForm.city || !addressForm.state)
    ) {
      toast.error("Please fill in your shipping address.");
      return;
    }

    setIsSubmitting(true);
    try {
      // Resolve the shipping address: either a previously saved one, or
      // whatever was just typed into the "new address" form below.
      let shipping = { address: "", city: "", state: "" };

      if (selectedAddressId !== "new") {
        const saved = addresses.find((a) => a.id === selectedAddressId);
        if (saved) {
          shipping = {
            address: saved.address_line_1,
            city: saved.city,
            state: saved.state,
          };

          // If the shopper tweaked their name/phone/email in Contact
          // Information for this order, keep the saved address in sync.
          if (
            user &&
            (saved.full_name !== formData.name ||
              saved.phone !== formData.phone ||
              (saved.email || "") !== formData.email)
          ) {
            setIsSavingAddress(true);
            await updateAddress(saved.id, {
              title: saved.title,
              full_name: formData.name,
              phone: formData.phone,
              email: formData.email,
              address_line_1: saved.address_line_1,
              city: saved.city,
              state: saved.state,
              postal_code: saved.postal_code || undefined,
              is_default: saved.is_default,
            } satisfies AddressInput);
            setIsSavingAddress(false);
          }
        }
      }

      if (selectedAddressId === "new") {
        shipping = {
          address: addressForm.address_line_1,
          city: addressForm.city,
          state: addressForm.state,
        };

        // Persist this address to the account: update it if we're editing
        // a previously saved one, otherwise save it as new (if opted in).
        if (user && editingAddressId) {
          setIsSavingAddress(true);
          await updateAddress(editingAddressId, {
            title: addressForm.title || "Home",
            full_name: formData.name,
            phone: formData.phone,
            email: formData.email,
            address_line_1: addressForm.address_line_1,
            city: addressForm.city,
            state: addressForm.state,
            postal_code: addressForm.postal_code || undefined,
            is_default: setAsDefault,
          } satisfies AddressInput);
          setIsSavingAddress(false);
        } else if (user && saveAddress) {
          setIsSavingAddress(true);
          await addAddress({
            title: addressForm.title || "Home",
            full_name: formData.name,
            phone: formData.phone,
            email: formData.email,
            address_line_1: addressForm.address_line_1,
            city: addressForm.city,
            state: addressForm.state,
            postal_code: addressForm.postal_code || undefined,
            is_default: setAsDefault,
          } satisfies AddressInput);
          setIsSavingAddress(false);
        }
      }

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
          subtotal,
          shippingCost,
          paymentMethod,
          discountAmount,
          couponCode: appliedCoupon?.valid ? appliedCoupon.code : undefined,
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
      <div className="min-h-screen bg-ivory">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
          <div className="h-4 w-28 bg-blush/40 rounded animate-pulse mb-6" />
          <div className="h-8 w-40 bg-blush/60 rounded-lg animate-pulse mb-8" />
          <div className="grid lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2 space-y-6">
              {[1, 2, 3].map((i) => (
                <div key={i} className="bg-white rounded-2xl border border-border/50 p-6 space-y-4">
                  <div className="h-5 w-44 bg-blush/60 rounded animate-pulse" />
                  <div className="space-y-3">
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div className="h-10 bg-blush/40 rounded-lg animate-pulse" />
                      <div className="h-10 bg-blush/40 rounded-lg animate-pulse" />
                    </div>
                    <div className="h-10 bg-blush/40 rounded-lg animate-pulse" />
                  </div>
                </div>
              ))}
            </div>
            <div>
              <div className="bg-white rounded-2xl border border-border/50 p-6 space-y-4 sticky top-36">
                <div className="h-5 w-32 bg-blush/60 rounded animate-pulse" />
                {[1, 2, 3].map((i) => (
                  <div key={i} className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-lg bg-blush/40 animate-pulse shrink-0" />
                    <div className="flex-1 space-y-2">
                      <div className="h-4 w-full bg-blush/40 rounded animate-pulse" />
                      <div className="h-3 w-16 bg-blush/40 rounded animate-pulse" />
                    </div>
                  </div>
                ))}
                <div className="border-t border-border/50 pt-4 space-y-2">
                  <div className="h-4 w-full bg-blush/40 rounded animate-pulse" />
                  <div className="h-4 w-3/4 bg-blush/40 rounded animate-pulse" />
                  <div className="h-5 w-1/2 bg-blush/60 rounded animate-pulse mt-3" />
                </div>
                <div className="h-12 w-full bg-blush/40 rounded-xl animate-pulse" />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-6 bg-ivory">
        <div className="w-24 h-24 rounded-full bg-blush flex items-center justify-center">
          <ShoppingBag className="w-10 h-10 text-rose-petal" />
        </div>
        <h1 className="font-heading text-2xl font-bold text-charcoal">
          Nothing to check out
        </h1>
        <p className="text-muted-foreground">
          Add some items to your cart first.
        </p>
        <Link href="/shop">
          <ShimmerButton>
            <ArrowLeft className="w-4 h-4 mr-2" />
            Browse Products
          </ShimmerButton>
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-ivory">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
        <Link
          href="/cart"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-rose-petal transition-colors mb-6"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Cart
        </Link>

        <h1 className="font-heading text-3xl font-bold text-charcoal mb-8">
          Checkout
        </h1>

        {!user && (
          <div className="bg-blush/20 border border-rose-petal/20 rounded-xl p-4 mb-8 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <h3 className="font-bold text-charcoal font-heading">Have an account?</h3>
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
              <div className="bg-white rounded-2xl border border-border/50 p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-heading text-lg font-bold text-charcoal">
                    Contact & Shipping Information
                  </h2>
                  {user && addresses.length > 0 && selectedAddressId !== "new" && (
                    <button
                      type="button"
                      onClick={startNewAddress}
                      className="inline-flex items-center gap-1 text-xs font-medium text-rose-petal hover:underline"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add new address
                    </button>
                  )}
                </div>

                {addressesLoading ? (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground py-4">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Loading your addresses…
                  </div>
                ) : (
                  <>
                    {/* ── Saved address chooser (up top) ─────────────── */}
                    {user && addresses.length > 0 && (
                      <div className={`grid sm:grid-cols-2 gap-3 ${selectedAddressId === "new" ? "mb-6" : ""}`}>
                        {addresses.map((addr) => (
                          <div
                            key={addr.id}
                            className={`relative p-4 rounded-xl border transition-all ${selectedAddressId === addr.id
                              ? "border-rose-petal bg-rose-petal/5 ring-1 ring-rose-petal/20"
                              : "border-border hover:border-rose-petal/30"
                              }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedAddressId(addr.id);
                                setFormData((prev) => ({
                                  ...prev,
                                  name: addr.full_name || prev.name,
                                  phone: addr.phone || prev.phone,
                                  email: addr.email || prev.email,
                                }));
                              }}
                              className="w-full text-left"
                            >
                              <div className="flex items-center gap-1.5 mb-1 pr-6">
                                <MapPin className="w-3.5 h-3.5 text-rose-petal shrink-0" />
                                <span className="text-sm font-medium text-charcoal">
                                  {addr.title}
                                </span>
                                {addr.is_default && (
                                  <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-rose-petal bg-rose-petal/10 rounded-full px-1.5 py-0.5">
                                    <Star className="w-2.5 h-2.5 fill-current" />
                                    Default
                                  </span>
                                )}
                              </div>
                              {addr.full_name && (
                                <p className="text-xs font-medium text-charcoal">{addr.full_name}</p>
                              )}
                              <p className="text-xs text-muted-foreground leading-relaxed">
                                {addr.address_line_1}, {addr.city}, {addr.state}
                              </p>
                              <p className="text-xs text-muted-foreground mt-0.5">{addr.phone}</p>
                            </button>
                            <button
                              type="button"
                              onClick={() => startEditAddress(addr)}
                              className="absolute top-3 right-3 text-muted-foreground hover:text-rose-petal transition-colors"
                              aria-label="Edit address"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                        {selectedAddressId === "new" && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingAddressId(null);
                              setAddressForm(emptyAddressForm);
                              setSelectedAddressId(addresses.find((a) => a.is_default)?.id ?? addresses[0]?.id ?? "new");
                            }}
                            className="p-4 rounded-xl border border-dashed border-border text-sm text-muted-foreground hover:border-rose-petal/30 hover:text-rose-petal transition-colors"
                          >
                            Cancel and use a saved address
                          </button>
                        )}
                      </div>
                    )}

                    {/* ── Contact fields + new/edit address form ──────── */}
                    {selectedAddressId === "new" && (
                      <>
                        {user && addresses.length > 0 && <Separator className="mb-6" />}
                        <div className="space-y-4">
                          {editingAddressId && (
                            <p className="text-xs font-medium text-rose-petal">Editing saved address</p>
                          )}

                          <div className="grid sm:grid-cols-2 gap-4">
                            <div>
                              <Label htmlFor="name">Full Name *</Label>
                              <Input
                                id="name"
                                name="name"
                                required
                                value={formData.name}
                                onChange={handleInputChange}
                                placeholder="Your full name"
                                className="mt-1.5 bg-white"
                              />
                            </div>
                            <div>
                              <Label htmlFor="phone">Phone Number *</Label>
                              <Input
                                id="phone"
                                name="phone"
                                type="tel"
                                required
                                value={formData.phone}
                                onChange={handleInputChange}
                                placeholder="03XX-XXXXXXX"
                                className="mt-1.5 bg-white"
                              />
                            </div>
                          </div>
                          <div>
                            <Label htmlFor="email">Email *</Label>
                            <Input
                              id="email"
                              name="email"
                              type="email"
                              required
                              value={formData.email}
                              onChange={handleInputChange}
                              placeholder="your@email.com"
                              className="mt-1.5 bg-white"
                            />
                          </div>

                          <div className="grid sm:grid-cols-2 gap-4">
                            <div>
                              <Label htmlFor="addr-title">Address Label</Label>
                              <Input
                                id="addr-title"
                                name="title"
                                value={addressForm.title}
                                onChange={handleAddressFormChange}
                                placeholder="Home, Office, etc."
                                className="mt-1.5 bg-white"
                              />
                            </div>
                            <div>
                              <Label htmlFor="addr-postal">Postal Code (optional)</Label>
                              <Input
                                id="addr-postal"
                                name="postal_code"
                                value={addressForm.postal_code}
                                onChange={handleAddressFormChange}
                                placeholder="54000"
                                className="mt-1.5 bg-white"
                              />
                            </div>
                          </div>
                          <div>
                            <Label htmlFor="address_line_1">Street Address *</Label>
                            <Textarea
                              id="address_line_1"
                              name="address_line_1"
                              required
                              value={addressForm.address_line_1}
                              onChange={handleAddressFormChange}
                              placeholder="House/Flat no., Street, Area"
                              className="mt-1.5 bg-white resize-none"
                              rows={2}
                            />
                          </div>
                          <div className="grid sm:grid-cols-2 gap-4">
                            <div>
                              <Label htmlFor="addr-city">City *</Label>
                              <SearchSelect
                                id="addr-city"
                                items={cities}
                                value={addressForm.city}
                                onChange={(v) =>
                                  setAddressForm((prev) => ({ ...prev, city: v }))
                                }
                                placeholder={
                                  citiesLoading
                                    ? "Loading delivery cities…"
                                    : "Select a city"
                                }
                                disabled={citiesLoading}
                                emptyText="No matching city"
                              />
                            </div>
                            <div>
                              <Label htmlFor="addr-state">Province *</Label>
                              <SearchSelect
                                id="addr-state"
                                items={PROVINCES}
                                value={addressForm.state}
                                onChange={(v) =>
                                  setAddressForm((prev) => ({ ...prev, state: v }))
                                }
                                placeholder="Select a province"
                              />
                            </div>
                          </div>

                          {user && (
                            <div className="space-y-2 pt-1">
                              {!editingAddressId && (
                                <label className="flex items-center gap-2 text-sm text-charcoal cursor-pointer">
                                  <Checkbox
                                    checked={saveAddress}
                                    onCheckedChange={(v) => setSaveAddress(v === true)}
                                  />
                                  Save this address for future orders
                                </label>
                              )}
                              {(editingAddressId || saveAddress) && (
                                <label className="flex items-center gap-2 text-sm text-charcoal cursor-pointer">
                                  <Checkbox
                                    checked={setAsDefault}
                                    onCheckedChange={(v) => setSetAsDefault(v === true)}
                                  />
                                  Set as default address
                                </label>
                              )}
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </>
                )}
              </div>

              {/* Order Notes */}
              <div className="bg-white rounded-2xl border border-border/50 p-6">
                <h2 className="font-heading text-lg font-bold text-charcoal mb-4">
                  Order Notes
                </h2>
                <Label htmlFor="notes">Special instructions (optional)</Label>
                <Textarea
                  id="notes"
                  name="notes"
                  value={formData.notes}
                  onChange={handleInputChange}
                  placeholder="Any special instructions for delivery..."
                  className="mt-1.5 bg-white resize-none"
                  rows={2}
                />
              </div>

              {/* Payment Method */}
              <div className="bg-white rounded-2xl border border-border/50 p-6">
                <h2 className="font-heading text-lg font-bold text-charcoal mb-4">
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
                        ? "border-rose-petal bg-rose-petal/5 ring-1 ring-rose-petal/20"
                        : "border-border hover:border-rose-petal/30"
                        }`}
                    >
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${paymentMethod === method.id
                          ? "bg-rose-petal/10"
                          : "bg-blush/50"
                          }`}
                      >
                        <method.icon
                          className={`w-5 h-5 ${paymentMethod === method.id
                            ? "text-rose-petal"
                            : "text-muted-foreground"
                            }`}
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-medium text-charcoal">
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
              <div className="sticky top-36 bg-white rounded-2xl border border-border/50 p-6">
                <h2 className="font-heading text-lg font-bold text-charcoal mb-4 flex items-center justify-between">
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
                <div className="space-y-3 max-h-60 overflow-y-auto mb-4">
                  {items.map((item) => (
                    <div
                      key={item.cartItemId}
                      className="flex items-center gap-3"
                    >
                      <Checkbox
                        checked={selectedItemIds.has(item.cartItemId)}
                        onCheckedChange={() => toggleItemSelected(item.cartItemId)}
                        aria-label={`Include ${item.product.name} in this order`}
                        className="shrink-0"
                      />
                      <div className="relative w-12 h-12 rounded-lg overflow-hidden bg-linear-to-br from-blush to-champagne shrink-0">
                        <ProductImage
                          src={item.product.images[0]}
                          alt={item.product.name}
                          fill
                          className={`object-cover ${selectedItemIds.has(item.cartItemId) ? "" : "opacity-40"}`}
                          sizes="48px"
                        />
                      </div>
                      <div className={`flex-1 min-w-0 ${selectedItemIds.has(item.cartItemId) ? "" : "opacity-40"}`}>
                        <p className="text-sm text-charcoal truncate">
                          {item.product.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Qty: {item.quantity}
                        </p>
                      </div>
                      <span className={`text-sm font-medium shrink-0 whitespace-nowrap ${selectedItemIds.has(item.cartItemId) ? "" : "opacity-40"}`}>
                        {formatPrice(item.product.price * item.quantity)}
                      </span>
                    </div>
                  ))}
                </div>

                {selectedItems.length === 0 && (
                  <p className="text-xs text-destructive mb-4 -mt-2">
                    Select at least one item to place this order.
                  </p>
                )}

                <Separator className="my-4" />

                {/* Coupon Code Section */}
                <div className="mb-4 space-y-2">
                  <label className="text-xs font-semibold text-charcoal flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-rose-petal" /> Coupon Code
                  </label>

                  {appliedCoupon?.valid ? (
                    <div className="flex items-center justify-between p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <div>
                          <span className="font-mono font-bold text-emerald-800 uppercase">{appliedCoupon.code}</span>
                          <span className="text-emerald-700 ml-1.5 font-medium">
                            (-{formatPrice(discountAmount)})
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
                        className="h-9 text-xs uppercase font-mono bg-white disabled:opacity-50"
                      />
                      <button
                        type="button"
                        onClick={() => handleApplyCoupon()}
                        disabled={isValidatingCoupon || !couponInput.trim() || subtotal <= 0}
                        className="px-3.5 py-1.5 text-xs font-medium bg-rose-petal text-white hover:bg-velvet rounded-lg disabled:opacity-50 transition-colors shrink-0 flex items-center gap-1"
                      >
                        {isValidatingCoupon ? <Loader2 className="w-3 h-3 animate-spin" /> : "Apply"}
                      </button>
                    </div>
                  )}

                  {!appliedCoupon && !isCharm15Exhausted && (
                    <div className="pt-1">
<button
                        type="button"
                        onClick={() => {
                          if (isAnonymous) {
                            router.push(`/register?redirect=${encodeURIComponent("/checkout")}`);
                            return;
                          }
                          setCouponInput("CHARM15");
                          handleCollectAndApply("CHARM15");
                        }}
                        disabled={subtotal <= 0}
                        className="inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1 rounded-full bg-rose-petal/10 hover:bg-rose-petal/15 text-rose-petal text-xs font-medium transition-colors border border-rose-petal/20 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <span className="text-[10px] font-semibold text-rose-petal/80">
                          {isAnonymous ? "Sign up to get" : hasCollectedCharm15 ? "Apply" : "Collect & Apply"}
                        </span>
                        <span className="font-mono font-bold uppercase tracking-wider">CHARM15</span>
                        <span className="text-[10px] font-semibold text-rose-petal/80">for 15% OFF?</span>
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
                    <div className="flex justify-between text-emerald-600 font-medium">
                      <span className="inline-flex items-center gap-1">
                        <Percent className="w-3.5 h-3.5" /> Discount ({appliedCoupon?.code})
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
                        <span className="text-green-600 font-semibold">Free</span>
                      ) : (
                        formatPrice(shippingBreakdown.total)
                      )}
                    </span>
                  </div>
                  <Separator />
                  <div className="flex justify-between text-base font-bold pt-1">
                    <span>Total</span>
                    <span className="text-rose-petal">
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
                    className="text-rose-petal hover:underline"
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
