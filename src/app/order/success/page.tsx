"use client";

import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  CheckCircle2,
  ShoppingBag,
  ArrowRight,
  Home,
  Package,
  Truck,
  MapPin,
  Clock,
  Shield,
} from "lucide-react";
import { ShimmerButton } from "@/components/ui/ShimmerButton";
import { useCart } from "@/components/cart/CartProvider";
import { useEffect, useState, Suspense } from "react";
import { Separator } from "@/components/ui/separator";
import { markPaymentSuccess } from "./actions";
import { getPostExTrackingUrl } from "@/lib/postex";

function SuccessContent() {
  const params = useSearchParams();
  const { clearCart, removeItems } = useCart();
  const orderId = params.get("order_id") ?? "-";
  // Read straight from the URL (set by checkout for COD, and by the
  // SUCCESS_URL we build server-side for rapidpay) so the correct payment
  // method shows immediately on first paint, instead of defaulting to
  // "Online Payment" and only correcting itself once markPaymentSuccess()
  // resolves a moment later.
  const initialPaymentMethod = params.get("payment_method") === "cod" ? "Cash on Delivery" : "Online Payment";
  const [paymentMethod, setPaymentMethod] = useState<string>(initialPaymentMethod);
  const [orderStatus, setOrderStatus] = useState<string>("Confirmed");
  const [trackingNumber, setTrackingNumber] = useState<string | null>(null);
  const [postexStatus, setPostexStatus] = useState<string | null>(null);

  // Clear the cart on successful payment and update payment status
  useEffect(() => {
    // Checkout now lets shoppers order a subset of their cart, so blanket
    // clearCart() here would wipe out items they deliberately left behind.
    // Checkout stashes which cart items were actually ordered right before
    // navigating here (see checkout/page.tsx) — only remove those.
    try {
      const raw = sessionStorage.getItem("lc_ordered_cart_item_ids");
      sessionStorage.removeItem("lc_ordered_cart_item_ids");
      const orderedIds = raw ? JSON.parse(raw) : null;
      if (Array.isArray(orderedIds) && orderedIds.length > 0) {
        removeItems(orderedIds);
      } else {
        clearCart();
      }
    } catch {
      clearCart();
    }

    if (orderId && orderId !== "") {
      const searchObj: Record<string, string> = {};
      params.forEach((v, k) => { searchObj[k] = v; });

      markPaymentSuccess({ orderNumber: orderId, gatewayParams: searchObj }).then((res) => {
        if (res.paymentMethod === "cod") {
          setPaymentMethod("Cash on Delivery");
        } else if (res.paymentMethod) {
          setPaymentMethod("Online Payment");
        }
        
        if (res.orderStatus) {
          // Capitalize first letter
          const formattedStatus = res.orderStatus.charAt(0).toUpperCase() + res.orderStatus.slice(1);
          setOrderStatus(formattedStatus);
        }

        if (res.trackingNumber) {
          setTrackingNumber(res.trackingNumber);
        }
        if (res.postexStatus) {
          setPostexStatus(res.postexStatus);
        }
      }).catch(console.error);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="min-h-screen bg-background">
      {/* Decorative top gradient bar */}
      <div className="h-1.5 bg-linear-to-r from-green-400 via-emerald-500 to-green-400" />

      <div className="flex items-center justify-center px-4 py-12 lg:py-20">
        <div className="max-w-lg w-full space-y-8">
          {/* Hero section */}
          <div className="text-center space-y-5">
            {/* Animated success icon */}
            <div className="relative mx-auto w-28 h-28">
              <div className="absolute inset-0 rounded-full bg-green-200/50 animate-ping opacity-20" />
              <div className="absolute -inset-3 rounded-full bg-linear-to-br from-green-100/60 to-emerald-50/40 blur-md" />
              <div className="relative w-28 h-28 rounded-full bg-linear-to-br from-green-50 to-emerald-50 border-2 border-green-200/80 flex items-center justify-center shadow-lg shadow-green-100/50">
                <CheckCircle2
                  className="w-14 h-14 text-green-500"
                  strokeWidth={1.5}
                />
              </div>
            </div>

            <div className="space-y-2">
              <h1 className="font-heading text-3xl lg:text-4xl font-bold text-foreground">
                Order Placed Successfully!
              </h1>
              <p className="text-muted-foreground text-sm leading-relaxed max-w-sm mx-auto">
                Thank you for shopping with{" "}
                <span className="font-semibold text-primary">
                  Ladies Charm
                </span>
                . Your order is confirmed and being prepared.
              </p>
            </div>
          </div>

          {/* Order details card */}
          <div className="bg-card rounded-2xl border border-border/50 shadow-sm overflow-hidden">
            {/* Card header */}
            <div className="bg-linear-to-r from-green-50 to-emerald-50/50 px-6 py-4 border-b border-green-100/50">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-card border border-green-200/50 flex items-center justify-center shadow-sm">
                    <ShoppingBag className="w-5 h-5 text-green-600" />
                  </div>
                  <div>
                    <p className="text-[11px] text-muted-foreground uppercase tracking-wider font-medium">
                      Order Reference
                    </p>
                    <p className="text-sm font-bold text-foreground font-mono tracking-wide">
                      {orderId}
                    </p>
                  </div>
                </div>
                {trackingNumber && (
                  <div className="text-right">
                    <p className="text-[11px] text-muted-foreground uppercase tracking-wider font-medium">
                      PostEx Tracking
                    </p>
                    <a
                      href={getPostExTrackingUrl(trackingNumber)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-bold text-primary hover:underline font-mono"
                    >
                      {trackingNumber}
                    </a>
                  </div>
                )}
              </div>
            </div>

            {/* Card body */}
            <div className="px-6 py-5 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <p className="text-[11px] text-muted-foreground uppercase tracking-wider">
                    Status
                  </p>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-green-50 text-green-700 border border-green-200 dark:bg-green-500/15 dark:text-green-300 dark:border-green-500/30">
                    <span className="w-1.5 h-1.5 rounded-full bg-green-500 inline-block animate-pulse" />
                    {orderStatus}
                  </span>
                </div>
                <div className="space-y-1">
                  <p className="text-[11px] text-muted-foreground uppercase tracking-wider">
                    Payment Method
                  </p>
                  <p className="text-sm font-medium text-foreground flex items-center gap-1.5">
                    <span>{paymentMethod}</span>
                  </p>
                </div>
              </div>

              {trackingNumber && (
                <div className="p-3 bg-rose-500/50 rounded-xl border border-rose-100 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Truck className="w-4 h-4 text-primary" />
                    <span className="text-xs font-medium text-foreground">
                      Courier: <strong className="font-semibold">PostEx</strong>
                      {postexStatus && <span className="ml-1.5 text-[11px] font-normal text-muted-foreground">({postexStatus})</span>}
                    </span>
                  </div>
                  <a
                    href={getPostExTrackingUrl(trackingNumber)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-mono font-semibold text-rose-700 dark:text-rose-300 bg-card px-2 py-0.5 rounded border border-rose-200 hover:underline"
                  >
                    {trackingNumber}
                  </a>
                </div>
              )}

              <Separator />

              {/* Order timeline */}
              <div className="space-y-0">
                <p className="text-xs font-semibold text-foreground uppercase tracking-wider mb-3">
                  What happens next
                </p>
                <div className="space-y-3">
                  {[
                    {
                      icon: Clock,
                      title: "Order Processing",
                      desc: "We're reviewing your order",
                      active: true,
                    },
                    {
                      icon: Package,
                      title: "Packing",
                      desc: "Your items will be carefully packed",
                      active: false,
                    },
                    {
                      icon: Truck,
                      title: "Shipping",
                      desc: "On its way to your doorstep",
                      active: false,
                    },
                    {
                      icon: MapPin,
                      title: "Delivered",
                      desc: "Enjoy your new items!",
                      active: false,
                    },
                  ].map((step, i) => (
                    <div key={i} className="flex items-start gap-3">
                      <div
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                          step.active
                            ? "bg-green-100 border border-green-200"
                            : "bg-muted border border-border/50"
                        }`}
                      >
                        <step.icon
                          className={`w-4 h-4 ${
                            step.active
                              ? "text-green-600"
                              : "text-muted-foreground/50"
                          }`}
                        />
                      </div>
                      <div className="pt-0.5">
                        <p
                          className={`text-sm font-medium ${
                            step.active
                              ? "text-foreground"
                              : "text-muted-foreground/70"
                          }`}
                        >
                          {step.title}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {step.desc}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Card footer */}
            <div className="bg-muted/20 border-t border-border/30 px-6 py-4">
              <div className="flex items-start gap-2.5">
                <Shield className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <p className="text-xs text-muted-foreground leading-relaxed">
                  You&apos;ll receive order updates via your provided contact
                  details. For any queries, reach out to our support team.
                </p>
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-col sm:flex-row gap-3">
            <Link href="/shop" className="flex-1">
              <ShimmerButton className="w-full gap-2">
                Continue Shopping
                <ArrowRight className="w-4 h-4" />
              </ShimmerButton>
            </Link>
            <Link href="/profile/orders" className="flex-1">
              <button className="w-full h-11 flex items-center justify-center gap-2 rounded-xl border border-border bg-card text-sm font-medium text-foreground hover:border-primary hover:text-primary transition-all hover:shadow-sm">
                <Package className="w-4 h-4" />
                Track Order
              </button>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function PaymentSuccessPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <SuccessContent />
    </Suspense>
  );
}
