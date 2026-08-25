import { TestNewProductNotify } from "./TestNewProductNotify";
import { CheckListedIds } from "./CheckListedIds";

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
          <h2 className="text-sm font-medium text-foreground">WhatsApp — new product ask</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Fires the same message the Daraz sync sends when it discovers an
            unseen product.
          </p>
        </div>
        <TestNewProductNotify />
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-sm font-medium text-foreground">Daraz — listed ID audit</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Checks every daraz_ids row marked &quot;listed&quot; and reports whether the
            product it points at still exists on the site.
          </p>
        </div>
        <CheckListedIds />
      </section>
    </div>
  );
}
