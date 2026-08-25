"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Boxes, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

type StockResponse = {
  checked?: number;
  updated?: Array<{ productId: number; darazId: string; name: string | null; from: number; to: number }>;
  not_in_catalog?: string[];
  error?: string;
};

/** Pushes live Daraz stock onto every website product linked via daraz_id. */
export function SyncStockButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleSync() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/daraz/sync-stock", { method: "POST" });
      const data: StockResponse = await res.json();
      if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);

      const updated = data.updated ?? [];
      if (updated.length === 0) {
        toast.success(`All ${data.checked ?? 0} linked product(s) already match Daraz stock`);
      } else {
        toast.success(`Updated stock on ${updated.length} product(s)`);
        for (const u of updated.slice(0, 5)) {
          toast.info(`${u.name ?? u.darazId}: ${u.from} → ${u.to}`);
        }
        if (updated.length > 5) toast.info(`…and ${updated.length - 5} more`);
        router.refresh();
      }
      if ((data.not_in_catalog?.length ?? 0) > 0) {
        toast.warning(`${data.not_in_catalog!.length} linked product(s) no longer exist on Daraz — run Sync Daraz to handle removal`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Stock sync failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Button variant="outline" size="sm" onClick={handleSync} disabled={loading} className="gap-2">
      {loading ? (
        <LoaderCircle className="w-4 h-4 animate-spin" />
      ) : (
        <Boxes className="w-4 h-4" />
      )}
      {loading ? "Syncing…" : "Sync Stock"}
    </Button>
  );
}
