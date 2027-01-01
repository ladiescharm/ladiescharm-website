"use client";

import { useContext, useState } from "react";
import { FaInstagram } from "react-icons/fa";
import { AdminContext } from "@/components/ui/AdminProductEditLink";
import dynamic from "next/dynamic";

const InstagramPostDialog = dynamic(() =>
  import("@/app/admin/products/InstagramPostDialog").then((mod) => mod.InstagramPostDialog)
);

export function AdminInstagramCardLink({
  productId,
  productName,
  className,
}: {
  productId: number;
  productName: string;
  /** Override the button's own size/shape. Default matches the share/wishlist overlay buttons. */
  className?: string;
}) {
  const isAdmin = useContext(AdminContext);
  const [open, setOpen] = useState(false);
  if (!isAdmin) return null;

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        aria-label={`Post ${productName} to Instagram`}
        title="Post to Instagram"
        className={
          className ??
          "w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-card sm:bg-card/80 sm:backdrop-blur-sm flex items-center justify-center hover:bg-card transition-colors shadow-sm"
        }
      >
        <FaInstagram className="w-4 h-4 text-foreground/50" />
      </button>
      {open && <InstagramPostDialog
        productId={productId}
        productName={productName}
        open={open}
        onOpenChange={setOpen}
      />}
    </>
  );
}