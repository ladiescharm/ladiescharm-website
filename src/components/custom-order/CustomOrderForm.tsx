"use client";

import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createClient } from "@/utils/supabase/client";
import { submitCustomOrderInquiry } from "@/app/actions/custom-orders";
import {
  ContactShippingDetails,
  type ContactShippingRef,
} from "@/components/checkout/ContactShippingDetails";
import { toast } from "sonner";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { Sparkles, MessageCircle, LogIn, MapPin, CheckCircle2, ArrowRight } from "lucide-react";

/**
 * Custom order form (page at /custom-order). Describes the bespoke item and
 * sends the details + shipping info to the store over WhatsApp.
 */
export function CustomOrderForm() {
  const pathname = usePathname();
  const [user, setUser] = useState<User | null>(null);
  const [fetched, setFetched] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [productDetails, setProductDetails] = useState("");
  // Customer already described the piece over WhatsApp — skip the box and
  // tell the store so in the message.
  const [detailsOnWhatsApp, setDetailsOnWhatsApp] = useState(false);

  const contactShippingRef = useRef<ContactShippingRef>(null);

  const supabase = createClient();

  // Until the auth check resolves, show a spinner rather than flashing the
  // sign-in prompt at a signed-in user.
  const loadingUser = !fetched;

  useEffect(() => {
    let cancelled = false;
    supabase.auth.getUser().then(({ data }) => {
      // Guest carts ride an anonymous Supabase session — that is NOT a real
      // login, so strip it here or the form would claim "Logged In".
      if (cancelled) return;
      setUser(data.user?.is_anonymous ? null : data.user);
      setFetched(true);
    });
    return () => {
      cancelled = true;
    };
  }, [supabase]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!productDetails.trim() && !detailsOnWhatsApp) {
      toast.error("Please enter details of your custom order product.");
      return;
    }

    setIsSubmitting(true);
    try {
      const resolved = await contactShippingRef.current!.persistAndResolve();
      const result = await submitCustomOrderInquiry({
        itemTitle: "Custom Item",
        customText: productDetails.trim(),
        detailsOnWhatsApp,
        name: resolved.name,
        email: resolved.email,
        phone: resolved.phone,
        address: resolved.address_line_1,
        city: resolved.city,
        state: resolved.state,
      });

      if (result.error) {
        toast.error(result.error);
      } else if (result.whatsappUrl) {
        toast.success("Opening WhatsApp with your details...");
        window.open(result.whatsappUrl, "_blank", "noopener");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to process custom order. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loadingUser) {
    return (
      <div className="py-12 text-center text-muted-foreground animate-pulse text-sm">
        Checking account authentication status...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="space-y-6">
        <div className="py-8 text-center space-y-4">
          <div className="w-14 h-14 bg-primary/10 text-primary rounded-full flex items-center justify-center mx-auto">
            <LogIn className="w-7 h-7" />
          </div>
          <div>
            <h2 className="font-semibold text-lg text-foreground">Sign In Required</h2>
            <p className="text-sm text-muted-foreground max-w-md mx-auto mt-1">
              Please log in to your account before placing a custom order so we can attach your contact info and order history.
            </p>
          </div>
        </div>
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
          <Button asChild>
            <Link href={`/login?redirect=${encodeURIComponent(pathname)}`}>
              Sign In to Continue <ArrowRight className="w-4 h-4" />
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Custom Item Details */}
      <div className="space-y-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground/80 flex items-center gap-2">
          <Sparkles className="w-3.5 h-3.5 text-primary" />
          1. Custom Item Specifications
        </h3>

        <div className="space-y-1.5">
          <Label htmlFor="productDetails" className="text-xs font-medium text-foreground">
            Product Details & Specifications {!detailsOnWhatsApp && <span className="text-primary">*</span>}
          </Label>
          <Textarea
            id="productDetails"
            value={productDetails}
            onChange={(e) => setProductDetails(e.target.value)}
            placeholder="e.g. Custom Name Bracelet — name 'Ayesha', 18–20cm, gold finish"
            className="min-h-25 text-sm disabled:opacity-60"
            required={!detailsOnWhatsApp}
            disabled={detailsOnWhatsApp}
          />
        </div>

        <label className="flex items-start gap-2 text-sm text-foreground cursor-pointer">
          <Checkbox
            checked={detailsOnWhatsApp}
            onCheckedChange={(v) => setDetailsOnWhatsApp(v === true)}
            className="mt-0.5"
          />
          <span>
            I already provided these details on WhatsApp
            <span className="block text-xs text-muted-foreground">
              We&apos;ll note it in the message and skip the box above.
            </span>
          </span>
        </label>
      </div>

      <hr className="border-border/60" />

      {/* Contact & Shipping Details */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground/80 flex items-center gap-2">
            <MapPin className="w-3.5 h-3.5 text-primary" />
            2. Contact & Shipping Details
          </h3>
          <span className="text-[11px] text-success bg-success-soft px-2 py-0.5 rounded-full font-medium flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" /> Logged In
          </span>
        </div>

        <ContactShippingDetails user={user} ref={contactShippingRef} />
      </div>

      {/* Action Buttons */}
      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
        <Button
          type="submit"
          disabled={isSubmitting}
          className="bg-primary hover:bg-primary-strong text-primary-foreground rounded-xl gap-2.5 font-medium"
        >
          <MessageCircle className="w-4 h-4" />
          {isSubmitting ? "Processing..." : "Proceed to WhatsApp "}
          {!isSubmitting && <ArrowRight className="w-4 h-4" />}
        </Button>
      </div>
    </form>
  );
}
