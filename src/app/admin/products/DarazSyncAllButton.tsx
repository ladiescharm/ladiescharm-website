"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Loader2, RefreshCw } from "lucide-react";

type SseEvent = {
  type: "step_start" | "step_progress" | "step_complete" | "done" | "error";
  step?: number;
  message?: string;
  progress?: number;
};

async function streamSse(url: string, onEvent: (e: SseEvent) => void) {
  const res = await fetch(url, { method: "POST" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let doneData: Record<string, unknown> | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop()!;
    for (const line of lines) {
      if (!line.startsWith("data: ")) continue;
      try {
        const e = JSON.parse(line.slice(6)) as SseEvent & { data?: Record<string, unknown> };
        if (e.type === "done") doneData = e.data ?? null;
        else onEvent(e);
      } catch {}
    }
  }
  return doneData;
}

/**
 * One-click Daraz maintenance for the products page:
 * phase 1 syncs stock onto linked products, phase 2 runs the full
 * catalog sync. Live progress renders inside the button.
 */
export function DarazSyncAllButton() {
  const router = useRouter();
  const [running, setRunning] = React.useState(false);
  const [label, setLabel] = React.useState("");

  async function handleSync() {
    if (running) return;
    setRunning(true);
    toast.warning("Daraz sync started — don't close this tab until it finishes.");

    try {
      // Phase 1 — stock
      setLabel("Stock sync…");
      await streamSse("/api/admin/products/sync-stock", (e) => {
        if (e.type === "step_progress") setLabel(`Stock sync… ${e.progress ?? 0}%`);
      });

      // Phase 2 — full catalog
      setLabel("Catalog sync…");
      await streamSse("/api/admin/products/sync-daraz", (e) => {
        if (e.type === "step_progress" && e.step != null) {
          const steps = ["Catalog", "Compare", "AI Rewrite", "Notify"];
          const name = steps[e.step] ?? `Step ${e.step + 1}`;
          setLabel(`${name}… ${e.progress ?? 0}%`);
        } else if (e.type === "step_start" && e.step != null) {
          const steps = ["Catalog", "Compare", "AI Rewrite", "Notify"];
          setLabel(`${steps[e.step] ?? `Step ${e.step + 1}`}…`);
        }
      });

      toast.success("Daraz sync complete");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Daraz sync failed");
    } finally {
      setRunning(false);
      setLabel("");
    }
  }

  return (
    <>
      <Button variant="outline" size="sm" onClick={handleSync} disabled={running} className="gap-2">
        {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
        {running ? label : "Sync Daraz"}
      </Button>
      {running && (
        <span className="text-[11px] text-amber-600 font-medium">
          Don&apos;t close this tab until syncing finishes.
        </span>
      )}
    </>
  );
}
