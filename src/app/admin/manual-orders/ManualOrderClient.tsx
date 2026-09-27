"use client";

import React, { useState, useMemo, useRef, useEffect } from "react";
import Link from "next/link";
import type { ManualOrderRow } from "@/lib/types";
import { AdminPageHeader } from "@/components/admin/page-header";
import { Field, SectionHeading } from "@/components/ui/admin-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  Combobox,
  ComboboxInput,
  ComboboxContent,
  ComboboxList,
  ComboboxItem,
  ComboboxEmpty,
} from "@/components/ui/combobox";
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
import { formatPrice, toTitleCase } from "@/lib/utils";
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

const num = (v: string) => (Number.isFinite(Number(v)) ? Number(v) : 0);

// Orders are always COD / pending / confirmed — see the merge spec. There is no
// status selector, so these are constants rather than state.
const PAYMENT_METHOD = "cod";
const PAYMENT_STATUS = "pending";
const ORDER_STATUS = "confirmed";

/**
 * Searchable string picker — the same Combobox pattern AddressFormFields uses
 * for city/province at checkout, so this form's fields behave identically.
 */
function SearchSelect({
  id,
  items,
  value,
  onChange,
  placeholder,
  disabled,
  emptyText,
}: {
  id?: string;
  items: readonly string[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  emptyText?: string;
}) {
  return (
    <Combobox
      items={[...items]}
      value={value || null}
      onValueChange={(v) => onChange(v === null ? "" : String(v))}
      itemToStringLabel={(v) => toTitleCase(String(v))}
      itemToStringValue={(v) => String(v)}
    >
      <ComboboxInput id={id} placeholder={placeholder} disabled={disabled} className="h-10 w-full" />
      <ComboboxContent align="start">
        <ComboboxEmpty>{emptyText ?? "No matching option"}</ComboboxEmpty>
        <ComboboxList>
          {(item) => (
            <ComboboxItem key={item} value={item}>
              {toTitleCase(item)}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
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

  // Real delivery cities, fetched the same way the checkout/profile address
  // form does — keeps the typed city matching a PostEx-recognized rate bucket.
  const [cities, setCities] = useState<string[]>([]);
  const [citiesLoading, setCitiesLoading] = useState(true);
  useEffect(() => {
    fetch("/api/shipping/cities")
      .then((res) => res.json())
      .then((data) => {
        if (data.cities && Array.isArray(data.cities) && data.cities.length > 0) {
          setCities(data.cities);
        }
      })
      .catch(console.error)
      .finally(() => setCitiesLoading(false));
  }, []);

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

      <div className="space-y-12 px-6 py-8 md:px-8">
        {/* ── Customer Details ─────────────────────────────────────────────── */}
        <div>
          <SectionHeading title="Customer Details" icon={User} />
          <div className="space-y-0">
            <Field label="Email" hint="Look up a returning customer to fill in their saved details" stacked>
              <div className="flex max-w-md gap-2">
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
                  className={`mt-2 flex items-center gap-1.5 text-xs ${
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
            </Field>

            <Field label="Name *">
              <Input
                id="mo-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Ayesha Khan"
                className="max-w-md"
              />
            </Field>

            <Field label="Phone *">
              <Input
                id="mo-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0300 1234567"
                className="max-w-md"
              />
            </Field>

            <Field label="Address *">
              <Input
                id="mo-address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Stall # 12, Expo Center / Address"
                className="max-w-md"
              />
            </Field>

            <Field label="City" hint="Drives the PostEx shipping calculation below">
              <div className="flex max-w-md items-center gap-2">
                <MapPin className="h-4 w-4 shrink-0 text-muted-foreground" />
                <SearchSelect
                  id="mo-city"
                  items={cities}
                  value={city}
                  onChange={setCity}
                  placeholder={citiesLoading ? "Loading delivery cities…" : "Select a city"}
                  disabled={citiesLoading}
                  emptyText="No matching city"
                />
              </div>
            </Field>

            <Field label="Province">
              <div className="max-w-md">
                <SearchSelect
                  id="mo-state"
                  items={PROVINCES}
                  value={state}
                  onChange={setState}
                  placeholder="Select a province"
                />
              </div>
            </Field>
          </div>
        </div>

        {/* ── Order Items ──────────────────────────────────────────────────── */}
        <div>
          <SectionHeading
            title="Order Items *"
            icon={Tag}
            action={
              <button
                type="button"
                onClick={addRow}
                className="flex items-center gap-1.5 text-sm text-primary hover:text-primary/80 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" /> Add item
              </button>
            }
          />
          <div className="space-y-0">
            <Field
              label="Item Rows"
              hint="Press Enter to move across, or Arrow Up / Down to move between rows. A new row appears automatically."
              stacked
            >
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
            </Field>
          </div>
        </div>

        {/* ── Order Summary ────────────────────────────────────────────────── */}
        <div>
          <SectionHeading title="Order Summary" icon={Receipt} />
          <div className="space-y-0">
            <Field label="Discount %" hint="Applied to the items subtotal">
              <Input
                type="number"
                min="0"
                max="100"
                value={discountPercent}
                onChange={(e) => setDiscountPercent(e.target.value)}
                aria-label="Discount percent"
                className="h-9 w-24 tabular-nums"
              />
            </Field>

            <Field label="Parcel Weight" hint="Used to price PostEx shipping only — never saved on the order">
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  step="any"
                  min="0"
                  value={parcelWeight}
                  onChange={(e) => setParcelWeight(e.target.value)}
                  aria-label="Parcel weight"
                  className="h-9 w-24 tabular-nums"
                />
                <Select value={parcelUnit} onValueChange={(v) => setParcelUnit(v as "g" | "kg")}>
                  <SelectTrigger className="h-9 w-24 shrink-0 text-xs" aria-label="Parcel weight unit">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="g">grams</SelectItem>
                    <SelectItem value="kg">kg</SelectItem>
                  </SelectContent>
                </Select>
                <span className="text-xs text-muted-foreground">
                  <Package className="mr-1 inline h-3 w-3" />
                  {billableWeightKg} kg billable
                </span>
              </div>
            </Field>

            <Field
              label="Shipping Fee"
              hint={`Calculated from PostEx settings: ${formatPrice(calculatedShippingCost)}. Override if needed.`}
            >
              <Input
                type="number"
                value={manualShippingOverride ?? String(calculatedShippingCost)}
                onChange={(e) => setManualShippingOverride(e.target.value)}
                aria-label="Shipping fee"
                className="h-9 w-32 tabular-nums"
              />
              {manualShippingOverride !== null && (
                <p className="mt-1 text-xs text-muted-foreground">Manual fee applied</p>
              )}
            </Field>

            <Field label="Totals" stacked>
              <div className="ml-auto w-full max-w-sm space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span className="tabular-nums">{formatPrice(subtotal)}</span>
                </div>
                {discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-600">
                    <span>Discount</span>
                    <span className="tabular-nums">-{formatPrice(discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Shipping</span>
                  <span className="tabular-nums">{formatPrice(finalShippingCost)}</span>
                </div>
                <div className="flex justify-between border-t border-border/60 pt-2 text-base font-semibold">
                  <span>Total</span>
                  <span className="tabular-nums">{formatPrice(finalTotal)}</span>
                </div>
              </div>
            </Field>
          </div>
        </div>

        {/* ── Extras ────────────────────────────────────────────────────────── */}
        <div>
          <SectionHeading title="Extras" icon={Gift} />
          <div className="space-y-0">
            <Field
              label="Free Gift"
              hint="Added to the order at Rs. 0 and noted as a gift on the receipt"
              stacked
            >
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
                  className="mt-2 max-w-sm"
                />
              )}
            </Field>

            <Field label="Order Notes" hint="Shown to the courier and on the receipt">
              <Textarea
                id="mo-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Any special instructions for delivery..."
                rows={2}
                className="max-w-md"
              />
            </Field>

            <Field label="Internal Notes" hint="Not shown to the customer">
              <Textarea
                id="mo-admin-notes"
                value={adminNotes}
                onChange={(e) => setAdminNotes(e.target.value)}
                placeholder="Notes for staff only"
                rows={2}
                className="max-w-md"
              />
            </Field>

            <Field label="Confirmation Email">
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
            </Field>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 border-t border-border pt-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <Receipt className="h-3.5 w-3.5" /> {PAYMENT_METHOD.toUpperCase()}
          </span>
          <span className="flex items-center gap-1.5">
            <Truck className="h-3.5 w-3.5" /> {ORDER_STATUS} · payment {PAYMENT_STATUS}
          </span>
        </div>
      </div>
    </div>
  );
}
