import Link from "next/link";
import { Separator } from "@/components/ui/separator";
import {
  Truck,
  Shield,
  CreditCard,
  Headphones,
  BadgeCheck,
  Banknote,
  Package,
  Star,
} from "lucide-react";

const trustBadges = [
  {
    icon: Truck,
    title: "Nationwide Delivery",
    desc: "Fast delivery across all major cities",
  },
  {
    icon: BadgeCheck,
    title: "Premium Quality",
    desc: "Carefully selected products you can trust",
  },
  {
    icon: Package,
    title: "Delivery Charges",
    desc: "Affordable shipping with clear pricing",
  },
  {
    icon: Shield,
    title: "100% Authentic",
    desc: "Guaranteed original and genuine products",
  },
  {
    icon: Banknote,
    title: "Cash On Delivery",
    desc: "Pay conveniently when your order arrives",
  },
  {
    icon: Headphones,
    title: "Here to Help",
    desc: "Dedicated support whenever you need it",
  },
  {
    icon: CreditCard,
    title: "Secure Payments",
    desc: "Your payments are protected and encrypted",
  },
  {
    icon: Star,
    title: "Best Prices",
    desc: "Great value with competitive market prices",
  },
];

const usefulLinks = [
  { label: "About Us", href: "/about" },
  { label: "Contact Us", href: "/contact" },
  { label: "Privacy Policy", href: "/policies/privacy" },
  { label: "Terms & Conditions", href: "/policies/terms" },
  { label: "Shipping Policy", href: "/policies/shipping" },
  { label: "Return & Exchange Policy", href: "/policies/returns" },
];

const paymentMethods = [
  "Cash on Delivery",
  "Bank Transfer",
  "JazzCash",
  "Easypaisa",
];

const shippingPartners = ["Leopard Courier", "PostEx"];

export function Footer() {
  return (
    <footer className="bg-charcoal text-white/80">
      {/* Trust badges section */}
      <div className="bg-champagne border-t border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            {trustBadges.map((badge) => (
              <div
                key={badge.title}
                className="flex items-start gap-3 p-3 rounded-xl hover:bg-blush/50 transition-colors"
              >
                <div className="shrink-0 w-10 h-10 rounded-full bg-rose-petal/10 flex items-center justify-center">
                  <badge.icon className="w-5 h-5 text-rose-petal" />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-charcoal">
                    {badge.title}
                  </h4>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {badge.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Main footer */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {/* About */}
          <div>
            <h3 className="font-heading text-xl font-semibold text-white mb-4">
              Ladies<span className="text-rose-petal"> Charm</span>
            </h3>
            <p className="text-sm leading-relaxed text-white/60">
              Your destination for premium beads, handcrafted jewelry,
              accessories, and jewelry making supplies. We bring quality and
              elegance to your doorstep across Pakistan.
            </p>
          </div>

          {/* Useful Links */}
          <div>
            <h4 className="text-sm font-semibold text-white uppercase tracking-wider mb-4">
              Useful Links
            </h4>
            <ul className="space-y-2.5">
              {usefulLinks.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-sm text-white/60 hover:text-rose-petal transition-colors"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Payment Methods */}
          <div>
            <h4 className="text-sm font-semibold text-white uppercase tracking-wider mb-4">
              Payment Methods
            </h4>
            <div className="space-y-2.5">
              {paymentMethods.map((method) => (
                <div
                  key={method}
                  className="flex items-center gap-2 text-sm text-white/60"
                >
                  <CreditCard className="w-4 h-4 text-rose-petal/70" />
                  {method}
                </div>
              ))}
            </div>
          </div>

          {/* Shipping Partners */}
          <div>
            <h4 className="text-sm font-semibold text-white uppercase tracking-wider mb-4">
              Shipping Partners
            </h4>
            <div className="space-y-2.5">
              {shippingPartners.map((partner) => (
                <div
                  key={partner}
                  className="flex items-center gap-2 text-sm text-white/60"
                >
                  <Truck className="w-4 h-4 text-rose-petal/70" />
                  {partner}
                </div>
              ))}
            </div>

            <div className="mt-6">
              <h4 className="text-sm font-semibold text-white uppercase tracking-wider mb-3">
                Newsletter
              </h4>
              <div className="flex">
                <input
                  type="email"
                  placeholder="Your email"
                  className="flex-1 px-3 py-2 text-sm bg-white/10 border border-white/10 rounded-l-lg text-white placeholder:text-white/40 focus:outline-none focus:ring-1 focus:ring-rose-petal"
                />
                <button className="px-4 py-2 bg-rose-petal text-white text-sm font-medium rounded-r-lg hover:bg-velvet transition-colors">
                  Join
                </button>
              </div>
            </div>
          </div>
        </div>

        <Separator className="my-8 bg-white/10" />

        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-white/40">
          <p>© 2026. All Rights reserved by Ladies Charm.</p>
          <div className="flex items-center gap-4">
            <Link href="/policies/privacy" className="hover:text-rose-petal transition-colors">
              Privacy
            </Link>
            <Link href="/policies/terms" className="hover:text-rose-petal transition-colors">
              Terms
            </Link>
            <Link href="/policies/shipping" className="hover:text-rose-petal transition-colors">
              Shipping
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
