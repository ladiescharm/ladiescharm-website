"use client";

import React, { useState, useEffect, useRef, useId } from "react";
import type { ManualOrderRow } from "@/lib/types";
import { createStallOrder, StallOrderItemInput } from "./actions";
import { toast } from "sonner";
import {
  Store,
  Plus,
  Trash2,
  Download,
  Send,
  Keyboard,
  Receipt,
  User,
  MapPin,
  Truck,
  Tag,
  Gift,
  Loader2,
  RotateCcw,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";


function createEmptyRow(): ManualOrderRow {
  return {
    id: Math.random().toString(36).substring(2, 9),
    name: "",
    price: "",
    quantity: "1",
  };
}

function formatRs(amount: number) {
  return "Rs. " + Math.round(amount).toLocaleString("en-PK");
}

function stallNow(): number {
  return Date.now();
}

export function StallOrderClient() {
  const [customerName, setCustomerName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("Lahore");
  const [state, setState] = useState("Punjab");
  const [notes, setNotes] = useState("");

  const [deliveryPaidByCustomer, setDeliveryPaidByCustomer] = useState(true);
  const [deliveryCharges, setDeliveryCharges] = useState("200");
  const [discountPercent, setDiscountPercent] = useState("0");
  // Saved email preference — loaded once, lazily, no effect needed.
  const [sendEmail, setSendEmail] = useState(() => {
    try {
      return localStorage.getItem("stall_order_send_email_pref") === "true";
    } catch {
      return false;
    }
  });

  const [includeGift, setIncludeGift] = useState(false);
  const [giftItemName, setGiftItemName] = useState("");

  const [items, setItems] = useState<ManualOrderRow[]>([createEmptyRow()]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [lastSubmittedOrder, setLastSubmittedOrder] = useState<{
    orderNumber: string;
    customerName: string;
    total: number;
    itemsCount: number;
    receiptText: string;
  } | null>(null);

  // Focus Matrix Refs: inputRefs.current[rowIndex][colIndex]
  // colIndex: 0 = Name, 1 = Price, 2 = Quantity
  const inputRefs = useRef<Array<Array<HTMLInputElement | null>>>([]);

  // Save email preference when changed
  const handleSendEmailChange = (checked: boolean) => {
    setSendEmail(checked);
    try {
      localStorage.setItem("stall_order_send_email_pref", String(checked));
    } catch {
      // ignore
    }
  };

  // Helper to ensure inputRefs array length matches items length
  useEffect(() => {
    inputRefs.current = inputRefs.current.slice(0, items.length);
  }, [items]);

  // Ensure last row is empty or auto-add when typing in last row
  const updateRow = (index: number, field: keyof ManualOrderRow, value: string) => {
    setItems((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };

      // If user typed in the very last row, automatically append a new empty row
      if (index === next.length - 1 && (field === "name" || field === "price") && value.trim() !== "") {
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

  // Focus manager
  const focusCell = (rowIndex: number, colIndex: number) => {
    setTimeout(() => {
      const targetInput = inputRefs.current[rowIndex]?.[colIndex];
      if (targetInput) {
        targetInput.focus();
        targetInput.select();
      }
    }, 10);
  };

  // Excel Keyboard Navigation
  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    rowIndex: number,
    colIndex: number
  ) => {
    // 1. Shift + Enter -> Submit Order
    if (e.key === "Enter" && e.shiftKey) {
      e.preventDefault();
      handleSubmit();
      return;
    }

    // 2. Enter -> Move next (0 -> 1 -> 2 -> next row 0)
    if (e.key === "Enter") {
      e.preventDefault();
      if (colIndex < 2) {
        focusCell(rowIndex, colIndex + 1);
      } else {
        // At col 2 (Quantity) -> move to next row col 0
        const nextRowIndex = rowIndex + 1;
        if (nextRowIndex >= items.length) {
          // Append new row first
          setItems((prev) => [...prev, createEmptyRow()]);
          focusCell(nextRowIndex, 0);
        } else {
          focusCell(nextRowIndex, 0);
        }
      }
      return;
    }

    // 3. Up Arrow -> Move to cell above
    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (rowIndex > 0) {
        focusCell(rowIndex - 1, colIndex);
      }
      return;
    }

    // 4. Down Arrow -> Move to cell below
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (rowIndex < items.length - 1) {
        focusCell(rowIndex + 1, colIndex);
      } else {
        // Auto-add new row when pressing down on last row
        setItems((prev) => [...prev, createEmptyRow()]);
        focusCell(rowIndex + 1, colIndex);
      }
      return;
    }

    // 5. Left Arrow (when cursor at position 0)
    if (e.key === "ArrowLeft" && e.currentTarget.selectionStart === 0 && e.currentTarget.selectionEnd === 0) {
      if (colIndex > 0) {
        e.preventDefault();
        focusCell(rowIndex, colIndex - 1);
      }
      return;
    }

    // 6. Right Arrow (when cursor at end of input)
    if (
      e.key === "ArrowRight" &&
      e.currentTarget.selectionStart === e.currentTarget.value.length
    ) {
      if (colIndex < 2) {
        e.preventDefault();
        focusCell(rowIndex, colIndex + 1);
      }
      return;
    }
  };

  // Calculations
  const subtotal = items.reduce((sum, item) => {
    const p = parseFloat(item.price) || 0;
    const q = parseInt(item.quantity) || 0;
    return sum + p * q;
  }, 0);

  const numDelivery = deliveryPaidByCustomer ? parseFloat(deliveryCharges) || 0 : 0;
  const numDiscountPercent = Math.min(100, Math.max(0, parseFloat(discountPercent) || 0));
  const numDiscount = (subtotal * numDiscountPercent) / 100;
  const grandTotal = Math.max(0, subtotal + numDelivery - numDiscount);

  // Generate downloadable backup .txt receipt content
  const generateReceiptText = (
    orderNum: string,
    orderDate: Date,
    validItemsList: StallOrderItemInput[]
  ) => {
    const formattedDate = orderDate.toLocaleString("en-PK", {
      dateStyle: "full",
      timeStyle: "medium",
    });

    let text = `====================================================\n`;
    text += `LADIES CHARM - LIVE STALL ORDER RECEIPT\n`;
    text += `Order No: ${orderNum}\n`;
    text += `Date: ${formattedDate}\n`;
    text += `====================================================\n\n`;

    text += `CUSTOMER DETAILS:\n`;
    text += `Name:    ${customerName || "N/A"}\n`;
    text += `Phone:   ${contactPhone || "N/A"}\n`;
    text += `Email:   ${contactEmail || "N/A"}\n`;
    text += `Address: ${address || "N/A"}, ${city}, ${state}\n`;
    if (notes) text += `Notes:   ${notes}\n`;

    text += `\n----------------------------------------------------\n`;
    text += `ITEMS ORDERED:\n`;
    validItemsList.forEach((item, idx) => {
      const itemTot = item.price * item.quantity;
      text += `${idx + 1}. ${item.name} - Rs. ${item.price.toLocaleString()} x ${item.quantity} = Rs. ${itemTot.toLocaleString()}\n`;
    });

    text += `----------------------------------------------------\n`;
    text += `SUBTOTAL:         Rs. ${subtotal.toLocaleString()}\n`;
    text += `DELIVERY CHARGES: Rs. ${numDelivery.toLocaleString()} (${deliveryPaidByCustomer ? "Paid by Customer" : "Free Delivery / Paid by Us"})\n`;
    text += `DISCOUNT:         ${numDiscountPercent}% (Rs. ${numDiscount.toLocaleString()})\n`;
    text += `====================================================\n`;
    text += `TOTAL AMOUNT:     Rs. ${grandTotal.toLocaleString()}\n`;
    text += `PAYMENT STATUS:   PAID (Stall Direct Handover)\n`;
    text += `====================================================\n`;

    return text;
  };

  // Trigger local browser download of receipt text file
  const downloadReceipt = (filename: string, content: string) => {
    try {
      const element = document.createElement("a");
      const file = new Blob([content], { type: "text/plain;charset=utf-8" });
      element.href = URL.createObjectURL(file);
      element.download = filename;
      document.body.appendChild(element);
      element.click();
      document.body.removeChild(element);
    } catch (err) {
      console.error("Failed to download local copy of receipt:", err);
    }
  };

  const resetForm = () => {
    setCustomerName("");
    setContactPhone("");
    setContactEmail("");
    setAddress("");
    setNotes("");
    setDiscountPercent("0");
    setIncludeGift(false);
    setGiftItemName("");
    setItems([createEmptyRow()]);
  };

  const handleSubmit = async (now?: number) => {
    const orderTime = now ?? stallNow();
    if (!customerName.trim()) {
      toast.error("Please enter the customer's name.");
      return;
    }
    if (!contactPhone.trim()) {
      toast.error("Please enter the customer's contact phone number.");
      return;
    }
    if (!contactEmail.trim()) {
      toast.error("Please enter the customer's email address.");
      return;
    }
    if (!address.trim()) {
      toast.error("Please enter the delivery / stall address.");
      return;
    }

    const validItems: StallOrderItemInput[] = items
      .filter((i) => i.name.trim() !== "" && (parseFloat(i.price) || 0) >= 0)
      .map((i) => ({
        name: i.name.trim(),
        price: parseFloat(i.price) || 0,
        quantity: Math.max(1, parseInt(i.quantity) || 1),
      }));

    if (validItems.length === 0) {
      toast.error("Please enter at least one item with a valid product name.");
      return;
    }

    if (includeGift && giftItemName.trim() !== "") {
      validItems.push({
        name: `${giftItemName.trim()} (Gift)`,
        price: 0,
        quantity: 1,
      });
    }

    setIsSubmitting(true);

    try {
      const res = await createStallOrder({
        customerName: customerName.trim(),
        contactPhone: contactPhone.trim(),
        contactEmail: contactEmail.trim(),
        address: address.trim(),
        city: city.trim(),
        state: state.trim(),
        notes: notes.trim() || undefined,
        deliveryPaidByCustomer,
        deliveryCharges: numDelivery,
        discountAmount: numDiscount,
        sendEmail,
        items: validItems,
      });

      if (res.error || !res.success) {
        toast.error(`Order save failed: ${res.error || "Unknown error"}`);
        // Even if network/submit issue happens, download backup text file!
        const fallbackOrderNum = `STALL-BACKUP-${now}`;
        const receiptText = generateReceiptText(fallbackOrderNum, new Date(orderTime), validItems);
        downloadReceipt(`Stall_Order_Backup_${fallbackOrderNum}.txt`, receiptText);
        toast.info("A local backup copy of the order text file was downloaded.");
        setIsSubmitting(false);
        return;
      }

      // Successful order creation!
      toast.success(`Stall Order ${res.orderNumber} placed successfully!`);

      // Always download local text file receipt as per prompt requirement
      const receiptText = generateReceiptText(res.orderNumber!, new Date(orderTime), validItems);
      downloadReceipt(`Stall_Order_${res.orderNumber}.txt`, receiptText);

      setLastSubmittedOrder({
        orderNumber: res.orderNumber,
        customerName: customerName.trim(),
        total: grandTotal,
        itemsCount: validItems.length,
        receiptText,
      });

      resetForm();
    } catch (err) {
      toast.error("An unexpected error occurred while placing order.");
      console.error(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const nameInputId = useId();
  const phoneInputId = useId();
  const emailInputId = useId();
  const addressInputId = useId();
  const cityInputId = useId();
  const stateInputId = useId();
  const discountInputId = useId();
  const deliveryChargeInputId = useId();
  const notesInputId = useId();
  const giftItemInputId = useId();

  return (
    <div className="px-6 py-8 max-w-6xl mx-auto space-y-8">
      {/* Top Banner Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border pb-6">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-primary/10 text-primary">
              <Store className="w-5 h-5" />
            </div>
            <h1 className="text-2xl font-bold text-foreground">Live Stall Order Portal</h1>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Quickly place stall orders without catalog products. Excel-like fast entry, local backup file download & email notification.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {lastSubmittedOrder && (
            <button
              type="button"
              onClick={() =>
                downloadReceipt(
                  `Stall_Order_${lastSubmittedOrder.orderNumber}.txt`,
                  lastSubmittedOrder.receiptText
                )
              }
              className="inline-flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-medium border border-border rounded-lg bg-background hover:bg-muted text-foreground transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Re-download Last Receipt ({lastSubmittedOrder.orderNumber})
            </button>
          )}

          <button
            type="button"
            onClick={() => handleSubmit()}
            disabled={isSubmitting}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground transition-colors disabled:opacity-50 cursor-pointer"
          >
            {isSubmitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            Place Stall Order <span className="text-[10px] opacity-80">(Shift + Enter)</span>
          </button>
        </div>
      </div>

      {/* Keyboard Shortcuts Hint Bar */}
      <div className="flex items-center gap-4 px-4 py-2.5 rounded-lg bg-muted/50 border border-border/60 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5 font-medium text-foreground">
          <Keyboard className="w-4 h-4 text-primary" /> Shortcuts:
        </span>
        <span><kbd className="px-1.5 py-0.5 rounded bg-background border text-[10px] font-mono">Enter</kbd> Next cell / row</span>
        <span><kbd className="px-1.5 py-0.5 rounded bg-background border text-[10px] font-mono">↑ ↓ ← →</kbd> Navigate grid</span>
        <span><kbd className="px-1.5 py-0.5 rounded bg-background border text-[10px] font-mono">Shift + Enter</kbd> Submit order</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Column: Customer & Delivery Details */}
        <div className="lg:col-span-4 divide-y divide-border/60">
          {/* Customer Info */}
          <div className="pb-6 space-y-3">
            <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
              <User className="w-4 h-4 text-primary" /> Customer Info
            </h2>

            <div>
              <Label htmlFor={nameInputId} className="text-xs font-medium">
                Customer Name <span className="text-destructive">*</span>
              </Label>
              <Input
                id={nameInputId}
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="e.g. Ayesha Khan"
                className="mt-1 h-9 text-xs"
              />
            </div>

            <div>
              <Label htmlFor={phoneInputId} className="text-xs font-medium">
                Contact Phone <span className="text-destructive">*</span>
              </Label>
              <Input
                id={phoneInputId}
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="e.g. 0300 1234567"
                className="mt-1 h-9 text-xs"
              />
            </div>

            <div>
              <Label htmlFor={emailInputId} className="text-xs font-medium">
                Customer Email <span className="text-destructive">*</span>
              </Label>
              <Input
                id={emailInputId}
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="e.g. customer@gmail.com"
                className="mt-1 h-9 text-xs"
              />
            </div>
          </div>

          {/* Address & Location */}
          <div className="py-6 space-y-3">
            <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
              <MapPin className="w-4 h-4 text-primary" /> Address & Location
            </h2>

            <div>
              <Label htmlFor={addressInputId} className="text-xs font-medium">
                Stall / Delivery Address <span className="text-destructive">*</span>
              </Label>
              <Input
                id={addressInputId}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Stall # 12, Expo Center / Address"
                className="mt-1 h-9 text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label htmlFor={cityInputId} className="text-xs font-medium">City</Label>
                <Input
                  id={cityInputId}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Lahore"
                  className="mt-1 h-9 text-xs"
                />
              </div>
              <div>
                <Label htmlFor={stateInputId} className="text-xs font-medium">State / Province</Label>
                <Input
                  id={stateInputId}
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  placeholder="Punjab"
                  className="mt-1 h-9 text-xs"
                />
              </div>
            </div>

            <div>
              <Label htmlFor={notesInputId} className="text-xs font-medium">Notes / Special Requests</Label>
              <Input
                id={notesInputId}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Handed over at stall #4..."
                className="mt-1 h-9 text-xs"
              />
            </div>
          </div>

          {/* Delivery & Options */}
          <div className="py-6 space-y-4">
            <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
              <Truck className="w-4 h-4 text-primary" /> Delivery & Options
            </h2>

            <div>
              <Label className="text-xs font-medium text-foreground block mb-2">
                Delivery Charges Payer
              </Label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDeliveryPaidByCustomer(true)}
                  className={`px-3 py-2 text-xs font-medium rounded-md border transition-all text-left ${
                    deliveryPaidByCustomer
                      ? "bg-primary/10 border-primary text-primary"
                      : "bg-background border-border text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Customer Pays
                </button>
                <button
                  type="button"
                  onClick={() => setDeliveryPaidByCustomer(false)}
                  className={`px-3 py-2 text-xs font-medium rounded-md border transition-all text-left ${
                    !deliveryPaidByCustomer
                      ? "bg-primary/10 border-primary text-primary"
                      : "bg-background border-border text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Free / We Pay
                </button>
              </div>
            </div>

            {deliveryPaidByCustomer && (
              <div>
                <Label htmlFor={deliveryChargeInputId} className="text-xs font-medium">Delivery Charges (Rs.)</Label>
                <Input
                  id={deliveryChargeInputId}
                  type="number"
                  min="0"
                  value={deliveryCharges}
                  onChange={(e) => setDeliveryCharges(e.target.value)}
                  className="mt-1 h-9 text-xs"
                />
              </div>
            )}

            <div className="pt-1">
              <label className="flex items-center gap-2.5 cursor-pointer text-xs font-medium text-foreground">
                <Checkbox
                  checked={sendEmail}
                  onCheckedChange={(checked) => handleSendEmailChange(!!checked)}
                />
                <span>Send order email confirmation to customer</span>
              </label>
              <p className="text-[11px] text-muted-foreground pl-6 mt-0.5">
                (Preference is saved for future stall orders)
              </p>
            </div>
          </div>

          {/* Gift Item (Optional) */}
          <div className="pt-6 space-y-3">
            <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
              <Gift className="w-4 h-4 text-primary" /> Gift Item
            </h2>

            <label className="flex items-center gap-2.5 cursor-pointer text-xs font-medium text-foreground">
              <Checkbox
                checked={includeGift}
                onCheckedChange={(checked) => {
                  const isChecked = !!checked;
                  setIncludeGift(isChecked);
                  if (!isChecked) setGiftItemName("");
                }}
              />
              <span>Include a free gift item with this order</span>
            </label>

            {includeGift && (
              <div>
                <Label htmlFor={giftItemInputId} className="text-xs font-medium">Gift Item Description</Label>
                <Input
                  id={giftItemInputId}
                  value={giftItemName}
                  onChange={(e) => setGiftItemName(e.target.value)}
                  placeholder="e.g. Free Beaded Bracelet"
                  className="mt-1 h-9 text-xs"
                />
                <p className="text-[11px] text-muted-foreground mt-1">
                  Added to the order at Rs. 0 and noted as a gift on the receipt.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Excel-style Item Grid & Summary */}
        <div className="lg:col-span-8 space-y-8">
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-border/60 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-primary" /> Item Entry Grid
                </h2>
                <p className="text-[11px] text-muted-foreground">
                  Enter items, prices & quantities. Press <kbd className="font-mono border px-1 rounded bg-muted">Enter</kbd> to move next.
                </p>
              </div>

              <button
                type="button"
                onClick={addRow}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-border rounded-lg bg-background hover:bg-muted text-foreground transition-colors"
              >
                <Plus className="w-3.5 h-3.5" /> Add Row
              </button>
            </div>

            {/* Grid Table */}
            <div className="overflow-x-auto border border-border rounded-md">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-muted/60 text-muted-foreground font-semibold border-b border-border">
                    <th className="py-2.5 px-3 w-[45%]">Product Name / Item Description</th>
                    <th className="py-2.5 px-3 w-[22%]">Price (Rs.)</th>
                    <th className="py-2.5 px-3 w-[15%]">Qty</th>
                    <th className="py-2.5 px-3 w-[15%] text-right">Total</th>
                    <th className="py-2.5 px-2 w-[3%]"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60 bg-background">
                  {items.map((row, idx) => {
                    const rowPrice = parseFloat(row.price) || 0;
                    const rowQty = parseInt(row.quantity) || 0;
                    const rowTotal = rowPrice * rowQty;

                    return (
                      <tr key={row.id} className="hover:bg-muted/30 transition-colors">
                        {/* Col 0: Product Name */}
                        <td className="p-1.5">
                          <Input
                            ref={(el) => {
                              inputRefs.current[idx] = inputRefs.current[idx] ?? [null, null, null];
                              inputRefs.current[idx][0] = el;
                            }}
                            value={row.name}
                            onChange={(e) => updateRow(idx, "name", e.target.value)}
                            onKeyDown={(e) => handleKeyDown(e, idx, 0)}
                            placeholder={idx === 0 ? "e.g. Premium Silk Scarf" : "Enter item..."}
                            className="h-8 text-xs bg-transparent border-transparent hover:border-border focus:border-primary"
                          />
                        </td>

                        {/* Col 1: Price */}
                        <td className="p-1.5">
                          <Input
                            ref={(el) => {
                              inputRefs.current[idx] = inputRefs.current[idx] ?? [null, null, null];
                              inputRefs.current[idx][1] = el;
                            }}
                            type="number"
                            min="0"
                            value={row.price}
                            onChange={(e) => updateRow(idx, "price", e.target.value)}
                            onKeyDown={(e) => handleKeyDown(e, idx, 1)}
                            placeholder="0"
                            className="h-8 text-xs bg-transparent border-transparent hover:border-border focus:border-primary tabular-nums"
                          />
                        </td>

                        {/* Col 2: Quantity */}
                        <td className="p-1.5">
                          <Input
                            ref={(el) => {
                              inputRefs.current[idx] = inputRefs.current[idx] ?? [null, null, null];
                              inputRefs.current[idx][2] = el;
                            }}
                            type="number"
                            min="1"
                            value={row.quantity}
                            onChange={(e) => updateRow(idx, "quantity", e.target.value)}
                            onKeyDown={(e) => handleKeyDown(e, idx, 2)}
                            className="h-8 text-xs bg-transparent border-transparent hover:border-border focus:border-primary tabular-nums"
                          />
                        </td>

                        {/* Col 3: Row Total Preview */}
                        <td className="py-2.5 px-3 font-semibold text-right tabular-nums text-foreground">
                          {formatRs(rowTotal)}
                        </td>

                        {/* Action: Delete */}
                        <td className="p-1.5 text-center">
                          <button
                            type="button"
                            onClick={() => removeRow(idx)}
                            className="text-muted-foreground hover:text-destructive p-1 rounded transition-colors"
                            title="Remove Row"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Pricing & Discount Summary */}
          <div className="space-y-4">
            <h2 className="text-sm font-semibold text-foreground flex items-center gap-2 border-b border-border/60 pb-3">
              <Tag className="w-4 h-4 text-primary" /> Order Summary & Pricing Breakdown
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <Label htmlFor={discountInputId} className="text-xs font-medium">Order Discount (%)</Label>
                <div className="flex items-center gap-2 mt-1">
                  <Input
                    id={discountInputId}
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={discountPercent}
                    onChange={(e) => setDiscountPercent(e.target.value)}
                    placeholder="0"
                    className="h-9 text-xs"
                  />
                  <span className="text-xs text-muted-foreground">%</span>
                </div>
                {numDiscountPercent > 0 && (
                  <p className="text-[11px] text-muted-foreground mt-1">
                    = {formatRs(numDiscount)} off subtotal
                  </p>
                )}
              </div>

              {/* Live Calculations Display */}
              <div className="space-y-2.5 text-xs rounded-md bg-muted/40 p-4 border border-border/60">
                <div className="flex justify-between text-muted-foreground">
                  <span>Subtotal ({items.filter(i => i.name.trim() !== "").length} items)</span>
                  <span className="font-semibold text-foreground tabular-nums">{formatRs(subtotal)}</span>
                </div>

                <div className="flex justify-between text-muted-foreground">
                  <span>Delivery Charges ({deliveryPaidByCustomer ? "Customer" : "Free / Us"})</span>
                  <span className="font-semibold text-foreground tabular-nums">
                    {deliveryPaidByCustomer ? `+${formatRs(numDelivery)}` : "Free"}
                  </span>
                </div>

                {numDiscount > 0 && (
                  <div className="flex justify-between text-success font-medium">
                    <span>Discount ({numDiscountPercent}%)</span>
                    <span className="tabular-nums">-{formatRs(numDiscount)}</span>
                  </div>
                )}

                {includeGift && giftItemName.trim() !== "" && (
                  <div className="flex justify-between text-muted-foreground">
                    <span>Gift: {giftItemName.trim()}</span>
                    <span className="tabular-nums">Rs. 0</span>
                  </div>
                )}

                <div className="pt-2 border-t border-border flex justify-between items-baseline">
                  <span className="text-sm font-bold text-foreground">Grand Total</span>
                  <span className="text-lg font-bold text-primary tabular-nums">{formatRs(grandTotal)}</span>
                </div>
              </div>
            </div>

            {/* Bottom Actions */}
            <div className="pt-4 border-t border-border/60 flex items-center justify-between">
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Clear Form
              </button>

              <button
                type="button"
                onClick={() => handleSubmit()}
                disabled={isSubmitting}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground transition-colors disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                Submit Stall Order & Download Receipt <span className="text-[10px] opacity-80">(Shift + Enter)</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}