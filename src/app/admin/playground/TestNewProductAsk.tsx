"use client";

import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Send } from "lucide-react";
import { ProductCard } from "@/components/ui/ProductCard";
import type { Product } from "@/lib/types";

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
  preview?: Product;
  results?: Result[];
  error?: string;
};

/** Fetches one live Daraz product, runs the first-turn AI rewrite, and fires
 * the "new product found" WhatsApp ask — no database writes, nothing listed.
 * Shows both the raw Daraz API data and the draft it would have saved. */
export function TestNewProductAsk() {
  const [darazId, setDarazId] = React.useState("");
  const [sendAsk, setSendAsk] = React.useState(true);
  const [loading, setLoading] = React.useState(false);
  const [summary, setSummary] = React.useState<unknown>(null);
  const [draft, setDraft] = React.useState<Draft | null>(null);
  const [preview, setPreview] = React.useState<Product | null>(null);
  const [results, setResults] = React.useState<Result[] | null>(null);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setSummary(null);
    setDraft(null);
    setPreview(null);
    setResults(null);
    try {
      const res = await fetch("/api/admin/playground/test-ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ darazId: darazId.trim(), sendAsk }),
      });
      const d: TestAskResponse = await res.json();
      if (!res.ok) throw new Error(d.error ?? `HTTP ${res.status}`);
      setSummary(d.summary ?? null);
      setDraft(d.draft ?? d.product ?? null);
      setPreview(d.preview ?? null);
      setResults(d.results ?? []);
      if (sendAsk) {
        for (const r of d.results ?? []) {
          if (r.ok) toast.success(`Ask sent to ${r.phone}`);
          else toast.error(`Failed for ${r.phone}: ${r.error}`);
        }
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Test ask failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3">
      <form onSubmit={handleSend} className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="test-ask-daraz-id">daraz_id</Label>
          <Input
            id="test-ask-daraz-id"
            placeholder="e.g. 646870191"
            value={darazId}
            onChange={(e) => setDarazId(e.target.value)}
            className="w-55"
            inputMode="numeric"
          />
        </div>
        <label className="flex items-center gap-2 pb-2 text-sm">
          <Checkbox
            checked={sendAsk}
            onCheckedChange={(v) => setSendAsk(!!v)}
          />
          Send the WhatsApp ask
        </label>
        <Button type="submit" disabled={loading || !darazId.trim()} className="gap-2">
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          {loading
            ? sendAsk
              ? "Fetching & sending..."
              : "Fetching..."
            : sendAsk
              ? "Fetch & send test ask"
              : "Fetch only"}
        </Button>
      </form>

      {preview && (
        <div className="space-y-3">
          <div className="max-w-70">
            <ProductCard product={preview} preview />
          </div>
          {results && (
            <p className="text-xs text-muted-foreground">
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
