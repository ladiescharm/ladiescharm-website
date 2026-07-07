"use client";

import { usePathname } from "next/navigation";
import { Header } from "./Header";
import { Footer } from "./Footer";

interface SiteLayoutWrapperProps {
  children: React.ReactNode;
  categories: any[];
  user: any;
}

export function SiteLayoutWrapper({ children, categories, user }: SiteLayoutWrapperProps) {
  const pathname = usePathname();
  const isAdmin = pathname?.startsWith("/admin");

  if (isAdmin) {
    return <>{children}</>;
  }

  return (
    <>
      <Header categories={categories} user={user} />
      {/* pb-16 reserves room for the fixed mobile bottom nav in Header */}
      <main className="flex-1 pb-16 lg:pb-0">{children}</main>
      <Footer />
    </>
  );
}
