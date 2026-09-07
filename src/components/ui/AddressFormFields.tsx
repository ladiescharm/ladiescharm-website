"use client";

import { useState, useEffect } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Combobox,
  ComboboxInput,
  ComboboxContent,
  ComboboxList,
  ComboboxItem,
  ComboboxEmpty,
} from "@/components/ui/combobox";
import { PROVINCES } from "@/lib/shipping";
import { toTitleCase } from "@/lib/utils";
import type { AddressInput } from "@/app/actions/addresses";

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
      <ComboboxInput
        id={id}
        placeholder={placeholder}
        disabled={disabled}
        className="mt-1.5 h-10 w-full"
      />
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

/**
 * The canonical address entry form used across checkout, custom orders and
 * the profile addresses dialog. Fully controlled — no persistence here.
 */
export function AddressFormFields({
  form,
  onChange,
  showIsDefault = false,
}: {
  form: AddressInput;
  onChange: (next: AddressInput) => void;
  showIsDefault?: boolean;
}) {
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

  const set = (patch: Partial<AddressInput>) => onChange({ ...form, ...patch });

  return (
    <div className="space-y-4">
      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <Label htmlFor="full_name">Full Name *</Label>
          <Input
            id="full_name"
            name="full_name"
            required
            value={form.full_name}
            onChange={(e) => set({ full_name: e.target.value })}
            placeholder="Your full name"
            className="mt-1.5 bg-card"
          />
        </div>
        <div>
          <Label htmlFor="phone">Phone Number *</Label>
          <Input
            id="phone"
            name="phone"
            type="tel"
            required
            value={form.phone}
            onChange={(e) => set({ phone: e.target.value })}
            placeholder="03XX-XXXXXXX"
            className="mt-1.5 bg-card"
          />
        </div>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <Label htmlFor="email">Email *</Label>
          <Input
            id="email"
            name="email"
            type="email"
            required
            value={form.email}
            onChange={(e) => set({ email: e.target.value })}
            placeholder="your@email.com"
            className="mt-1.5 bg-card"
          />
        </div>
        <div>
          <Label htmlFor="addr-title">Address Label</Label>
          <Input
            id="addr-title"
            name="title"
            value={form.title}
            onChange={(e) => set({ title: e.target.value })}
            placeholder="Home, Office, etc."
            className="mt-1.5 bg-card"
          />
        </div>
      </div>

      <div>
        <Label htmlFor="address_line_1">Street Address *</Label>
        <Textarea
          id="address_line_1"
          name="address_line_1"
          required
          value={form.address_line_1}
          onChange={(e) => set({ address_line_1: e.target.value })}
          placeholder="House/Flat no., Street, Area"
          className="mt-1.5 bg-card resize-none"
          rows={2}
        />
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <Label htmlFor="addr-city">City *</Label>
          <SearchSelect
            id="addr-city"
            items={cities}
            value={form.city}
            onChange={(v) => set({ city: v })}
            placeholder={citiesLoading ? "Loading delivery cities…" : "Select a city"}
            disabled={citiesLoading}
            emptyText="No matching city"
          />
        </div>
        <div>
          <Label htmlFor="addr-state">Province *</Label>
          <SearchSelect
            id="addr-state"
            items={PROVINCES}
            value={form.state}
            onChange={(v) => set({ state: v })}
            placeholder="Select a province"
          />
        </div>
      </div>

      <div>
        <Label htmlFor="addr-postal">Postal Code (optional)</Label>
        <Input
          id="addr-postal"
          name="postal_code"
          value={form.postal_code}
          onChange={(e) => set({ postal_code: e.target.value })}
          placeholder="54000"
          className="mt-1.5 bg-card"
        />
      </div>

      {showIsDefault && (
        <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
          <Checkbox
            checked={!!form.is_default}
            onCheckedChange={(v) => set({ is_default: v === true })}
          />
          Set as default address
        </label>
      )}
    </div>
  );
}