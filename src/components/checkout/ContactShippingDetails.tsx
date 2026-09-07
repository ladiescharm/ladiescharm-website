"use client";

import { useState, useEffect, useImperativeHandle, useRef, useCallback } from "react";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/utils/supabase/client";
import {
  getAddresses,
  addAddress,
  updateAddress,
  type AddressInput,
} from "@/app/actions/addresses";
import type { Address } from "@/lib/types";
import { Separator } from "@/components/ui/separator";
import { Checkbox } from "@/components/ui/checkbox";
import { AddressFormFields } from "@/components/ui/AddressFormFields";
import { MapPin, Star, Pencil, Plus, Loader2 } from "lucide-react";

export interface ResolvedShipping {
  name: string;
  phone: string;
  email: string;
  address_line_1: string;
  city: string;
  state: string;
  postal_code: string;
}

export interface ContactShippingRef {
  /** Validates, persists the address to the DB if applicable, and resolves the flat shipping details. Throws if contact/address incomplete. */
  persistAndResolve: () => Promise<ResolvedShipping>;
}

const emptyAddressForm = {
  title: "Home",
  address_line_1: "",
  city: "",
  state: "",
  postal_code: "",
};

/**
 * Shared "Contact & Shipping" experience (saved-address chooser + new/edit
 * address form + save-to-account checkboxes). Used by /checkout and the
 * custom order modal. Owns all address persistence via the addresses server
 * actions; parents call `persistAndResolve()` at submit time.
 */
