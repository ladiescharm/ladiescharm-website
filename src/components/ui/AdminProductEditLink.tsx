"use client";

import { createContext, useContext } from "react";
import Link from "next/link";
import { Pencil } from "lucide-react";

const AdminContext = createContext(false);

export { AdminContext };

export function AdminProvider({
  isAdmin,
  children,
}: {
  isAdmin: boolean;
  children: React.ReactNode;
}) {
  return (
    <AdminContext.Provider value={isAdmin}>{children}</AdminContext.Provider>
  );
}

export function AdminProductEditLink({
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
      href={`/admin/products/${productId}/edit`}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Edit product in admin dashboard"
      onClick={(e) => e.stopPropagation()}
      className={
        className ??
        "w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-card sm:bg-card/80 sm:backdrop-blur-sm flex items-center justify-center hover:bg-card transition-colors shadow-sm"
      }
    >
      <Pencil className="w-4 h-4 text-foreground/50" />
    </Link>
  );
}