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
  AlertTriangle,
} from "lucide-react";
import { importDarazSales, type SalesImportResult } from "@/app/admin/actions";

type SalesRow = {
  productId: string | number;
  productTitle?: string;
  unitsSold: number;
  orderCount?: number;
};


export function DarazSalesImportTab() {
  const [SCRIPT, setScript] = React.useState("");
  React.useEffect(() => {
    fetch("/daraz-scripts/daraz-sales.js")
      .then((r) => r.text())
      .then(setScript)
      .catch(() => setScript(""));
  }, []);

  const [copied, setCopied] = React.useState(false);
  const [sales, setSales] = React.useState<SalesRow[]>([]);
  const [importing, setImporting] = React.useState(false);
  const [result, setResult] = React.useState<SalesImportResult | null>(null);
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
    setSales([]);
    setResult(null);
    setError(null);

    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = JSON.parse(String(ev.target?.result));
        if (!Array.isArray(data)) {
          setError("File must contain a JSON array of { productId, unitsSold }");
          return;
        }
        setSales(data);
        toast.success(`Loaded ${data.length} product(s) from file`);
      } catch {
        setError("Invalid JSON file");
      }
    };
    reader.readAsText(file);
  }

  async function handleImport() {
    if (sales.length === 0) return;
    setImporting(true);
    setResult(null);
    try {
      const res = await importDarazSales(sales);
      setResult(res);
      if (res.imported > 0) toast.success(`Updated sales_count for ${res.imported} product(s)`);
      if (res.unmatched > 0) toast.warning(`${res.unmatched} product(s) didn't match any website product`);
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
        <h3 className="text-sm font-medium text-foreground">How to import Daraz sales (units sold)</h3>
        <ol className="text-sm text-muted-foreground space-y-2 list-decimal list-inside">
          <li>
            Go to{" "}
            <a
              href="https://sellercenter.daraz.pk"
              target="_blank"
              rel="noopener noreferrer"
              className="text-rose-petal hover:underline inline-flex items-center gap-1"
            >
              Daraz Seller Center
              <ExternalLink className="w-3 h-3" />
            </a>{" "}
            (orders page)
          </li>
          <li>Open DevTools Console (F12 → Console tab)</li>
          <li>Paste the script below and press Enter</li>
          <li>A <code className="bg-muted px-1 rounded text-xs">daraz_product_sales.json</code> file will download</li>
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
          Choose daraz_product_sales.json
        </Button>

        {error && (
          <p className="text-sm text-destructive flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4" /> {error}
          </p>
        )}

        {sales.length > 0 && (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {sales.length} product(s) loaded. Preview:
            </p>
            <div className="max-h-64 overflow-y-auto space-y-2 border border-border rounded-md p-3">
              {sales.slice(0, 20).map((r, i) => (
                <div key={i} className="flex items-center justify-between gap-3 text-xs">
                  <span className="text-foreground truncate">#{r.productId}</span>
                  <span className="text-muted-foreground shrink-0">{r.unitsSold} sold</span>
                </div>
              ))}
              {sales.length > 20 && (
                <p className="text-xs text-muted-foreground text-center">
                  …and {sales.length - 20} more
                </p>
              )}
            </div>

            <Button onClick={handleImport} disabled={importing} className="gap-2">
              {importing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileJson className="w-4 h-4" />
              )}
              {importing ? "Importing..." : `Import sales for ${sales.length} product(s)`}
            </Button>
          </div>
        )}
      </div>

      {/* Result */}
      {result && (
        <div className="rounded-lg border border-border bg-background p-5 space-y-2 text-sm">
          <h3 className="font-medium text-foreground">Import Results</h3>
          <div className="flex gap-4 text-muted-foreground">
            <span className="text-green-600">{result.imported} updated</span>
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
