"use client";

import React, { useState, useMemo, useRef, useEffect } from "react";
import Link from "next/link";
import type { ManualOrderRow } from "@/lib/types";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  createManualOrder,
  getManualOrderEmailPref,
  setManualOrderEmailPref,
} from "@/app/actions/manual-orders";
import { lookupCustomerByEmail } from "@/app/actions/custom-orders";
import { orderTotals } from "@/lib/discount-math";
import {
  calculateShippingCost,
  mergeShippingConfig,
  DEFAULT_COURIER_NOTES,
  PROVINCES,
  type ShippingConfig,
} from "@/lib/shipping";
import { toast } from "sonner";
import {
  Search,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Truck,
  Receipt,
  Gift,
  User,
  MapPin,
  Tag,
  Package,
  Loader2,
} from "lucide-react";

function createEmptyRow(): ManualOrderRow {
  return {
    id: Math.random().toString(36).substring(2, 9),
    name: "",
    price: "",
    quantity: "1",
    customText: "",
  };
}

function formatRs(amount: number) {
  return "Rs. " + Math.round(amount).toLocaleString("en-PK");
}

const num = (v: string) => (Number.isFinite(Number(v)) ? Number(v) : 0);

// Orders are always COD / pending / confirmed — see the merge spec. There is no
// status selector, so these are constants rather than state.
const PAYMENT_METHOD = "cod";
const PAYMENT_STATUS = "pending";
const ORDER_STATUS = "confirmed";

function SectionHeading({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <h2 className="text-sm font-semibold text-foreground flex items-center gap-2 border-b border-border/60 pb-3">
      {icon}
      {children}
    </h2>
  );
}

