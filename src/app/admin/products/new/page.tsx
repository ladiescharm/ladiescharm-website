import { getAdminCategories } from "../../actions";
import { ProductForm } from "./ProductForm";

export default async function AddProductPage() {
  const categories = await getAdminCategories();

  return (
    <div className="p-8 max-w-5xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-foreground mb-1">Add Product</h1>
        <p className="text-muted-foreground text-sm">Create a new product with options and variants.</p>
      </div>

      <ProductForm categories={categories} />
    </div>
  );
}
