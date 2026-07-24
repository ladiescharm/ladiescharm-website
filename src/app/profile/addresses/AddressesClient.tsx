"use client";

import { useState, useEffect } from "react";
import { toast } from "sonner";
import type { Address } from "@/lib/types";
import {
  addAddress,
  updateAddress,
  deleteAddress,
  setDefaultAddress,
  type AddressInput,
} from "@/app/actions/addresses";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";
import { MapPin, Plus, Star, Pencil, Trash2, Loader2 } from "lucide-react";
import { toTitleCase } from "@/lib/utils";

const provinces = [
  "Punjab", "Sindh", "Khyber Pakhtunkhwa", "Balochistan",
  "Islamabad Capital Territory", "Gilgit-Baltistan", "Azad Kashmir",
];

const emptyForm: AddressInput = {
  title: "Home",
  full_name: "",
  phone: "",
  email: "",
  address_line_1: "",
  address_line_2: "",
  city: "",
  state: "",
  postal_code: "",
  is_default: false,
};

export default function AddressesClient({
  initialAddresses,
}: {
  initialAddresses: Address[];
}) {
  const [addresses, setAddresses] = useState<Address[]>(initialAddresses);
  const [cities, setCities] = useState<string[]>([]);
  const [citiesLoading, setCitiesLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<AddressInput>(emptyForm);
  const [isSaving, setIsSaving] = useState(false);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [settingDefaultId, setSettingDefaultId] = useState<number | null>(null);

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

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const openAddDialog = () => {
    setEditingId(null);
    setForm(emptyForm);
    setDialogOpen(true);
  };

  const openEditDialog = (addr: Address) => {
    setEditingId(addr.id);
    setForm({
      title: addr.title,
      full_name: addr.full_name,
      phone: addr.phone,
      email: addr.email || "",
      address_line_1: addr.address_line_1,
      address_line_2: addr.address_line_2 || "",
      city: addr.city,
      state: addr.state,
      postal_code: addr.postal_code || "",
      is_default: addr.is_default,
    });
    setDialogOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.address_line_1 || !form.city || !form.state || !form.phone || !form.full_name) {
      toast.error("Please fill in all required fields.");
      return;
    }

    setIsSaving(true);

    if (editingId) {
      const result = await updateAddress(editingId, form);
      setIsSaving(false);

      if (result.error) {
        toast.error(result.error);
        return;
      }

      setAddresses((prev) =>
        prev.map((a) =>
          a.id === editingId
            ? { ...a, ...form, address_line_2: form.address_line_2 || null, postal_code: form.postal_code || null }
            : form.is_default
            ? { ...a, is_default: false }
            : a
        )
      );
      toast.success("Address updated.");
    } else {
      const result = await addAddress(form);
      setIsSaving(false);

      if (result.error) {
        toast.error(result.error);
        return;
      }

      if (result.address) {
        setAddresses((prev) => [
          result.address,
          ...(form.is_default ? prev.map((a) => ({ ...a, is_default: false })) : prev),
        ]);
      }
      toast.success("Address saved.");
    }

    setDialogOpen(false);
  };

  const confirmDelete = async () => {
    if (deleteId === null) return;
    setIsDeleting(true);
    const result = await deleteAddress(deleteId);
    setIsDeleting(false);
    if (result.error) {
      toast.error(result.error);
      return;
    }
    setAddresses((prev) => prev.filter((a) => a.id !== deleteId));
    toast.success("Address removed.");
    setDeleteId(null);
  };

  const handleSetDefault = async (id: number) => {
    setSettingDefaultId(id);
    const result = await setDefaultAddress(id);
    setSettingDefaultId(null);
    if (result.error) {
      toast.error(result.error);
      return;
    }
    setAddresses((prev) => prev.map((a) => ({ ...a, is_default: a.id === id })));
    toast.success("Default address updated.");
  };

  return (
    <div>
      <Button onClick={openAddDialog} className="mb-5">
        <Plus className="w-4 h-4 mr-1.5" />
        Add Address
      </Button>

      {addresses.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground text-sm border border-dashed border-border rounded-xl">
          You haven&apos;t saved any addresses yet.
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 gap-3">
          {addresses.map((addr) => (
            <div
              key={addr.id}
              className="relative p-4 rounded-xl border border-border/70 bg-white"
            >
              <div className="flex items-center gap-1.5 mb-1">
                <MapPin className="w-3.5 h-3.5 text-rose-petal shrink-0" />
                <span className="text-sm font-medium text-charcoal">{addr.title}</span>
                {addr.is_default && (
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-rose-petal bg-rose-petal/10 rounded-full px-1.5 py-0.5">
                    <Star className="w-2.5 h-2.5 fill-current" />
                    Default
                  </span>
                )}
              </div>
              {addr.full_name && (
                <p className="text-xs font-medium text-charcoal">{addr.full_name}</p>
              )}
              <p className="text-xs text-muted-foreground leading-relaxed">
                {addr.address_line_1}
                {addr.address_line_2 ? `, ${addr.address_line_2}` : ""}, {addr.city}, {addr.state}
                {addr.postal_code ? ` ${addr.postal_code}` : ""}
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">{addr.phone}</p>

              <div className="flex items-center gap-3 mt-3">
                <button
                  type="button"
                  onClick={() => openEditDialog(addr)}
                  className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-rose-petal transition-colors"
                >
                  <Pencil className="w-3 h-3" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteId(addr.id)}
                  className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-destructive transition-colors"
                >
                  <Trash2 className="w-3 h-3" />
                  Delete
                </button>
                {!addr.is_default && (
                  <button
                    type="button"
                    onClick={() => handleSetDefault(addr.id)}
                    disabled={settingDefaultId === addr.id}
                    className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-rose-petal transition-colors ml-auto"
                  >
                    {settingDefaultId === addr.id && <Loader2 className="w-3 h-3 animate-spin" />}
                    Set as default
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit Address" : "Add Address"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="title">Label</Label>
                <Input id="title" name="title" value={form.title} onChange={handleChange} placeholder="Home, Office…" className="mt-1.5" />
              </div>
              <div>
                <Label htmlFor="full_name">Full Name *</Label>
                <Input id="full_name" name="full_name" value={form.full_name} onChange={handleChange} placeholder="Your full name" className="mt-1.5" required />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="phone">Phone *</Label>
                <Input id="phone" name="phone" value={form.phone} onChange={handleChange} placeholder="03XX-XXXXXXX" className="mt-1.5" required />
              </div>
              <div>
                <Label htmlFor="email">Email</Label>
                <Input id="email" name="email" type="email" value={form.email} onChange={handleChange} placeholder="your@email.com" className="mt-1.5" />
              </div>
            </div>
            <div>
              <Label htmlFor="address_line_1">Street Address *</Label>
              <Input id="address_line_1" name="address_line_1" value={form.address_line_1} onChange={handleChange} placeholder="House/Flat no., Street, Area" className="mt-1.5" required />
            </div>
            <div>
              <Label htmlFor="address_line_2">Apartment, suite, etc.</Label>
              <Input id="address_line_2" name="address_line_2" value={form.address_line_2} onChange={handleChange} className="mt-1.5" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="city">City *</Label>
                <select id="city" name="city" required value={form.city} onChange={handleChange} disabled={citiesLoading} className="mt-1.5 w-full px-3 py-2 rounded-lg border border-border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-rose-petal/30 focus:border-rose-petal disabled:opacity-50">
                  <option value="">{citiesLoading ? "Loading cities from PostEx API…" : "Select a city"}</option>
                  {cities.map((c) => <option key={c} value={c}>{toTitleCase(c)}</option>)}
                </select>
              </div>
              <div>
                <Label htmlFor="state">Province *</Label>
                <select id="state" name="state" required value={form.state} onChange={handleChange} className="mt-1.5 w-full px-3 py-2 rounded-lg border border-border bg-white text-sm focus:outline-none focus:ring-2 focus:ring-rose-petal/30 focus:border-rose-petal">
                  <option value="">Select</option>
                  {provinces.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
            </div>
            <div>
              <Label htmlFor="postal_code">Postal Code</Label>
              <Input id="postal_code" name="postal_code" value={form.postal_code} onChange={handleChange} className="mt-1.5" />
            </div>
            <label className="flex items-center gap-2 text-sm text-charcoal cursor-pointer">
              <Checkbox
                checked={!!form.is_default}
                onCheckedChange={(v) => setForm((prev) => ({ ...prev, is_default: v === true }))}
              />
              Set as default address
            </label>
            <DialogFooter>
              <Button type="submit" disabled={isSaving} className="w-full">
                {isSaving ? <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> : null}
                {editingId ? "Save Changes" : "Save Address"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <AlertDialog open={deleteId !== null} onOpenChange={(open) => !open && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this address?</AlertDialogTitle>
            <AlertDialogDescription>
              This can&apos;t be undone. You can always add it again later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete} disabled={isDeleting}>
              {isDeleting ? <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> : null}
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
