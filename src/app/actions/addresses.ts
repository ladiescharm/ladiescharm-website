"use server";

import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import type { Address } from "@/lib/types";

export interface AddressInput {
  title: string;
  full_name: string;
  phone: string;
  email?: string;
  address_line_1: string;
  address_line_2?: string;
  city: string;
  state: string;
  postal_code?: string;
  country?: string;
  is_default?: boolean;
}

export async function getAddresses(): Promise<Address[]> {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return [];

  const { data, error } = await supabase
    .from("user_addresses")
    .select("*")
    .eq("auth_user_id", user.id)
    .order("is_default", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) {
    console.error("getAddresses error", error);
    return [];
  }
  return data as Address[];
}

export async function addAddress(input: AddressInput) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not logged in" };

  // Only one default address per customer -- clear the old one first.
  if (input.is_default) {
    await supabase
      .from("user_addresses")
      .update({ is_default: false })
      .eq("auth_user_id", user.id);
  }

  const { data, error } = await supabase
    .from("user_addresses")
    .insert({
      auth_user_id: user.id,
      title: input.title,
      full_name: input.full_name,
      phone: input.phone,
      email: input.email || null,
      address_line_1: input.address_line_1,
      address_line_2: input.address_line_2 || null,
      city: input.city,
      state: input.state,
      postal_code: input.postal_code || null,
      country: input.country || "pk",
      is_default: !!input.is_default,
    })
    .select()
    .single();

  if (error) {
    console.error("addAddress error", error);
    return { error: error.message };
  }

  revalidatePath("/checkout");
  revalidatePath("/profile/addresses");
  return { success: true, address: data as Address };
}

export async function updateAddress(id: number, input: AddressInput) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not logged in" };

  if (input.is_default) {
    await supabase
      .from("user_addresses")
      .update({ is_default: false })
      .eq("auth_user_id", user.id);
  }

  const { error } = await supabase
    .from("user_addresses")
    .update({
      title: input.title,
      full_name: input.full_name,
      phone: input.phone,
      email: input.email || null,
      address_line_1: input.address_line_1,
      address_line_2: input.address_line_2 || null,
      city: input.city,
      state: input.state,
      postal_code: input.postal_code || null,
      is_default: !!input.is_default,
    })
    .eq("id", id)
    .eq("auth_user_id", user.id);

  if (error) {
    console.error("updateAddress error", error);
    return { error: error.message };
  }

  revalidatePath("/checkout");
  revalidatePath("/profile/addresses");
  return { success: true };
}

export async function deleteAddress(id: number) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not logged in" };

  const { error } = await supabase
    .from("user_addresses")
    .delete()
    .eq("id", id)
    .eq("auth_user_id", user.id);

  if (error) {
    console.error("deleteAddress error", error);
    return { error: error.message };
  }

  revalidatePath("/checkout");
  revalidatePath("/profile/addresses");
  return { success: true };
}

export async function setDefaultAddress(id: number) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Not logged in" };

  await supabase
    .from("user_addresses")
    .update({ is_default: false })
    .eq("auth_user_id", user.id);

  const { error } = await supabase
    .from("user_addresses")
    .update({ is_default: true })
    .eq("id", id)
    .eq("auth_user_id", user.id);

  if (error) {
    console.error("setDefaultAddress error", error);
    return { error: error.message };
  }

  revalidatePath("/checkout");
  revalidatePath("/profile/addresses");
  return { success: true };
}
