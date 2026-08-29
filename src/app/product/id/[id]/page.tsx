import { redirect, notFound } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function ProductIdRedirect({ params }: Props) {
  const { id } = await params;

  const supabase = createClient(await cookies());
  const { data } = await supabase
    .from("products")
    .select("slug")
    .eq("id", Number(id))
    .eq("hidden", false)
    .maybeSingle<{ slug: string | null }>();

  if (data?.slug) {
    redirect(`/product/${data.slug}`);
  }
  notFound();
}