export function ContactShippingDetails({
  user,
  ref,
  onResolve,
  onSavingChange,
}: {
  user: User | null;
  ref?: React.Ref<ContactShippingRef>;
  onResolve?: (resolved: ResolvedShipping) => void;
  onSavingChange?: (saving: boolean) => void;
}) {
  const canPersist = Boolean(user && !user.is_anonymous);
  const supabase = createClient();

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [addressesLoading, setAddressesLoading] = useState(canPersist);
  const [selectedAddressId, setSelectedAddressId] = useState<number | "new">("new");
  const [contact, setContact] = useState({ name: "", phone: "", email: "" });
  const [addressForm, setAddressForm] = useState(emptyAddressForm);
  const [saveAddress, setSaveAddress] = useState(true);
  const [setAsDefault, setSetAsDefault] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState<number | null>(null);

  // Load saved addresses + prefill contact from the profile/default address.
  useEffect(() => {
    if (!canPersist) return;
    let cancelled = false;

    supabase
      .from("profiles")
      .select("phone_number")
      .eq("id", user!.id)
      .single()
      .then(({ data }) => {
        if (cancelled) return;
        setContact((prev) => ({
          ...prev,
          name: user!.user_metadata?.full_name || prev.name,
          email: user!.email || prev.email,
          phone: data?.phone_number || prev.phone,
        }));
      });

    getAddresses()
      .then((data) => {
        if (cancelled) return;
        setAddresses(data);
        const defaultAddr = data.find((a) => a.is_default) ?? data[0];
        if (defaultAddr) {
          setSelectedAddressId(defaultAddr.id);
          setSaveAddress(false);
          setContact((prev) => ({
            ...prev,
            name: prev.name || defaultAddr.full_name || prev.name,
            phone: prev.phone || defaultAddr.phone || prev.phone,
            email: prev.email || defaultAddr.email || prev.email,
          }));
        } else {
          setSetAsDefault(true);
        }
      })
      .finally(() => {
        if (!cancelled) setAddressesLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [canPersist, user, supabase]);

  const buildMergedForm = (): AddressInput => ({
    title: addressForm.title,
    full_name: contact.name,
    phone: contact.phone,
    email: contact.email,
    address_line_1: addressForm.address_line_1,
    city: addressForm.city,
    state: addressForm.state,
    postal_code: addressForm.postal_code,
    is_default: setAsDefault,
  });

  const handleFormChange = (next: AddressInput) => {
    setContact((prev) => ({ ...prev, name: next.full_name, phone: next.phone, email: next.email }));
    setAddressForm({
      title: next.title,
      address_line_1: next.address_line_1,
      city: next.city,
      state: next.state,
      postal_code: next.postal_code || "",
    });
    setSetAsDefault(!!next.is_default);
  };

  const resolve = useCallback((): ResolvedShipping => {
    if (selectedAddressId !== "new") {
      const saved = addresses.find((a) => a.id === selectedAddressId);
      if (saved) {
        return {
          name: contact.name,
          phone: contact.phone,
          email: contact.email,
          address_line_1: saved.address_line_1,
          city: saved.city,
          state: saved.state,
          postal_code: saved.postal_code || "",
        };
      }
    }
    return {
      name: contact.name,
      phone: contact.phone,
      email: contact.email,
      address_line_1: addressForm.address_line_1,
      city: addressForm.city,
      state: addressForm.state,
      postal_code: addressForm.postal_code,
    };
  }, [selectedAddressId, addresses, contact, addressForm]);

  // Report the resolved details whenever they can change (shipping cost +
  // coupon checks in checkout depend on the live city/contact).
  const lastResolvedRef = useRef<ResolvedShipping | null>(null);
  useEffect(() => {
    const r = resolve();
    const prev = lastResolvedRef.current;
    const changed =
      !prev ||
      prev.name !== r.name ||
      prev.phone !== r.phone ||
      prev.email !== r.email ||
      prev.address_line_1 !== r.address_line_1 ||
      prev.city !== r.city ||
      prev.state !== r.state ||
      prev.postal_code !== r.postal_code;
    if (changed) {
      lastResolvedRef.current = r;
      onResolve?.(r);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedAddressId, contact, addressForm, addresses, onResolve]);

  useImperativeHandle(
    ref,
    () => ({
      persistAndResolve: async () => {
        if (!contact.name.trim() || !contact.phone.trim() || !contact.email.trim()) {
          throw new Error("Please fill in your contact information.");
        }
        if (
          selectedAddressId === "new" &&
          (!addressForm.address_line_1?.trim() || !addressForm.city?.trim() || !addressForm.state?.trim())
        ) {
          throw new Error("Please fill in your shipping address.");
        }

        if (canPersist) {
          onSavingChange?.(true);
          try {
            if (selectedAddressId !== "new") {
              const saved = addresses.find((a) => a.id === selectedAddressId);
              if (
                saved &&
                (saved.full_name !== contact.name ||
                  saved.phone !== contact.phone ||
                  (saved.email || "") !== contact.email)
              ) {
                await updateAddress(saved.id, {
                  title: saved.title,
                  full_name: contact.name,
                  phone: contact.phone,
                  email: contact.email,
                  address_line_1: saved.address_line_1,
                  city: saved.city,
                  state: saved.state,
                  postal_code: saved.postal_code || undefined,
                  is_default: saved.is_default,
                } satisfies AddressInput);
              }
            } else if (editingAddressId) {
              await updateAddress(editingAddressId, {
                title: addressForm.title || "Home",
                full_name: contact.name,
                phone: contact.phone,
                email: contact.email,
                address_line_1: addressForm.address_line_1,
                city: addressForm.city,
                state: addressForm.state,
                postal_code: addressForm.postal_code || undefined,
                is_default: setAsDefault,
              } satisfies AddressInput);
            } else if (saveAddress) {
              await addAddress({
                title: addressForm.title || "Home",
                full_name: contact.name,
                phone: contact.phone,
                email: contact.email,
                address_line_1: addressForm.address_line_1,
                city: addressForm.city,
                state: addressForm.state,
                postal_code: addressForm.postal_code || undefined,
                is_default: setAsDefault,
              } satisfies AddressInput);
            }
          } finally {
            onSavingChange?.(false);
          }
        }

        return resolve();
      },
    }),
    [
      canPersist,
      contact,
      addressForm,
      addresses,
      selectedAddressId,
      editingAddressId,
      saveAddress,
      setAsDefault,
      onSavingChange,
      resolve,
    ]
  );

  const startNewAddress = () => {
    setEditingAddressId(null);
    setAddressForm(emptyAddressForm);
    setSetAsDefault(false);
    setSaveAddress(true);
    setSelectedAddressId("new");
  };

  const startEditAddress = (addr: Address) => {
    setEditingAddressId(addr.id);
    setAddressForm({
      title: addr.title,
      address_line_1: addr.address_line_1,
      city: addr.city,
      state: addr.state,
      postal_code: addr.postal_code || "",
    });
    setSetAsDefault(addr.is_default);
    setSelectedAddressId("new");
  };

  return (
    <div>
      {addressesLoading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground py-4">
          <Loader2 className="w-4 h-4 animate-spin" />
          Loading your addresses…
        </div>
      ) : (
        <>
          {canPersist && addresses.length > 0 && selectedAddressId !== "new" && (
            <div className="flex justify-end mb-3">
              <button
                type="button"
                onClick={startNewAddress}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                <Plus className="w-3.5 h-3.5" />
                Add new address
              </button>
            </div>
          )}

          {canPersist && addresses.length > 0 && (
            <div className={`grid sm:grid-cols-2 gap-3 ${selectedAddressId === "new" ? "mb-6" : ""}`}>
              {addresses.map((addr) => (
                <div
                  key={addr.id}
                  className={`relative p-4 rounded-xl border transition-all ${
                    selectedAddressId === addr.id
                      ? "border-primary bg-primary/5 ring-1 ring-primary/20"
                      : "border-border hover:border-primary/30"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedAddressId(addr.id);
                      setContact((prev) => ({
                        ...prev,
                        name: addr.full_name || prev.name,
                        phone: addr.phone || prev.phone,
                        email: addr.email || prev.email,
                      }));
                    }}
                    className="w-full text-left"
                  >
                    <div className="flex items-center gap-1.5 mb-1 pr-6">
                      <MapPin className="w-3.5 h-3.5 text-primary shrink-0" />
                      <span className="text-sm font-medium text-foreground">{addr.title}</span>
                      {addr.is_default && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-primary bg-primary/10 rounded-full px-1.5 py-0.5">
                          <Star className="w-2.5 h-2.5 fill-current" />
                          Default
                        </span>
                      )}
                    </div>
                    {addr.full_name && (
                      <p className="text-xs font-medium text-foreground">{addr.full_name}</p>
                    )}
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {addr.address_line_1}, {addr.city}, {addr.state}
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">{addr.phone}</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => startEditAddress(addr)}
                    className="absolute top-3 right-3 text-muted-foreground hover:text-primary transition-colors"
                    aria-label="Edit address"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              {selectedAddressId === "new" && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingAddressId(null);
                    setAddressForm(emptyAddressForm);
                    setSelectedAddressId(
                      addresses.find((a) => a.is_default)?.id ?? addresses[0]?.id ?? "new"
                    );
                  }}
                  className="p-4 rounded-xl border border-dashed border-border text-sm text-muted-foreground hover:border-primary/30 hover:text-primary transition-colors"
                >
                  Cancel and use a saved address
                </button>
              )}
            </div>
          )}

          {selectedAddressId === "new" && (
            <>
              {canPersist && addresses.length > 0 && <Separator className="mb-6" />}
              <div className="space-y-4">
                {editingAddressId && (
                  <p className="text-xs font-medium text-primary">Editing saved address</p>
                )}

                <AddressFormFields form={buildMergedForm()} onChange={handleFormChange} />

                {canPersist && (
                  <div className="space-y-2 pt-1">
                    {!editingAddressId && (
                      <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                        <Checkbox
                          checked={saveAddress}
                          onCheckedChange={(v) => setSaveAddress(v === true)}
                        />
                        Save this address for future orders
                      </label>
                    )}
                    {(editingAddressId || saveAddress) && (
                      <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                        <Checkbox
                          checked={setAsDefault}
                          onCheckedChange={(v) => setSetAsDefault(v === true)}
                        />
                        Set as default address
                      </label>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}