import { getAdminCategories } from "../../actions";
import { CategoryForm } from "./CategoryForm";

export default async function AddCategoryPage() {
  const categories = await getAdminCategories();

  return (
    <div className="px-10 py-10 max-w-4xl mx-auto">
      <div className="mb-10">
        <h1 className="text-xl font-semibold text-foreground mb-1">Add Category</h1>
        <p className="text-sm text-muted-foreground">Create a new product category.</p>
      </div>

      <CategoryForm parentCategories={categories} />
    </div>
  );
}
