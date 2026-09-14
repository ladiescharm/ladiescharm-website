import { getAdminCategories } from "../../categories/actions";
import { ProductForm } from "./ProductForm";

export default async function AddProductPage() {
  const categories = await getAdminCategories();

  return (
    <ProductForm categories={categories} />
  );
}