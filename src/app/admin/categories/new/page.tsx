import { getAdminCategories } from "../actions";
import { CategoryForm } from "../CategoryFormShared";

export default async function NewCategoryPage() {
  const categories = await getAdminCategories();

  return (
    <div className="p-8 max-w-5xl mx-auto">
      <CategoryForm parentCategories={categories} />
    </div>
  );
}