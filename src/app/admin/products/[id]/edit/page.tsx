import { notFound } from "next/navigation";
import { getAdminProductForEdit } from "../../actions";
import { getAdminCategories } from "../../../categories/actions";
import { ProductFormShared } from "../../ProductFormShared";
import { normalizeProductForEdit, type RawProductRow } from "./normalizeProductForEdit";

export default async function EditProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const productId = Number(id);
  if (!Number.isFinite(productId)) notFound();

  const [categories, result] = await Promise.all([
    getAdminCategories(),
    getAdminProductForEdit(productId),
  ]);

  if (result.error || !result.product) notFound();

  const existingProduct = normalizeProductForEdit(result.product as unknown as RawProductRow);

  return (
    <ProductFormShared categories={categories} existingProduct={existingProduct} />
  );
}