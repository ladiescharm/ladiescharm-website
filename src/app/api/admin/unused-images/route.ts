export const maxDuration = 300;

import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { scanUnusedImages } from "@/lib/unused-images";

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const { data: { user } } = await supabase.auth.getUser();
  const adminEmails = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase());
  if (!user || !adminEmails.includes(user.email?.toLowerCase() ?? "")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let wantDelete = false;
  let files: string[] = [];
  try {
    const body = await request.json();
    wantDelete = body.delete === true;
    if (Array.isArray(body.files)) files = body.files.filter((f: unknown) => typeof f === "string") as string[];
  } catch {}

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.SUPABASE_SECRET_KEY!;
  const admin = createAdminClient();

  try {
    const { bucketFiles, referencedCount, unused } = await scanUnusedImages(admin, url, key);
    if (wantDelete) {
      const doomed = files.length > 0 ? files : unused;
      if (doomed.length > 0) {
        const { error } = await admin.storage.from("images").remove(doomed);
        if (error) throw error;
      }
      return NextResponse.json({
        bucketFiles,
        referenced: referencedCount,
        unusedFound: unused.length,
        deleted: doomed.length,
      });
    }
    return NextResponse.json({ bucketFiles, referenced: referencedCount, unused });
  } catch (err) {
    console.error("[Unused Images] Failed:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Scan failed" },
      { status: 500 }
    );
  }
}