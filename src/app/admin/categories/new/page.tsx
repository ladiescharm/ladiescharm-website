import { getAdminCategories } from "../actions";
import { CategoryForm } from "../CategoryFormShared";

export default async function NewCategoryPage() {
  const categories = await getAdminCategories();

  return (
    <div className="flex min-h-dvh flex-col">
      <div className="px-6 py-8 md:px-8">
        <CategoryForm parentCategories={categories} />
      </div>
    </div>
  );
}