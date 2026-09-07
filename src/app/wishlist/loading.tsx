export default function WishlistLoading() {
  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
        <div className="h-8 w-48 bg-muted/60 rounded-lg animate-pulse mb-8" />
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 lg:gap-6">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
            <div key={i} className="bg-card rounded-2xl border border-border/50 overflow-hidden">
              <div className="aspect-[3/4] bg-muted/40 animate-pulse" />
              <div className="p-3 space-y-2">
                <div className="h-4 w-full bg-muted/40 rounded animate-pulse" />
                <div className="h-3 w-2/3 bg-muted/40 rounded animate-pulse" />
                <div className="h-4 w-1/3 bg-muted/60 rounded animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
