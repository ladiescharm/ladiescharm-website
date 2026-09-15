import type { Metadata } from "next";
import { DM_Sans, WindSong, Playfair_Display } from "next/font/google";
import "./globals.css";
import { CartProvider } from "@/components/cart/CartProvider";
import { WishlistProvider } from "@/components/wishlist/WishlistProvider";
import { getCategoryTree } from "@/lib/data/categories";
import { getAnnouncementConfig, isAdminUser } from "@/app/admin/actions";
import { Toaster } from "@/components/ui/sonner";
import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { AuthErrorHandler } from "@/utils/AuthErrorHandler";
import { SupabaseAuthListener } from "@/components/auth/SupabaseAuthListener";
import { SiteLayoutWrapper } from "@/components/layout/SiteLayoutWrapper";
import { ThemeProvider } from "@/components/layout/ThemeProvider";
import { Analytics } from "@vercel/analytics/next";
import { OrganizationJsonLd } from "@/components/seo/OrganizationJsonLd";
import { SITE_URL } from "@/lib/utils";

const playfairDisplay = Playfair_Display({
  variable: "--font-heading",
  subsets: ["latin"],
  weight: ["400"],
  display: "swap",
});

const dmSans = DM_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  display: "swap",
});

const windsong = WindSong({
  variable: "--font-logo",
  weight: ["400", "500"],
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Ladies Charm — Jewelry & Craft Store",
    template: "%s | Ladies Charm",
  },
  icons: {
    icon: '/logo.png',
  },
  description:
    "Discover premium beads, handcrafted jewelry, accessories, and jewelry making findings. Nationwide delivery across Pakistan with cash on delivery.",
  keywords: [
    "jewelry",
    "beads",
    "accessories",
    "jewelry making",
    "findings",
    "Pakistan",
    "online store",
    "Ladies Charm",
  ],
  openGraph: {
    title: "Ladies Charm — Jewelry & Craft Store",
    description:
      "Premium beads, handcrafted jewelry, accessories, and findings. Nationwide delivery across Pakistan.",
    type: "website",
    url: SITE_URL,
    locale: "en_US",
    siteName: "Ladies Charm",
    images: [{ url: `${SITE_URL}/logo.png`, alt: "Ladies Charm" }],
  },
  twitter: {
    card: "summary",
    title: "Ladies Charm — Jewelry & Craft Store",
    description:
      "Premium beads, handcrafted jewelry, accessories, and findings. Nationwide delivery across Pakistan.",
    site: "@ladiescharm",
    images: [`${SITE_URL}/logo.png`],
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Fetch categories for the Header on the server (recursively nested so the
  // header can render submenus for any category that is itself a parent).
  const categoriesWithSubs = await getCategoryTree();

  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();
  // CartProvider signs guests into an anonymous Supabase session so cart RLS
  // has an auth.uid() to work with — that session must never be treated as
  // "logged in" anywhere in the UI (Header's account menu, admin link,
  // profile access, etc.), so only a real, non-anonymous user counts here.
  const realUser = user && !user.is_anonymous ? user : null;
  const announcementConfig = await getAnnouncementConfig();
  const isAdmin = await isAdminUser(realUser?.email);

  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className={`${playfairDisplay.variable} ${dmSans.variable} ${windsong.variable} h-full antialiased scrollbar-gutter-both`}
    >
      <head>
        {/* Preconnect to image proxy and storage origins so the browser
            establishes TLS before the first image fires, saving ~200 ms of
            cold-connection latency per origin. */}
        {/* wsrv.nl — primary Cloudflare-backed image proxy (WebP/resize/compress) */}
        <link rel="preconnect" href="https://wsrv.nl" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://wsrv.nl" />
        {/* Supabase storage — self-hosted product/category images */}
        <link rel="preconnect" href="https://kwiktggzomprfhkzcllx.supabase.co" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://kwiktggzomprfhkzcllx.supabase.co" />
        {/* Daraz CDN — external product images scraped from Daraz listings */}
        <link rel="preconnect" href="https://static-01.daraz.pk" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://static-01.daraz.pk" />
      </head>
      <body className="min-h-full flex flex-col">
        <OrganizationJsonLd />
        <ThemeProvider>
          <CartProvider>
            <WishlistProvider>
              <SiteLayoutWrapper categories={categoriesWithSubs} user={realUser} announcementConfig={announcementConfig} isAdminUser={isAdmin}>
                {children}
              </SiteLayoutWrapper>
            </WishlistProvider>
          </CartProvider>
          <Toaster position="top-center" />
          <Suspense fallback={null}>
            <AuthErrorHandler />
          </Suspense>
          <SupabaseAuthListener />
        </ThemeProvider>
        <Analytics />
      </body>
    </html>
  );
}