export function ManualOrderClient({
  shippingConfig: rawShippingConfig,
}: {
  shippingConfig: ShippingConfig;
}) {
  // The server already merged the saved settings over the defaults; merging again
  // is free and keeps a partial or legacy config from breaking the calculator.
  const shippingConfig = useMemo(
    () => mergeShippingConfig(rawShippingConfig),
    [rawShippingConfig]
  );

  const [isSearching, setIsSearching] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createdOrder, setCreatedOrder] = useState<{ orderNumber: string } | null>(null);
  const [lookupMessage, setLookupMessage] = useState<{
    type: "success" | "info" | "error";
    text: string;
  } | null>(null);

  // Customer details
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("Lahore");
  const [state, setState] = useState("Punjab");

  // Items grid
  const [items, setItems] = useState<ManualOrderRow[]>([createEmptyRow()]);

  // Money
  const [discountPercent, setDiscountPercent] = useState("0");
  const [manualShippingOverride, setManualShippingOverride] = useState<string | null>(null);

  // Total parcel weight drives the PostEx rate. Custom items have no product row
  // to read a weight from, so the admin supplies it. Never stored.
  const [parcelWeight, setParcelWeight] = useState("500");
  const [parcelUnit, setParcelUnit] = useState<"g" | "kg">("g");

  // Extras
  const [includeGiftItem, setIncludeGiftItem] = useState(false);
  const [giftItemName, setGiftItemName] = useState("");
  // Same default the checkout "Order Notes" box starts with, so the courier
  // instructions the shopper would have seen are already here and editable.
  const [notes, setNotes] = useState(DEFAULT_COURIER_NOTES);
  const [adminNotes, setAdminNotes] = useState("");
  const [sendEmail, setSendEmail] = useState(true);

  // Focus matrix: inputRefs.current[rowIndex][colIndex] — 0 = Name, 1 = Price, 2 = Qty
  const inputRefs = useRef<Array<Array<HTMLInputElement | null>>>([]);

  useEffect(() => {
    inputRefs.current = inputRefs.current.slice(0, items.length);
  }, [items]);

  useEffect(() => {
    getManualOrderEmailPref()
      .then(setSendEmail)
      .catch(() => {});
  }, []);

  const updateRow = (index: number, field: keyof ManualOrderRow, value: string) => {
    setItems((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      // Grow the grid as soon as the last row has a name or price.
      if (
        index === next.length - 1 &&
        (field === "name" || field === "price") &&
        value.trim() !== ""
      ) {
        next.push(createEmptyRow());
      }
      return next;
    });
  };

  const removeRow = (index: number) => {
    if (items.length <= 1) {
      setItems([createEmptyRow()]);
      return;
    }
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const addRow = () => {
    setItems((prev) => [...prev, createEmptyRow()]);
  };

  const focusCell = (rowIndex: number, colIndex: number) => {
    setTimeout(() => {
      const target = inputRefs.current[rowIndex]?.[colIndex];
      if (target) {
        target.focus();
        target.select();
      }
    }, 10);
  };

  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    rowIndex: number,
    colIndex: number
  ) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (colIndex < 2) {
        focusCell(rowIndex, colIndex + 1);
      } else {
        const nextRowIndex = rowIndex + 1;
        if (nextRowIndex >= items.length) {
          setItems((prev) => [...prev, createEmptyRow()]);
        }
        focusCell(nextRowIndex, 0);
      }
      return;
    }

    if (e.key === "ArrowUp" && rowIndex > 0) {
      e.preventDefault();
      focusCell(rowIndex - 1, colIndex);
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (rowIndex < items.length - 1) {
        focusCell(rowIndex + 1, colIndex);
      } else {
        setItems((prev) => [...prev, createEmptyRow()]);
        focusCell(rowIndex + 1, colIndex);
      }
    }
  };

  const handleLookup = async () => {
    if (!email.trim()) {
      toast.error("Please enter a customer email.");
      return;
    }
    setIsSearching(true);
    setLookupMessage(null);
    try {
      const res = await lookupCustomerByEmail(email);
      if (res.error) {
        setLookupMessage({ type: "error", text: res.error });
      } else if (res.found) {
        setLookupMessage({
          type: "success",
          text: "Customer profile found. Contact & shipping info loaded.",
        });
        if (res.name) setName(res.name);
        if (res.phone) setPhone(res.phone);
        if (res.address) setAddress(res.address);
        if (res.city) setCity(res.city);
        if (res.state) setState(res.state);
        // Only a stored custom inquiry carries a pre-filled item; the profile,
        // order-history and saved-address lookups have no item to suggest.
        if ("itemTitle" in res && res.itemTitle) {
          setItems([
            {
              ...createEmptyRow(),
              name: res.itemTitle,
              quantity: "1",
              customText: "customText" in res ? res.customText : "",
            },
          ]);
        }
      } else {
        setLookupMessage({
          type: "info",
          text: "No previous customer profile found. Enter details below.",
        });
      }
    } catch {
      toast.error("Error searching customer.");
    } finally {
      setIsSearching(false);
    }
  };

  // ---- Calculations ----
  const subtotal = useMemo(
    () =>
      items.reduce((sum, item) => {
        const p = parseFloat(item.price) || 0;
        const q = parseInt(item.quantity) || 0;
        return sum + p * q;
      }, 0),
    [items]
  );

  const requestedDiscount = useMemo(
    () => (subtotal * num(discountPercent)) / 100,
    [subtotal, discountPercent]
  );

  const billableWeightKg = useMemo(
    () => num(parcelWeight) * (parcelUnit === "g" ? 1 / 1000 : 1),
    [parcelWeight, parcelUnit]
  );

  const calculatedShippingCost = useMemo(() => {
    if (subtotal === 0) return 0;
    const breakdown = calculateShippingCost({
      cartSubtotal: subtotal,
      weightKg: billableWeightKg,
      destCity: city || "Lahore",
      destProvince: state || "Punjab",
      config: shippingConfig,
    });
    return breakdown.total;
  }, [subtotal, billableWeightKg, city, state, shippingConfig]);

  // A manual figure always wins over the calculated one, which is what makes the
  // override possible at all: createManualOrder stores the deliveryCharges number
  // this form sends (floored at zero) rather than repricing it, so the figure the
  // admin sees is the figure that lands in the order. The calculated default comes
  // from the latest saved PostEx settings passed in by the server page, not from
  // the hardcoded defaults in lib/shipping.
  const finalShippingCost =
    manualShippingOverride !== null ? num(manualShippingOverride) : calculatedShippingCost;
  const { discount: discountAmount, total: finalTotal } = orderTotals(
    subtotal,
    finalShippingCost,
    requestedDiscount
  );

  const resetForm = () => {
    setCreatedOrder(null);
    setEmail("");
    setName("");
    setPhone("");
    setAddress("");
    setCity("Lahore");
    setState("Punjab");
    setItems([createEmptyRow()]);
    setDiscountPercent("0");
    setManualShippingOverride(null);
    setParcelWeight("500");
    setParcelUnit("g");
    setIncludeGiftItem(false);
    setGiftItemName("");
    setNotes(DEFAULT_COURIER_NOTES);
    setAdminNotes("");
    setLookupMessage(null);
  };

  const handleSubmit = async () => {
    const validItems = items.filter((i) => i.name.trim() !== "" && (parseInt(i.quantity) || 0) > 0);
    if (validItems.length === 0) {
      toast.error("Please enter at least one item.");
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await createManualOrder({
        customerName: name,
        contactPhone: phone,
        contactEmail: email,
        address,
        city,
        state,
        notes,
        adminNotes,
        discountAmount,
        deliveryCharges: finalShippingCost,
        includeGiftItem,
        giftItemName,
        sendEmail,
        items: validItems.map((i) => ({
          name: i.name,
          price: parseFloat(i.price) || 0,
          quantity: parseInt(i.quantity) || 1,
          customText: i.customText,
        })),
      });

      if (res.error) {
        toast.error(res.error);
      } else {
        setCreatedOrder({ orderNumber: res.orderNumber ?? "" });
        toast.success("Order created successfully.");
      }
    } catch {
      toast.error("Failed to create order.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // ---- Success state ----
  if (createdOrder) {
    return (
      <div className="flex min-h-dvh flex-col">
        <AdminPageHeader title="Manual Order" subtitle="Order placed." />
        <div className="px-6 py-8 md:px-8">
          <div className="mx-auto flex max-w-md flex-col items-center gap-4 rounded-lg border border-border/60 p-12 text-center">
            <CheckCircle2 className="h-12 w-12 text-emerald-500" />
            <div>
              <p className="text-lg font-semibold">Order created successfully</p>
              <p className="text-sm text-muted-foreground">
                Order number:{" "}
                <span className="font-mono font-semibold text-foreground">
                  {createdOrder.orderNumber}
                </span>
              </p>
            </div>
            <div className="flex gap-3">
              <Button onClick={resetForm}>
                <Plus className="mr-2 h-4 w-4" /> Create another
              </Button>
              <Button asChild variant="outline">
                <Link href="/admin/orders">View orders</Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <AdminPageHeader
        title="Manual Order"
        subtitle="Place an order for a walk-in, stall, or custom-order customer without a catalog product."
        actions={
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSubmitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Receipt className="h-4 w-4" />
            )}
            Create Order
          </button>
        }
      />

      <div className="space-y-8 px-6 py-8 md:px-8">
        {/* Customer & delivery */}
        <section className="space-y-4">
          <SectionHeading icon={<User className="h-4 w-4 text-primary" />}>Customer Details</SectionHeading>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="mo-email">Email (for account lookup)</Label>
              <div className="flex gap-2">
                <Input
                  id="mo-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="customer@gmail.com"
                  className="flex-1"
                />
                <Button type="button" variant="outline" onClick={handleLookup} disabled={isSearching}>
                  <Search className="mr-2 h-4 w-4" />
                  {isSearching ? "Searching..." : "Look up"}
                </Button>
              </div>
              {lookupMessage && (
                <p
                  className={`flex items-center gap-1.5 text-xs ${
                    lookupMessage.type === "error"
                      ? "text-destructive"
                      : lookupMessage.type === "success"
                        ? "text-emerald-600"
                        : "text-muted-foreground"
                  }`}
                >
                  {lookupMessage.type === "error" ? (
                    <AlertCircle className="h-3.5 w-3.5" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  {lookupMessage.text}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label htmlFor="mo-name">Name *</Label>
              <Input
                id="mo-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Ayesha Khan"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="mo-phone">Phone *</Label>
              <Input
                id="mo-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0300 1234567"
              />
            </div>

            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="mo-address">Address *</Label>
              <Input
                id="mo-address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Stall # 12, Expo Center / Address"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="mo-city">City</Label>
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 shrink-0 text-muted-foreground" />
                <Input
                  id="mo-city"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Lahore"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="mo-state">Province</Label>
              <Select value={state} onValueChange={setState}>
                <SelectTrigger id="mo-state">
                  <SelectValue placeholder="Select province" />
                </SelectTrigger>
                <SelectContent>
                  {PROVINCES.map((p) => (
                    <SelectItem key={p} value={p}>
                      {p}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </section>

        {/* Items */}
        <section className="space-y-4">
          <div className="flex items-center justify-between border-b border-border/60 pb-3">
            <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
              <Tag className="h-4 w-4 text-primary" /> Order Items *
            </h2>
            <Button type="button" variant="outline" size="sm" onClick={addRow}>
              <Plus className="mr-2 h-4 w-4" /> Add item
            </Button>
          </div>

          <div className="space-y-2">
            {items.map((item, index) => (
              <div
                key={item.id}
                className="grid grid-cols-12 items-center gap-2 rounded-md border border-border/60 p-2"
              >
                <Input
                  ref={(el) => {
                    inputRefs.current[index] = inputRefs.current[index] || [];
                    inputRefs.current[index][0] = el;
                  }}
                  value={item.name}
                  onChange={(e) => updateRow(index, "name", e.target.value)}
                  onKeyDown={(e) => handleKeyDown(e, index, 0)}
                  placeholder="Item description"
                  aria-label={`Item ${index + 1} description`}
                  className="col-span-3"
                />
                <Input
                  ref={(el) => {
                    inputRefs.current[index] = inputRefs.current[index] || [];
                    inputRefs.current[index][1] = el;
                  }}
                  value={item.price}
                  onChange={(e) => updateRow(index, "price", e.target.value)}
                  onKeyDown={(e) => handleKeyDown(e, index, 1)}
                  type="number"
                  min="0"
                  step="any"
                  placeholder="Price"
                  aria-label={`Item ${index + 1} price`}
                  className="col-span-2"
                />
                <Input
                  ref={(el) => {
                    inputRefs.current[index] = inputRefs.current[index] || [];
                    inputRefs.current[index][2] = el;
                  }}
                  value={item.quantity}
                  onChange={(e) => updateRow(index, "quantity", e.target.value)}
                  onKeyDown={(e) => handleKeyDown(e, index, 2)}
                  type="number"
                  min="1"
                  placeholder="Qty"
                  aria-label={`Item ${index + 1} quantity`}
                  className="col-span-1"
                />
                <Input
                  value={item.customText ?? ""}
                  onChange={(e) => updateRow(index, "customText", e.target.value)}
                  placeholder="Customization (optional)"
                  aria-label={`Item ${index + 1} customization`}
                  className="col-span-5"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => removeRow(index)}
                  aria-label={`Remove item ${index + 1}`}
                  className="col-span-1"
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            ))}
          </div>

          <p className="text-xs text-muted-foreground">
            Press Enter to move across, or Arrow Up / Down to move between rows. A new row appears
            automatically.
          </p>
        </section>

        {/* Summary */}
        <section className="space-y-4">
          <SectionHeading icon={<Receipt className="h-4 w-4 text-primary" />}>Order Summary</SectionHeading>

          <div className="flex justify-end">
            <div className="w-full max-w-sm space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="tabular-nums">{formatRs(subtotal)}</span>
              </div>

              <div className="flex items-center justify-between gap-2">
                <Label className="text-muted-foreground">Discount (%):</Label>
                <Input
                  type="number"
                  min="0"
                  max="100"
                  value={discountPercent}
                  onChange={(e) => setDiscountPercent(e.target.value)}
                  aria-label="Discount percent"
                  className="h-8 w-20 text-right text-xs tabular-nums"
                />
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-emerald-600">
                  <span>Discount</span>
                  <span className="tabular-nums">-{formatRs(discountAmount)}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-3">
                <div className="flex items-center gap-2">
                  <Label className="whitespace-nowrap text-xs text-muted-foreground">
                    Parcel Weight:
                  </Label>
                  <Input
                    type="number"
                    step="any"
                    min="0"
                    value={parcelWeight}
                    onChange={(e) => setParcelWeight(e.target.value)}
                    aria-label="Parcel weight"
                    className="h-8 w-20 text-right text-xs font-semibold tabular-nums"
                  />
                  <Select value={parcelUnit} onValueChange={(v) => setParcelUnit(v as "g" | "kg")}>
                    <SelectTrigger className="h-8 w-20 shrink-0 text-xs" aria-label="Parcel weight unit">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="g">grams</SelectItem>
                      <SelectItem value="kg">kg</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center gap-2">
                  <Label className="whitespace-nowrap text-xs text-muted-foreground">
                    Shipping Fee (Rs.):
                  </Label>
                  <Input
                    type="number"
                    value={manualShippingOverride ?? String(calculatedShippingCost)}
                    onChange={(e) => setManualShippingOverride(e.target.value)}
                    aria-label="Shipping fee"
                    className="h-8 w-24 text-right text-xs font-semibold tabular-nums"
                  />
                </div>
              </div>

              <p className="text-right text-xs text-muted-foreground">
                <Package className="mr-1 inline h-3 w-3" />
                Billable weight: {billableWeightKg} kg
                {manualShippingOverride !== null && " · manual fee applied"}
              </p>

              <div className="flex justify-between border-t border-border/60 pt-2 text-base font-semibold">
                <span>Total</span>
                <span className="tabular-nums">{formatRs(finalTotal)}</span>
              </div>
            </div>
          </div>
        </section>

        {/* Extras */}
        <section className="space-y-4">
          <SectionHeading icon={<Gift className="h-4 w-4 text-primary" />}>Extras</SectionHeading>

          <div className="space-y-2">
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={includeGiftItem}
                onCheckedChange={(v) => setIncludeGiftItem(v === true)}
              />
              Include a free gift item with this order
            </label>
            {includeGiftItem && (
              <Input
                value={giftItemName}
                onChange={(e) => setGiftItemName(e.target.value)}
                placeholder="e.g. Free Beaded Bracelet"
                aria-label="Gift item name"
                className="max-w-sm"
              />
            )}
            {includeGiftItem && giftItemName.trim() !== "" && (
              <p className="text-xs text-muted-foreground">
                Added to the order at Rs. 0 and noted as a gift on the receipt.
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="mo-notes">Order Notes</Label>
            <Textarea
              id="mo-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Any special instructions for delivery..."
              rows={2}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="mo-admin-notes">Internal admin notes</Label>
            <Textarea
              id="mo-admin-notes"
              value={adminNotes}
              onChange={(e) => setAdminNotes(e.target.value)}
              placeholder="Not shown to the customer."
              rows={2}
            />
          </div>

          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={sendEmail}
              onCheckedChange={async (v) => {
                const next = v === true;
                setSendEmail(next);
                try {
                  await setManualOrderEmailPref(next);
                } catch {
                  toast.error("Could not save the email preference.");
                }
              }}
            />
            Send order confirmation email
          </label>
        </section>

        <div className="flex flex-wrap items-center gap-4 border-t border-border/60 pt-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <Receipt className="h-3.5 w-3.5" /> {PAYMENT_METHOD.toUpperCase()}
          </span>
          <span className="flex items-center gap-1.5">
            <Truck className="h-3.5 w-3.5" /> {ORDER_STATUS} · payment {PAYMENT_STATUS}
          </span>
          <span>Parcel weight is used for shipping only and is not saved.</span>
        </div>
      </div>
    </div>
  );
}
