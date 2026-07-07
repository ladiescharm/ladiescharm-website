import type { Metadata } from "next";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ShimmerButton } from "@/components/ui/ShimmerButton";
import { Mail, Phone, MapPin, Clock } from "lucide-react";
import { FaInstagram, FaFacebook } from "react-icons/fa";
import { DarazIcon } from "@/components/svg/DarazIcon";

export const metadata: Metadata = {
  title: "Contact Us",
  description:
    "Get in touch with Ladies Charm. We're here to help with orders, product inquiries, and custom requests.",
};

const contactInfo = [
  {
    icon: Mail,
    title: "Email",
    detail: "contact@ladiescharm.com",
    desc: "We reply within 24 hours",
    link: "mailto:contact@ladiescharm.com",
  },
  {
    icon: Phone,
    title: "WhatsApp",
    detail: "+92 321 8865127",
    desc: "Mon — Sat, 10am — 8pm",
    link: "https://wa.me/c/923218865127",
  },
  {
    icon: MapPin,
    title: "Location",
    detail: "Al Rehman Gardens, Lahore, Pakistan",
    desc: "Online store — nationwide delivery",
  },
  {
    icon: Clock,
    title: "Business Hours",
    detail: "10:00 AM — 8:00 PM",
    desc: "Monday through Saturday",
  },
];

export default function ContactPage() {
  return (
    <div className="min-h-screen bg-ivory">
      {/* Header */}
      <section className="bg-linear-to-br from-blush via-champagne to-blush py-16 lg:py-24">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h1 className="font-heading text-4xl lg:text-5xl font-bold text-charcoal">
            Get in Touch
          </h1>
          <p className="mt-4 text-lg text-charcoal/70 max-w-lg mx-auto">
            Have a question, custom request, or just want to say hello? We&apos;d
            love to hear from you.
          </p>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-20">
        <div className="grid lg:grid-cols-2 gap-12">
          {/* Contact Info */}
          <div>
            <h2 className="font-heading text-2xl font-bold text-charcoal mb-6">
              Contact Details
            </h2>
            <div className="space-y-4">
              {contactInfo.map((info) => {
                const inner = (
                  <>
                    <div className="w-10 h-10 rounded-full bg-rose-petal/10 flex items-center justify-center shrink-0">
                      <info.icon className="w-5 h-5 text-rose-petal" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-charcoal">
                        {info.title}
                      </h3>
                      <p className="text-sm text-charcoal/80">{info.detail}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {info.desc}
                      </p>
                    </div>
                  </>
                );

                const baseClass = "flex items-start gap-4 p-4 bg-white rounded-xl border border-border/50";

                return info.link ? (
                  <a
                    key={info.title}
                    href={info.link}
                    target={info.link.startsWith("http") ? "_blank" : undefined}
                    rel={info.link.startsWith("http") ? "noopener noreferrer" : undefined}
                    className={`${baseClass} hover:border-rose-petal hover:shadow-sm transition-all group`}
                  >
                    {inner}
                  </a>
                ) : (
                  <div key={info.title} className={baseClass}>
                    {inner}
                  </div>
                );
              })}
            </div>

            {/* Social links */}
            <div className="mt-6">
              <h3 className="font-heading text-lg font-semibold text-charcoal mb-3">Find Us On</h3>
              <div className="flex flex-wrap gap-3">
                <a
                  href="https://www.instagram.com/ladies_charm__"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 px-4 py-2.5 bg-white border border-border/50 rounded-xl text-sm font-medium text-charcoal hover:border-rose-petal hover:text-rose-petal transition-colors"
                >
                  <FaInstagram className="w-4 h-4" />
                  Instagram
                </a>
                <a
                  href="https://www.facebook.com/ladiescharmofficial"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 px-4 py-2.5 bg-white border border-border/50 rounded-xl text-sm font-medium text-charcoal hover:border-rose-petal hover:text-rose-petal transition-colors"
                >
                  <FaFacebook className="w-4 h-4" />
                  Facebook
                </a>
                <a
                  href="https://www.daraz.pk/shop/3ygcfhc6"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 px-4 py-2.5 bg-white border border-border/50 rounded-xl text-sm font-medium text-charcoal hover:border-rose-petal hover:text-rose-petal transition-colors"
                >
                  <DarazIcon className="w-4 h-4" />
                  Daraz 1
                </a>
                <a
                  href="https://www.daraz.pk/shop/6ribznjt"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 px-4 py-2.5 bg-white border border-border/50 rounded-xl text-sm font-medium text-charcoal hover:border-rose-petal hover:text-rose-petal transition-colors"
                >
                  <DarazIcon className="w-4 h-4" />
                  Daraz 2
                </a>
              </div>
            </div>
          </div>

          {/* Contact Form */}
          <div>
            <h2 className="font-heading text-2xl font-bold text-charcoal mb-6">
              Send a Message
            </h2>
            <form className="bg-white rounded-2xl border border-border/50 p-6 lg:p-8 space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="contact-name">Name *</Label>
                  <Input
                    id="contact-name"
                    required
                    placeholder="Your name"
                    className="mt-1.5 bg-white"
                  />
                </div>
                <div>
                  <Label htmlFor="contact-email">Email *</Label>
                  <Input
                    id="contact-email"
                    type="email"
                    required
                    placeholder="your@email.com"
                    className="mt-1.5 bg-white"
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="contact-subject">Subject</Label>
                <Input
                  id="contact-subject"
                  placeholder="Order inquiry, product question, etc."
                  className="mt-1.5 bg-white"
                />
              </div>
              <div>
                <Label htmlFor="contact-message">Message *</Label>
                <Textarea
                  id="contact-message"
                  required
                  placeholder="Tell us what you need..."
                  className="mt-1.5 bg-white resize-none"
                  rows={5}
                />
              </div>
              <ShimmerButton type="submit" size="lg" className="w-full">
                Send Message
              </ShimmerButton>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
