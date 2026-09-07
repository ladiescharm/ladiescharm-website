"use client";

import { useState, useEffect, useRef } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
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
import type { User } from "@supabase/supabase-js";
import { Sparkles, MessageCircle, LogIn, MapPin, CheckCircle2, ArrowRight } from "lucide-react";

interface CustomOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultCategory?: string;
  defaultItemTitle?: string;
}

export function CustomOrderModal({
  isOpen,
  onClose,
}: CustomOrderModalProps) {
  const [user, setUser] = useState<User | null>(null);
  const [fetched, setFetched] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Form state (single text for product details)
  const [productDetails, setProductDetails] = useState("");

  const contactShippingRef = useRef<ContactShippingRef>(null);

  const supabase = createClient();

  // Derived from isOpen so there's no synchronous setState in the effect —
  // while the modal is open and the user hasn't been loaded yet, show the
  // auth-check spinner.
  const loadingUser = isOpen && !fetched;

  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    supabase.auth.getUser().then(({ data }) => {
      // Guest carts ride an anonymous Supabase session — that is NOT a real
      // login, so strip it here or the form would claim "Logged In".
      const u = data.user?.is_anonymous ? null : data.user;
      if (cancelled) return;
      setUser(u);
      if (!cancelled) setFetched(true);
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, supabase]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!user) {
      toast.error("Please sign in to place a custom order.");
      return;
    }

    if (!productDetails.trim()) {
      toast.error("Please enter details of your custom order product.");
      return;
    }

    setIsSubmitting(true);
    try {
      const resolved = await contactShippingRef.current!.persistAndResolve();
      const result = await submitCustomOrderInquiry({
        itemTitle: "Custom Item",
        customText: productDetails.trim(),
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
        toast.success("Redirecting to WhatsApp with your details...");
        onClose();
        // Open WhatsApp in new tab
        window.open(result.whatsappUrl, "_blank");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to process custom order. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            Place a Custom Order
          </DialogTitle>
          <DialogDescription>
            Describe your custom item details. Your specifications and contact info will be formatted and sent via WhatsApp!
          </DialogDescription>
        </DialogHeader>

        <div>
          {loadingUser ? (
            <div className="py-12 text-center text-muted-foreground animate-pulse text-sm">
              Checking account authentication status...
            </div>
          ) : !user ? (
            /* Unauthenticated state prompt */
            <>
              <div className="py-8 text-center space-y-4">
                <div className="w-14 h-14 bg-primary/10 text-primary rounded-full flex items-center justify-center mx-auto">
                  <LogIn className="w-7 h-7" />
                </div>
                <div>
                  <h3 className="font-semibold text-lg text-foreground">Sign In Required</h3>
                  <p className="text-sm text-muted-foreground max-w-md mx-auto mt-1">
                    Please log in to your account before placing a custom order so we can attach your contact info and order history.
                  </p>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={onClose}>
                  Cancel
                </Button>
                <Button asChild>
                  <Link href={`/login?returnUrl=${encodeURIComponent(typeof window !== "undefined" ? window.location.href : "/")}`}>
                    Sign In to Continue <ArrowRight className="w-4 h-4" />
                  </Link>
                </Button>
              </DialogFooter>
            </>
          ) : (
            /* Authenticated Form */
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Custom Item Details */}
              <div className="space-y-4">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-foreground/80 flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-primary" />
                  1. Custom Item Specifications
                </h4>

                <div className="space-y-1.5">
                  <Label htmlFor="productDetails" className="text-xs font-medium text-foreground">
                    Product Details & Specifications <span className="text-primary">*</span>
                  </Label>
                  <Textarea
                    id="productDetails"
                    value={productDetails}
                    onChange={(e) => setProductDetails(e.target.value)}
                    placeholder="Enter full details of your custom product (e.g. Custom Name Bracelet with name 'Ayesha', size preference, color/finish)..."
                    className="min-h-[100px] text-sm"
                    required
                  />
                  <p className="text-[11px] text-muted-foreground">
                    Provide the item name, custom text/engraving, and any design preferences.
                  </p>
                </div>
              </div>

              <hr className="border-border/60" />

              {/* Contact & Shipping Details */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-foreground/80 flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5 text-primary" />
                    2. Contact & Shipping Details
                  </h4>
                  <span className="text-[11px] text-success bg-success-soft px-2 py-0.5 rounded-full font-medium flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" /> Logged In
                  </span>
                </div>

                <ContactShippingDetails user={user} ref={contactShippingRef} />
              </div>

              {/* Action Buttons */}
              <DialogFooter>
                <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSubmitting}
                >
                  <MessageCircle className="w-4 h-4" />
                  {isSubmitting ? "Processing..." : "Proceed to WhatsApp "}
                  {!isSubmitting && <ArrowRight className="w-4 h-4" />}
                </Button>
              </DialogFooter>
            </form>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
