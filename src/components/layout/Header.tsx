"use client";
import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { useCart } from "@/components/cart/CartProvider";
import { useWishlist } from "@/components/wishlist/WishlistProvider";
import { CartDrawer } from "@/components/cart/CartDrawer";
import { AnnouncementBar } from "@/components/layout/AnnouncementBar";
import { StoreSaleBanner } from "@/components/layout/StoreSaleBanner";
import { AnnouncementPopup } from "@/components/layout/AnnouncementPopup";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { ShoppingBag, Menu, Search, Heart, X, User as UserIcon, LogOut, Settings, LayoutDashboard, Home, Info, Mail, Tag, ChevronRight, Package, Shield, Sparkles, LayoutGrid, ArrowRight, Truck } from "lucide-react";
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
  navigationMenuTriggerStyle,
} from "@/components/ui/navigation-menu";
import { cn } from "cn";
import type { CategoryWithSubs } from "@/lib/types";
import { User } from "@supabase/supabase-js";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { LogoutButton } from "@/components/auth/LogoutButton";
import type { AnnouncementConfig } from "@/lib/announcement";
import type { ShippingThresholds } from "@/components/cart/ShippingProgressBar";
import { ShimmerButton } from "../ui/ShimmerButton";
import {
  useProductSuggestions,
  ProductSearchSuggestions,
} from "@/components/search/ProductSearchSuggestions";

/** Brand hover on top of the shadcn trigger/link pill affordance. */
const NAV_ITEM = "text-foreground hover:text-primary";

