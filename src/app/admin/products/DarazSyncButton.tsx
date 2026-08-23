"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

type SyncResponse = {
  total_ids?: number;
  pages?: number;
  new_ids?: string[];
  missing_ids?: string[];
  removals_asked_count?: number;
  notified_count?: number;
  already_known?: number;
  whatsapp_skipped?: boolean;
  error?: string;
};

/** Pulls the Daraz catalog, registers/asks about new products, and asks
 *  about removing ones that vanished — see /api/admin/daraz/sync-ids. */
export function DarazSyncButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleSync() {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/daraz/sync-ids", { method: "POST" });
      const data: SyncResponse = await response.json();
      if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);

      const newCount = data.new_ids?.length ?? 0;
      const missingCount = data.missing_ids?.length ?? 0;

      if (data.whatsapp_skipped) {
        toast.warning(
          `Synced ${data.total_ids} id(s) (${newCount} new) — but WhatsApp is not configured`
        );
      } else if (newCount === 0 && missingCount === 0) {
        toast.success(`Everything in sync — ${data.total_ids} daraz product(s), nothing new`);
      } else {
        const parts = [];
        if (newCount > 0) parts.push(`${newCount} new asked on WhatsApp`);
        if (missingCount > 0) parts.push(`${missingCount} removed-from-Daraz (removal yes/no asked)`);
        toast.success(`Synced ${data.total_ids} id(s) — ${parts.join(", ")}`);
        router.refresh();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Daraz sync failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Button variant="outline" onClick={handleSync} disabled={loading} className="gap-2">
      {loading ? (
        <LoaderCircle className="w-4 h-4 animate-spin" />
      ) : (
        <RefreshCw className="w-4 h-4" />
      )}
      {loading ? "Syncing…" : "Sync Daraz"}
    </Button>
  );
}
