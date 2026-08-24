"use client";

import { useState } from "react";
import { LoaderCircle, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type TestResponse = {
  darazId?: string;
  name?: string | null;
  sent_to?: string[];
  results?: Array<{ phone: string; ok: boolean; error?: string }>;
  error?: string;
};

/** Fires the exact sync "new product found" WhatsApp ask for one product. */
export function TestNewProductNotify() {
  const [darazId, setDarazId] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSend() {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/daraz/test-notify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ darazId: darazId.trim() || undefined }),
      });
      const data: TestResponse = await response.json();
      if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);

      for (const r of data.results ?? []) {
        if (r.ok) toast.success(`Sent to ${r.phone}`);
        else toast.error(`Failed for ${r.phone}: ${r.error}`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Test send failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Sends the exact &quot;new product found&quot; WhatsApp message the sync sends —
        rendered draft image + caption — without touching sync state. Leave the
        id blank to use the first product in your Daraz catalog.
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="test-daraz-id">daraz_id (optional)</Label>
          <Input
            id="test-daraz-id"
            placeholder="e.g. 646870191"
            value={darazId}
            onChange={(e) => setDarazId(e.target.value)}
            className="w-[220px]"
          />
        </div>
        <Button onClick={handleSend} disabled={loading}>
          {loading ? (
            <LoaderCircle className="w-4 h-4 animate-spin" />
          ) : (
            <Send className="w-4 h-4" />
          )}
          Send test message
        </Button>
      </div>
    </div>
  );
}
