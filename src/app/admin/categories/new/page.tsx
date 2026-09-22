import { getAdminCategories } from "../actions";
import { CategoryForm } from "../CategoryFormShared";

export default async function NewCategoryPage() {
  const categories = await getAdminCategories();

  return (
    <div className="flex min-h-dvh flex-col">
      <CategoryForm parentCategories={categories} />
    </div>
  );
}