"use client";

import * as React from "react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Loader2,
  MessageCircle,
  Pencil,
  Send,
  ArrowLeft,
  CheckCircle2,
  Trash2,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Hash,
} from "lucide-react";
import Link from "next/link";
import type { Product } from "@/lib/types";
import router from "next/router";

export type Message = { role: "ai" | "admin"; text: string };

/** List It / Discard / Chat — rail beside the draft preview. */
export function DarazDraftActions({
  darazId,
  productName,
  initialMessages = [],
  onPreviewUpdate,
}: {
  darazId: string;
  productName: string;
  initialMessages?: Message[];
  onPreviewUpdate?: (product: Product) => void;
}) {
  const [busy, setBusy] = React.useState<"list" | "discard" | "chat" | null>(null);
  const [chatOpen, setChatOpen] = React.useState(true);
  const [messages, setMessages] = React.useState<Message[]>(initialMessages);
  const [input, setInput] = React.useState("");
  const [listedSlug, setListedSlug] = React.useState<string | null>(null);
  const [discarded, setDiscarded] = React.useState(false);
  const messagesEndRef = React.useRef<HTMLDivElement>(null);

  // Auto-scroll to latest message
  React.useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function review(action: "list" | "discard" | "message", message?: string) {
    setBusy(action === "message" ? "chat" : action);
    const res = await fetch("/api/admin/daraz/review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, darazId, message }),
    }).catch(() => null);
    const r = res?.ok
      ? ((await res.json()) as {
        ok: boolean;
        listed?: { id: number; slug: string } | null;
        discarded?: boolean;
        message?: string;
        product?: Product | null;
        error?: string | null;
      })
      : null;
    setBusy(null);
    if (!r?.ok) {
      toast.error(r?.error ?? "Review action failed");
      return null;
    }
    return r;
  }

  async function handleList() {
    if (busy) return;
    const r = await review("list");
    if (!r?.ok) return;
    if (r.listed?.slug) {
      setListedSlug(r.listed.slug);
      toast.success("Listed — the draft is now live on the site");
    }
  }

  async function handleDiscard() {
    if (busy) return;
    const r = await review("discard");
    if (!r?.ok) return;
    setDiscarded(true);
    toast.success("Discarded — removed from the pipeline");
  }

  async function sendChat() {
    const text = input.trim();
    if (!text || busy) return;
    setInput("");
    setMessages((prev) => [...prev, { role: "admin", text }]);
    const r = await review("message", text);
    setMessages((prev) => [...prev, { role: "ai", text: r?.message ?? "(no response)" }]);
    if (r?.product) onPreviewUpdate?.(r.product);
    if (r?.listed?.slug) {
      setListedSlug(r.listed.slug);
      toast.success("Listed — the draft is now live on the site");
    } else if (r?.discarded) {
      setDiscarded(true);
    }
  }

  const done = listedSlug !== null || discarded;

  return (
    <aside className="w-full lg:w-96 shrink-0 flex flex-col lg:fixed lg:top-0 lg:right-0 lg:bottom-0 lg:z-30 bg-background border-l border-subtle overflow-hidden">

      {/* ── Header ── */}
      <div className="px-4 pt-4 pb-3 border-b border-subtle flex flex-col gap-2.5">
        {/* breadcrumb + id */}
        <div className="flex items-center justify-between">
          <Link
            href="/admin/products"
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="w-3 h-3" />
            Products
          </Link>
          <span className="inline-flex items-center gap-1 text-[10px] font-mono text-muted-foreground/70 bg-muted/30 border border-subtle px-1.5 py-0.5 rounded-sm">
            <Hash className="w-2.5 h-2.5" />
            {darazId}
          </span>
        </div>

        {/* product name */}
        <div className="flex items-start gap-2">
          <p className="text-sm font-semibold leading-snug line-clamp-2 flex-1 text-foreground">
            {productName}
          </p>
        </div>

        {/* status badges */}
        {listedSlug && (
          <div className="flex items-center gap-1.5 text-[11px] text-success bg-success/10 border border-success/20 rounded-md px-2.5 py-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>Live at <span className="font-medium">/product/{listedSlug}</span></span>
          </div>
        )}
        {discarded && (
          <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground bg-muted/30 border border-subtle rounded-md px-2.5 py-1.5">
            <Trash2 className="w-3.5 h-3.5 shrink-0" />
            <span>Discarded — removed from pipeline</span>
          </div>
        )}
      </div>

      {/* ── Review Actions ── */}
      <div className="px-4 py-3 border-b border-subtle flex flex-col gap-2">
        <p className="text-[10px] uppercase tracking-widest text-muted-foreground/60 font-medium">
          Review
        </p>
        <div className="grid grid-cols-3 gap-2">
          <Button
            onClick={() => router.push(`/admin/products/daraz/${darazId}/edit`)}
            size="sm"
            className="gap-1.5 h-8 text-xs px-2"
            variant="outline"
          >
            <Pencil className="w-3.5 h-3.5" />
            Edit manually
          </Button>
          <Button
            size="sm"
            onClick={handleList}
            disabled={busy !== null || done}
            className="gap-1.5 h-8 text-xs px-2"
          >
            {busy === "list" ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5" />
            )}
            List it
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={handleDiscard}
            disabled={busy !== null || done}
            className="gap-1.5 h-8 text-xs px-2 text-destructive/80 border-destructive/20 hover:bg-destructive/5 hover:text-destructive hover:border-destructive/40"
          >
            {busy === "discard" ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Trash2 className="w-3.5 h-3.5" />
            )}
            Discard
          </Button>
        </div>
      </div>

      {/* ── AI Chat ── */}
      <div className="flex flex-col flex-1 min-h-0">
        {/* chat header / toggle */}
        <button
          type="button"
          onClick={() => setChatOpen((v) => !v)}
          disabled={done}
          className="w-full px-4 py-2.5 flex items-center gap-2 border-b border-subtle hover:bg-muted/20 transition-colors disabled:opacity-50 disabled:pointer-events-none"
        >
          <Sparkles className="w-3.5 h-3.5 text-accent shrink-0" />
          <span className="text-xs font-medium text-foreground flex-1 text-left">
            AI Assistant
          </span>
          {messages.length > 0 && (
            <span className="text-[10px] font-mono text-muted-foreground bg-muted/40 border border-subtle px-1.5 py-0.5 rounded-sm">
              {messages.length}
            </span>
          )}
          {chatOpen ? (
            <ChevronUp className="w-3.5 h-3.5 text-muted-foreground" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />
          )}
        </button>

        {chatOpen && (
          <div className="flex-1 min-h-0 flex flex-col">
            {/* messages */}
            <div className="flex-1 overflow-y-auto px-3 py-3 space-y-2.5">
              {messages.length === 0 && (
                <div className="flex flex-col items-center justify-center h-full gap-3 py-8 text-center">
                  <div className="w-9 h-9 rounded-xl bg-accent/10 border border-accent/20 flex items-center justify-center">
                    <MessageCircle className="w-4 h-4 text-accent" />
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-relaxed max-w-[180px]">
                    Ask the assistant to adjust this listing. It can rewrite copy, then list or discard for you.
                  </p>
                </div>
              )}
              {messages.map((m, i) => (
                <div
                  key={i}
                  className={`flex gap-2 ${m.role === "admin" ? "flex-row-reverse" : "flex-row"}`}
                >
                  {/* avatar */}
                  <div
                    className={`w-5 h-5 rounded-full shrink-0 flex items-center justify-center text-[9px] font-bold mt-0.5 ${m.role === "admin"
                        ? "bg-accent text-white"
                        : "bg-muted border border-subtle text-muted-foreground"
                      }`}
                  >
                    {m.role === "admin" ? "A" : "AI"}
                  </div>
                  <div
                    className={`text-xs rounded-xl px-2.5 py-2 max-w-[80%] whitespace-pre-wrap leading-relaxed ${m.role === "admin"
                        ? "bg-accent text-white rounded-tr-sm"
                        : "bg-muted/50 border border-subtle text-foreground/90 rounded-tl-sm"
                      }`}
                  >
                    {m.text}
                  </div>
                </div>
              ))}
              {/* typing indicator */}
              {busy === "chat" && (
                <div className="flex gap-2">
                  <div className="w-5 h-5 rounded-full shrink-0 flex items-center justify-center text-[9px] font-bold mt-0.5 bg-muted border border-subtle text-muted-foreground">
                    AI
                  </div>
                  <div className="flex items-center gap-1.5 text-xs rounded-xl px-3 py-2 bg-muted/50 border border-subtle rounded-tl-sm">
                    <span className="flex gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/50 animate-bounce [animation-delay:0ms]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/50 animate-bounce [animation-delay:150ms]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/50 animate-bounce [animation-delay:300ms]" />
                    </span>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* input */}
            <div className="px-3 pb-3 pt-2 border-t border-subtle flex gap-1.5 shrink-0">
              <Input
                className="h-8 text-xs bg-muted/20 border-subtle focus-visible:ring-accent/30"
                placeholder="Message the assistant…"
                value={input}
                disabled={busy === "chat" || done}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    sendChat();
                  }
                }}
              />
              <Button
                size="icon-sm"
                onClick={sendChat}
                disabled={busy === "chat" || !input.trim() || done}
                className="shrink-0 size-8"
              >
                {busy === "chat" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
              </Button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}