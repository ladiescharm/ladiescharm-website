"use client";

import { useRef, useTransition } from "react";
import { toast } from "sonner";
import { subscribeToNewsletter } from "@/app/actions/newsletter";

export function NewsletterForm() {
  const [isPending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);

    startTransition(async () => {
      const result = await subscribeToNewsletter(formData);
      if (result.success) {
        toast.success("You're subscribed! Thanks for joining.");
        formRef.current?.reset();
      } else {
        toast.error(result.error || "Something went wrong — please try again.");
      }
    });
  };

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="flex">
      <input
        type="email"
        name="email"
        placeholder="Your email"
        required
        disabled={isPending}
        className="flex-1 px-3 py-2 text-sm bg-surface-inverse-foreground/10 border border-surface-inverse-foreground/10 rounded-l-lg text-surface-inverse-foreground placeholder:text-surface-inverse-foreground/40 focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-60"
      />
      <button
        type="submit"
        disabled={isPending}
        className="px-4 py-2 bg-primary text-primary-foreground text-sm font-medium rounded-r-lg hover:bg-primary-strong transition-colors disabled:opacity-60"
      >
        {isPending ? "..." : "Join"}
      </button>
    </form>
  );
}
