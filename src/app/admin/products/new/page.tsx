import { getAdminCategories } from "../../categories/actions";
import { ProductForm } from "./ProductForm";

export default async function AddProductPage() {
  const categories = await getAdminCategories();

  return (
    <div className="p-8 max-w-5xl mx-auto">
      <ProductForm categories={categories} />
    </div>
  );
}