"use client";

import { useState } from "react";
import { Sparkles, ArrowRight, ShieldCheck, HeartHandshake, Gem } from "lucide-react";
import { CustomOrderModal } from "./CustomOrderModal";
import { Button } from "@/components/ui/button";

export function CustomOrderBanner() {
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <>
      <div className="relative overflow-hidden rounded-2xl bg-linear-to-r from-blush/90 via-champagne/80 to-blush/90 border border-rose-petal/25 p-6 sm:p-8 lg:p-9 mb-3 shadow-none">
        {/* Background ambient lighting glows */}
        <div className="absolute -top-16 -right-16 w-64 h-64 bg-rose-petal/15 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-16 -left-16 w-64 h-64 bg-champagne rounded-full blur-3xl pointer-events-none" />

        {/* Subtle decorative background pattern */}
        <div className="absolute inset-0 opacity-[0.03] bg-[radial-gradient(#E05D5D_1px,transparent_1px)] [background-size:16px_16px] pointer-events-none" />

        <div className="relative z-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-rose-petal/10 text-rose-petal border border-rose-petal/20 backdrop-blur-xs">
              <Sparkles className="w-3.5 h-3.5 text-rose-petal animate-pulse" />
              Handmade & Custom Name Collection
            </div>
            <h2 className="text-2xl lg:text-3xl font-heading font-bold text-charcoal tracking-tight leading-snug">
              Looking for a Custom Name Bracelet or Personalised Piece?
            </h2>
            <p className="text-sm text-charcoal/80 leading-relaxed">
              Have a specific name, word, or custom design in mind? We craft bespoke handmade bracelets, necklaces, and personalized accessories tailored precisely to your style.
            </p>
            <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-charcoal/70 pt-1">
              <span className="flex items-center gap-1.5">
                <Gem className="w-4 h-4 text-rose-petal" /> Handcrafted with Precision
              </span>
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" /> Premium Quality Guarantee
              </span>
              <span className="flex items-center gap-1.5">
                <HeartHandshake className="w-4 h-4 text-rose-petal" /> Direct WhatsApp Order
              </span>
            </div>
          </div>

          <div className="shrink-0 pt-2 lg:pt-0">
            <Button
              onClick={() => setModalOpen(true)}
              size="lg"
              className="bg-rose-petal hover:bg-velvet text-white rounded-xl shadow-none hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 gap-2.5 font-medium px-6 py-5 cursor-pointer text-sm"
            >
              <Sparkles className="w-4 h-4 text-white/90" />
              <span>Place Custom Order</span>
              <ArrowRight className="w-4 h-4 text-white/80" />
            </Button>
          </div>
        </div>
      </div>

      <CustomOrderModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
      />
    </>
  );
}
