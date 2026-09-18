import { TestNewProductAsk } from "./TestNewProductAsk";
import { FetchDarazReviews } from "./FetchDarazReviews";
import { CategoryAttributesExplorer } from "./CategoryAttributesExplorer";
import { AdminPageHeader } from "@/components/admin/page-header";
import { SectionHeading } from "@/components/ui/admin-form";
import { MessageSquare, Star, Tags } from "lucide-react";

export default function AdminPlaygroundPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <AdminPageHeader
        title="Playground"
        subtitle="Test external integrations without touching production data."
      />

      <div className="px-6 py-8 md:px-8 space-y-8">
      <section>
        <SectionHeading
          title="WhatsApp — new product ask (live)"
          icon={MessageSquare}
          hint="Pulls a product's live detail straight from Daraz by ID and fires the same message the sync sends when it discovers an unseen product. Nothing is written to the database."
        />
        <TestNewProductAsk />
      </section>

      <section>
        <SectionHeading
          title="Daraz — fetch product reviews"
          icon={Star}
          hint="Fetches all reviews (up to 90 days back) for a product from the Daraz seller review API. Paginates through 7-day windows automatically. Shows review content, ratings, images, and seller replies. No database writes."
        />
        <FetchDarazReviews />
      </section>

      <section>
        <SectionHeading
          title="Daraz — category attributes by keywords"
          icon={Tags}
          hint="Enter keywords from a product, or hit 'From product names' to auto-extract the most frequent keywords across all store product names. Matches every Daraz leaf category related to them, fetches each category's attribute schema, and writes docs/daraz-category-attributes.json so you can see which category expects which attributes before posting."
        />
        <CategoryAttributesExplorer />
      </section>
      </div>
    </div>
  );
}
