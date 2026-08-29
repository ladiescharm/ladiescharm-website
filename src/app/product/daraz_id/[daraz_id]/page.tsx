import { redirect, notFound } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";

interface Props {
  params: Promise<{ daraz_id: string }>;
}

export default async function DarazIdRedirect({ params }: Props) {
  const { daraz_id } = await params;

  const supabase = createClient(await cookies());
  const { data } = await supabase
    .from("products")
    .select("slug")
    .eq("daraz_id", Number(daraz_id))
    .eq("hidden", false)
    .maybeSingle<{ slug: string | null }>();

  if (data?.slug) {
    redirect(`/product/${data.slug}`);
  }
  notFound();
}
