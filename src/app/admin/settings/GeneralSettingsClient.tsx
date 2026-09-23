"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Zap, Trash2, Loader2, Mail, RefreshCw, ImageIcon } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "cn";
import { setAutoBookPostExSetting, setEmailTogglesSetting, clearPendingOrdersOlderThanOneHour, setDarazAskChannelSetting, savePackingChargeSetting, type DarazAskChannel } from "../actions";
import { EMAIL_CATEGORIES, EMAIL_CATEGORY_INFO, type EmailToggles } from "@/lib/email/categories";
import { Field, SectionHeading } from "@/components/ui/admin-form";

export function GeneralSettingsClient({ initialAutoBook, initialEmailToggles, initialDarazAskChannel, initialPackingCharge }: { initialAutoBook: boolean; initialEmailToggles: EmailToggles; initialDarazAskChannel: DarazAskChannel; initialPackingCharge: number }) {
  const [autoBook, setAutoBook] = useState(initialAutoBook);
  const [emailToggles, setEmailToggles] = useState(initialEmailToggles);
  const [darazAskChannel, setDarazAskChannel] = useState<DarazAskChannel>(initialDarazAskChannel);
  const [packingCharge, setPackingCharge] = useState(String(initialPackingCharge));
  const [isTogglingSetting, setIsTogglingSetting] = useState(false);
  const [togglingCategory, setTogglingCategory] = useState<string | null>(null);
  const [isClearingPending, setIsClearingPending] = useState(false);
  const [savingPackingCharge, setSavingPackingCharge] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [scan, setScan] = useState<{ bucketFiles: number; referenced: number; unused: string[] } | null>(null);
  const [selected, setSelected] = useState<string[]>([]);

  function toggleSelect(f: string) {
    setSelected((prev) => (prev.includes(f) ? prev.filter((x) => x !== f) : [...prev, f]));
  }

  async function handleAutoBookToggle() {
    const nextVal = !autoBook;
    setIsTogglingSetting(true);
    try {
      const res = await setAutoBookPostExSetting(nextVal);
      if (res.error) {
        toast.error("Failed to update Auto-Book setting.");
      } else {
        setAutoBook(nextVal);
        toast.success(nextVal ? "Auto-Book PostEx enabled" : "Auto-Book PostEx disabled");
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to update setting.");
    } finally {
      setIsTogglingSetting(false);
    }
  }

  async function handleEmailCategoryToggle(category: keyof EmailToggles) {
    const nextToggles = { ...emailToggles, [category]: !emailToggles[category] };
    setTogglingCategory(category);
    try {
      const res = await setEmailTogglesSetting(nextToggles);
      if (res.error) {
        toast.error("Failed to update email setting.");
      } else {
        setEmailToggles(nextToggles);
        toast.success(
          `${EMAIL_CATEGORY_INFO[category].label} ${nextToggles[category] ? "enabled" : "disabled"}`
        );
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to update setting.");
    } finally {
      setTogglingCategory(null);
    }
  }

  async function handleClearPendingOrders() {
    if (!confirm("Are you sure you want to clear all unconfirmed pending orders created more than 1 hour ago? Stock will be restored.")) return;
    setIsClearingPending(true);
    try {
      const res = await clearPendingOrdersOlderThanOneHour();
      if (res.error) {
        toast.error(res.error);
      } else {
        toast.success(
          res.count && res.count > 0
            ? `Successfully cleared ${res.count} pending order(s) older than 1 hour.`
            : "No pending orders older than 1 hour found."
        );
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to clear pending orders.");
    } finally {
      setIsClearingPending(false);
    }
  }

  async function handleDarazChannelChange(channel: DarazAskChannel) {
    setIsTogglingSetting(true);
    try {
      const res = await setDarazAskChannelSetting(channel);
      if (res.error) {
        toast.error("Failed to update Daraz ask channel.");
      } else {
        setDarazAskChannel(channel);
        toast.success(`Daraz asks go to ${channel === "web" ? "the web (sync modal)" : "WhatsApp"}`);
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to update setting.");
    } finally {
      setIsTogglingSetting(false);
    }
  }

  async function handleSavePackingCharge() {
    setSavingPackingCharge(true);
    try {
      const n = Number(packingCharge);
      const res = await savePackingChargeSetting(n);
      if (res.error) {
        toast.error(res.error);
      } else {
        setPackingCharge(String(res.amount));
        toast.success(`Packing charge set to Rs ${res.amount}`);
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to update setting.");
    } finally {
      setSavingPackingCharge(false);
    }
  }

  async function handleScanUnusedImages() {
    setScanning(true);
    try {
      const res = await fetch("/api/admin/unused-images", { method: "POST" });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setScan(data);
      setSelected(data.unused);
    } catch (err) {
      console.error(err);
      toast.error("Failed to scan for unused images.");
    } finally {
      setScanning(false);
    }
  }

  async function handleDeleteUnusedImages() {
    if (selected.length === 0) return;
    setDeleting(true);
    try {
      const res = await fetch("/api/admin/unused-images", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ delete: true, files: selected }),
      });
      if (!res.ok) throw new Error();
      await res.json();
      toast.success("Selected unused images deleted.");
      setIsDeleteOpen(false);
      await handleScanUnusedImages();
    } catch (err) {
      console.error(err);
      toast.error("Failed to delete unused images.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-2">
      <SectionHeading
        title="Order Fulfillment"
        icon={Zap}
        hint="Store-wide toggles that affect how new orders are handled."
      />
      <Field
        label="Auto-Book PostEx"
        hint="Automatically books the courier as soon as an order is confirmed or paid — instead of requiring a manual 'Book PostEx' click on each order."
      >
        <div className="flex items-center gap-3">
          <Switch
            checked={autoBook}
            onCheckedChange={handleAutoBookToggle}
            disabled={isTogglingSetting}
          />
          <span className="text-sm text-muted-foreground">
            {autoBook ? "Enabled" : "Disabled"}
          </span>
        </div>
      </Field>

      <Field
        label="Packing Charge (per order)"
        hint="Flat per-order packing cost deducted from profit in /admin/orders. Saved in store settings; defaults to Rs 20."
      >
        <div className="flex items-center gap-2">
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">Rs</span>
            <Input
              type="number"
              min={0}
              step={1}
              value={packingCharge}
              onChange={(e) => setPackingCharge(e.target.value)}
              className="max-w-27.5 pl-10"
              placeholder="20"
            />
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleSavePackingCharge}
            disabled={savingPackingCharge}
            className="gap-2 text-xs font-medium"
          >
            {savingPackingCharge && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{savingPackingCharge ? "Saving..." : "Save"}</span>
          </Button>
        </div>
      </Field>

      <Field
        label="Clear Pending Orders (>1h)"
        hint="Deletes abandoned checkout attempts sitting in 'pending' status for over 1 hour and restores their reserved inventory."
      >
        <Button
          variant="outline"
          size="sm"
          onClick={handleClearPendingOrders}
          disabled={isClearingPending}
          className="gap-2 text-xs font-medium text-destructive border-destructive/30 hover:bg-destructive/10"
        >
          {isClearingPending ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Trash2 className="w-3.5 h-3.5" />
          )}
          <span>{isClearingPending ? "Clearing..." : "Clear Orders Older Than 1 Hour"}</span>
        </Button>
      </Field>

      <SectionHeading
        title="Image Storage"
        icon={ImageIcon}
        hint="Scans the images bucket for files referenced by no table column, then optionally deletes them."
      />
      <Field
        label="Find unused images"
        hint="Lists images in storage that no product, variant, category, or other record points to."
      >
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleScanUnusedImages}
            disabled={scanning || deleting}
            className="gap-2 text-xs font-medium"
          >
            {scanning ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <ImageIcon className="w-3.5 h-3.5" />
            )}
            <span>{scanning ? "Scanning..." : "Find Unused Images"}</span>
          </Button>
          {selected.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsDeleteOpen(true)}
              disabled={scanning || deleting}
              className="gap-2 text-xs font-medium text-destructive border-destructive/30 hover:bg-destructive/10"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{deleting ? "Deleting..." : `Delete Selected (${selected.length})`}</span>
            </Button>
          )}
        </div>
        {scan && (
          <div className="mt-2 space-y-1 text-xs text-muted-foreground">
            <p>
              {scan.unused.length} unused. Uncheck any file you want to keep.
            </p>
            {scan.unused.length > 0 && (
              <div className="max-h-56 overflow-y-auto rounded-md border border-border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-10">
                        <Checkbox
                          checked={
                            scan.unused.length > 0 && selected.length === scan.unused.length
                              ? true
                              : selected.length > 0 && selected.length < scan.unused.length
                                ? "indeterminate"
                                : false
                          }
                          onCheckedChange={(checked) =>
                            setSelected(checked ? scan.unused : [])
                          }
                          aria-label="Select all unused images"
                        />
                      </TableHead>
                      <TableHead>File</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {scan.unused.map((f) => (
                      <TableRow
                        key={f}
                        className={cn(selected.includes(f) && "bg-muted/60")}
                      >
                        <TableCell>
                          <Checkbox
                            checked={selected.includes(f)}
                            onCheckedChange={() => toggleSelect(f)}
                            aria-label={`Select ${f}`}
                          />
                        </TableCell>
                        <TableCell className="font-mono text-xs">{f}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
        )}
      </Field>

      <AlertDialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {selected.length} unused image(s)?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the selected files from storage. This can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteUnusedImages}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <SectionHeading
        title="Daraz Sync"
        icon={RefreshCw}
        hint="Where newly discovered Daraz products are reviewed and approved."
      />
      <Field
        label="Ask channel"
        hint="WhatsApp sends new-product asks as quote-reply messages to your admin numbers. Web opens the sync modal on /admin/products where you list, discard, and chat with the AI in the browser."
      >
        <div className="flex items-center gap-3">
          <div className="flex rounded-md border border-border p-0.5">
            {(["whatsapp", "web"] as const).map((ch) => (
              <button
                key={ch}
                type="button"
                disabled={isTogglingSetting}
                onClick={() => handleDarazChannelChange(ch)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
                  darazAskChannel === ch
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {ch === "web" ? "Web" : "WhatsApp"}
              </button>
            ))}
          </div>
        </div>
      </Field>

      <SectionHeading
        title="Notifications"
        icon={Mail}
        hint="Independently toggle each transactional email the store sends."
      />
      {EMAIL_CATEGORIES.map((category) => {
        const info = EMAIL_CATEGORY_INFO[category];
        return (
          <Field key={category} label={info.label} hint={info.hint}>
            <div className="flex items-center gap-3">
              <Switch
                checked={emailToggles[category]}
                onCheckedChange={() => handleEmailCategoryToggle(category)}
                disabled={togglingCategory === category}
              />
              <span className="text-sm text-muted-foreground">
                {emailToggles[category] ? "Enabled" : "Disabled"}
              </span>
            </div>
          </Field>
        );
      })}
    </div>
  );
}