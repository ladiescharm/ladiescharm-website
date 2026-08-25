import { TestNewProductAsk } from "./TestNewProductAsk";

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
    </div>
  );
}
