"use client";

import React, { useState, useMemo, useRef, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { lookupCustomerByEmail, createAdminCustomOrder } from "@/app/actions/custom-orders";
import { calculateShippingCost, PROVINCES } from "@/lib/shipping";
import { toast } from "sonner";
import { Search, Plus, Trash2, CheckCircle2, AlertCircle, ShoppingBag, Truck, Receipt } from "lucide-react";

interface RowItem {
  id: string;
  name: string;
  price: string;
  quantity: string;
}

function createEmptyRow(): RowItem {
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

interface CreateCustomOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOrderCreated?: () => void;
}

export function CreateCustomOrderModal({
  isOpen,
  onClose,
  onOrderCreated,
}: CreateCustomOrderModalProps) {
  const [isSearching, setIsSearching] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [lookupMessage, setLookupMessage] = useState<{ type: "success" | "info" | "error"; text: string } | null>(null);

  // Customer Details
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("Lahore");
  const [state, setState] = useState("Punjab");

  // Items Grid (Product Name, Price, Quantity)
  const [items, setItems] = useState<RowItem[]>([createEmptyRow()]);

  // Admin Notes & Manual Shipping Fee Override
  const [adminNotes, setAdminNotes] = useState("");
  const [manualShippingOverride, setManualShippingOverride] = useState<string | null>(null);

  // Default values under the hood (COD, Pending Payment, Confirmed Order Status)
  const paymentMethod = "cod";
  const paymentStatus = "pending";
  const orderStatus = "confirmed";

  // Focus matrix refs for grid navigation: inputRefs.current[rowIndex][colIndex]
  // 0 = Name, 1 = Price, 2 = Qty
  const inputRefs = useRef<Array<Array<HTMLInputElement | null>>>([]);

  useEffect(() => {
    inputRefs.current = inputRefs.current.slice(0, items.length);
  }, [items]);

  const updateRow = (index: number, field: keyof RowItem, value: string) => {
    setItems((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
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

  const focusCell = (rowIndex: number, colIndex: number) => {
    setTimeout(() => {
      const targetInput = inputRefs.current[rowIndex]?.[colIndex];
      if (targetInput) {
        targetInput.focus();
        targetInput.select();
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
          focusCell(nextRowIndex, 0);
        } else {
          focusCell(nextRowIndex, 0);
        }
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
      return;
    }
  };

  const handleLookup = async () => {
    if (!email || !email.trim()) {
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
          text: `Customer profile found. Contact & shipping info loaded.`,
        });

        if (res.name) setName(res.name);
        if (res.phone) setPhone(res.phone);
        if (res.address) setAddress(res.address);
        if (res.city) setCity(res.city);
        if (res.state) setState(res.state);

        if (res.itemTitle) {
          setItems([
            {
              id: Math.random().toString(36).substring(2, 9),
              name: res.itemTitle || "",
              price: "",
              quantity: "1",
            },
          ]);
        }
      } else {
        setLookupMessage({
          type: "info",
          text: "No previous customer profile found. Enter details below.",
        });
      }
    } catch (err) {
      toast.error("Error searching customer.");
    } finally {
      setIsSearching(false);
    }
  };

  // Calculations: Subtotal
  const subtotal = useMemo(() => {
    return items.reduce((sum, item) => {
      const p = parseFloat(item.price) || 0;
      const q = parseInt(item.quantity) || 0;
      return sum + p * q;
    }, 0);
  }, [items]);

  // Shipping Cost Calculation Engine
  const calculatedShippingCost = useMemo(() => {
    if (subtotal === 0) return 0;
    const totalItemsCount = items.reduce((sum, i) => sum + (parseInt(i.quantity) || 1), 0);
    const weightKg = totalItemsCount * 0.5;

    const breakdown = calculateShippingCost({
      cartSubtotal: subtotal,
      weightKg,
      destCity: city || "Lahore",
      destProvince: state || "Punjab",
    });

    return breakdown.total;
  }, [subtotal, items, city, state]);

  // Active shipping cost (manual override if set, else calculated)
  const finalShippingCost = manualShippingOverride !== null
    ? parseFloat(manualShippingOverride) || 0
    : calculatedShippingCost;

  const grandTotal = Math.max(0, subtotal + finalShippingCost);

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    if (!email.trim() || !name.trim()) {
      toast.error("Please enter customer email and name.");
      return;
    }

    const validItems = items
      .filter((row) => row.name.trim() !== "" && (parseFloat(row.price) || 0) > 0)
      .map((row) => ({
        itemTitle: row.name.trim(),
        customText: "",
        material: "",
        unitPrice: parseFloat(row.price) || 0,
        quantity: parseInt(row.quantity) || 1,
      }));

    if (validItems.length === 0) {
      toast.error("Please add at least one valid item with a name and price.");
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await createAdminCustomOrder({
        email,
        name,
        phone,
        address,
        city,
        state,
        items: validItems,
        shippingCost: finalShippingCost,
        paymentMethod,
        paymentStatus,
        orderStatus,
        adminNotes,
      });

      if (result.error) {
        toast.error(result.error);
      } else {
        toast.success(`Custom Order #${result.orderNumber} created successfully!`);
        onClose();
        if (onOrderCreated) onOrderCreated();
      }
    } catch (err) {
      toast.error("Failed to create custom order.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-3xl max-h-[92vh] overflow-y-auto p-6 gap-6 rounded-2xl bg-white border border-border">
        {/* Header */}
        <DialogHeader className="border-b border-border pb-4">
          <DialogTitle className="text-xl font-semibold text-foreground flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-primary" />
            Create Custom Order
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            Enter customer email to lookup details and add custom order items.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Customer Details */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Customer Details
            </h3>

            <div className="flex gap-2">
              <div className="flex-1">
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Customer Email Address..."
                  className="text-sm"
                  required
                />
              </div>
              <Button
                type="button"
                onClick={handleLookup}
                disabled={isSearching}
                variant="outline"
                size="sm"
                className="shrink-0 gap-1.5"
              >
                <Search className="w-4 h-4" />
                {isSearching ? "Searching..." : "Lookup"}
              </Button>
            </div>

            {lookupMessage && (
              <div
                className={`text-xs p-2.5 rounded-lg flex items-center gap-2 ${
                  lookupMessage.type === "success"
                    ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                    : lookupMessage.type === "error"
                    ? "bg-rose-50 text-rose-800 border border-rose-200"
                    : "bg-blue-50 text-blue-800 border border-blue-200"
                }`}
              >
                {lookupMessage.type === "success" ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-blue-600 shrink-0" />
                )}
                <span>{lookupMessage.text}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-medium">Customer Name</Label>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Full Name"
                  required
                />
              </div>
              <div>
                <Label className="text-xs font-medium">Phone</Label>
                <Input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="03XX-XXXXXXX"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <Label className="text-xs font-medium">Shipping Address</Label>
                <Input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Street Address..."
                />
              </div>
              <div>
                <Label className="text-xs font-medium">City</Label>
                <Input
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Lahore, Karachi..."
                />
              </div>
              <div>
                <Label className="text-xs font-medium">Province / State</Label>
                <select
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  className="w-full h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-2xs"
                >
                  {PROVINCES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Item Entry Grid */}
          <div className="space-y-3 pt-2 border-t border-border">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Receipt className="w-4 h-4 text-primary" /> Item Entry Grid
                </h3>
                <p className="text-[11px] text-muted-foreground">
                  Press <kbd className="font-mono border px-1 rounded bg-muted">Enter</kbd> or arrow keys to navigate grid cells.
                </p>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addRow}
                className="h-8 text-xs gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" /> Add Row
              </Button>
            </div>

            <div className="overflow-x-auto border border-border rounded-lg">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-muted/60 text-muted-foreground font-semibold border-b border-border">
                    <th className="py-2.5 px-3 w-[55%]">Product Name / Item Description</th>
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

                    if (!inputRefs.current[idx]) {
                      inputRefs.current[idx] = [null, null, null];
                    }

                    return (
                      <tr key={row.id} className="hover:bg-muted/30 transition-colors">
                        <td className="p-1.5">
                          <Input
                            ref={(el) => {
                              inputRefs.current[idx][0] = el;
                            }}
                            value={row.name}
                            onChange={(e) => updateRow(idx, "name", e.target.value)}
                            onKeyDown={(e) => handleKeyDown(e, idx, 0)}
                            placeholder={idx === 0 ? "e.g. Custom Item" : "Enter item..."}
                            className="h-8 text-xs bg-transparent border-transparent hover:border-border focus:border-primary"
                          />
                        </td>
                        <td className="p-1.5">
                          <Input
                            ref={(el) => {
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
                        <td className="p-1.5">
                          <Input
                            ref={(el) => {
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
                        <td className="py-2.5 px-3 font-semibold text-right tabular-nums text-foreground">
                          {formatRs(rowTotal)}
                        </td>
                        <td className="p-1.5 text-center">
                          <button
                            type="button"
                            onClick={() => removeRow(idx)}
                            className="text-muted-foreground hover:text-destructive p-1 rounded transition-colors"
                            title="Remove row"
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

          {/* Shipping Summary & Admin Notes */}
          <div className="space-y-3 pt-2 border-t border-border">
            {/* Shipping Cost Calculator Summary */}
            <div className="bg-muted/30 p-4 rounded-xl border border-border space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-medium text-foreground">
                  <Truck className="w-4 h-4 text-primary" />
                  <span>Shipping Cost Calculator</span>
                  {calculatedShippingCost === 0 && subtotal > 0 && (
                    <span className="bg-emerald-100 text-emerald-800 text-[10px] font-semibold px-2 py-0.5 rounded-full">
                      Free Shipping Threshold Met
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <Label className="text-xs text-muted-foreground whitespace-nowrap">Shipping Fee (Rs.):</Label>
                  <Input
                    type="number"
                    value={finalShippingCost}
                    onChange={(e) => setManualShippingOverride(e.target.value)}
                    className="w-24 h-8 text-xs font-semibold tabular-nums text-right"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-border/60 text-xs">
                <div className="space-y-0.5">
                  <div>Subtotal: <span className="font-semibold text-foreground">{formatRs(subtotal)}</span></div>
                  <div>Delivery Fee: <span className="font-semibold text-foreground">{formatRs(finalShippingCost)}</span></div>
                </div>

                <div className="text-right">
                  <div className="text-xs text-muted-foreground">Grand Total (COD)</div>
                  <div className="text-lg font-bold text-foreground tabular-nums">
                    {formatRs(grandTotal)}
                  </div>
                </div>
              </div>
            </div>

            <div>
              <Label className="text-xs font-medium">Admin Notes (Optional)</Label>
              <Textarea
                value={adminNotes}
                onChange={(e) => setAdminNotes(e.target.value)}
                placeholder="Internal notes for this order..."
                className="text-xs min-h-[50px]"
              />
            </div>
          </div>

          {/* Action Buttons */}
          <div className="pt-2 flex items-center justify-end gap-3 border-t border-border">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={isSubmitting}
              size="sm"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              size="sm"
              className="font-medium"
            >
              {isSubmitting ? "Creating..." : "Create Custom Order"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
