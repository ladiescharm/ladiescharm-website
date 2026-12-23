"use client";

import { usePathname } from "next/navigation";
import { Header } from "./Header";
import { Footer } from "./Footer";
import { FloatingWhatsAppButton } from "./FloatingWhatsAppButton";
import { AdminProvider } from "@/components/ui/AdminProductEditLink";
import type { AnnouncementConfig } from "@/lib/announcement";
import type { ShippingThresholds } from "@/components/cart/ShippingProgressBar";
import type { CategoryWithSubs } from "@/lib/types";
import type { User } from "@supabase/supabase-js";

interface SiteLayoutWrapperProps {
  children: React.ReactNode;
  categories: CategoryWithSubs[];
  user: User | null;
  announcementConfig: AnnouncementConfig;
  isAdminUser: boolean;
  storeSale: { name: string; discountPercent: number; endsAt: string } | null;
  shippingThresholds?: ShippingThresholds | null;
}

export function SiteLayoutWrapper({
  children,
  categories,
  user,
  announcementConfig,
  isAdminUser,
  storeSale,
  shippingThresholds,
}: SiteLayoutWrapperProps) {
  const pathname = usePathname();
  const isAdmin = pathname?.startsWith("/admin");
  const isProduct = pathname?.startsWith("/product");

  if (isAdmin) {
    return <>{children}</>;
  }

  return (
    <AdminProvider isAdmin={isAdminUser}>
      <Header
        categories={categories}
        user={user}
        announcementConfig={announcementConfig}
        isAdminUser={isAdminUser}
        storeSale={storeSale}
        shippingThresholds={shippingThresholds}
      />
      {/* pb-16 reserves room for the fixed mobile bottom nav in Header */}
      <main className="flex-1">{children}</main>
      <FloatingWhatsAppButton />
      <Footer bottomClassName={isProduct ? "pb-16" : undefined} />
    </AdminProvider>
  );
}
