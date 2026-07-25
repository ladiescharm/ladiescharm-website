"use client";

import { useRef, useTransition } from "react";
import { toast } from "sonner";
import { subscribeToNewsletter } from "@/app/actions/newsletter";
import { ShimmerButton } from "@/components/ui/ShimmerButton";

/**
 * The homepage "Stay in the Loop" section's own subscribe form — same
 * subscribeToNewsletter action and behavior as the footer's NewsletterForm,
 * just kept as a separate component so it can keep this section's own
 * pill-input + ShimmerButton styling instead of the footer's compact
 * dark-background styling.
 */
export function HomeNewsletterForm() {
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
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      className="mt-8 flex flex-col sm:flex-row gap-3 max-w-md mx-auto"
    >
      <input
        type="email"
        name="email"
        placeholder="Enter your email"
        required
        disabled={isPending}
        className="flex-1 px-5 py-3 rounded-full border border-border bg-white/80 text-sm focus:outline-none focus:ring-2 focus:ring-rose-petal/30 focus:border-rose-petal disabled:opacity-60"
      />
      <ShimmerButton type="submit" disabled={isPending}>
        {isPending ? "Subscribing…" : "Subscribe"}
      </ShimmerButton>
    </form>
  );
}
