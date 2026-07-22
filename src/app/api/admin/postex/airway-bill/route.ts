import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { getPostExAirwayBillPdf, POSTEX_MAX_AWB_TRACKING_NUMBERS } from "@/lib/postex";

// GET /api/admin/postex/airway-bill?trackingNumbers=CX-1,CX-2
// Streams back a printable PDF for one or more booked PostEx orders.
export async function GET(req: NextRequest) {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const adminEmails = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase());

  if (!user || !adminEmails.includes(user.email?.toLowerCase() ?? "")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const trackingParam = req.nextUrl.searchParams.get("trackingNumbers") ?? "";
  const trackingNumbers = trackingParam
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);

  if (trackingNumbers.length === 0) {
    return NextResponse.json({ error: "trackingNumbers is required" }, { status: 400 });
  }

  if (trackingNumbers.length > POSTEX_MAX_AWB_TRACKING_NUMBERS) {
    return NextResponse.json(
      { error: `PostEx allows a maximum of ${POSTEX_MAX_AWB_TRACKING_NUMBERS} tracking numbers per airway bill.` },
      { status: 400 }
    );
  }

  const result = await getPostExAirwayBillPdf(trackingNumbers);

  if (!result.ok || !result.pdf) {
    return NextResponse.json({ error: result.error || "Failed to generate airway bill" }, { status: 502 });
  }

  return new NextResponse(result.pdf, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="postex-awb-${trackingNumbers.join("-")}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
