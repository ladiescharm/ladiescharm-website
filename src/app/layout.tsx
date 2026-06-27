import type { Metadata } from "next";
import { Playfair_Display, DM_Sans } from "next/font/google";
import "./globals.css";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { CartProvider } from "@/components/cart/CartProvider";

const playfair = Playfair_Display({
  variable: "--font-heading",
  subsets: ["latin"],
  display: "swap",
});

const dmSans = DM_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Ladies Charm — Jewelry & Craft Store",
    template: "%s | Ladies Charm",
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
    locale: "en_PK",
    siteName: "Ladies Charm",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${playfair.variable} ${dmSans.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <CartProvider>
          <Header />
          <main className="flex-1">{children}</main>
          <Footer />
        </CartProvider>
      </body>
    </html>
  );
}
