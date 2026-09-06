"use client";

import { useState, useTransition } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { sendFeedback } from "@/app/actions/feedback";
import { toast } from "sonner";
import { Loader2, Send } from "lucide-react";

export function FeedbackBox() {
  const [message, setMessage] = useState("");
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const openDetails = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const text = message.trim();
    if (!text) return;
    setOpen(true);
  };

  const handleSend = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    startTransition(async () => {
      const formData = new FormData();
      formData.set("message", message.trim());
      if (name.trim()) formData.set("name", name.trim());
      if (contact.trim()) formData.set("email", contact.trim());
      const result = await sendFeedback(formData);
      if (result?.error) {
        toast.error(result.error);
        return;
      }
      toast.success("Thanks! Your message has been sent.");
      setMessage("");
      setName("");
      setContact("");
      setOpen(false);
    });
  };

  return (
    <div className="w-full">
      <form
        onSubmit={openDetails}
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

      <Dialog open={open} onOpenChange={(next) => !next && setOpen(false)}>
        <DialogContent className="sm:max-w-sm bg-white p-6 gap-5">
          <DialogHeader>
            <DialogTitle className="text-charcoal">Send feedback</DialogTitle>
            <DialogDescription>
              Your message is ready to go. Add your name and email to hear back (optional).
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSend} className="space-y-4">
            <div className="rounded-lg bg-muted/50 border border-border p-3 text-sm text-foreground whitespace-pre-wrap max-h-32 overflow-y-auto">
              {message}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="feedback-name" className="text-xs font-medium text-charcoal">
                Name <span className="text-muted-foreground font-normal">(optional)</span>
              </Label>
              <Input
                id="feedback-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Jane Doe"
                disabled={isPending}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="feedback-email" className="text-xs font-medium text-charcoal">
                Email <span className="text-muted-foreground font-normal">(optional)</span>
              </Label>
              <Input
                id="feedback-email"
                type="email"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="you@example.com"
                disabled={isPending}
              />
            </div>

            <DialogFooter showCloseButton>
              <Button
                type="submit"
                disabled={isPending}
                className="bg-rose-petal hover:bg-velvet text-white gap-2 font-medium px-5"
              >
                {isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                {isPending ? "Sending…" : "Send message"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}