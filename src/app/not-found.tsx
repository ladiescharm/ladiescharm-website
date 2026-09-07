import Link from "next/link";
import { ShimmerButton } from "@/components/ui/ShimmerButton";
import { Search, Home } from "lucide-react";

export default function NotFound() {
  return (
    <div className="min-h-[70vh] bg-background flex flex-col items-center justify-center px-4 py-16 text-center">
      {/* Decorative 404 */}
      <p className="text-[10rem] font-bold font-heading text-primary/10 leading-none select-none -mb-6">
        404
      </p>

      <h1 className="text-3xl sm:text-4xl font-bold font-heading text-foreground mb-4">
        Page Not Found
      </h1>

      <p className="text-muted-foreground max-w-md mb-8">
        We couldn&apos;t find the page you were looking for. It might have been
        moved, deleted, or perhaps never existed.
      </p>

      <div className="flex flex-col sm:flex-row gap-4">
        <Link href="/">
          <ShimmerButton>
            <Home className="w-4 h-4 mr-2" />
            Return to Homepage
          </ShimmerButton>
        </Link>
        <Link href="/shop">
          <ShimmerButton className="!bg-card !text-foreground border border-border/50 hover:bg-muted/30 hover:border-primary/30 group">
            <Search className="w-4 h-4 mr-2 text-muted-foreground group-hover:text-primary transition-colors" />
            Browse Products
          </ShimmerButton>
        </Link>
      </div>
    </div>
  );
}
