import { NextResponse } from 'next/server';
import { createAdminClient } from '@/utils/supabase/admin';
import { getPostExOperationalCities } from '@/lib/postex';
import { getPostExShippingConfig } from '@/app/admin/actions';

// PostEx's API rate-limits aggressively and this endpoint is hit on every
// checkout load, so successful city lists are cached in store_settings (TTL
// below). A stale cache also serves as a fallback when the live fetch fails,
// so production never shows an empty city dropdown.
export const dynamic = 'force-dynamic';

const CITIES_CACHE_KEY = 'postex_cities_cache';
const CITIES_TTL_MS = 24 * 60 * 60 * 1000;

async function readCachedCities(admin: ReturnType<typeof createAdminClient>): Promise<{ cities: string[]; cachedAt: number } | null> {
  const { data } = await admin
    .from("store_settings")
    .select("value")
    .eq("key", CITIES_CACHE_KEY)
    .maybeSingle();
  if (!data?.value) return null;
  try {
    const v = JSON.parse(data.value);
    if (Array.isArray(v.cities)) {
      return { cities: v.cities, cachedAt: typeof v.cachedAt === "number" ? v.cachedAt : 0 };
    }
  } catch (err) {
    console.warn("[Cities Cache] Corrupt cache entry:", err);
  }
  return null;
}

async function writeCitiesCache(admin: ReturnType<typeof createAdminClient>, cities: string[]) {
  await admin.from("store_settings").upsert({
    key: CITIES_CACHE_KEY,
    value: JSON.stringify({ cities, cachedAt: Date.now() }),
    updated_at: new Date().toISOString(),
  });
  // ignore errors — a failed cache write just means next request refetches
}

export async function GET() {
  const admin = createAdminClient();
  const shippingConfig = await getPostExShippingConfig();

  const cached = await readCachedCities(admin);
  let cityNames = cached?.cities ?? [];
  const cacheAgeMs = cached ? Date.now() - cached.cachedAt : Infinity;

  if (cacheAgeMs >= CITIES_TTL_MS) {
    try {
      const postexCities = await getPostExOperationalCities('Delivery');
      if (Array.isArray(postexCities) && postexCities.length > 0) {
        const names = postexCities
          .map((c: { operationalCityName?: string }) => c.operationalCityName)
          .filter((n): n is string => Boolean(n))
          .sort((a: string, b: string) => a.localeCompare(b));

        if (names.length > 0) {
          cityNames = names;
          await writeCitiesCache(admin, names);
        }
      }
    } catch (err) {
      console.error('[Cities API] Error fetching PostEx cities:', err);
    }
  }

  return NextResponse.json({
    cities: cityNames,
    shippingConfig,
  });
}