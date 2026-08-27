import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { darazGet, getValidAccessToken } from "@/lib/daraz";

export const maxDuration = 120;

type ReviewImage = { image_url: string };
type ReviewVideo = { video_url: string; video_cover_url: string };
type ReviewRatings = {
  seller_rating: string;
  overall_rating: string;
  logistics_rating: string;
  product_rating: string;
};

type ReviewItem = {
  id: string;
  product_id: string;
  order_id: string;
  review_content: string;
  create_time: string;
  ratings: ReviewRatings;
  review_images: ReviewImage[];
  review_videos: ReviewVideo[];
  seller_reply: string | null;
  review_type: string;
};

type HistoryListResponse = {
  code?: string;
  success?: string;
  error_code?: string;
  error_msg?: string;
  message?: string;
  data?: {
    id_list?: number[];
    total?: string;
    current?: string;
    page_size?: string;
  };
};

type ReviewListResponse = {
  code?: string;
  success?: string;
  error_code?: string;
  error_msg?: string;
  data?: {
    review_list?: ReviewItem[];
    outdated_reviews?: number[];
  };
};

async function collectReviewIds(
  itemId: string,
  accessToken: string
): Promise<{ allIds: number[]; totalFromApi: number }> {
  const now = Date.now();
  const maxLookback = 365 * 24 * 60 * 60 * 1000; // 90 days
  const chunkMs = 7 * 24 * 60 * 60 * 1000; // 7 days (API limit per request)
  const allIds: number[] = [];
  let totalFromApi = 0;

  // Walk backwards from now in 7-day chunks
  let hitLimit = false;
  for (let chunkEnd = now; chunkEnd > now - maxLookback && !hitLimit; chunkEnd -= chunkMs) {
    const chunkStart = Math.max(chunkEnd - chunkMs, now - maxLookback);

    // Paginate within each chunk (current=1,2,3… until id_list is empty)
    for (let page = 1; page <= 50; page++) {
      const res = await darazGet<HistoryListResponse>(
        "/review/seller/history/list",
        {
          item_id: itemId,
          start_time: String(chunkStart),
          end_time: String(chunkEnd),
          current: String(page),
        },
        accessToken,
        `history/list item=${itemId} chunk=${new Date(chunkStart).toISOString().slice(0, 10)}..${new Date(chunkEnd).toISOString().slice(0, 10)} p${page}`
      );

      if (res.code && res.code !== "0") {
        // STARTTIME_OVER_LIMIT means we've gone beyond 90 days — stop gracefully
        if (res.code === "PARAMS_VALIDATE_ERROR" && res.message === "STARTTIME_OVER_LIMIT") {
          hitLimit = true;
          break;
        }
        throw new Error(
          `Daraz history/list error ${res.code}: ${res.error_msg ?? "unknown"}`
        );
      }

      const ids = res.data?.id_list ?? [];
      if (page === 1 && res.data?.total) {
        totalFromApi += Number(res.data.total);
      }

      if (ids.length === 0) break;
      allIds.push(...ids);

      // If fewer IDs than page capacity, no more pages in this chunk
      if (ids.length < 10) break;
    }
  }

  return { allIds: [...new Set(allIds)], totalFromApi };
}

async function fetchReviewsByIds(
  ids: number[],
  accessToken: string
): Promise<ReviewItem[]> {
  const reviews: ReviewItem[] = [];
  // API limit: max 10 IDs per request
  for (let i = 0; i < ids.length; i += 10) {
    const batch = ids.slice(i, i + 10);
    const res = await darazGet<ReviewListResponse>(
      "/review/seller/list/v2",
      { id_list: JSON.stringify(batch) },
      accessToken,
      `list/v2 batch ${i / 10 + 1} ids=[${batch.slice(0, 3).join(",")}${batch.length > 3 ? "..." : ""}]`
    );

    if (res.code && res.code !== "0") {
      throw new Error(
        `Daraz list/v2 error ${res.code}: ${res.error_msg ?? "unknown"}`
      );
    }

    reviews.push(...(res.data?.review_list ?? []));
  }
  return reviews;
}

export async function POST(req: NextRequest) {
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

  const body = await req.json().catch(() => ({}));
  const itemId = String(body?.itemId ?? "").replace(/\D/g, "");
  if (!itemId) {
    return NextResponse.json({ error: "itemId is required" }, { status: 400 });
  }

  try {
    const accessToken = await getValidAccessToken();
    const { allIds, totalFromApi } = await collectReviewIds(itemId, accessToken);

    if (allIds.length === 0) {
      return NextResponse.json({
        reviews: [],
        total: totalFromApi,
        message: "No reviews found in the last 90 days",
      });
    }

    const reviews = await fetchReviewsByIds(allIds, accessToken);

    return NextResponse.json({
      reviews,
      total: totalFromApi,
      reviewIdCount: allIds.length,
    });
  } catch (err) {
    console.error(`[Playground Reviews] Failed for item ${itemId}:`, err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Fetch reviews failed" },
      { status: 502 }
    );
  }
}
