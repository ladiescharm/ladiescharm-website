import { NextResponse } from 'next/server';
import { getPostExOperationalCities } from '@/lib/postex';
import { getShippingSettings } from '@/app/admin/actions';

export async function GET() {
  const shippingSettings = await getShippingSettings();
  let cityNames: string[] = [];

  try {
    const postexCities = await getPostExOperationalCities('Delivery');

    if (Array.isArray(postexCities) && postexCities.length > 0) {
      const names = postexCities
        .map((c: any) => c.operationalCityName)
        .filter(Boolean);

      if (names.length > 0) {
        names.sort((a: string, b: string) => a.localeCompare(b));
        cityNames = names;
      }
    }
  } catch (err) {
    console.error('[Cities API] Error fetching PostEx cities:', err);
  }

  return NextResponse.json({
    cities: cityNames,
    shippingSettings,
  });
}
