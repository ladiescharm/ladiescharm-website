"use client";

import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Copy,
  Check,
  Upload,
  Loader2,
  ExternalLink,
  FileJson,
  Star,
  AlertTriangle,
} from "lucide-react";
import { importDarazReviews, type ImportResult } from "./actions";

type ReviewRow = {
  orderId: string | number;
  buyerName: string;
  productId: string | number;
  overallRating: number | null;
  productRating: number | null;
  comment: string;
  reviewImages: string[];
  created: string;
  sellerReply: string | null;
};

export function DarazImportTab() {
  const [SCRIPT, setScript] = React.useState("");
  React.useEffect(() => {
    fetch("/daraz-scripts/daraz-reviews.js")
      .then((r) => r.text())
      .then(setScript)
      .catch(() => setScript(""));
  }, []);

  const [copied, setCopied] = React.useState(false);
  const [reviews, setReviews] = React.useState<ReviewRow[]>([]);
  const [importing, setImporting] = React.useState(false);
  const [result, setResult] = React.useState<ImportResult | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  async function handleCopy() {
    await navigator.clipboard.writeText(SCRIPT);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    toast.success("Script copied to clipboard");
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setReviews([]);
    setResult(null);
    setError(null);

    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = JSON.parse(String(ev.target?.result));
        if (!Array.isArray(data)) {
          setError("File must contain a JSON array of reviews");
          return;
        }
        setReviews(data);
        toast.success(`Loaded ${data.length} review(s) from file`);
      } catch {
        setError("Invalid JSON file");
      }
    };
    reader.readAsText(file);
  }

  async function handleImport() {
    if (reviews.length === 0) return;
    setImporting(true);
    setResult(null);
    try {
      const res = await importDarazReviews(reviews);
      setResult(res);
      if (res.imported > 0) toast.success(`Imported ${res.imported} review(s)`);
      if (res.skipped > 0) toast.info(`Skipped ${res.skipped} duplicate(s)`);
      if (res.unmatched > 0) toast.warning(`${res.unmatched} review(s) didn't match any website product`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Import failed");
    } finally {
      setImporting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Instructions */}
      <div className="rounded-lg border border-border bg-background p-5 space-y-3">
        <h3 className="text-sm font-medium text-foreground">How to import Daraz reviews</h3>
        <ol className="text-sm text-muted-foreground space-y-2 list-decimal list-inside">
          <li>
            Go to{" "}
            <a
              href="https://sellercenter.daraz.pk/apps/review/management"
              target="_blank"
              rel="noopener noreferrer"
              className="text-rose-petal hover:underline inline-flex items-center gap-1"
            >
              Daraz Seller Center — Review Management
              <ExternalLink className="w-3 h-3" />
            </a>
          </li>
          <li>Open DevTools Console (F12 → Console tab)</li>
          <li>Paste the script below and press Enter</li>
          <li>A <code className="bg-muted px-1 rounded text-xs">daraz_reviews.json</code> file will download</li>
          <li>Upload that file below and click Import</li>
        </ol>
      </div>

      {/* Copy Script */}
      <div className="rounded-lg border border-border bg-background p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-medium text-foreground">Console Script</h3>
          <Button variant="outline" size="sm" onClick={handleCopy} className="gap-2">
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? "Copied!" : "Copy script"}
          </Button>
        </div>
        <pre className="bg-muted rounded-md p-3 text-xs overflow-x-auto max-h-40 leading-relaxed">
          <code>{SCRIPT}</code>
        </pre>
      </div>

      {/* Upload */}
      <div className="rounded-lg border border-border bg-background p-5 space-y-3">
        <h3 className="text-sm font-medium text-foreground">Upload JSON file</h3>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json"
          onChange={handleFileChange}
          className="hidden"
        />
        <Button
          variant="outline"
          onClick={() => fileInputRef.current?.click()}
          className="gap-2"
        >
          <Upload className="w-4 h-4" />
          Choose daraz_reviews.json
        </Button>

        {error && (
          <p className="text-sm text-destructive flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4" /> {error}
          </p>
        )}

        {reviews.length > 0 && (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {reviews.length} review(s) loaded. Preview:
            </p>
            <div className="max-h-64 overflow-y-auto space-y-2 border border-border rounded-md p-3">
              {reviews.slice(0, 20).map((r, i) => (
                <div key={i} className="flex items-start gap-3 text-xs">
                  <div className="flex items-center gap-0.5 shrink-0">
                    {Array.from({ length: 5 }, (_, j) => (
                      <Star
                        key={j}
                        className={`w-3 h-3 ${j < (r.overallRating ?? r.productRating ?? 0) ? "fill-amber-400 text-amber-400" : "text-muted"}`}
                      />
                    ))}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-foreground truncate">
                      {r.buyerName || "Anonymous"} — #{r.productId}
                    </p>
                    {r.comment && (
                      <p className="text-muted-foreground truncate">{r.comment}</p>
                    )}
                  </div>
                  <span className="text-muted-foreground shrink-0">
                    {r.reviewImages?.length ?? 0} img
                  </span>
                </div>
              ))}
              {reviews.length > 20 && (
                <p className="text-xs text-muted-foreground text-center">
                  …and {reviews.length - 20} more
                </p>
              )}
            </div>

            <Button onClick={handleImport} disabled={importing} className="gap-2">
              {importing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileJson className="w-4 h-4" />
              )}
              {importing ? "Importing..." : `Import ${reviews.length} review(s)`}
            </Button>
          </div>
        )}
      </div>

      {/* Result */}
      {result && (
        <div className="rounded-lg border border-border bg-background p-5 space-y-2 text-sm">
          <h3 className="font-medium text-foreground">Import Results</h3>
          <div className="flex gap-4 text-muted-foreground">
            <span className="text-green-600">{result.imported} imported</span>
            <span>{result.skipped} skipped (duplicates)</span>
            <span>{result.unmatched} unmatched (no website product)</span>
          </div>
          {result.errors.length > 0 && (
            <div className="mt-2 space-y-1">
              {result.errors.map((msg, i) => (
                <p key={i} className="text-xs text-destructive">{msg}</p>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
