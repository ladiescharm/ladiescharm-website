import { MigrationClient } from "./MigrationClient";

export default function MigrationPage() {
  return (
    <div className="px-6 py-8 md:px-10 md:py-10 max-w-6xl mx-auto space-y-8">
      <div className="pb-6 border-b border-border">
        <h1 className="text-xl font-semibold text-foreground">Migration Tools</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Sync Daraz stock and catalog, recalculate SKUs, and batch-process your
          catalog with AI — titles, descriptions, highlights, categories, and tags.
        </p>
      </div>
      <MigrationClient />
    </div>
  );
}
