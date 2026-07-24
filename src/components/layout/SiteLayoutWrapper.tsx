"use client";

import { usePathname } from "next/navigation";
import { Header } from "./Header";
import { Footer } from "./Footer";
import type { AnnouncementConfig } from "@/lib/announcement";

interface SiteLayoutWrapperProps {
  children: React.ReactNode;
  categories: any[];
  user: any;
  announcementConfig: AnnouncementConfig;
}

export function SiteLayoutWrapper({ children, categories, user, announcementConfig }: SiteLayoutWrapperProps) {
  const pathname = usePathname();
  const isAdmin = pathname?.startsWith("/admin");

  if (isAdmin) {
    return <>{children}</>;
  }

  return (
    <>
      <Header categories={categories} user={user} announcementConfig={announcementConfig} />
      {/* pb-16 reserves room for the fixed mobile bottom nav in Header */}
      <main className="flex-1">{children}</main>
      <Footer />
    </>
  );
}
