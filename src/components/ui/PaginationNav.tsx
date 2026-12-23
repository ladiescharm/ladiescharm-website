import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
} from "@/components/ui/pagination";

interface PaginationNavProps {
  /** 1-based. */
  currentPage: number;
  totalPages: number;
  /** Link mode — server-rendered page URLs. Mutually exclusive with onPageChange. */
  hrefFor?: (page: number) => string;
  /** Click mode for client-side paging. */
  onPageChange?: (page: number) => void;
  className?: string;
}

/** 1 … 4 5 6 … 20 */
function pageWindow(currentPage: number, totalPages: number): (number | "gap")[] {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
  if (currentPage <= 4) return [1, 2, 3, 4, 5, "gap", totalPages];
  if (currentPage >= totalPages - 3)
    return [1, "gap", totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
  return [1, "gap", currentPage - 1, currentPage, currentPage + 1, "gap", totalPages];
}

/** Same markup in both modes: a real link when we have URLs, a real button when
 *  the parent pages client-side. */
function Control({
  page,
  disabled,
  hrefFor,
  onPageChange,
  className,
  children,
}: {
  page: number;
  disabled?: boolean;
  hrefFor?: (page: number) => string;
  onPageChange?: (page: number) => void;
  className?: string;
  children: React.ReactNode;
}) {
  const cls = cn("gap-1", className);
  if (disabled) {
    return (
      <Button variant="ghost" size="default" disabled className={cls}>
        {children}
      </Button>
    );
  }
  if (hrefFor) {
    return (
      <PaginationLink href={hrefFor(page)} size="default" className={cls}>
        {children}
      </PaginationLink>
    );
  }
  return (
    <Button variant="ghost" size="default" className={cls} onClick={() => onPageChange?.(page)}>
      {children}
    </Button>
  );
}

export function PaginationNav({
  currentPage,
  totalPages,
  hrefFor,
  onPageChange,
  className,
}: PaginationNavProps) {
  if (totalPages <= 1) return null;

  return (
    <Pagination className={cn("mt-10 pt-6 border-t border-border/50", className)}>
      <PaginationContent className="gap-1.5">
        <PaginationItem>
          <Control
            page={currentPage - 1}
            disabled={currentPage <= 1}
            hrefFor={hrefFor}
            onPageChange={onPageChange}
            className="border border-border/60 bg-card"
          >
            <ChevronLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Previous</span>
          </Control>
        </PaginationItem>

        {pageWindow(currentPage, totalPages).map((page, i) =>
          page === "gap" ? (
            <PaginationItem key={`gap-${i}`}>
              <PaginationEllipsis className="size-8 text-muted-foreground" />
            </PaginationItem>
          ) : (
            <PaginationItem key={page}>
              {hrefFor ? (
                <PaginationLink
                  href={hrefFor(page)}
                  isActive={page === currentPage}
                  aria-label={`Page ${page}`}
                  className="text-xs"
                >
                  {page}
                </PaginationLink>
              ) : (
                <Button
                  variant={page === currentPage ? "outline" : "ghost"}
                  size="icon"
                  aria-label={`Page ${page}`}
                  aria-current={page === currentPage ? "page" : undefined}
                  className={cn(
                    "text-xs",
                    page === currentPage && "border-primary bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground"
                  )}
                  onClick={() => onPageChange?.(page)}
                >
                  {page}
                </Button>
              )}
            </PaginationItem>
          )
        )}

        <PaginationItem>
          <Control
            page={currentPage + 1}
            disabled={currentPage >= totalPages}
            hrefFor={hrefFor}
            onPageChange={onPageChange}
            className="border border-border/60 bg-card"
          >
            <span className="hidden sm:inline">Next</span>
            <ChevronRight className="w-4 h-4" />
          </Control>
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  );
}
