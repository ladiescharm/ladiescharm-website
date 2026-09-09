"use client";

import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Loader2, RefreshCw, Send, Trash2, Check, MessageCircle, X } from "lucide-react";
import { streamSse } from "./DarazSyncAllButton";
import { ProductCard } from "@/components/ui/ProductCard";
import type { Product } from "@/lib/types";

type ReviewCard = {
  darazId: string;
  message: string;
  previewPng: string | null;
  status: "asked" | "listed" | "discarded" | "error";
  product?: Product | null;
};

type StockRow = { darazId: string; name: string | null; from: number; to: number };
type RemovalRow = { darazId: string; listed: boolean; resolved?: "removed" | "kept" };

type StageState = { label: string; state: "pending" | "running" | "done"; note: string };

const STAGES = ["Flush", "Catalog", "Stock", "New Products", "Removals"];

/** Build a stage list from streamed step events. */
function applyStep(stages: StageState[], step: number, state: "running" | "done", note: string, forceLabel?: string): StageState[] {
  const next = stages.map((s) => ({ ...s }));
  for (let i = 0; i <= step && i < next.length; i++) {
    if (i < step) next[i].state = "done";
  }
  if (next[step]) {
    next[step].state = state;
    next[step].note = note;
    if (forceLabel) next[step].label = forceLabel;
  }
  return next;
}

