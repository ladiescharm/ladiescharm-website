"use client";

import { useState } from "react";
import Link from "next/link";
import { useCart } from "@/components/cart/CartProvider";
import { useWishlist } from "@/components/wishlist/WishlistProvider";
import { CartDrawer } from "@/components/cart/CartDrawer";
import { AnnouncementBar } from "@/components/layout/AnnouncementBar";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { ShoppingBag, Menu, Search, Heart, X, User as UserIcon, LogOut, Settings, LayoutDashboard, Home } from "lucide-react";
import { Category } from "@/lib/types";
import { User } from "@supabase/supabase-js";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { logout } from "@/app/(auth)/actions";
import { LadiesCharmLogo } from "@/components/svg/LadiesCharmLogo";

interface CategoryWithSubs extends Category {
  subs: Category[];
}

export function Header({ categories, user }: { categories: CategoryWithSubs[], user: User | null }) {
  const { totalItems, openCart } = useCart();
  const { totalItems: wishlistTotal } = useWishlist();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  return (
    <>
      {/* <AnnouncementBar /> */}

      {/* Main header */}
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-border/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="relative flex items-center justify-between h-16 lg:h-20">
            {/* Left: Hamburger + Search (desktop) */}
            <div className="flex items-center gap-3 z-10">
              <button
                onClick={() => setMobileOpen(true)}
                className="lg:hidden p-2 -ml-2 text-charcoal hover:text-rose-petal transition-colors"
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <button
                onClick={() => setSearchOpen(!searchOpen)}
                className="hidden lg:block p-2 text-charcoal hover:text-rose-petal transition-colors"
                aria-label="Search"
              >
                <Search className="w-5 h-5" />
              </button>
            </div>

            {/* Center: Logo */}
            <div className="absolute inset-x-0 flex justify-center pointer-events-none">
              <Link href="/" className="pointer-events-auto flex items-center gap-2">
                {/* <LadiesCharmLogo className="w-8 h-8 lg:w-10 lg:h-10 text-rose-petal" /> */}
                <span className="font-logo text-xl sm:text-2xl lg:text-4xl font-semibold text-charcoal">
                  Ladies<span className="text-rose-petal"> Charm</span>
                </span>
              </Link>
            </div>

            {/* Right: Search (mobile only) + Wishlist/Cart/Account (desktop) —
                wishlist/cart/account move to the fixed bottom nav on small
                screens instead, replaced here by the search trigger. */}
            <div className="flex items-center gap-2 z-10">
              <button
                onClick={() => setSearchOpen(!searchOpen)}
                className="lg:hidden p-2 text-charcoal hover:text-rose-petal transition-colors"
                aria-label="Search"
              >
                <Search className="w-5 h-5" />
              </button>

              <div className="hidden lg:flex items-center gap-2">
              <Link
                href="/wishlist"
                className="p-2 text-charcoal hover:text-rose-petal transition-colors relative"
                aria-label="Wishlist"
              >
                <Heart className="w-5 h-5" />
                {wishlistTotal > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 w-5 h-5 bg-rose-petal text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                    {wishlistTotal}
                  </span>
                )}
              </Link>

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

              {/* User Menu */}
              {user ? (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button className="p-1 rounded-full text-charcoal hover:text-rose-petal transition-colors outline-none focus:ring-2 focus:ring-rose-petal/30">
                      <Avatar className="h-7 w-7 border border-border">
                        <AvatarImage src={user.user_metadata?.avatar_url} />
                        <AvatarFallback className="bg-blush text-rose-petal text-xs">
                          {user.user_metadata?.full_name?.charAt(0) || user.email?.charAt(0)?.toUpperCase() || "U"}
                        </AvatarFallback>
                      </Avatar>
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56">
                    <div className="flex items-center justify-start gap-2 p-2">
                      <div className="flex flex-col space-y-1 leading-none">
                        {user.user_metadata?.full_name && (
                          <p className="font-medium">{user.user_metadata.full_name}</p>
                        )}
                        <p className="w-50 truncate text-sm text-muted-foreground">
                          {user.email}
                        </p>
                      </div>
                    </div>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild>
                      <Link href="/profile" className="cursor-pointer flex items-center">
                        <LayoutDashboard className="mr-2 h-4 w-4" />
                        <span>Profile Dashboard</span>
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link href="/profile/edit" className="cursor-pointer flex items-center">
                        <Settings className="mr-2 h-4 w-4" />
                        <span>Settings</span>
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild>
                      <button onClick={() => logout()} className="cursor-pointer flex w-full items-center text-red-600 focus:text-red-600">
                        <LogOut className="mr-2 h-4 w-4" />
                        <span>Log out</span>
                      </button>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : (
                <Link
                  href="/login"
                  className="p-2 text-charcoal hover:text-rose-petal transition-colors"
                  aria-label="Login"
                >
                  <UserIcon className="w-5 h-5" />
                </Link>
              )}
              </div>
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
            {categories.map((cat) => {
              const subs = cat.subs || [];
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
            <SheetTitle className="font-logo text-2xl text-charcoal flex items-center gap-2">
              <LadiesCharmLogo className="w-16 h-16 text-rose-petal" />
              {/* <span>
                Ladies<span className="text-rose-petal"> Charm</span>
              </span> */}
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
              {categories.map((cat) => {
                const subs = cat.subs || [];
                return (
                  <AccordionItem key={cat.id} value={cat.id.toString()} className="border-0">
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

      {/* Mobile bottom nav — takes over Wishlist/Cart/Account from the header
          on small screens, plus a Home shortcut, as a fixed app-style strip. */}
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-border/50"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="grid grid-cols-4 h-16">
          <Link
            href="/"
            className="flex flex-col items-center justify-center gap-0.5 text-charcoal hover:text-rose-petal transition-colors"
            aria-label="Home"
          >
            <Home className="w-5 h-5" />
            <span className="text-[10px] font-medium">Home</span>
          </Link>
          <Link
            href="/wishlist"
            className="relative flex flex-col items-center justify-center gap-0.5 text-charcoal hover:text-rose-petal transition-colors"
            aria-label="Wishlist"
          >
            <Heart className="w-5 h-5" />
            {wishlistTotal > 0 && (
              <span className="absolute top-1 right-[calc(50%-16px)] w-4 h-4 bg-rose-petal text-white text-[9px] font-bold rounded-full flex items-center justify-center">
                {wishlistTotal}
              </span>
            )}
            <span className="text-[10px] font-medium">Wishlist</span>
          </Link>
          <button
            onClick={openCart}
            className="relative flex flex-col items-center justify-center gap-0.5 text-charcoal hover:text-rose-petal transition-colors"
            aria-label="Open cart"
          >
            <ShoppingBag className="w-5 h-5" />
            {totalItems > 0 && (
              <span className="absolute top-1 right-[calc(50%-16px)] w-4 h-4 bg-rose-petal text-white text-[9px] font-bold rounded-full flex items-center justify-center">
                {totalItems}
              </span>
            )}
            <span className="text-[10px] font-medium">Cart</span>
          </button>
          <Link
            href={user ? "/profile" : "/login"}
            className="flex flex-col items-center justify-center gap-0.5 text-charcoal hover:text-rose-petal transition-colors"
            aria-label="Account"
          >
            <UserIcon className="w-5 h-5" />
            <span className="text-[10px] font-medium">Account</span>
          </Link>
        </div>
      </nav>
    </>
  );
}
