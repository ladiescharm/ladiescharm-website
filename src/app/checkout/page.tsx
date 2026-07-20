"use client";
import { formatPrice } from "@/lib/utils";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useCart } from "@/components/cart/CartProvider";
import { createClient } from "@/utils/supabase/client";
import { User } from "@supabase/supabase-js";
import { toast } from "sonner";
import { ShimmerButton } from "@/components/ui/ShimmerButton";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import {
  ArrowLeft,
  Banknote,
  ShoppingBag,
  Loader2,
  CreditCard
} from "lucide-react";

const paymentMethods = [
  {
    id: "rapidpay",
    label: "Pay Online",
    desc: "Pay online with Card, JazzCash, Easypaisa, Bank & Raast",
    icon: CreditCard,
  },
  {
    id: "cod",
    label: "Cash on Delivery",
    desc: "Pay when your order arrives",
    icon: Banknote,
  }
] as const;

const cities = [
  "Karachi",
  "Lahore",
  "Islamabad",
  "Rawalpindi",
  "Faisalabad",
  "Multan",
  "Peshawar",
  "Quetta",
  "Sialkot",
  "Gujranwala",
  "Hyderabad",
  "Bahawalpur",
  "Sargodha",
  "Abbottabad",
  "Other",
];

export default function CheckoutPage() {
  const { items, subtotal, clearCart } = useCart();
  const [paymentMethod, setPaymentMethod] = useState<string>("rapidpay");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    phone: "",
    address: "",
    city: "",
    notes: "",
  });

  const [user, setUser] = useState<User | null>(null);
  const supabase = createClient();

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) {
        setUser(data.user);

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
      }
    });
  }, [supabase]);

  const shippingCost = subtotal >= 3000 ? 0 : 200;
  const total = subtotal + shippingCost;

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

    setIsSubmitting(true);
    try {
      const orderId = `LC-${Date.now()}`;
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: total,
          phone: formData.phone,
          email: formData.email || "noemail@example.com",
          orderId,
          formData,
          items,
          subtotal,
          shippingCost,
          paymentMethod,
        }),
      });
      const data = await res.json();
      
      if (!res.ok) {
        throw new Error(data.error ?? "Could not process order.");
      }
      
      if (paymentMethod === "rapidpay" && data.redirectUrl) {
        // Redirect browser to RapidGateway hosted checkout
        window.location.href = data.redirectUrl;
      } else if (paymentMethod === "cod") {
        window.location.href = `/order/success?order_id=${orderId}`;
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
        <Link href="/">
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
              {/* Contact Information */}
              <div className="bg-white rounded-2xl border border-border/50 p-6">
                <h2 className="font-heading text-lg font-bold text-charcoal mb-4">
                  Contact Information
                </h2>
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
                  <div className="sm:col-span-2">
                    <Label htmlFor="email">Email (optional)</Label>
                    <Input
                      id="email"
                      name="email"
                      type="email"
                      value={formData.email}
                      onChange={handleInputChange}
                      placeholder="your@email.com"
                      className="mt-1.5 bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* Shipping Address */}
              <div className="bg-white rounded-2xl border border-border/50 p-6">
                <h2 className="font-heading text-lg font-bold text-charcoal mb-4">
                  Shipping Address
                </h2>
                <div className="space-y-4">
                  <div>
                    <Label htmlFor="address">Street Address *</Label>
                    <Textarea
                      id="address"
                      name="address"
                      required
                      value={formData.address}
                      onChange={handleInputChange}
                      placeholder="House/Flat no., Street, Area"
                      className="mt-1.5 bg-white resize-none"
                      rows={2}
                    />
                  </div>
                  <div>
                    <Label htmlFor="city">City *</Label>
                    <select
                      id="city"
                      name="city"
                      required
                      value={formData.city}
                      onChange={handleInputChange}
                      className="mt-1.5 w-full px-3 py-2 rounded-lg border border-border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-rose-petal/30 focus:border-rose-petal"
                    >
                      <option value="">Select a city</option>
                      {cities.map((city) => (
                        <option key={city} value={city}>
                          {city}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <Label htmlFor="notes">Order Notes (optional)</Label>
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
                </div>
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
                      className={`flex items-center gap-3 p-4 rounded-xl border text-left transition-all ${
                        paymentMethod === method.id
                          ? "border-rose-petal bg-rose-petal/5 ring-1 ring-rose-petal/20"
                          : "border-border hover:border-rose-petal/30"
                      }`}
                    >
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                          paymentMethod === method.id
                            ? "bg-rose-petal/10"
                            : "bg-blush/50"
                        }`}
                      >
                        <method.icon
                          className={`w-5 h-5 ${
                            paymentMethod === method.id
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
              <div className="sticky top-24 bg-white rounded-2xl border border-border/50 p-6">
                <h2 className="font-heading text-lg font-bold text-charcoal mb-4">
                  Order Summary
                </h2>

                {/* Items */}
                <div className="space-y-3 max-h-60 overflow-y-auto mb-4">
                  {items.map((item) => (
                    <div
                      key={item.cartItemId}
                      className="flex items-center gap-3"
                    >
                      <div className="w-12 h-12 rounded-lg bg-linear-to-br from-blush to-champagne flex items-center justify-center shrink-0">
                        <span className="font-heading text-lg text-rose-petal/30">
                          {item.product.name.charAt(0)}
                        </span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-charcoal truncate">
                          {item.product.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Qty: {item.quantity}
                        </p>
                      </div>
                      <span className="text-sm font-medium shrink-0 whitespace-nowrap">
                        {formatPrice(item.product.price * item.quantity)}
                      </span>
                    </div>
                  ))}
                </div>

                <Separator className="my-4" />

                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Subtotal</span>
                    <span>{formatPrice(subtotal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Shipping</span>
                    <span>
                      {shippingCost === 0 ? (
                        <span className="text-green-600">Free</span>
                      ) : (
                        formatPrice(shippingCost)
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
                  disabled={isSubmitting}
                >
                  {isSubmitting ? (
                    <span className="flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      {paymentMethod === "rapidpay"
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
