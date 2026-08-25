"use client";

import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Loader2, Search } from "lucide-react";

type Row = {
  daraz_id: number;
  status: string;
  listed_product_id: number | null;
  product_exists: boolean;
};

export function CheckListedIds() {
  const [running, setRunning] = React.useState(false);
  const [rows, setRows] = React.useState<Row[] | null>(null);

  async function handleCheck() {
    setRunning(true);
    setRows(null);
    try {
      const res = await fetch("/api/admin/playground/check-listed-ids", { method: "POST" });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? `HTTP ${res.status}`);
      setRows(d.rows ?? []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Check failed");
    } finally {
      setRunning(false);
    }
  }

  const stale = rows?.filter((r) => !r.product_exists) ?? [];

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <Button variant="outline" size="sm" onClick={handleCheck} disabled={running} className="gap-2">
          {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
          {running ? "Checking..." : "Check listed IDs"}
        </Button>
        {rows && (
          <span className="text-xs text-muted-foreground">
            {rows.length} listed ·{" "}
            <span className={stale.length > 0 ? "text-destructive font-medium" : ""}>
              {stale.length} without a live product
            </span>
          </span>
        )}
      </div>

      {rows && rows.length > 0 && (
        <div className="border border-border rounded-lg overflow-hidden max-h-96 overflow-y-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border bg-muted/50 text-left">
                <th className="px-3 py-1.5 font-medium">Daraz ID</th>
                <th className="px-3 py-1.5 font-medium">Status</th>
                <th className="px-3 py-1.5 font-medium">Linked product</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.daraz_id} className={`border-b border-border/60 last:border-0 ${!r.product_exists ? "bg-destructive/5" : ""}`}>
                  <td className="px-3 py-1.5 font-mono">{r.daraz_id}</td>
                  <td className="px-3 py-1.5">{r.status}</td>
                  <td className="px-3 py-1.5">
                    {!r.listed_product_id ? (
                      <span className="text-muted-foreground">No link recorded</span>
                    ) : r.product_exists ? (
                      <span className="text-green-700 dark:text-green-400">✓ #{r.listed_product_id}</span>
                    ) : (
                      <span className="text-destructive font-medium">✗ #{r.listed_product_id} deleted</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {rows && rows.length === 0 && (
        <p className="text-sm text-muted-foreground">No &quot;listed&quot; daraz_ids found.</p>
      )}
    </div>
  );
}
