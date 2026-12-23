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
      className="group relative block aspect-3/4 overflow-hidden rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      id={`category-card-${category.slug}`}
    >
      {/* Background image or gradient */}
      {category.image_url ? (
        <ProductImage
          src={category.image_url}
          alt={category.name}
          fill
          sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
          className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.05]"
        />
      ) : (
        <>
          <div className="absolute inset-0 bg-linear-to-br from-secondary via-muted to-primary/50 transition-transform duration-700 ease-out group-hover:scale-[1.05]" />
          {/* Single anchored motif instead of scattered rings */}
          <div className="absolute -right-8 -top-8 h-36 w-36 rounded-full border border-primary-strong/20" />
          <div className="absolute -right-2 top-16 h-16 w-16 rounded-full border border-primary-strong/15" />
        </>
      )}

      {/* Caption plate — flush to the bottom edge, not a floating inset card */}
      <div className="absolute inset-x-0 bottom-0 bg-card/95 px-5 py-4 sm:bg-card/85 sm:backdrop-blur-sm">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="font-heading text-base font-semibold text-foreground sm:text-lg">
            {category.name}
          </h3>
          <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground transition-all duration-300 group-hover:translate-x-1 group-hover:text-primary" />
        </div>

        {/* Always visible on mobile (no hover to reveal it); collapsed at
            rest on pointer devices, where hover/focus expands it open */}
        <div className="grid grid-rows-[1fr] transition-[grid-template-rows] duration-300 ease-out sm:grid-rows-[0fr] sm:group-hover:grid-rows-[1fr] sm:group-focus-visible:grid-rows-[1fr]">
          <div className="overflow-hidden">
            <p className="line-clamp-2 pt-2 text-xs text-muted-foreground">
              {category.description}
            </p>
          </div>
        </div>
      </div>
    </Link>
  );
}