"use client";

import { useState } from "react";
import Link from "next/link";
import { useCart } from "@/components/cart/CartProvider";
import { CartDrawer } from "@/components/cart/CartDrawer";
import { AnnouncementBar } from "@/components/layout/AnnouncementBar";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { ShoppingBag, Menu, Search, Heart, X } from "lucide-react";
import { getTopCategories, getSubcategories } from "@/lib/data/categories";

const topCategories = getTopCategories();

export function Header() {
  const { totalItems, openCart } = useCart();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  return (
    <>
      <AnnouncementBar />

      {/* Main header */}
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-border/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 lg:h-20">
            {/* Left: Hamburger + Search */}
            <div className="flex items-center gap-3">
              <button
                onClick={() => setMobileOpen(true)}
                className="lg:hidden p-2 -ml-2 text-charcoal hover:text-rose-petal transition-colors"
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <button
                onClick={() => setSearchOpen(!searchOpen)}
                className="p-2 text-charcoal hover:text-rose-petal transition-colors"
                aria-label="Search"
              >
                <Search className="w-5 h-5" />
              </button>
            </div>

            {/* Center: Logo */}
            <Link href="/" className="shrink-0 text-center">
              <h1 className="font-heading text-2xl lg:text-3xl font-bold text-charcoal tracking-tight">
                Ladies<span className="text-rose-petal"> Charm</span>
              </h1>
            </Link>

            {/* Right: Wishlist + Cart */}
            <div className="flex items-center gap-2">
              <button
                className="p-2 text-charcoal hover:text-rose-petal transition-colors hidden sm:block"
                aria-label="Wishlist"
              >
                <Heart className="w-5 h-5" />
              </button>
              <button
                onClick={openCart}
                className="p-2 text-charcoal hover:text-rose-petal transition-colors relative"
                aria-label="Open cart"
                id="cart-button"
              >
                <ShoppingBag className="w-5 h-5" />
                {totalItems > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 w-5 h-5 bg-rose-petal text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                    {totalItems}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* Desktop navigation */}
          <nav className="hidden lg:flex items-center justify-center gap-8 pb-3 -mt-1">
            <Link
              href="/"
              className="text-sm font-medium text-charcoal hover:text-rose-petal transition-colors"
            >
              Home
            </Link>
            {topCategories.map((cat) => {
              const subs = getSubcategories(cat.id);
              return (
                <div key={cat.id} className="relative group">
                  <Link
                    href={`/category/${cat.slug}`}
                    className="text-sm font-medium text-charcoal hover:text-rose-petal transition-colors py-2"
                  >
                    {cat.name}
                  </Link>
                  {/* Dropdown */}
                  {subs.length > 0 && (
                    <div className="absolute top-full left-1/2 -translate-x-1/2 pt-2 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 z-50">
                      <div className="bg-white rounded-xl shadow-xl border border-border/50 py-3 px-2 min-w-50">
                        {subs.map((sub) => (
                          <Link
                            key={sub.id}
                            href={`/category/${sub.slug}`}
                            className="block px-4 py-2 text-sm text-charcoal hover:text-rose-petal hover:bg-blush/50 rounded-lg transition-colors"
                          >
                            {sub.name}
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            <Link
              href="/about"
              className="text-sm font-medium text-charcoal hover:text-rose-petal transition-colors"
            >
              About
            </Link>
            <Link
              href="/contact"
              className="text-sm font-medium text-charcoal hover:text-rose-petal transition-colors"
            >
              Contact
            </Link>
          </nav>
        </div>

        {/* Search bar (expandable) */}
        {searchOpen && (
          <div className="border-t border-border/50 bg-white">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search for beads, jewelry, accessories..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-10 py-2.5 rounded-full border border-border bg-champagne/30 text-sm focus:outline-none focus:ring-2 focus:ring-rose-petal/30 focus:border-rose-petal"
                  autoFocus
                />
                <button
                  onClick={() => {
                    setSearchOpen(false);
                    setSearchQuery("");
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-charcoal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Mobile navigation drawer */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-75 bg-white p-0">
          <SheetHeader className="p-6 border-b border-border">
            <SheetTitle className="font-heading text-xl text-charcoal">
              Ladies<span className="text-rose-petal"> Charm</span>
            </SheetTitle>
          </SheetHeader>

          <div className="p-4 overflow-y-auto h-[calc(100%-80px)]">
            <Link
              href="/"
              onClick={() => setMobileOpen(false)}
              className="block py-3 px-3 text-sm font-medium text-charcoal hover:text-rose-petal hover:bg-blush/50 rounded-lg transition-colors"
            >
              Home
            </Link>

            <Accordion type="single" collapsible className="w-full">
              {topCategories.map((cat) => {
                const subs = getSubcategories(cat.id);
                return (
                  <AccordionItem key={cat.id} value={cat.id} className="border-0">
                    <AccordionTrigger className="py-3 px-3 text-sm font-medium text-charcoal hover:text-rose-petal hover:no-underline">
                      {cat.name}
                    </AccordionTrigger>
                    <AccordionContent className="pl-4">
                      <Link
                        href={`/category/${cat.slug}`}
                        onClick={() => setMobileOpen(false)}
                        className="block py-2 px-3 text-sm text-muted-foreground hover:text-rose-petal transition-colors"
                      >
                        All {cat.name}
                      </Link>
                      {subs.map((sub) => (
                        <Link
                          key={sub.id}
                          href={`/category/${sub.slug}`}
                          onClick={() => setMobileOpen(false)}
                          className="block py-2 px-3 text-sm text-muted-foreground hover:text-rose-petal transition-colors"
                        >
                          {sub.name}
                        </Link>
                      ))}
                    </AccordionContent>
                  </AccordionItem>
                );
              })}
            </Accordion>

            <div className="border-t border-border mt-4 pt-4 space-y-1">
              <Link
                href="/about"
                onClick={() => setMobileOpen(false)}
                className="block py-3 px-3 text-sm font-medium text-charcoal hover:text-rose-petal hover:bg-blush/50 rounded-lg transition-colors"
              >
                About Us
              </Link>
              <Link
                href="/contact"
                onClick={() => setMobileOpen(false)}
                className="block py-3 px-3 text-sm font-medium text-charcoal hover:text-rose-petal hover:bg-blush/50 rounded-lg transition-colors"
              >
                Contact Us
              </Link>
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {/* Cart drawer */}
      <CartDrawer />
    </>
  );
}
