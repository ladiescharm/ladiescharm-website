import { notFound } from "next/navigation";
import { getAdminCategories, getAdminProductForEdit } from "../../../actions";
import { ProductFormShared } from "../../ProductFormShared";
import { normalizeProductForEdit } from "./normalizeProductForEdit";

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

  const existingProduct = normalizeProductForEdit(result.product as any);

  return (
    <div className="p-8 max-w-5xl mx-auto">
      <ProductFormShared categories={categories} existingProduct={existingProduct} />
    </div>
  );
}