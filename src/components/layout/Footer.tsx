import Link from "next/link";
import { cn } from "cn";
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
  Phone,
  Mail,
  MapPin,
} from "lucide-react";
import { FaInstagram } from "react-icons/fa";
import { DarazIcon } from "@/components/svg/DarazIcon";
import { LadiesCharmLogo } from "@/components/svg/LadiesCharmLogo";
import { NewsletterForm } from "@/components/layout/NewsletterForm";
import { FeedbackBox } from "@/components/layout/FeedbackBox";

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
  { label: "Track Order", href: "/track" },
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
  "Mobile Wallet",
];

const shippingPartners = ["PostEx"];

export function Footer({ bottomClassName }: { bottomClassName?: string }) {
  return (
    <footer className="bg-surface-inverse text-surface-inverse-foreground/80 pb-16 lg:pb-0">
      {/* Trust badges section */}
      <div className="bg-secondary border-t border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            {trustBadges.map((badge) => (
              <div
                key={badge.title}
                className="flex items-start gap-3 p-3 rounded-xl hover:bg-muted/50 transition-colors"
              >
                <div className="shrink-0 w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                  <badge.icon className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-foreground">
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
      <div className="relative overflow-hidden">
        <LadiesCharmLogo
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 -right-14 h-100 w-100 text-primary/50 [&_path]:fill-none [&_path]:stroke-current [&_path]:stroke-[0.5] lg:right-0"
        />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-8">
          {/* About */}
          <div className="lg:col-span-2">
            <div className="flex items-center gap-2 mb-4">
              {/* <LadiesCharmLogo className="w-8 h-8 text-primary" /> */}
              <h3 className="font-logo text-3xl font-semibold text-surface-inverse-foreground">
                Ladies<span className="text-primary"> Charm</span>
              </h3>
            </div>
            <p className="text-sm leading-relaxed text-surface-inverse-foreground/60">
              Your destination for premium beads, handcrafted jewelry,
              accessories, and jewelry making supplies. We bring quality and
              elegance to your doorstep across Pakistan.
            </p>
            {/* Social links */}
            <div className="flex items-center gap-3 mt-5">
              <a
                href="https://www.instagram.com/ladies_charm__"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram"
                className="w-9 h-9 rounded-full bg-surface-inverse-foreground/10 hover:bg-primary flex items-center justify-center transition-colors"
              >
                <FaInstagram className="w-4 h-4 text-surface-inverse-foreground" />
              </a>
              {/* <a
                href="https://www.facebook.com/ladiescharmofficial"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Facebook"
                className="w-9 h-9 rounded-full bg-surface-inverse-foreground/10 hover:bg-primary flex items-center justify-center transition-colors"
              >
                <FaFacebook className="w-4 h-4 text-surface-inverse-foreground" />
              </a> */}
              <a
                href="https://www.daraz.pk/shop/6ribznjt"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Daraz"
                className="w-9 h-9 rounded-full bg-surface-inverse-foreground/10 hover:bg-primary flex items-center justify-center transition-colors"
              >
                <DarazIcon className="w-4 h-4 text-surface-inverse-foreground" />
              </a>
            </div>
            {/* Newsletter */}
            <div className="mt-6">
              <h4 className="text-sm font-semibold text-surface-inverse-foreground uppercase tracking-wider mb-3">
                Newsletter
              </h4>
              <NewsletterForm />
            </div>
          </div>

          {/* Useful Links */}
          <div>
            <h4 className="text-sm font-semibold text-surface-inverse-foreground uppercase tracking-wider mb-4">
              Useful Links
            </h4>
            <ul className="space-y-2.5">
              {usefulLinks.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-sm text-surface-inverse-foreground/60 hover:text-primary transition-colors"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Payment Methods */}
          <div>
            <h4 className="text-sm font-semibold text-surface-inverse-foreground uppercase tracking-wider mb-4">
              Payment Methods
            </h4>
            <div className="space-y-2.5">
              {paymentMethods.map((method) => (
                <div
                  key={method}
                  className="flex items-center gap-2 text-sm text-surface-inverse-foreground/60"
                >
                  <CreditCard className="w-4 h-4 text-primary/70" />
                  {method}
                </div>
              ))}
            </div>

            <div className="mt-6">
              <h4 className="text-sm font-semibold text-surface-inverse-foreground uppercase tracking-wider mb-4">
                Shipping Partners
              </h4>
              <div className="space-y-2.5">
                {shippingPartners.map((partner) => (
                  <div
                    key={partner}
                    className="flex items-center gap-2 text-sm text-surface-inverse-foreground/60"
                  >
                    <Truck className="w-4 h-4 text-primary/70" />
                    {partner}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Contact Info */}
          <div>
            <h4 className="text-sm font-semibold text-surface-inverse-foreground uppercase tracking-wider mb-4">
              Contact Us
            </h4>
            <div className="space-y-4">
              <a
                href="https://wa.me/c/923218865127"
                className="flex items-start gap-3 text-sm text-surface-inverse-foreground/60 hover:text-primary transition-colors"
              >
                <Phone className="w-4 h-4 text-primary/70 shrink-0 mt-0.5 transition-colors" />
                <span>+92 321 8865127</span>
              </a>
              <a
                href="mailto:contact@ladiescharm.com"
                className="flex items-start gap-3 text-sm text-surface-inverse-foreground/60 hover:text-primary transition-colors"
              >
                <Mail className="w-4 h-4 text-primary/70 shrink-0 mt-0.5 transition-colors" />
                <span>contact@ladiescharm.com</span>
              </a>
              <div className="flex items-start gap-3 text-sm text-surface-inverse-foreground/60">
                <MapPin className="w-4 h-4 text-primary/70 shrink-0 mt-0.5" />
                <span>Lahore, Pakistan</span>
              </div>
            </div>
            <div className="mt-6">
              <h4 className="text-sm font-semibold text-surface-inverse-foreground uppercase tracking-wider mb-3">
                Feedback
              </h4>
              <FeedbackBox />
            </div>
          </div>
        </div>

        <Separator className="my-8 bg-surface-inverse-foreground/10" />

        <div className={cn("flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-surface-inverse-foreground/40", bottomClassName)}>
          <p>© 2026. All Rights reserved by Ladies Charm.</p>
          <div className="flex flex-col items-center gap-4 sm:gap-6 lg:flex-row">
            <div className="flex items-center gap-4">
              <Link href="/policies/privacy" className="hover:text-primary transition-colors">
                Privacy
              </Link>
              <Link href="/policies/terms" className="hover:text-primary transition-colors">
                Terms
              </Link>
              <Link href="/policies/shipping" className="hover:text-primary transition-colors">
                Shipping
              </Link>
            </div>
            <div className="flex items-center gap-4">
              <a href="https://www.instagram.com/ladies_charm__" target="_blank" rel="noopener noreferrer" className="hover:text-primary transition-colors">Instagram</a>
              {/* <a href="https://www.facebook.com/ladiescharmofficial" target="_blank" rel="noopener noreferrer" className="hover:text-primary transition-colors">Facebook</a> */}
              <a href="https://www.daraz.pk/shop/6ribznjt" target="_blank" rel="noopener noreferrer" className="hover:text-primary transition-colors">Daraz</a>
            </div>
          </div>
        </div>
      </div>
      </div>
    </footer>
  );
}
