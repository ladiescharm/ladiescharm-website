import { TestNewProductAsk } from "./TestNewProductAsk";
import { FetchDarazReviews } from "./FetchDarazReviews";

export default function AdminPlaygroundPage() {
  return (
    <div className="px-6 py-8 md:px-10 md:py-10 max-w-4xl mx-auto space-y-8">
      <div className="pb-6 border-b border-border">
        <h1 className="text-xl font-semibold text-foreground">Playground</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Test external integrations without touching production data.
        </p>
      </div>

      <section className="space-y-4">
        <div>
          <h2 className="text-sm font-medium text-foreground">WhatsApp — new product ask (live)</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Pulls a product&apos;s live detail straight from Daraz by ID and
            fires the same message the sync sends when it discovers an unseen
            product. Nothing is written to the database.
          </p>
        </div>
        <TestNewProductAsk />
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-sm font-medium text-foreground">Daraz — fetch product reviews</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Fetches all reviews (up to 90 days back) for a product from the
            Daraz seller review API. Paginates through 7-day windows
            automatically. Shows review content, ratings, images, and seller
            replies. No database writes.
          </p>
        </div>
        <FetchDarazReviews />
      </section>
    </div>
  );
}
