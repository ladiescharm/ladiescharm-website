import type { Metadata } from "next";
import { CustomOrderForm } from "@/components/custom-order/CustomOrderForm";
import { Sparkles, Gem, ShieldCheck, HeartHandshake } from "lucide-react";

export const metadata: Metadata = {
  title: "Place a Custom Order",
  description:
    "Request a bespoke handmade bracelet, necklace, or personalised accessory. Describe your design and confirm it directly over WhatsApp.",
};

const perks = [
  { icon: Gem, label: "Handcrafted with Precision" },
  { icon: ShieldCheck, label: "Premium Quality Guarantee" },
  { icon: HeartHandshake, label: "Direct WhatsApp Order" },
];

export default function CustomOrderPage() {
  return (
    <div className="min-h-screen bg-background">
      <section className="bg-linear-to-br from-muted via-secondary to-muted py-14 lg:py-20">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-primary/10 text-primary border border-primary/20">
            <Sparkles className="w-3.5 h-3.5 text-primary" />
            Handmade & Custom Name Collection
          </span>
          <h1 className="mt-4 font-heading text-3xl lg:text-4xl font-bold text-foreground tracking-tight">
            Place a Custom Order
          </h1>
          <p className="mt-4 text-base text-foreground/75 leading-relaxed">
            Not listed on the website? Ask for it anyway.
          </p>
          <p className="mt-2 text-sm text-foreground/65">
            Bracelets · Necklaces · Charms · Personalized pieces
          </p>
          <div className="flex flex-wrap items-center justify-center gap-5 mt-6 text-xs font-medium text-foreground/70">
            {perks.map(({ icon: Icon, label }) => (
              <span key={label} className="flex items-center gap-1.5">
                <Icon className="w-4 h-4 text-primary" /> {label}
              </span>
            ))}
          </div>
        </div>
      </section>

      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
        <div className="rounded-2xl border border-border/60 bg-card p-6 sm:p-8">
          <CustomOrderForm />
        </div>
      </div>
    </div>
  );
}
