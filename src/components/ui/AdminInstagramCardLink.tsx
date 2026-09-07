"use client";

import { useContext } from "react";
import Link from "next/link";
import { ScanQrCode } from "lucide-react";
import { AdminContext } from "@/components/ui/AdminProductEditLink";

export function AdminInstagramCardLink({
  productId,
  className,
}: {
  productId: number;
  /** Override the button's own size/shape. Default matches the share/wishlist overlay buttons. */
  className?: string;
}) {
  const isAdmin = useContext(AdminContext);
  if (!isAdmin) return null;

  return (
    <Link
      href={`/api/admin/products/${productId}/instagram-card`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Generate Instagram card for this product"
      title="Generate Instagram card"
      className={
        className ??
        "w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-card sm:bg-card/80 sm:backdrop-blur-sm flex items-center justify-center hover:bg-card transition-colors shadow-sm"
      }
    >
      <ScanQrCode className="w-4 h-4 text-foreground/50" />
    </Link>
  );
}