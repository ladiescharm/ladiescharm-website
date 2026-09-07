import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { ProductImage } from "@/components/ui/ProductImage";
import type { Category } from "@/lib/types";

interface CategoryCardProps {
  category: Category;
}

export function CategoryCard({ category }: CategoryCardProps) {
  return (
    <Link
      href={`/category/${category.slug}`}
      className="group block relative overflow-hidden rounded-2xl aspect-3/4 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      id={`category-card-${category.slug}`}
    >
      {/* Background Image or Gradient */}
      {category.image_url ? (
        <ProductImage
          src={category.image_url}
          alt={category.name}
          fill
          sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
          className="object-cover transition-transform duration-500 group-hover:scale-105"
        />
      ) : (
        <>
          {/* Gradient background */}
          <div className="absolute inset-0 bg-linear-to-b from-secondary via-muted to-rose-petal/40 transition-all duration-500 group-hover:scale-105" />
          
          {/* Decorative pattern */}
          <div className="absolute inset-0 opacity-10">
            <div className="absolute top-6 right-6 w-24 h-24 border-2 border-velvet/30 rounded-full" />
            <div className="absolute top-10 right-10 w-16 h-16 border border-velvet/20 rounded-full" />
            <div className="absolute bottom-16 left-6 w-12 h-12 border border-velvet/20 rounded-full" />
          </div>
        </>
      )}

      {/* Content overlay */}
      <div className="absolute inset-0 flex flex-col justify-end p-6">
        <div className="bg-card sm:bg-card/80 sm:backdrop-blur-sm rounded-xl p-4 transform translate-y-2 group-hover:translate-y-0 transition-all duration-300 group-hover:bg-card/90 group-hover:shadow-lg">
          <h3 className="font-heading text-sm text-foreground font-semibold sm:text-lg">
            {category.name}
          </h3>
          <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
            {category.description}
          </p>
          <span className="inline-flex items-center gap-1 mt-2 text-xs font-medium text-primary group-hover:text-accent-foreground transition-colors">
            Explore <ArrowRight className="w-3 h-3" />
          </span>
        </div>
      </div>
    </Link>
  );
}