export function Header({
  categories,
  user,
  announcementConfig,
  isAdminUser,
  storeSale,
  shippingThresholds,
}: {
  categories: CategoryWithSubs[];
  user: User | null;
  announcementConfig: AnnouncementConfig;
  isAdminUser: boolean;
  storeSale?: { name: string; discountPercent: number; endsAt: string } | null;
  shippingThresholds?: ShippingThresholds | null;
}) {
  const { totalItems, openCart } = useCart();
  const { totalItems: wishlistTotal } = useWishlist();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const [isVisible, setIsVisible] = useState(true);
  const router = useRouter();
  const pathname = usePathname();
  const isCategoryPage =
    pathname.startsWith("/category") || pathname.startsWith("/shop");

  const { suggestions, total, hasResultForQuery } = useProductSuggestions(
    searchQuery,
    undefined,
    searchOpen && suggestionsOpen
  );

  useEffect(() => {
    if (!searchOpen || !suggestionsOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setSuggestionsOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [searchOpen, suggestionsOpen]);
  // Remember which page the user was on when they open Login/Signup, so the
  // auth flow can send them right back after signing in. Skipped on the auth
  // pages themselves (no point redirecting a page to itself).
  const AUTH_PAGES = ["/login", "/register", "/forgot-password", "/update-password"];
  const onAuthPage = AUTH_PAGES.some((p) => pathname.startsWith(p));
  const loginHref = onAuthPage ? "/login" : `/login?redirect=${encodeURIComponent(pathname)}`;
  useEffect(() => {
    let prevScrollY = window.scrollY;
    const handleScroll = () => {
      const currentScrollY = window.scrollY;
      if (isCategoryPage) {
        // On shop/category pages the sticky search toolbar takes over the top.
        // Only show the header when scrolled back near the very top so it never
        // re-covers the pinned search bar on scroll-up.
        setIsVisible(currentScrollY <= 100);
      } else if (currentScrollY <= 20) {
        setIsVisible(true);
      } else if (currentScrollY > prevScrollY && currentScrollY > 80) {
        setIsVisible(false);
      } else if (currentScrollY < prevScrollY) {
        setIsVisible(true);
      }
      prevScrollY = currentScrollY;
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [isCategoryPage]);
  const closeHeaderSearch = () => {
    setSearchOpen(false);
    setSuggestionsOpen(false);
    setSearchQuery("");
    setActiveIndex(-1);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    router.push(`/shop?q=${encodeURIComponent(trimmed)}`);
    closeHeaderSearch();
  };
  const isHeaderVisible = isVisible || mobileOpen || searchOpen;
  return (
    <>
      <AnnouncementPopup config={announcementConfig.popup} user={user} />
      <AnnouncementBar config={announcementConfig.bar} />
      <StoreSaleBanner storeSale={storeSale ?? null} />
      {/* Main header */}
      <header className={`sticky top-0 z-50 bg-background backdrop-blur-none sm:bg-background/95 sm:backdrop-blur-md border-b border-border/50 overflow-visible transition-transform duration-300 ease-in-out ${isHeaderVisible ? "translate-y-0" : "-translate-y-full"
        }`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="relative flex items-center justify-between h-16 lg:h-20">
            {/* Left: Hamburger + Search (desktop) */}
            <div className="flex items-center gap-3 z-10">
              <button
                onClick={() => setMobileOpen(true)}
                className="lg:hidden p-2 -ml-2 text-foreground hover:text-primary transition-colors"
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              {!isCategoryPage && (
                <button
                  onClick={() => setSearchOpen(!searchOpen)}
                  className="hidden lg:block p-2 text-foreground hover:text-primary transition-colors"
                  aria-label="Search"
                >
                  <Search className="w-5 h-5" />
                </button>
              )}
            </div>
            {/* Center: Logo */}
            <div className="absolute inset-x-0 flex justify-center pointer-events-none">
              <Link href="/" className="pointer-events-auto flex items-center gap-2">
                {/* <LadiesCharmLogo className="w-8 h-8 lg:w-10 lg:h-10 text-primary" /> */}
                <span className="font-logo text-xl sm:text-2xl lg:text-4xl font-semibold text-foreground">
                  Ladies<span className="text-primary"> Charm</span>
                </span>
              </Link>
            </div>
            {/* Right: Search (mobile only) + Wishlist/Cart/Account (desktop) —
                wishlist/cart/account move to the fixed bottom nav on small
                screens instead, replaced here by the search trigger. */}
            <div className="flex items-center gap-2 z-10">
              {!isCategoryPage && (
                <button
                  onClick={() => setSearchOpen(!searchOpen)}
                  className="lg:hidden p-2 text-foreground hover:text-primary transition-colors"
                  aria-label="Search"
                >
                  <Search className="w-5 h-5" />
                </button>
              )}
              <div className="hidden lg:flex items-center gap-2">
                {/* Custom order — a CTA, so it wears a pill instead of plain nav text */}
                <Link href="/custom-order">
                  <ShimmerButton size="sm">
                    <Sparkles className="w-4 h-4 text-primary-foreground/90" />
                    <span>Custom Order</span>
                  </ShimmerButton>
                </Link>
                <Link
                  href="/wishlist"
                  className="p-2 text-foreground hover:text-primary transition-colors relative"
                  aria-label="Wishlist"
                >
                  <Heart className="w-5 h-5" />
                  {wishlistTotal > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 w-5 h-5 bg-primary text-primary-foreground text-[10px] font-bold rounded-full flex items-center justify-center">
                      {wishlistTotal}
                    </span>
                  )}
                </Link>
                <button
                  onClick={openCart}
                  className="p-2 text-foreground hover:text-primary transition-colors relative"
                  aria-label="Open cart"
                  id="cart-button"
                >
                  <ShoppingBag className="w-5 h-5" />
                  {totalItems > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 w-5 h-5 bg-primary text-primary-foreground text-[10px] font-bold rounded-full flex items-center justify-center">
                      {totalItems}
                    </span>
                  )}
                </button>
                {/* User Menu */}
                {user ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button className="p-1 rounded-full text-foreground hover:text-primary transition-colors outline-none focus:ring-2 focus:ring-primary/30">
                        <Avatar className="h-7 w-7 border border-border">
                          <AvatarImage src={user.user_metadata?.avatar_url} />
                          <AvatarFallback className="bg-muted text-primary text-xs">
                            {user.user_metadata?.full_name?.charAt(0) || user.email?.charAt(0)?.toUpperCase() || "U"}
                          </AvatarFallback>
                        </Avatar>
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-56 z-120">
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
                      {isAdminUser && (
                        <DropdownMenuItem asChild>
                          <Link href="/admin" target="_blank" rel="noopener" className="cursor-pointer flex items-center">
                            <Shield className="mr-2 h-4 w-4" />
                            <span>Admin Dashboard</span>
                          </Link>
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem asChild>
                        <Link href="/profile" className="cursor-pointer flex items-center">
                          <LayoutDashboard className="mr-2 h-4 w-4" />
                          <span>Profile Dashboard</span>
                        </Link>
                      </DropdownMenuItem>
                      <DropdownMenuItem asChild>
                        <Link href="/profile/orders" className="cursor-pointer flex items-center">
                          <Package className="mr-2 h-4 w-4" />
                          <span>My Orders</span>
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
                        <LogoutButton returnTo={pathname} className="cursor-pointer flex w-full items-center text-danger focus:text-danger">
                          <LogOut className="mr-2 h-4 w-4" />
                          <span>Log out</span>
                        </LogoutButton>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : (
                  <Link
                    href={loginHref}
                    className="p-2 text-foreground hover:text-primary transition-colors"
                    aria-label="Login"
                  >
                    <UserIcon className="w-5 h-5" />
                  </Link>
                )}
              </div>
            </div>
          </div>
          {/* Desktop navigation — Radix NavigationMenu so the category tree gets
              arrow-key roving focus, typeahead and Escape-to-close instead of
              hover-only CSS. viewport={false} drops the shared centered box so
              each panel anchors under its own trigger (the Root keeps isRootMenu,
              so roving focus is unaffected). The Root is itself a <nav>, hence no
              wrapper element. Categories with no children stay direct links. */}
          <NavigationMenu
            viewport={false}
            className="hidden lg:flex w-full max-w-none pb-3 -mt-1 z-40 overflow-visible"
          >
            <NavigationMenuList className="gap-6 flex-wrap">
              <NavigationMenuItem>
                <NavigationMenuLink asChild>
                  <Link
                    href="/shop"
                    className={cn(navigationMenuTriggerStyle(), NAV_ITEM)}
                  >
                    Catalog
                  </Link>
                </NavigationMenuLink>
              </NavigationMenuItem>
              {categories.map((cat) => {
                const subs = cat.subs || [];
                return (
                  <NavigationMenuItem key={cat.id}>
                    {subs.length === 0 ? (
                      <NavigationMenuLink asChild>
                        <Link
                          href={`/category/${cat.slug}`}
                          className={cn(navigationMenuTriggerStyle(), NAV_ITEM)}
                        >
                          {cat.name}
                        </Link>
                      </NavigationMenuLink>
                    ) : (
                      <>
                        <NavigationMenuTrigger className={NAV_ITEM}>
                          {cat.name}
                        </NavigationMenuTrigger>
                        <NavigationMenuContent>
                          <ul className="w-64 max-h-[70vh] overflow-y-auto">
                            <li>
                              <NavigationMenuLink asChild>
                                <Link
                                  href={`/category/${cat.slug}`}
                                  className="font-medium text-foreground"
                                >
                                  <LayoutGrid />
                                  All {cat.name}
                                </Link>
                              </NavigationMenuLink>
                            </li>
                            <li>
                              <div className="my-1 h-px bg-border/60" role="presentation" />
                            </li>
                            {subs.map((sub) => (
                              <li key={sub.id}>
                                <NavigationMenuLink asChild>
                                  <Link
                                    href={`/category/${sub.slug}`}
                                    className="font-medium text-foreground"
                                  >
                                    {sub.name}
                                  </Link>
                                </NavigationMenuLink>
                                {sub.subs?.length > 0 && (
                                  /* Grandkids nest inline here — the flyout-to-the-side
                                     of the old markup had no keyboard equivalent. */
                                  <ul className="ml-3 border-l border-border/60 pl-1.5">
                                    {sub.subs.map((child) => (
                                      <li key={child.id}>
                                        <NavigationMenuLink asChild>
                                          <Link
                                            href={`/category/${child.slug}`}
                                            className="text-muted-foreground"
                                          >
                                            {child.name}
                                          </Link>
                                        </NavigationMenuLink>
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </li>
                            ))}
                          </ul>
                        </NavigationMenuContent>
                      </>
                    )}
                  </NavigationMenuItem>
                );
              })}
            </NavigationMenuList>
          </NavigationMenu>
        </div>
        {/* Search bar (expandable) */}
        {searchOpen && (
          <div className="border-t border-border/50 bg-card">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
              <div ref={searchContainerRef} className="relative">
                <form onSubmit={handleSearchSubmit} className="relative">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                  <input
                    type="search"
                    enterKeyHint="search"
                    placeholder="Search for beads, jewelry, accessories..."
                    value={searchQuery}
                    onFocus={() => {
                      if (searchQuery.trim()) setSuggestionsOpen(true);
                    }}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSearchQuery(val);
                      setActiveIndex(-1);
                      setSuggestionsOpen(Boolean(val.trim()));
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowDown" && suggestions.length > 0) {
                        e.preventDefault();
                        setSuggestionsOpen(true);
                        setActiveIndex((prev) => (prev + 1) % suggestions.length);
                      } else if (e.key === "ArrowUp" && suggestions.length > 0) {
                        e.preventDefault();
                        setSuggestionsOpen(true);
                        setActiveIndex((prev) =>
                          prev <= 0 ? suggestions.length - 1 : prev - 1
                        );
                      } else if (
                        e.key === "Enter" &&
                        suggestionsOpen &&
                        activeIndex >= 0 &&
                        suggestions[activeIndex]
                      ) {
                        e.preventDefault();
                        router.push(`/product/${suggestions[activeIndex].slug}`);
                        closeHeaderSearch();
                      } else if (e.key === "Escape") {
                        closeHeaderSearch();
                      }
                    }}
                    className="w-full pl-10 pr-20 py-2.5 rounded-full border border-border bg-secondary/30 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary [&::-webkit-search-cancel-button]:hidden"
                    autoFocus
                  />
                  <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                    {searchQuery.trim() && (
                      <button
                        type="submit"
                        className="p-1.5 rounded-full text-primary hover:bg-primary/10 transition-colors"
                        aria-label="Submit search"
                      >
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={closeHeaderSearch}
                      className="p-1.5 rounded-full text-muted-foreground hover:text-foreground transition-colors"
                      aria-label="Close search"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </form>
                {suggestionsOpen && (
                  <ProductSearchSuggestions
                    query={searchQuery}
                    suggestions={suggestions}
                    total={total}
                    hasResultForQuery={hasResultForQuery}
                    activeIndex={activeIndex}
                    onHoverIndex={setActiveIndex}
                    onSelectProduct={closeHeaderSearch}
                    onViewAll={() => {
                      const trimmed = searchQuery.trim();
                      if (!trimmed) return;
                      router.push(`/shop?q=${encodeURIComponent(trimmed)}`);
                      closeHeaderSearch();
                    }}
                    className="absolute inset-x-0 top-full mt-2 z-50"
                  />
                )}
              </div>
            </div>
          </div>
        )}
      </header>
      {/* Mobile navigation drawer */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="top" className="max-h-[85dvh] gap-0 overflow-y-auto bg-background p-0">
          {/* Header: wordmark + tagline */}
          <SheetHeader className="gap-0 border-b border-border/60 bg-linear-to-b from-muted/40 to-transparent p-5 pb-4">
            <SheetTitle asChild>
              <Link
                href="/"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2"
              >
                {/* <LadiesCharmLogo className="h-7 w-7 shrink-0 text-primary" /> */}
                <span className="font-logo text-2xl font-semibold leading-none text-foreground">
                  Ladies<span className="text-primary"> Charm</span>
                </span>
              </Link>
            </SheetTitle>
          </SheetHeader>
          {/* Account card */}
          <div className="px-4 pt-4">
            {user ? (
              <Link
                href="/profile"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-3 rounded-2xl border border-primary/15 bg-muted/25 px-3.5 py-3 transition-colors hover:bg-muted/45"
              >
                <Avatar className="h-9 w-9 shrink-0 border border-border">
                  <AvatarImage src={user.user_metadata?.avatar_url} />
                  <AvatarFallback className="bg-card text-xs font-medium text-primary">
                    {user.user_metadata?.full_name?.charAt(0) || user.email?.charAt(0)?.toUpperCase() || "U"}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">
                    {user.user_metadata?.full_name ?? "My Account"}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
              </Link>
            ) : (
              <Link
                href={loginHref}
                onClick={() => setMobileOpen(false)}
                className="flex items-center justify-center gap-2 rounded-2xl bg-foreground px-4 py-3 text-sm font-medium text-background transition-colors hover:bg-primary hover:text-primary-foreground"
              >
                <UserIcon className="h-4 w-4" />
                Sign in / Create account
              </Link>
            )}
          </div>
          {/* Nav */}
          <div className="flex-1 overflow-y-auto px-4 py-4">
            <nav className="space-y-0.5">
              {isAdminUser && (
                <Link
                  href="/admin"
                  target="_blank"
                  rel="noopener"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-foreground transition-colors hover:bg-muted/50 hover:text-primary"
                >
                  <Shield className="h-4 w-4 text-muted-foreground" />
                  Admin Dashboard
                </Link>
              )}
              <Link
                href="/"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-foreground transition-colors hover:bg-muted/50 hover:text-primary"
              >
                <Home className="h-4 w-4 text-muted-foreground" />
                Home
              </Link>
              <Link
                href="/shop"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-foreground transition-colors hover:bg-muted/50 hover:text-primary"
              >
                <LayoutGrid className="h-4 w-4 text-muted-foreground" />
                Catalog
              </Link>
              <Accordion type="single" collapsible className="w-full">
                {categories.map((cat) => {
                  const subs = cat.subs || [];
                  return (
                    <AccordionItem key={cat.id} value={cat.id.toString()} className="border-b-0!">
                      <AccordionTrigger className="rounded-xl px-3 py-3 text-sm font-medium text-foreground hover:bg-muted/50 hover:text-primary hover:no-underline data-[state=open]:text-primary">
                        <span className="flex items-center gap-3">
                          <Tag className="h-4 w-4 text-muted-foreground" />
                          {cat.name}
                        </span>
                      </AccordionTrigger>
                      <AccordionContent className="pl-[2.6rem] pr-1">
                        <Link
                          href={`/category/${cat.slug}`}
                          onClick={() => setMobileOpen(false)}
                          className="block rounded-lg px-2.5 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted/40 hover:text-primary"
                        >
                          All {cat.name}
                        </Link>
                        {subs.map((sub) => (
                          <div key={sub.id}>
                            <Link
                              href={`/category/${sub.slug}`}
                              onClick={() => setMobileOpen(false)}
                              className="block rounded-lg px-2.5 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/40 hover:text-primary"
                            >
                              {sub.name}
                            </Link>
                            {sub.subs?.length > 0 && (
                              <div className="ml-4 border-l border-border/60 pl-1">
                                {sub.subs.map((child) => (
                                  <Link
                                    key={child.id}
                                    href={`/category/${child.slug}`}
                                    onClick={() => setMobileOpen(false)}
                                    className="block rounded-lg px-2.5 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted/40 hover:text-primary"
                                  >
                                    {child.name}
                                  </Link>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </AccordionContent>
                    </AccordionItem>
                  );
                })}
              </Accordion>
              <div className="my-3 border-t border-border/60" />
            <Link href="/custom-order">
              <ShimmerButton size="sm" className="w-full mb-2">
                <Sparkles className="w-4 h-4 text-primary-foreground/90" />
                <span>Place Custom Order</span>
              </ShimmerButton>
            </Link>
              <Link
                href="/track"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-foreground transition-colors hover:bg-muted/50 hover:text-primary"
              >
                <Truck className="h-4 w-4 text-muted-foreground" />
                Track Order
              </Link>
              <Link
                href="/about"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-foreground transition-colors hover:bg-muted/50 hover:text-primary"
              >
                <Info className="h-4 w-4 text-muted-foreground" />
                About Us
              </Link>
              <Link
                href="/contact"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium text-foreground transition-colors hover:bg-muted/50 hover:text-primary"
              >
                <Mail className="h-4 w-4 text-muted-foreground" />
                Contact Us
              </Link>
            </nav>
          </div>
          {/* Sign out */}
          {user && (
            <div className="border-t border-border/60 p-3">
              <LogoutButton
                onClick={() => setMobileOpen(false)}
                returnTo={pathname}
                className="flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-destructive/5 hover:text-destructive"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </LogoutButton>
            </div>
          )}
        </SheetContent>
      </Sheet>
      {/* Cart drawer */}
      <CartDrawer
        storeSale={storeSale ?? null}
        shippingThresholds={shippingThresholds ?? null}
      />
      {/* Mobile bottom nav — takes over Wishlist/Cart/Account from the header
          on small screens, plus a Home shortcut, as a fixed app-style strip. */}
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-background backdrop-blur-none sm:bg-background/95 sm:backdrop-blur-md border-t border-border/50"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="grid grid-cols-5 h-16">
          <Link
            href="/"
            className="flex flex-col items-center justify-center gap-0.5 text-foreground hover:text-primary transition-colors"
            aria-label="Home"
          >
            <Home className="w-5 h-5" />
            <span className="text-[10px] font-medium">Home</span>
          </Link>
          <Link
            href="/shop"
            className="flex flex-col items-center justify-center gap-0.5 text-foreground hover:text-primary transition-colors"
            aria-label="Catalog"
          >
            <LayoutGrid className="w-5 h-5" />
            <span className="text-[10px] font-medium">Catalog</span>
          </Link>
          <Link
            href="/wishlist"
            className="relative flex flex-col items-center justify-center gap-0.5 text-foreground hover:text-primary transition-colors"
            aria-label="Wishlist"
          >
            <Heart className="w-5 h-5" />
            {wishlistTotal > 0 && (
              <span className="absolute top-1 right-[calc(50%-16px)] w-4 h-4 bg-primary text-primary-foreground text-[9px] font-bold rounded-full flex items-center justify-center">
                {wishlistTotal}
              </span>
            )}
            <span className="text-[10px] font-medium">Wishlist</span>
          </Link>
          <button
            onClick={openCart}
            className="relative flex flex-col items-center justify-center gap-0.5 text-foreground hover:text-primary transition-colors"
            aria-label="Open cart"
          >
            <ShoppingBag className="w-5 h-5" />
            {totalItems > 0 && (
              <span className="absolute top-1 right-[calc(50%-16px)] w-4 h-4 bg-primary text-primary-foreground text-[9px] font-bold rounded-full flex items-center justify-center">
                {totalItems}
              </span>
            )}
            <span className="text-[10px] font-medium">Cart</span>
          </button>
          {user ? (
            <Link
              href={user ? "/profile" : "/login"}
              className="flex flex-col items-center justify-center gap-0.5 text-foreground hover:text-primary transition-colors"
              aria-label="Profile"
            >
              <Avatar className="h-5 w-5 rounded-full border border-border/60">
                <AvatarImage src={user.user_metadata?.avatar_url} />
                <AvatarFallback className="bg-muted text-primary text-[9px]">
                  {user.user_metadata?.full_name?.charAt(0) || user.email?.charAt(0)?.toUpperCase() || "U"}
                </AvatarFallback>
              </Avatar>
              <span className="text-[10px] font-medium">Profile</span>
            </Link>

          ) : (
            <Link
              href={user ? "/profile" : "/login"}
              className="flex flex-col items-center justify-center gap-0.5 text-foreground hover:text-primary transition-colors"
              aria-label="Login"
            >
              <UserIcon className="w-5 h-5" />
              <span className="text-[10px] font-medium">Login</span>
            </Link>
          )}
        </div>
      </nav>
    </>
  );
}