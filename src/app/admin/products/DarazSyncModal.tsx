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
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Progress } from "@/components/ui/progress";
import { Loader2, RefreshCw, Send, Trash2, Check, MessageCircle, X, ExternalLink, ListChecks } from "lucide-react";
import { streamSse } from "./DarazSyncAllButton";
import type { DarazCardStatus, DarazReviewCard, Product } from "@/lib/types";

// ── Local state shapes ──────────────────────────────────────────────────────
// (Wire shape is DarazReviewCard from @/lib/types; this is its normalized —
// never-undefined — form once it lands in state.)
type ReviewCard = {
  darazId: string;
  message: string;
  previewPng: string | null;
  status: DarazCardStatus;
  product?: Product | null;
};

type StockRow = { darazId: string; name: string | null; from: number | null; to: number | null };
type RemovalRow = { darazId: string; listed: boolean; resolved?: "removed" | "kept" };
type ChatEntry = { messages: { role: "ai" | "admin"; text: string }[]; input: string; busy: boolean };
type StageState = { label: string; state: "pending" | "running" | "done"; note: string };

const STAGES = ["Flush", "Catalog", "Stock", "New Products", "Removals", "Re-surface"];

const STATUS_STYLE: Record<DarazCardStatus, string> = {
  asked: "bg-accent text-accent-foreground",
  listed: "bg-success/10 text-success",
  discarded: "bg-muted text-muted-foreground",
  error: "bg-destructive/10 text-destructive",
};

const EMPTY_CHAT: ChatEntry = { messages: [], input: "", busy: false };

/** Normalize a wire card (optional fields) into always-filled state. */
function toReviewCard(c: DarazReviewCard): ReviewCard {
  return {
    darazId: c.darazId,
    message: c.message ?? "",
    previewPng: c.previewPng ?? null,
    status: c.status,
    product: c.product ?? null,
  };
}

/** Build a stage list from streamed step events. */
function applyStep(stages: StageState[], step: number, state: "running" | "done", note: string): StageState[] {
  const next = stages.map((s) => ({ ...s }));
  for (let i = 0; i < step && i < next.length; i++) next[i].state = "done";
  if (next[step]) {
    next[step].state = state;
    next[step].note = note;
  }
  return next;
}

// ── Presentational pieces ───────────────────────────────────────────────────

function StatusBadge({ status }: { status: DarazCardStatus }) {
  return (
    <span className={`text-[10px] font-medium rounded-full px-2 py-0.5 shrink-0 ${STATUS_STYLE[status]}`}>
      {status}
    </span>
  );
}

function SyncProgress({
  running,
  pct,
  stages,
  syncError,
}: {
  running: boolean;
  pct: number;
  stages: StageState[];
  syncError: string | null;
}) {
  const doneCount = stages.filter((s) => s.state === "done").length;
  const runningNote = stages.find((s) => s.state === "running")?.note;

  return (
    <div className="space-y-1.5">
      <Progress value={Math.round(pct)} className={running ? "animate-pulse" : ""} />
      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1.5 truncate">
          {running && <Loader2 className="w-3 h-3 shrink-0 animate-spin text-primary" />}
          {runningNote || (running ? "Starting…" : syncError ? "Stopped — retry when ready" : "Idle — press Sync Daraz to begin")}
        </span>
        <span className="shrink-0 tabular-nums">{doneCount}/{STAGES.length}</span>
      </div>
    </div>
  );
}

function StockChangeRow({ row }: { row: StockRow }) {
  return (
    <div className="flex items-center gap-3 px-3 py-2 text-xs">
      <span className="font-mono text-muted-foreground shrink-0">#{row.darazId}</span>
      <span className="flex-1 truncate">{row.name ?? "Product"}</span>
      <span className="text-muted-foreground line-through">{row.from ?? "—"}</span>
      <span className="text-success font-medium">→ {row.to ?? "—"}</span>
    </div>
  );
}

function RemovalRowItem({ row, onRemove, onKeep }: { row: RemovalRow; onRemove: () => void; onKeep: () => void }) {
  return (
    <div className="flex items-center gap-3 px-3 py-2 text-xs">
      <span className="font-mono text-muted-foreground shrink-0">#{row.darazId}</span>
      <span className="flex-1 text-foreground/80">{row.listed ? "Live on the website — remove it?" : "Never listed."}</span>
      {row.resolved ? (
        <span className="text-muted-foreground">{row.resolved === "removed" ? "Removed ✓" : "Kept ✓"}</span>
      ) : (
        <div className="flex gap-1.5">
          <Button size="sm" variant="outline" className="gap-1.5" onClick={onRemove}>
            <Trash2 className="w-3 h-3" />
            Remove
          </Button>
          <Button size="sm" variant="ghost" className="gap-1.5" onClick={onKeep}>
            <Check className="w-3 h-3" />
            Keep
          </Button>
        </div>
      )}
    </div>
  );
}

