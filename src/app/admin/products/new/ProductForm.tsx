"use client";

import type { Category } from "@/lib/types";
import { ProductFormShared } from "../ProductFormShared";

type CategoryOption = {
  id: number;
  name: string;
  parent?: { id: number; name: string } | null;
};

export function ProductForm({ categories }: { categories: CategoryOption[] }) {
  return <ProductFormShared categories={categories} />;
}