import type { Metadata } from "next";
import CategoryPage from "../category/[slug]/page";

export const metadata: Metadata = {
  title: "Unveil the Collection",
  description: "From first sparkle to forever favorite.",
};

// /shop is the canonical "all products" listing. It reuses the category
// page's dynamic route by feeding it the virtual "all" slug, so there is no
// duplicated rendering logic — and real category pages at /category/[slug]
// keep working exactly as before.
export default async function ShopPage(props: {
  searchParams: Promise<{
    q?: string;
    sort?: string;
    page?: string;
    minPrice?: string;
    maxPrice?: string;
    stock?: string;
    new?: string;
  }>;
}) {
  return (
    <CategoryPage
      params={Promise.resolve({ slug: "all" })}
      searchParams={props.searchParams}
    />
  );
}