export function DarazSyncModalButton() {
  const [open, setOpen] = React.useState(false);
  const [running, setRunning] = React.useState(false);
  const [done, setDone] = React.useState(false);
  const [syncError, setSyncError] = React.useState<string | null>(null);
  const [stages, setStages] = React.useState<StageState[]>(
    STAGES.map((label) => ({ label, state: "pending", note: "" }))
  );
  const [cards, setCards] = React.useState<ReviewCard[]>([]);
  const [stockChanges, setStockChanges] = React.useState<StockRow[]>([]);
  const [removals, setRemovals] = React.useState<RemovalRow[]>([]);
  const [chat, setChat] = React.useState<Record<string, { messages: { role: "ai" | "admin"; text: string }[]; input: string; busy: boolean }>>({});

  async function startSync() {
    if (running) return;
    setRunning(true);
    setDone(false);
    setSyncError(null);
    setCards([]);
    setStockChanges([]);
    setRemovals([]);
    setChat({});
    setStages(STAGES.map((label) => ({ label, state: "pending", note: "" })));

    try {
      await streamSse("/api/admin/products/sync-daraz", (e) => {
        if ("step" in e && typeof e.step === "number") {
          if (e.type === "step_start") {
            setStages((s) => applyStep(s, e.step!, "running", e.message ?? ""));
          } else if (e.type === "step_complete") {
            setStages((s) => applyStep(s, e.step!, "done", e.message ?? ""));
          } else if (e.type === "step_progress" && e.step === 3) {
            setStages((s) => applyStep(s, e.step!, "running", e.message ?? ""));
          }
          return;
        }
        if (e.type === "product") {
          if (!e.darazId) return;
          const darazId = e.darazId;
          setCards((prev) => [
            ...prev.filter((c) => c.darazId !== darazId),
            {
              darazId,
              message: e.message ?? "",
              previewPng: e.previewPng ?? null,
              status: (e.status as ReviewCard["status"]) ?? "asked",
              product: (e.product as Product | null) ?? null,
            },
          ]);
        } else if (e.type === "stock_change") {
          if (e.darazId) setStockChanges((prev) => [...prev, { darazId: e.darazId!, name: e.name ?? null, from: e.from ?? 0, to: e.to ?? 0 }]);
        } else if (e.type === "removal") {
          const removalId = e.darazId;
          if (removalId) setRemovals((prev) => [...prev, { darazId: removalId, listed: e.listed ?? false }]);
        }
      });
      setDone(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Daraz sync failed";
      setSyncError(msg);
      toast.error(msg);
    } finally {
      setRunning(false);
    }
  }

  /** Load previously-asked products (saved drafts) when the popup opens. */
  async function loadAskedCards() {
    try {
      const res = await fetch("/api/admin/products/daraz-asked");
      if (!res.ok) return;
      const data = (await res.json()) as { ok: boolean; cards?: Array<{ darazId: string; message?: string; previewPng?: string | null; status: string; product?: Product | null }> };
      const found = (data.cards ?? []).filter((c) => c.darazId);
      if (found.length > 0) {
        setCards((prev) => {
          const merged = new Map<string, ReviewCard>();
          for (const c of prev) merged.set(c.darazId, c);
          for (const c of found) merged.set(c.darazId, { ...c, message: c.message ?? "", previewPng: c.previewPng ?? null, status: "asked" as const, product: c.product ?? null });
          return [...merged.values()];
        });
      }
    } catch {
      // Opening the popup shouldn't fail — sync still works without preload.
    }
  }

  async function review(darazId: string, action: "list" | "discard" | "message" | "remove" | "keep", message?: string) {
    const res = await fetch("/api/admin/daraz/review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, darazId, message }),
    }).catch(() => null);
    if (!res?.ok) {
      toast.error("Review action failed");
      return null;
    }
    return res.json() as Promise<{
      ok: boolean;
      listed?: { id: number; slug: string } | null;
      discarded?: boolean;
      removed?: boolean;
      message?: string;
      previewPng?: string | null;
      error?: string | null;
    }>;
  }

  async function handleList(darazId: string) {
    const r = await review(darazId, "list");
    if (!r?.ok) return;
    setCards((prev) => prev.map((c) => (c.darazId === darazId ? { ...c, status: "listed" } : c)));
    toast.success(r.listed ? `Listed — /product/${r.listed.slug}` : "Listed");
  }

  async function handleDiscard(darazId: string) {
    const r = await review(darazId, "discard");
    if (!r?.ok) return;
    setCards((prev) => prev.map((c) => (c.darazId === darazId ? { ...c, status: "discarded" } : c)));
  }

  async function handleRemove(darazId: string) {
    const r = await review(darazId, "remove");
    if (!r?.ok) return;
    setRemovals((prev) => prev.map((r) => (r.darazId === darazId ? { ...r, resolved: "removed" } : r)));
    toast.success("Removed");
  }

  async function handleKeep(darazId: string) {
    await review(darazId, "keep");
    setRemovals((prev) => prev.map((r) => (r.darazId === darazId ? { ...r, resolved: "kept" } : r)));
  }

  async function sendChat(darazId: string) {
    const c = chat[darazId];
    const text = c?.input.trim();
    if (!text || c?.busy) return;
    setChat((prev) => ({
      ...prev,
      [darazId]: { ...(prev[darazId] ?? { messages: [], input: "" }), input: "", busy: true, messages: [...(prev[darazId]?.messages ?? []), { role: "admin" as const, text }] },
    }));
    const r = await review(darazId, "message", text);
    setChat((prev) => {
      const base = prev[darazId] ?? { messages: [], input: "" };
      return {
        ...prev,
        [darazId]: {
          ...base,
          input: "",
          busy: false,
          messages: r?.ok
            ? [...base.messages, { role: "ai" as const, text: r.message ?? "(no response)" }]
            : [...base.messages],
        },
      };
    });
    if (r?.listed) {
      setCards((prev) => prev.map((x) => (x.darazId === darazId ? { ...x, status: "listed" } : x)));
      toast.success(r.listed.slug ? `Listed — /product/${r.listed.slug}` : "Listed");
    } else if (r?.discarded) {
      setCards((prev) => prev.map((x) => (x.darazId === darazId ? { ...x, status: "discarded" } : x)));
    } else if (r?.previewPng) {
      setCards((prev) => prev.map((x) => (x.darazId === darazId ? { ...x, previewPng: r.previewPng! } : x)));
    }
  }

  const openChat = (darazId: string) =>
    setChat((prev) => ({ ...prev, [darazId]: prev[darazId] ?? { messages: [], input: "", busy: false } }));

  return (
    <Popover open={open} onOpenChange={(v) => { setOpen(v); if (v) loadAskedCards(); }}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2">
          <RefreshCw className="w-3.5 h-3.5" />
          Sync Daraz
        </Button>
      </PopoverTrigger>

      <PopoverContent align="start" className="w-[600px] max-h-[85dvh] overflow-hidden p-4 gap-3.5 flex flex-col">
        <PopoverHeader>
          <PopoverTitle>Daraz Sync</PopoverTitle>
          <PopoverDescription>
            {running && "Syncing Daraz catalog to the website — results appear below as they land."}
            {!running && !syncError && "New Findings shows every product awaiting your decision; Syncing runs the Daraz catalog import."}
            {syncError && "Sync stopped early — everything collected so far is still here."}
          </PopoverDescription>
        </PopoverHeader>

        <div className="flex-1 overflow-y-auto pr-1 space-y-6">
          {/* Syncing section */}
          <section>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold">Syncing</h3>
              <Button onClick={startSync} disabled={running} className="gap-2 h-8" size="sm">
                {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                {running ? "Syncing…" : "Sync Daraz"}
              </Button>
            </div>

            {syncError && (
              <div className="flex items-start gap-2 rounded-lg border border-destructive/50 bg-destructive/5 px-3 py-2 text-xs text-destructive mb-3">
                <X className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                <div>
                  <p className="font-medium">{syncError}</p>
                  <p className="text-muted-foreground mt-0.5">The server vanished mid-stream (Vercel timeouts). Results collected so far are shown below — press Sync Daraz to retry.</p>
                </div>
              </div>
            )}

            {/* Progress */}
            <div className="space-y-1.5">
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className={`h-full rounded-full bg-accent transition-all duration-500 ${running ? "animate-pulse" : ""}`}
                  style={{ width: `${(stages.filter((s) => s.state === "done").length / STAGES.length) * 100}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span className="flex items-center gap-1.5 truncate">
                  {running && <Loader2 className="w-3 h-3 shrink-0 animate-spin text-accent" />}
                  {stages.find((s) => s.state === "running")?.note || (running ? "Starting…" : "Idle — press Sync Daraz to begin")}
                </span>
                <span className="shrink-0 tabular-nums">
                  {stages.filter((s) => s.state === "done").length}/{STAGES.length}
                </span>
              </div>
            </div>

            {/* Stock changes */}
            {stockChanges.length > 0 && (
              <div className="mt-4">
                <h4 className="text-xs font-semibold mb-2 text-muted-foreground">Stock updated ({stockChanges.length})</h4>
                <div className="rounded-xl border divide-y">
                  {stockChanges.map((s) => (
                    <div key={s.darazId} className="flex items-center gap-3 px-3 py-2 text-xs">
                      <span className="font-mono text-muted-foreground">#{s.darazId}</span>
                      <span className="flex-1 truncate">{s.name ?? "Product"}</span>
                      <span className="text-muted-foreground line-through">{s.from}</span>
                      <span className="text-success font-medium">→ {s.to}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Removals */}
            {removals.length > 0 && (
              <div className="mt-4">
                <h4 className="text-xs font-semibold mb-2 text-muted-foreground">Removed from Daraz ({removals.length})</h4>
                <div className="rounded-xl border divide-y">
                  {removals.map((r) => (
                    <div key={r.darazId} className="flex items-center gap-3 px-3 py-2 text-xs">
                      <span className="font-mono text-muted-foreground">#{r.darazId}</span>
                      <span className="flex-1 text-foreground/80">
                        {r.listed ? "Live on the website — remove it?" : "Never listed."}
                      </span>
                      {r.resolved ? (
                        <span className="text-muted-foreground">{r.resolved === "removed" ? "Removed ✓" : "Kept ✓"}</span>
                      ) : (
                        <div className="flex gap-1.5">
                          <Button size="sm" variant="outline" className="gap-1.5" onClick={() => handleRemove(r.darazId)}>
                            {running ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                            Remove
                          </Button>
                          <Button size="sm" variant="ghost" className="gap-1.5" onClick={() => handleKeep(r.darazId)}>
                            <Check className="w-3 h-3" />
                            Keep
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {!done && !syncError && (
              <p className="text-xs text-muted-foreground mt-4">
                Click Sync Daraz to pull the catalog — pending, new and previously-asked products all end up in New Findings.
              </p>
            )}
          </section>

          {/* New Findings section */}
          <section>
            <h3 className="text-sm font-semibold mb-3">New Findings ({cards.length})</h3>

            {cards.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">
                {running ? "Waiting for findings…" : "Nothing here yet — press Sync Daraz to find products needing a decision."}
              </p>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {cards.map((c) => {
                  const isChatOpen = Boolean(chat[c.darazId]);
                  const withProduct = Boolean(c.product) && c.status === "asked";
                  if (withProduct) {
                    return (
                      <ProductCard
                        product={c.product!}
                        href={`/admin/products/daraz/${c.darazId}`}
                        target="_blank"
                        preview
                        reviewSummary={{ average: 0, count: 0 }}
                      />
                    );
                  }
                  return (
                    <div key={c.darazId} className="rounded-xl border bg-card overflow-hidden">
                      <div className="flex gap-3 p-3">
                        {c.previewPng ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={c.previewPng} alt={`Draft preview ${c.darazId}`} className="w-20 h-20 object-cover rounded-lg ring-1 ring-foreground/10 shrink-0" />
                        ) : (
                          <div className="w-20 h-20 rounded-lg bg-muted shrink-0 grid place-items-center text-[10px] text-muted-foreground">{c.darazId}</div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-mono text-muted-foreground">#{c.darazId}</span>
                            <span className={`text-[10px] font-medium rounded-full px-2 py-0.5 ${c.status === "listed" ? "bg-success/10 text-success" :
                                c.status === "discarded" ? "bg-muted text-muted-foreground" :
                                  c.status === "error" ? "bg-destructive/10 text-destructive" :
                                    "bg-accent-light text-accent-deep"
                              }`}>
                              {c.status}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-foreground/90 line-clamp-3">{c.message}</p>
                        </div>
                      </div>
                      {(c.status === "asked" || c.status === "error") && (
                        <div className="flex items-center gap-1.5 border-t px-3 py-2">
                          <Button size="sm" variant="default" onClick={() => handleList(c.darazId)} disabled={running}>
                            List It
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => handleDiscard(c.darazId)} disabled={running}>
                            Discard
                          </Button>
                          <Button size="sm" variant="ghost" className="ml-auto gap-1.5" onClick={() => { if (!isChatOpen) openChat(c.darazId); }}>
                            {isChatOpen ? <X className="w-3.5 h-3.5" /> : <MessageCircle className="w-3.5 h-3.5" />}
                            {isChatOpen ? "Close" : "Chat"}
                          </Button>
                        </div>
                      )}
                      {isChatOpen && (
                        <div className="border-t px-3 py-2 space-y-2">
                          <div className="max-h-40 overflow-y-auto space-y-1.5">
                            {chat[c.darazId].messages.length === 0 && (
                              <p className="text-[11px] text-muted-foreground">Ask the assistant to adjust this listing — same as WhatsApp.</p>
                            )}
                            {chat[c.darazId].messages.map((m, i) => (
                              <div key={i} className={`text-xs rounded-lg px-2 py-1.5 max-w-[85%] ${m.role === "admin" ? "ml-auto bg-accent text-white" : "bg-muted text-foreground/90"}`}>
                                {m.text}
                              </div>
                            ))}
                          </div>
                          <div className="flex gap-1.5">
                            <Input
                              className="h-8 text-xs"
                              placeholder="Message the assistant…"
                              value={chat[c.darazId].input}
                              disabled={chat[c.darazId].busy}
                              onChange={(e) => setChat((prev) => ({ ...prev, [c.darazId]: { ...(prev[c.darazId] ?? { messages: [], input: "", busy: false }), input: e.target.value } }))}
                              onKeyDown={(e) => { if (e.key === "Enter") sendChat(c.darazId); }}
                            />
                            <Button size="icon-sm" variant="default" onClick={() => sendChat(c.darazId)} disabled={chat[c.darazId].busy}>
                              <Send className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </PopoverContent>
    </Popover>
  );
}