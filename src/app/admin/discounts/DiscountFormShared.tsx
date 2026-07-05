"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Save, Tag, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  createDiscountCode,
  updateDiscountCode,
  getDiscountCodeActivationStats,
  type DiscountCodeInput,
  type DiscountType,
  type DiscountActivationMode,
} from "./actions";

// ── Small local layout helpers (mirrors ProductFormShared's, kept
// self-contained here since this form is otherwise independent) ───────────

function SectionHeading({ title, icon: Icon }: { title: string; icon?: React.ComponentType<{ className?: string }> }) {
  return (
    <div className="flex items-center gap-2.5 py-4 border-b border-border mb-6">
      {Icon && (
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
          <Icon className="h-3.5 w-3.5" />
        </span>
      )}
      <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">{title}</h2>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[220px_1fr] gap-6 items-start py-4 border-b border-border last:border-0">
      <div>
        <p className="text-sm font-medium text-foreground">{label}</p>
        {hint && <p className="text-xs text-muted-foreground mt-0.5">{hint}</p>}
      </div>
      <div>{children}</div>
    </div>
  );
}

function Segmented<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
}) {
  return (
    <div className="inline-flex items-center gap-0.5 rounded-md border border-border bg-muted/30 p-0.5">
      {options.map(opt => (
        <button
          key={opt.value}
          type="button"
          onClick={() => onChange(opt.value)}
          className={
            "rounded-[5px] px-2.5 py-1 text-xs font-medium transition-colors " +
            (value === opt.value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")
          }
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

// datetime-local inputs need "YYYY-MM-DDTHH:mm" with no timezone suffix;
// values from Postgres/Supabase are ISO strings with one, so convert both ways.
function toDatetimeLocal(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromDatetimeLocal(value: string): string | null {
  if (!value) return null;
  return new Date(value).toISOString();
}

export interface ExistingDiscountData {
  id: number;
  code: string;
  discountType: DiscountType;
  discountValue: number | null;
  minOrderValue: number | null;
  startDate: string;
  endDate: string | null;
  usageLimit: number | null;
  timesUsed: number;
  isActive: boolean;
  activationMode: DiscountActivationMode;
  eventWindowDays: number | null;
}

export function DiscountFormShared({ existingDiscount }: { existingDiscount?: ExistingDiscountData }) {
  const router = useRouter();
  const isEditMode = Boolean(existingDiscount);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [code, setCode] = useState(existingDiscount?.code ?? "");
  const [discountType, setDiscountType] = useState<DiscountType>(existingDiscount?.discountType ?? "percentage");
  const [discountValue, setDiscountValue] = useState<string>(
    existingDiscount?.discountValue != null ? String(existingDiscount.discountValue) : ""
  );
  const [minOrderValue, setMinOrderValue] = useState<string>(
    existingDiscount?.minOrderValue != null ? String(existingDiscount.minOrderValue) : ""
  );
  const [startDate, setStartDate] = useState<string>(
    toDatetimeLocal(existingDiscount?.startDate ?? new Date().toISOString())
  );
  const [endDate, setEndDate] = useState<string>(toDatetimeLocal(existingDiscount?.endDate ?? null));
  const [usageLimit, setUsageLimit] = useState<string>(
    existingDiscount?.usageLimit != null ? String(existingDiscount.usageLimit) : ""
  );
  const [isActive, setIsActive] = useState<boolean>(existingDiscount?.isActive ?? true);
  const [activationMode, setActivationMode] = useState<DiscountActivationMode>(
    existingDiscount?.activationMode ?? "fixed_duration"
  );
  const [eventWindowDays, setEventWindowDays] = useState<string>(
    existingDiscount?.eventWindowDays != null ? String(existingDiscount.eventWindowDays) : "30"
  );

  // Activation stats -- only meaningful once a code exists and is (or was)
  // event-based, so only fetched in edit mode.
  const [activationStats, setActivationStats] = useState<{ totalCount: number; activeCount: number } | null>(null);
  useEffect(() => {
    if (!existingDiscount) return;
    getDiscountCodeActivationStats(existingDiscount.id).then(result => {
      if (!result.error) setActivationStats({ totalCount: result.totalCount, activeCount: result.activeCount ?? 0 });
    });
  }, [existingDiscount]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!code.trim()) {
      toast.error("Code is required");
      return;
    }
    if (discountType !== "free_shipping" && !discountValue) {
      toast.error("Discount value is required for this type");
      return;
    }
    if (activationMode === "event_based" && !eventWindowDays) {
      toast.error("Event window (days) is required for event-based codes");
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: DiscountCodeInput = {
        code: code.trim(),
        discountType,
        discountValue: discountType === "free_shipping" ? null : Number(discountValue),
        minOrderValue: minOrderValue === "" ? null : Number(minOrderValue),
        startDate: fromDatetimeLocal(startDate) ?? new Date().toISOString(),
        endDate: fromDatetimeLocal(endDate),
        usageLimit: usageLimit === "" ? null : Number(usageLimit),
        isActive,
        activationMode,
        eventWindowDays: activationMode === "event_based" ? Number(eventWindowDays) : null,
      };

      const result =
        isEditMode && existingDiscount
          ? await updateDiscountCode(existingDiscount.id, payload)
          : await createDiscountCode(payload);

      if (result.error) throw new Error(result.error);
      toast.success(isEditMode ? "Discount code updated" : "Discount code created");
      router.push("/admin/discounts");
      router.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Something went wrong";
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-12">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-foreground mb-1">
          {isEditMode ? "Edit Discount Code" : "Add Discount Code"}
        </h1>
        <p className="text-muted-foreground text-sm">
          {isEditMode ? "Update this discount code's rules." : "Create a new discount code for checkout."}
        </p>
      </div>

      {/* ── Code & Type ──────────────────────────────────────────────────── */}
      <div>
        <SectionHeading title="Code & Type" icon={Tag} />
        <div className="space-y-0">
          <Field label="Code" hint="Shoppers type this at checkout — always stored uppercase">
            <Input
              value={code}
              onChange={e => setCode(e.target.value.toUpperCase())}
              placeholder="e.g. SUMMER20"
              className="max-w-xs font-mono"
              required
            />
          </Field>
          <Field label="Discount Type">
            <Segmented
              value={discountType}
              onChange={setDiscountType}
              options={[
                { value: "percentage", label: "Percentage" },
                { value: "fixed_amount", label: "Fixed Amount" },
                { value: "free_shipping", label: "Free Shipping" },
              ]}
            />
          </Field>
          {discountType !== "free_shipping" && (
            <Field
              label="Discount Value"
              hint={discountType === "percentage" ? "e.g. 20 for 20% off the order" : "Amount taken off, in Rs."}
            >
              <Input
                type="number"
                min="0"
                step="0.01"
                value={discountValue}
                onChange={e => setDiscountValue(e.target.value)}
                className="max-w-xs"
                required
              />
            </Field>
          )}
        </div>
      </div>

      {/* ── Conditions ───────────────────────────────────────────────────── */}
      <div>
        <SectionHeading title="Conditions" />
        <div className="space-y-0">
          <Field label="Minimum Order Value" hint="Leave blank for no minimum">
            <Input
              type="number"
              min="0"
              step="0.01"
              value={minOrderValue}
              onChange={e => setMinOrderValue(e.target.value)}
              className="max-w-xs"
            />
          </Field>
          <Field label="Usage Limit" hint="Total redemptions allowed across all customers. Leave blank for unlimited">
            <Input
              type="number"
              min="0"
              step="1"
              value={usageLimit}
              onChange={e => setUsageLimit(e.target.value)}
              className="max-w-xs"
            />
          </Field>
          {isEditMode && (
            <Field label="Times Used" hint="Tracked as orders are placed with this code">
              <p className="text-sm text-foreground">{existingDiscount?.timesUsed ?? 0}</p>
            </Field>
          )}
        </div>
      </div>

      {/* ── Validity ─────────────────────────────────────────────────────── */}
      <div>
        <SectionHeading title="Validity" />
        <div className="space-y-0">
          <Field
            label="Validity Mode"
            hint={
              activationMode === "fixed_duration"
                ? "Same start/end window applies to every customer"
                : "Each customer's own countdown starts the first time they use this code"
            }
          >
            <Segmented
              value={activationMode}
              onChange={setActivationMode}
              options={[
                { value: "fixed_duration", label: "Fixed Duration" },
                { value: "event_based", label: "Event Based" },
              ]}
            />
          </Field>
          <Field label="Start Date" hint={activationMode === "event_based" ? "When the campaign starts accepting first-time uses" : undefined}>
            <Input
              type="datetime-local"
              value={startDate}
              onChange={e => setStartDate(e.target.value)}
              className="max-w-xs"
              required
            />
          </Field>
          <Field
            label="End Date"
            hint={
              activationMode === "event_based"
                ? "Campaign stops accepting new first-time uses after this date. Leave blank to run indefinitely"
                : "Leave blank for no expiry"
            }
          >
            <Input type="datetime-local" value={endDate} onChange={e => setEndDate(e.target.value)} className="max-w-xs" />
          </Field>
          {activationMode === "event_based" && (
            <Field label="Event Window (days)" hint="Days each customer has to use the code, counted from their own first use">
              <Input
                type="number"
                min="1"
                step="1"
                value={eventWindowDays}
                onChange={e => setEventWindowDays(e.target.value)}
                className="max-w-xs"
                required
              />
            </Field>
          )}
          <Field label="Active" hint="Inactive codes are rejected at checkout even before their end date">
            <label className="flex items-center gap-2 cursor-pointer">
              <Switch checked={isActive} onCheckedChange={setIsActive} />
              <span className="text-sm text-foreground">{isActive ? "Active" : "Inactive"}</span>
            </label>
          </Field>
          {isEditMode && activationMode === "event_based" && activationStats && (
            <Field label="Customer Activations" hint="How many customers have started their own window on this code">
              <div className="flex items-center gap-2 text-sm text-foreground">
                <Users className="h-3.5 w-3.5 text-muted-foreground" />
                {activationStats.activeCount} currently in-window / {activationStats.totalCount} total
              </div>
            </Field>
          )}
        </div>
      </div>

      {/* ── Actions ──────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-end gap-4 pt-4 border-t border-border">
        <button
          type="button"
          onClick={() => router.back()}
          disabled={isSubmitting}
          className="text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          Cancel
        </button>
        <Button type="submit" disabled={isSubmitting} size="sm">
          {isSubmitting ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Saving…
            </>
          ) : (
            <>
              <Save className="mr-2 h-4 w-4" />
              {isEditMode ? "Save Changes" : "Save Discount Code"}
            </>
          )}
        </Button>
      </div>
    </form>
  );
}
