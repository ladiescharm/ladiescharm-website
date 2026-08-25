"use client";

import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Send } from "lucide-react";

type Result = { phone: string; ok: boolean; error?: string };

type Draft = {
  name?: string;
  price?: number | null;
  stock?: number;
  sku?: string | null;
  product_description?: string | null;
  highlights?: string | null;
  tags?: string[] | null;
  category_id?: number | null;
  product_images?: Array<{ image_url: string }>;
  product_variants?: Array<{ sku?: string; price?: number; stock?: number }>;
};

type TestAskResponse = {
  summary?: unknown;
  draft?: Draft;
  product?: Draft;
  results?: Result[];
  error?: string;
};

/** Fetches one live Daraz product, runs the first-turn AI rewrite, and fires
 * the "new product found" WhatsApp ask — no database writes, nothing listed.
 * Shows both the raw Daraz API data and the draft it would have saved. */
export function TestNewProductAsk() {
  const [darazId, setDarazId] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [summary, setSummary] = React.useState<unknown>(null);
  const [draft, setDraft] = React.useState<Draft | null>(null);
  const [results, setResults] = React.useState<Result[] | null>(null);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setSummary(null);
    setDraft(null);
    setResults(null);
    try {
      const res = await fetch("/api/admin/playground/test-ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ darazId: darazId.trim() }),
      });
      const d: TestAskResponse = await res.json();
      if (!res.ok) throw new Error(d.error ?? `HTTP ${res.status}`);
      setSummary(d.summary ?? null);
      setDraft(d.draft ?? d.product ?? null);
      setResults(d.results ?? []);
      for (const r of d.results ?? []) {
        if (r.ok) toast.success(`Ask sent to ${r.phone}`);
        else toast.error(`Failed for ${r.phone}: ${r.error}`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Test ask failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Fetches the live product from Daraz, runs it through the same AI
        rewrite as a real discovery (description, highlights, tags, category),
        and sends the same &quot;new product found&quot; message the sync
        sends — without writing anything to the database. Nothing is listed;
        replies won&apos;t thread.
      </p>
      <form onSubmit={handleSend} className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="test-ask-daraz-id">daraz_id</Label>
          <Input
            id="test-ask-daraz-id"
            placeholder="e.g. 646870191"
            value={darazId}
            onChange={(e) => setDarazId(e.target.value)}
            className="w-[220px]"
            inputMode="numeric"
          />
        </div>
        <Button type="submit" disabled={loading || !darazId.trim()} className="gap-2">
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          {loading ? "Fetching & sending..." : "Fetch & send test ask"}
        </Button>
      </form>

      {(summary || draft) && (
        <div className="border border-border rounded-lg p-4 space-y-1 text-sm">
          <p className="font-medium">{draft?.name ?? "(untitled)"}</p>
          <p className="text-xs text-muted-foreground">
            Rs. {draft?.price ?? "?"} · stock {draft?.stock ?? 0} ·{" "}
            {draft?.product_variants?.length ?? 0} variant(s) ·{" "}
            {draft?.product_images?.length ?? 0} image(s)
            {draft?.category_id != null && ` · category #${draft.category_id}`}
          </p>
          {draft?.highlights && (
            <p className="text-xs text-muted-foreground whitespace-pre-line line-clamp-3">
              {draft.highlights}
            </p>
          )}
          {results && (
            <p className="text-xs pt-1">
              {results.filter((r) => r.ok).length}/{results.length} send(s) succeeded
              {results.some((r) => !r.ok) && (
                <span className="text-destructive font-medium"> — check toasts for errors</span>
              )}
            </p>
          )}
        </div>
      )}

      {draft && (
        <details className="border border-border rounded-lg text-sm">
          <summary className="cursor-pointer px-3 py-2 font-medium">
            Website draft — what would have been saved
          </summary>
          <pre className="max-h-96 overflow-auto border-t border-border px-3 py-2 text-xs leading-relaxed">
            {JSON.stringify(draft, null, 2)}
          </pre>
        </details>
      )}

      {summary != null && (
        <details className="border border-border rounded-lg text-sm">
          <summary className="cursor-pointer px-3 py-2 font-medium">
            Daraz API — what was received
          </summary>
          <pre className="max-h-96 overflow-auto border-t border-border px-3 py-2 text-xs leading-relaxed">
            {JSON.stringify(summary, null, 2)}
          </pre>
        </details>
      )}
    </div>
  );
}
