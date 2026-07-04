"use client";

import type { Category } from "@/lib/types";
import { ProductFormShared } from "../ProductFormShared";

type CategoryOption = Pick<Category, "id" | "name">;

export function ProductForm({ categories }: { categories: CategoryOption[] }) {
  return <ProductFormShared categories={categories} />;
}