function ChatThread({
  entry,
  onInput,
  onSend,
}: {
  entry: ChatEntry;
  onInput: (value: string) => void;
  onSend: () => void;
}) {
  return (
    <div className="border-t px-3 py-2 space-y-2">
      <div className="max-h-40 overflow-y-auto space-y-1.5">
        {entry.messages.length === 0 && (
          <p className="text-[11px] text-muted-foreground">Ask the assistant to adjust this listing — same as WhatsApp.</p>
        )}
        {entry.messages.map((m, i) => (
          <div
            key={i}
            className={`text-xs rounded-lg px-2 py-1.5 max-w-[85%] ${m.role === "admin" ? "ml-auto bg-primary text-primary-foreground" : "bg-muted text-foreground/90"}`}
          >
            {m.text}
          </div>
        ))}
      </div>
      <div className="flex gap-1.5">
        <Input
          className="h-8 text-xs"
          placeholder="Message the assistant…"
          value={entry.input}
          disabled={entry.busy}
          onChange={(e) => onInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") onSend(); }}
        />
        <Button size="icon-sm" variant="default" onClick={onSend} disabled={entry.busy}>
          {entry.busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
        </Button>
      </div>
    </div>
  );
}

function ReviewCardItem({
  card,
  running,
  chatEntry,
  onList,
  onDiscard,
  onToggleChat,
  onChatInput,
  onSendChat,
}: {
  card: ReviewCard;
  running: boolean;
  chatEntry: ChatEntry | undefined;
  onList: () => void;
  onDiscard: () => void;
  onToggleChat: () => void;
  onChatInput: (value: string) => void;
  onSendChat: () => void;
}) {
  const isChatOpen = Boolean(chatEntry);
  const thumbnail = card.product?.images[0] ?? card.previewPng;
  const title = card.product?.name ?? `Draft #${card.darazId}`;
  const actionable = card.status === "asked" || card.status === "error";

  return (
    <div className="rounded-xl border bg-card overflow-hidden">
      <div className="flex gap-3 p-3">
        {thumbnail ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={thumbnail} alt={title} className="w-16 h-16 object-cover rounded-lg ring-1 ring-foreground/10 shrink-0" />
        ) : (
          <div className="w-16 h-16 rounded-lg bg-muted shrink-0 grid place-items-center text-[10px] text-muted-foreground">
            #{card.darazId}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium truncate">{title}</span>
            <StatusBadge status={card.status} />
          </div>
          <p className="mt-1 text-xs text-muted-foreground line-clamp-2">{card.message}</p>
        </div>
        <a
          href={`/admin/products/daraz/${card.darazId}`}
          target="_blank"
          rel="noreferrer"
          className="text-muted-foreground hover:text-foreground shrink-0"
          title="Open full draft page"
        >
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      {actionable && (
        <div className="flex items-center gap-1.5 border-t px-3 py-2">
          <Button size="sm" variant="default" onClick={onList} disabled={running}>
            List It
          </Button>
          <Button size="sm" variant="outline" onClick={onDiscard} disabled={running}>
            Discard
          </Button>
          <Button size="sm" variant="ghost" className="ml-auto gap-1.5" onClick={onToggleChat}>
            {isChatOpen ? <X className="w-3.5 h-3.5" /> : <MessageCircle className="w-3.5 h-3.5" />}
            {isChatOpen ? "Close" : "Chat"}
          </Button>
        </div>
      )}

      {chatEntry && <ChatThread entry={chatEntry} onInput={onChatInput} onSend={onSendChat} />}
    </div>
  );
}

// ── Main component ──────────────────────────────────────────────────────────

export function DarazSyncModalButton() {
  const [open, setOpen] = React.useState(false);
  const [running, setRunning] = React.useState(false);
  const [done, setDone] = React.useState(false);
  const [syncedAt, setSyncedAt] = React.useState<Date | null>(null);
  const [syncError, setSyncError] = React.useState<string | null>(null);
  const [stages, setStages] = React.useState<StageState[]>(STAGES.map((label) => ({ label, state: "pending", note: "" })));
  const [cards, setCards] = React.useState<ReviewCard[]>([]);
  const [stockChanges, setStockChanges] = React.useState<StockRow[]>([]);
  const [removals, setRemovals] = React.useState<RemovalRow[]>([]);
  const [targetPct, setTargetPct] = React.useState(0);
  const [pct, setPct] = React.useState(0);
  const [chat, setChat] = React.useState<Record<string, ChatEntry>>({});

  // The bar glides toward the announced target (creeping slightly ahead while
  // a phase runs) so long loops like the 386-page catalog fetch still move.
  React.useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setPct((p) => {
        if (p >= 100) return 100;
        const cap = Math.min(100, targetPct + 3);
        const step = Math.max(0.4, (cap - p) * 0.12);
        return Math.min(cap, p + step);
      });
    }, 150);
    return () => clearInterval(id);
  }, [running, targetPct]);

  function updateCard(darazId: string, patch: Partial<ReviewCard>) {
    setCards((prev) => prev.map((c) => (c.darazId === darazId ? { ...c, ...patch } : c)));
  }

  function upsertCard(card: ReviewCard) {
    setCards((prev) => [...prev.filter((c) => c.darazId !== card.darazId), card]);
  }

  function patchChat(darazId: string, patch: Partial<ChatEntry> | ((entry: ChatEntry) => Partial<ChatEntry>)) {
    setChat((prev) => {
      const base = prev[darazId] ?? EMPTY_CHAT;
      const delta = typeof patch === "function" ? patch(base) : patch;
      return { ...prev, [darazId]: { ...base, ...delta } };
    });
  }

  async function startSync() {
    if (running) return;
    setRunning(true);
    setDone(false);
    setSyncedAt(null);
    setSyncError(null);
    setCards([]);
    setStockChanges([]);
    setRemovals([]);
    setChat({});
    setTargetPct(0);
    setPct(0);
    setStages(STAGES.map((label) => ({ label, state: "pending", note: "" })));

    try {
      await streamSse("/api/admin/products/sync-daraz", (e) => {
        // Fine-grained progress can ride alongside a step event (e.g. "page
        // 4/12 of the catalog fetch") or arrive on its own — apply it first,
        // then let the coarser step-fraction below raise the floor.
        if (typeof e.progress === "number") {
          setTargetPct((p) => Math.max(p, Math.min(100, e.progress!)));
        }
        if ("step" in e && typeof e.step === "number") {
          const step = e.step;
          if (e.type === "step_start") {
            setTargetPct((p) => Math.max(p, (step / STAGES.length) * 100));
            setStages((s) => applyStep(s, step, "running", e.message ?? ""));
          } else if (e.type === "step_complete") {
            setTargetPct((p) => Math.max(p, ((step + 1) / STAGES.length) * 100));
            setStages((s) => applyStep(s, step, "done", e.message ?? ""));
          } else if (e.type === "step_progress") {
            setStages((s) => applyStep(s, step, "running", e.message ?? ""));
          }
          return;
        }
        if (e.type === "product" && e.darazId) {
          upsertCard(toReviewCard(e as DarazReviewCard));
        } else if (e.type === "stock_change" && e.darazId) {
          setStockChanges((prev) => [...prev, { darazId: e.darazId!, name: e.name ?? null, from: e.from ?? 0, to: e.to ?? 0 }]);
        } else if (e.type === "removal" && e.darazId) {
          setRemovals((prev) => [...prev, { darazId: e.darazId!, listed: e.listed ?? false }]);
        }
      });
      setDone(true);
      setPct(100);
      setSyncedAt(new Date());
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
      const data = (await res.json()) as { ok: boolean; cards?: DarazReviewCard[] };
      const found = (data.cards ?? []).filter((c) => c.darazId).map(toReviewCard);
      if (found.length === 0) return;
      setCards((prev) => {
        const merged = new Map(prev.map((c) => [c.darazId, c]));
        for (const c of found) merged.set(c.darazId, c);
        return [...merged.values()];
      });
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
    updateCard(darazId, { status: "listed" });
    toast.success(r.listed ? `Listed — /product/${r.listed.slug}` : "Listed");
  }

  async function handleDiscard(darazId: string) {
    const r = await review(darazId, "discard");
    if (!r?.ok) return;
    updateCard(darazId, { status: "discarded" });
  }

  async function handleRemove(darazId: string) {
    const r = await review(darazId, "remove");
    if (!r?.ok) return;
    setRemovals((prev) => prev.map((row) => (row.darazId === darazId ? { ...row, resolved: "removed" } : row)));
    toast.success("Removed");
  }

  async function handleKeep(darazId: string) {
    await review(darazId, "keep");
    setRemovals((prev) => prev.map((row) => (row.darazId === darazId ? { ...row, resolved: "kept" } : row)));
  }

  async function sendChat(darazId: string) {
    const entry = chat[darazId];
    const text = entry?.input.trim();
    if (!text || entry?.busy) return;

    patchChat(darazId, (c) => ({ input: "", busy: true, messages: [...c.messages, { role: "admin", text }] }));
    const r = await review(darazId, "message", text);
    patchChat(darazId, (c) => ({
      busy: false,
      messages: r?.ok ? [...c.messages, { role: "ai", text: r.message ?? "(no response)" }] : c.messages,
    }));

    if (r?.listed) {
      updateCard(darazId, { status: "listed" });
      toast.success(r.listed.slug ? `Listed — /product/${r.listed.slug}` : "Listed");
    } else if (r?.discarded) {
      updateCard(darazId, { status: "discarded" });
    } else if (r?.previewPng) {
      updateCard(darazId, { previewPng: r.previewPng });
    }
  }

  const toggleChat = (darazId: string) =>
    setChat((prev) => {
      if (prev[darazId]) {
        const { [darazId]: _removed, ...rest } = prev;
        return rest;
      }
      return { ...prev, [darazId]: EMPTY_CHAT };
    });

  const changeCount = cards.length + stockChanges.length;

  return (
    <Popover open={open} onOpenChange={(v) => { setOpen(v); if (v) loadAskedCards(); }}>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2">
          <RefreshCw className="w-3.5 h-3.5" />
          Sync Daraz
        </Button>
      </PopoverTrigger>

      <PopoverContent align="start" className="w-160 max-h-[85dvh] overflow-hidden p-4 gap-3.5 flex flex-col">
        <PopoverHeader>
          <PopoverTitle>Daraz Sync</PopoverTitle>
          <PopoverDescription>
            {running && "Syncing Daraz catalog to the website — results appear below as they land."}
            {!running && !syncError && "Changes shows every product awaiting your decision; Syncing runs the Daraz catalog import."}
            {syncError && "Sync stopped early — everything collected so far is still here."}
          </PopoverDescription>
        </PopoverHeader>

        <div className="flex-1 overflow-y-auto pr-1 space-y-6">
          {/* Syncing section */}
          <section>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold">Syncing</h3>
                {!running && syncedAt && (
                  <span className="text-[11px] text-muted-foreground">
                    Synced at {syncedAt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                  </span>
                )}
              </div>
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

            <SyncProgress running={running} pct={pct} stages={stages} syncError={syncError} />

            {stockChanges.length > 0 && (
              <div className="mt-4">
                <h4 className="text-xs font-semibold mb-2 text-muted-foreground">Stock updated ({stockChanges.length})</h4>
                <div className="rounded-xl border divide-y">
                  {stockChanges.map((row) => <StockChangeRow key={row.darazId} row={row} />)}
                </div>
              </div>
            )}

            {removals.length > 0 && (
              <div className="mt-4">
                <h4 className="text-xs font-semibold mb-2 text-muted-foreground">Removed from Daraz ({removals.length})</h4>
                <div className="rounded-xl border divide-y">
                  {removals.map((row) => (
                    <RemovalRowItem key={row.darazId} row={row} onRemove={() => handleRemove(row.darazId)} onKeep={() => handleKeep(row.darazId)} />
                  ))}
                </div>
              </div>
            )}

            {!done && !syncError && (
              <p className="text-xs text-muted-foreground mt-4">
                Click Sync Daraz to pull the catalog — pending, new and previously-asked products all end up in Changes.
              </p>
            )}
          </section>

          {/* Changes section */}
          <section>
            <h3 className="flex items-center gap-1.5 text-sm font-semibold mb-3">
              <ListChecks className="w-4 h-4 text-muted-foreground" />
              Changes ({changeCount})
            </h3>

            {changeCount === 0 ? (
              <Empty>
                <EmptyHeader>
                  <EmptyTitle>
                    {running ? "Waiting for findings…" : "Nothing here yet — press Sync Daraz to find products needing a decision."}
                  </EmptyTitle>
                </EmptyHeader>
              </Empty>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {cards.map((card) => (
                  <ReviewCardItem
                    key={card.darazId}
                    card={card}
                    running={running}
                    chatEntry={chat[card.darazId]}
                    onList={() => handleList(card.darazId)}
                    onDiscard={() => handleDiscard(card.darazId)}
                    onToggleChat={() => toggleChat(card.darazId)}
                    onChatInput={(value) => patchChat(card.darazId, { input: value })}
                    onSendChat={() => sendChat(card.darazId)}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      </PopoverContent>
    </Popover>
  );
}
