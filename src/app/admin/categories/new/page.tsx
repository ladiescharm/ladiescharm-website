import { getAdminCategories } from "../../actions";
import { CategoryForm } from "./CategoryForm";

export default async function AddCategoryPage() {
  const categories = await getAdminCategories();

  return (
    <div className="p-8 max-w-5xl mx-auto">
      <CategoryForm parentCategories={categories} />
    </div>
  );
}