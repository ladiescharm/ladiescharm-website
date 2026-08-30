"use client";

import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createClient } from "@/utils/supabase/client";
import { submitCustomOrderInquiry } from "@/app/actions/custom-orders";
import { toast } from "sonner";
import Link from "next/link";
import { Sparkles, MessageCircle, LogIn, MapPin, CheckCircle2 } from "lucide-react";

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
  const [loadingUser, setLoadingUser] = useState(true);
  const [user, setUser] = useState<any | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form state (single text for product details)
  const [productDetails, setProductDetails] = useState("");

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");

  const supabase = createClient();

  useEffect(() => {
    if (!isOpen) return;

    setLoadingUser(true);
    supabase.auth.getUser().then(async ({ data }) => {
      // Guest carts ride an anonymous Supabase session — that is NOT a real
      // login, so strip it here or the form would claim "Logged In".
      const u = data.user?.is_anonymous ? null : data.user;
      setUser(u);

      if (u) {
        setName(u.user_metadata?.full_name || "");
        setEmail(u.email || "");

        // Fetch phone and profile details
        try {
          const { data: profile } = await supabase
            .from("profiles")
            .select("phone_number")
            .eq("id", u.id)
            .maybeSingle();

          if (profile?.phone_number) {
            setPhone(profile.phone_number);
          }
        } catch (err) {
          console.error("Profile fetch error:", err);
        }

        // Fetch default saved address if available
        try {
          const { data: addresses } = await supabase
            .from("user_addresses")
            .select("*")
            .eq("user_id", u.id)
            .order("is_default", { ascending: false })
            .limit(1);

          if (addresses && addresses.length > 0) {
            const addr = addresses[0];
            setAddress(addr.address_line1 || addr.address || "");
            setCity(addr.city || "");
            setState(addr.state || "");
            if (addr.phone && !phone) setPhone(addr.phone);
            if (addr.full_name && !name) setName(addr.full_name);
          }
        } catch (err) {
          // ignore if table not present
        }
      }
      setLoadingUser(false);
    });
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

    if (!name.trim() || !phone.trim() || !address.trim() || !city.trim()) {
      toast.error("Please fill in all contact details and shipping address.");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await submitCustomOrderInquiry({
        itemTitle: "Custom Item",
        customText: productDetails.trim(),
        name,
        email,
        phone,
        address,
        city,
        state,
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
      toast.error("Failed to process custom order. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto p-0 gap-0 rounded-2xl bg-white border border-border">
        {/* Header styling */}
        <div className="relative overflow-hidden bg-linear-to-r from-blush via-champagne to-blush p-6 border-b border-rose-petal/20">
          <div className="absolute -top-10 -right-10 w-40 h-40 bg-rose-petal/15 rounded-full blur-2xl pointer-events-none" />
          <div className="relative z-10">
            <div className="flex items-center gap-2 text-rose-petal text-xs font-semibold uppercase tracking-wider mb-1">
              <Sparkles className="w-4 h-4 text-rose-petal animate-pulse" />
              Handmade & Custom Collection
            </div>
            <DialogTitle className="text-xl sm:text-2xl font-heading font-bold text-charcoal">
              Place a Custom Order
            </DialogTitle>
            <DialogDescription className="text-sm text-charcoal/75 mt-1">
              Describe your custom item details. Your specifications and contact info will be formatted and sent via WhatsApp!
            </DialogDescription>
          </div>
        </div>

        <div className="p-6">
          {loadingUser ? (
            <div className="py-12 text-center text-muted-foreground animate-pulse text-sm">
              Checking account authentication status...
            </div>
          ) : !user ? (
            /* Unauthenticated state prompt */
            <div className="py-8 text-center space-y-4">
              <div className="w-14 h-14 bg-rose-50 text-rose-500 rounded-full flex items-center justify-center mx-auto">
                <LogIn className="w-7 h-7" />
              </div>
              <div>
                <h3 className="font-semibold text-lg text-charcoal">Sign In Required</h3>
                <p className="text-sm text-muted-foreground max-w-md mx-auto mt-1">
                  Please log in to your account before placing a custom order so we can attach your contact info and order history.
                </p>
              </div>
              <div className="pt-2 flex justify-center gap-3">
                <Button variant="outline" onClick={onClose} size="sm">
                  Cancel
                </Button>

                <Button asChild size="sm" className="bg-rose-petal hover:bg-velvet text-white">
                  <Link href={`/login?returnUrl=${encodeURIComponent(typeof window !== "undefined" ? window.location.href : "/")}`}>
                    Sign In to Continue →
                  </Link>
                </Button>
              </div>
            </div>
          ) : (
            /* Authenticated Form */
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Custom Item Details */}
              <div className="space-y-4">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-charcoal/80 flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-rose-petal" />
                  1. Custom Item Specifications
                </h4>

                <div className="space-y-1.5">
                  <Label htmlFor="productDetails" className="text-xs font-medium text-charcoal">
                    Product Details & Specifications <span className="text-rose-500">*</span>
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
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-charcoal/80 flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5 text-rose-petal" />
                    2. Contact & Shipping Details
                  </h4>
                  <span className="text-[11px] text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full font-medium flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" /> Logged In
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="name" className="text-xs font-medium text-charcoal">
                      Full Name <span className="text-rose-500">*</span>
                    </Label>
                    <Input
                      id="name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Jane Doe"
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="phone" className="text-xs font-medium text-charcoal">
                      Phone / WhatsApp Number <span className="text-rose-500">*</span>
                    </Label>
                    <Input
                      id="phone"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="03XX-XXXXXXX"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="email" className="text-xs font-medium text-charcoal">
                    Email Address
                  </Label>
                  <Input id="email" value={email} disabled className="bg-muted/40 text-muted-foreground text-sm" />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2 space-y-1.5">
                    <Label htmlFor="address" className="text-xs font-medium text-charcoal">
                      Shipping Address <span className="text-rose-500">*</span>
                    </Label>
                    <Input
                      id="address"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Street address, house number, area"
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="city" className="text-xs font-medium text-charcoal">
                      City <span className="text-rose-500">*</span>
                    </Label>
                    <Input
                      id="city"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Lahore, Karachi..."
                      required
                    />
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-4 border-t border-border flex items-center justify-end gap-3">
                <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting} size="sm">
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSubmitting}
                  size="sm"
                  className="bg-emerald-600 hover:bg-emerald-700 text-white gap-2 font-medium px-5"
                >
                  <MessageCircle className="w-4 h-4 fill-white/20" />
                  {isSubmitting ? "Processing..." : "Proceed to WhatsApp →"}
                </Button>
              </div>
            </form>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
