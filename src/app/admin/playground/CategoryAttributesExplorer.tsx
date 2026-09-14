"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Tags, FileJson, PackageSearch, Download } from "lucide-react";

type CatAttr = {
  name: string;
  label: string;
  input_type: string;
  is_mandatory: number;
  is_sale_prop: number;
  options: string[];
};

type CatMatch = {
  id: number;
  label: string;
  matchedKeywords: string[];
  attributes: CatAttr[];
};

type ApiResponse = {
  generatedAt?: string;
  keywords?: string[];
  keywordCounts?: { keyword: string; count: number }[];
  sampled?: number;
  totalMatched?: number;
  commonAttributes?: { name: string; label: string; count: number; saleProp: number; mandatory: number }[];
  categories?: CatMatch[];
  file?: string | null;
  message?: string;
  error?: string;
};

export function CategoryAttributesExplorer() {
  const [keywords, setKeywords] = useState("");
  const [limit, setLimit] = useState(30);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ApiResponse | null>(null);

  async function handleFetch(e: React.FormEvent) {
    e.preventDefault();
    await run({ keywords: keywords.trim(), limit });
  }

  async function handleFromProducts() {
    await run({ fromProducts: true, limit });
  }

  async function run(body: Record<string, unknown>) {
    setLoading(true);
    setResult(null);
    try {
      const res = await fetch("/api/admin/playground/category-attributes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const d: ApiResponse = await res.json();
      if (!res.ok) throw new Error(d.error ?? `HTTP ${res.status}`);
      setResult(d);
      toast.success(`Matched ${d.categories?.length ?? 0} categor${(d.categories?.length ?? 0) === 1 ? "y" : "ies"}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Category lookup failed");
    } finally {
      setLoading(false);
    }
  }

  function downloadJson() {
    if (!result) return;
    const dump = {
      generatedAt: result.generatedAt ?? new Date().toISOString(),
      keywords: result.keywords ?? [],
      keywordCounts: result.keywordCounts ?? [],
      sampled: result.sampled ?? 0,
      totalMatched: result.totalMatched ?? 0,
      commonAttributes: result.commonAttributes ?? [],
      categories: result.categories ?? [],
    };
    const blob = new Blob([JSON.stringify(dump, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "daraz-category-attributes.json";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-3">
      <form onSubmit={handleFetch} className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="cat-attr-keywords">Product keywords</Label>
          <Input
            id="cat-attr-keywords"
            placeholder="e.g. beaded, bracelet, handmade, bangle"
            value={keywords}
            onChange={(e) => setKeywords(e.target.value)}
            className="w-[320px]"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="cat-attr-limit">Max categories</Label>
          <Input
            id="cat-attr-limit"
            type="number"
            min={1}
            max={80}
            value={limit}
            onChange={(e) => setLimit(Number(e.target.value) || 30)}
            className="w-[120px]"
          />
        </div>
        <Button type="submit" disabled={loading || !keywords.trim()} className="gap-2">
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Tags className="w-4 h-4" />}
          {loading ? "Scanning…" : "Find categories"}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={handleFromProducts}
          disabled={loading}
          className="gap-2"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <PackageSearch className="w-4 h-4" />}
          From product names
        </Button>
      </form>

      {result && (
        <div className="flex items-center gap-3 border border-border rounded-lg px-3 py-2 text-sm">
          <div className="flex items-center gap-2">
            <FileJson className="w-4 h-4 text-muted-foreground" />
            <span>
              {result.file ? (
                <>
                  Written to <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{result.file}</code>
                </>
              ) : (
                "Lookup complete"
              )}
            </span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={downloadJson}
            disabled={loading}
          >
            <Download className="w-3.5 h-3.5" />
            Download JSON
          </Button>
        </div>
      )}

      {result?.keywordCounts?.length ? (
        <div className="space-y-2 border border-border rounded-lg p-4">
          <p className="text-[11px] font-medium text-muted-foreground">
            Common keywords across product names{result.sampled ? ` (${result.sampled} products)` : ""}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {result.keywordCounts.map((k) => (
              <span key={k.keyword} className="rounded-full bg-muted px-2 py-0.5 text-[11px]">
                {k.keyword} <span className="text-muted-foreground">×{k.count}</span>
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {result?.commonAttributes?.length ? (
        <div className="space-y-2 border border-border rounded-lg p-4">
          <p className="text-[11px] font-medium text-muted-foreground">
            Common attribute names across matched categor{result.categories?.length === 1 ? "y" : "ies"}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {result.commonAttributes.map((a) => (
              <span
                key={a.name}
                className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2 py-0.5 text-[11px]"
                title={a.label}
              >
                <span className="font-mono">{a.name}</span>
                <span className="text-muted-foreground">×{a.count}</span>
                {a.saleProp > 0 && (
                  <span className="rounded bg-[color:var(--star)]/10 px-1 text-[9px] font-medium">variant</span>
                )}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {result && (result.categories?.length ?? 0) === 0 && (
        <div className="border border-border rounded-lg p-4 text-sm text-muted-foreground">
          No categories matched those keywords.
        </div>
      )}

      {result && (result.categories?.length ?? 0) > 0 && (
        <div className="space-y-4">
          <p className="text-xs text-muted-foreground">
            {result.categories?.length} categor{result.categories?.length === 1 ? "y" : "ies"} shown
            of {result.totalMatched} matched
            {result.sampled ? ` · keywords extracted from ${result.sampled} product names` : ""} — keywords:{" "}
            {result.keywords?.join(", ")}
          </p>
          {result.categories!.map((cat) => (
            <div key={cat.id} className="border border-border rounded-lg p-4 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium">
                  {cat.label} <span className="text-xs text-muted-foreground">#{cat.id}</span>
                </span>
                {cat.matchedKeywords.map((k) => (
                  <span key={k} className="rounded-full bg-accent/10 px-2 py-0.5 text-[10px] text-accent">
                    {k}
                  </span>
                ))}
              </div>

              {cat.attributes.length === 0 ? (
                <p className="text-xs text-muted-foreground">No attributes returned.</p>
              ) : (
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-muted-foreground">
                      <th className="py-1 pr-2 font-medium">Attribute</th>
                      <th className="py-1 pr-2 font-medium">Label</th>
                      <th className="py-1 pr-2 font-medium">Type</th>
                      <th className="py-1 pr-2 font-medium">Req</th>
                      <th className="py-1 font-medium">Options</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cat.attributes.map((a) => (
                      <tr key={a.name} className="border-t border-border/60 align-top">
                        <td className="py-1.5 pr-2 font-mono text-[11px]">{a.name}</td>
                        <td className="py-1.5 pr-2 text-muted-foreground">{a.label}</td>
                        <td className="py-1.5 pr-2 text-muted-foreground">{a.input_type}</td>
                        <td className="py-1.5 pr-2">
                          {a.is_sale_prop === 1 ? (
                            <span className="rounded bg-[color:var(--star)]/10 px-1.5 py-0.5 text-[10px] font-medium">
                              variant
                            </span>
                          ) : a.is_mandatory === 1 ? (
                            <span className="rounded bg-muted px-1.5 py-0.5 text-[10px]">required</span>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="py-1.5">
                          {a.options.length === 0 ? (
                            <span className="text-muted-foreground">free text</span>
                          ) : (
                            <details>
                              <summary className="cursor-pointer text-muted-foreground">
                                {a.options.length} option{a.options.length === 1 ? "" : "s"}
                                {a.is_sale_prop === 1 ? " · first: " + a.options[0] : ""}
                              </summary>
                              <div className="mt-1 flex flex-wrap gap-1">
                                {a.options.map((o) => (
                                  <span key={o} className="rounded bg-muted px-1.5 py-0.5 text-[10px]">
                                    {o}
                                  </span>
                                ))}
                              </div>
                            </details>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}