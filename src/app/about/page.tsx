import type { Metadata } from "next";
import Link from "next/link";
import { ShimmerButton } from "@/components/ui/ShimmerButton";
import { Heart, Gem, Users, MapPin } from "lucide-react";

export const metadata: Metadata = {
  title: "About Us",
  description:
    "Learn about Ladies Charm — your trusted destination for premium jewelry, beads, accessories, and craft supplies in Pakistan.",
};

const values = [
  {
    icon: Gem,
    title: "Quality First",
    desc: "Every product is carefully inspected before it reaches you. We work directly with trusted suppliers to ensure genuine quality.",
  },
  {
    icon: Heart,
    title: "Passion for Craft",
    desc: "Founded by jewelry enthusiasts, we understand the joy of creating. Our collection is curated by people who share your passion.",
  },
  {
    icon: Users,
    title: "Community Driven",
    desc: "We're building a community of makers and wearers. From beginners to professionals, everyone is welcome here.",
  },
  {
    icon: MapPin,
    title: "Proudly Pakistani",
    desc: "Based in Pakistan and delivering nationwide. We support local artisans and bring their craft to your doorstep.",
  },
];

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-background">
      {/* Hero */}
      <section className="bg-linear-to-br from-muted via-secondary to-muted py-16 lg:py-24">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h1 className="font-heading text-4xl lg:text-5xl font-bold text-foreground">
            Our Story
          </h1>
          <p className="mt-6 text-lg text-foreground/70 leading-relaxed max-w-2xl mx-auto">
            Ladies Charm started with a simple belief: every woman deserves
            access to beautiful, quality jewelry and craft supplies — without
            the premium price tag.
          </p>
        </div>
      </section>

      {/* Story */}
      <section className="py-16 lg:py-24">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="prose prose-lg max-w-none">
            <div className="bg-card rounded-2xl p-8 lg:p-12 border border-border/50">
              <h2 className="font-heading text-2xl font-bold text-foreground mb-4">
                From a small idea to a nationwide brand
              </h2>
              <p className="text-foreground/70 leading-relaxed mb-4">
                What began as a passion project in 2024 has grown into one of
                Pakistan&apos;s most trusted online destinations for jewelry and
                craft supplies. We noticed that finding quality beads, findings,
                and ready-made jewelry in one place was nearly impossible online
                — so we built that place ourselves.
              </p>
              <p className="text-foreground/70 leading-relaxed mb-4">
                Today, Ladies Charm serves thousands of customers across every
                major city in Pakistan. From individual crafters making their
                first bracelet to professional jewelers sourcing materials in
                bulk, our shelves are stocked for everyone.
              </p>
              <p className="text-foreground/70 leading-relaxed">
                We believe in transparency, fair pricing, and real customer
                care. Every order is packed with attention, and our team is
                always a message away when you need help.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Values */}
      <section className="py-16 lg:py-24 bg-secondary/30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="font-heading text-3xl font-bold text-foreground text-center mb-12">
            What We Stand For
          </h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {values.map((v) => (
              <div
                key={v.title}
                className="bg-card rounded-2xl p-6 border border-border/50 hover:shadow-lg hover:shadow-rose-petal/5 transition-all duration-300"
              >
                <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mb-4">
                  <v.icon className="w-6 h-6 text-primary" />
                </div>
                <h3 className="font-semibold text-foreground mb-2">{v.title}</h3>
                <p className="text-sm text-foreground/70 leading-relaxed">
                  {v.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-16 lg:py-24 text-center">
        <div className="max-w-2xl mx-auto px-4">
          <h2 className="font-heading text-3xl font-bold text-foreground">
            Ready to explore?
          </h2>
          <p className="mt-3 text-foreground/70">
            Browse our collection and find your next favourite piece.
          </p>
          <div className="mt-8">
            <Link href="/category/jewelry">
              <ShimmerButton size="lg">Shop Now</ShimmerButton>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
