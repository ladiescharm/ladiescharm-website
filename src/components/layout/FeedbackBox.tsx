"use client";

import { useState, useTransition } from "react";
import { Input } from "@/components/ui/input";
import { sendFeedback } from "@/app/actions/feedback";
import { toast } from "sonner";
import { Loader2, Send } from "lucide-react";

export function FeedbackBox() {
  const [message, setMessage] = useState("");
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const text = message.trim();
    if (!text) return;

    startTransition(async () => {
      const formData = new FormData();
      formData.set("message", text);
      const result = await sendFeedback(formData);
      if (result?.error) {
        toast.error(result.error);
        return;
      }
      toast.success("Thanks! Your message has been sent.");
      setMessage("");
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="flex w-full items-center gap-2"
      role="search"
      aria-label="Send feedback to the developer"
    >
      <Input
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        placeholder="Feedback for the developer…"
        disabled={isPending}
        className="h-9 flex-1 min-w-0 bg-white/10 border-white/15 text-white placeholder:text-white/40 focus-visible:ring-rose-petal"
      />
      <button
        type="submit"
        disabled={isPending || !message.trim()}
        aria-label="Send feedback"
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-rose-petal text-white hover:bg-velvet transition-colors disabled:opacity-50 disabled:pointer-events-none"
      >
        {isPending ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <Send className="w-4 h-4" />
        )}
      </button>
    </form>
  );
}