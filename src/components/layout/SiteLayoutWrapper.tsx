"use client";

import { usePathname } from "next/navigation";
import { Header } from "./Header";
import { Footer } from "./Footer";
import { FloatingWhatsAppButton } from "./FloatingWhatsAppButton";
import { AdminProvider } from "@/components/ui/AdminProductEditLink";
import type { AnnouncementConfig } from "@/lib/announcement";

interface SiteLayoutWrapperProps {
  children: React.ReactNode;
  categories: any[];
  user: any;
  announcementConfig: AnnouncementConfig;
  isAdminUser: boolean;
}

export function SiteLayoutWrapper({ children, categories, user, announcementConfig, isAdminUser }: SiteLayoutWrapperProps) {
  const pathname = usePathname();
  const isAdmin = pathname?.startsWith("/admin");

  if (isAdmin) {
    return <>{children}</>;
  }

  return (
    <AdminProvider isAdmin={isAdminUser}>
      <Header categories={categories} user={user} announcementConfig={announcementConfig} isAdminUser={isAdminUser} />
      {/* pb-16 reserves room for the fixed mobile bottom nav in Header */}
      <main className="flex-1">{children}</main>
      <FloatingWhatsAppButton />
      <Footer />
    </AdminProvider>
  );
}
