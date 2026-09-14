"use client";

import * as React from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Loader2,
  MessageCircle,
  Send,
  Sparkles,
} from "lucide-react";

export type Message = { role: "ai" | "admin"; text: string };

/** Chat panel that fills a shadcn Sheet. Owns the message thread + input; the parent supplies the actual AI call via onSend. */
export function ProductFormChat({
  productName,
  onSend,
  disabled = false,
  initialMessages = [],
  hasCloseButton = false,
}: {
  productName: string;
  /** history is the transcript BEFORE the new message (parent sends it to the AI for context). */
  onSend: (text: string, history: Message[]) => Promise<string | null>;
  disabled?: boolean;
  /** Prior AI/admin thread to seed the chat with (e.g. restored Daraz thread). */
  initialMessages?: Message[];
  /** True when rendered inside a Sheet with a top-right close button — reserves room for it. */
  hasCloseButton?: boolean;
}) {
  const [messages, setMessages] = React.useState<Message[]>(initialMessages);
  const [input, setInput] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const messagesEndRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy]);

  async function sendChat() {
    const text = input.trim();
    if (!text || busy || disabled) return;
    const history = [...messages];
    setInput("");
    setMessages(prev => [...prev, { role: "admin", text }]);
    setBusy(true);
    const reply = await onSend(text, history);
    setMessages(prev => [...prev, { role: "ai", text: reply ?? "(no response)" }]);
    setBusy(false);
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      {/* header */}
      <div className={`px-4 pt-3.5 pb-3 border-b border-subtle flex items-center justify-between gap-2 ${hasCloseButton ? "pr-10" : ""}`}>
        <p className="text-sm font-semibold leading-snug line-clamp-2 text-foreground">
          {productName || "New product"}
        </p>
        <Sparkles className="w-3.5 h-3.5 text-primary shrink-0" />
      </div>

      {messages.length > 0 && (
        <div className="flex items-center justify-center gap-1.5 py-1.5 border-b border-subtle bg-muted/20">
          <span className="text-[10px] font-medium text-muted-foreground">
            {messages.length} message{messages.length === 1 ? "" : "s"}
          </span>
        </div>
      )}

      <div className="flex flex-col flex-1 min-h-0">
          {/* messages */}
          <div className="flex-1 overflow-y-auto px-3 py-3 space-y-2.5">
            {messages.length === 0 && (
              <div className="flex flex-col items-center justify-center h-full gap-3 py-8 text-center">
                <div className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center">
                  <MessageCircle className="w-4 h-4 text-primary" />
                </div>
                <p className="text-[11px] text-muted-foreground leading-relaxed max-w-47.5">
                  Ask the assistant to fill or edit this product. It updates the form as you chat.
                </p>
              </div>
            )}
            {messages.map((m, i) => (
              <div key={i} className={`flex gap-2 ${m.role === "admin" ? "flex-row-reverse" : "flex-row"}`}>
                <div
                  className={`w-5 h-5 rounded-full shrink-0 flex items-center justify-center text-[9px] font-bold mt-0.5 ${
                    m.role === "admin" ? "bg-accent text-white" : "bg-muted border border-subtle text-muted-foreground"
                  }`}
                >
                  {m.role === "admin" ? "A" : "AI"}
                </div>
                <div
                  className={`text-xs rounded-xl px-2.5 py-2 max-w-[80%] whitespace-pre-wrap leading-relaxed ${
                    m.role === "admin"
                      ? "bg-accent text-white rounded-tr-sm"
                      : "bg-muted/50 border border-subtle text-foreground/90 rounded-tl-sm"
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}
            {busy && (
              <div className="flex gap-2">
                <div className="w-5 h-5 rounded-full shrink-0 flex items-center justify-center text-[9px] font-bold mt-0.5 bg-muted border border-subtle text-muted-foreground">
                  AI
                </div>
                <div className="flex items-center gap-1.5 text-xs rounded-xl px-3 py-2 bg-muted/50 border border-subtle rounded-tl-sm">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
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
              disabled={busy || disabled}
              onChange={e => setInput(e.target.value)}
              onKeyDown={e => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  sendChat();
                }
              }}
            />
            <Button
              size="icon-sm"
              onClick={sendChat}
              disabled={busy || !input.trim() || disabled}
              className="shrink-0 size-8"
            >
              {busy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
            </Button>
          </div>
        </div>
    </div>
  );
}