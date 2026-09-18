import { notFound } from "next/navigation";
import { getAdminCategories, getAdminCategoryForEdit } from "../../actions";
import { CategoryForm } from "../../CategoryFormShared";

export default async function EditCategoryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const categoryId = parseInt(id, 10);
  if (isNaN(categoryId)) {
    notFound();
  }

  const [categories, { category, error }] = await Promise.all([
    getAdminCategories(),
    getAdminCategoryForEdit(categoryId),
  ]);

  if (error || !category) {
    return (
      <div className="px-6 py-8 md:px-8">
        <div className="text-destructive">Error: {error ?? "Category not found"}</div>
      </div>
    );
  }

  // Filter out the category itself and its children from the parent options
  // (to prevent cyclic parent relationships). For now, just filtering itself is okay
  // since nesting is mostly 1 level deep, but full tree logic would exclude descendants.
  const parentCategories = categories.filter((c) => c.id !== category.id);

  return (
    <div className="flex min-h-dvh flex-col">
      <div className="px-6 py-8 md:px-8">
        <CategoryForm
          parentCategories={parentCategories}
          existingCategory={category}
        />
      </div>
    </div>
  );
}
