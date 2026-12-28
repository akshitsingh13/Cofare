export type CityInfo = {
  name: string;
  latitude: number;
  longitude: number;
};

export const DEFAULT_CITY: CityInfo = {
  name: "New Delhi",
  latitude: 28.6139,
  longitude: 77.209,
};

export const CITY_RADIUS_KM = 35;

const NOMINATIM_HEADERS = {
  "User-Agent": "CofareStudentApp/1.0",
  Accept: "application/json",
};

export function getDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusKm * c;
}

type NominatimSearchItem = {
  lat: string;
  lon: string;
  name?: string;
  display_name?: string;
};

export async function searchCity(query: string): Promise<CityInfo | null> {
  const trimmed = query.trim();
  if (!trimmed) return null;

  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
    trimmed
  )}`;
  const response = await fetch(url, { headers: NOMINATIM_HEADERS });
  if (!response.ok) return null;

  const results = (await response.json()) as NominatimSearchItem[];
  if (!results.length) return null;

  const first = results[0];
  const latitude = Number(first.lat);
  const longitude = Number(first.lon);
  if (Number.isNaN(latitude) || Number.isNaN(longitude)) return null;

  const shortName =
    first.name ||
    first.display_name?.split(",")[0]?.trim() ||
    trimmed;

  return { name: shortName, latitude, longitude };
}

type NominatimReverseResult = {
  display_name?: string;
  address?: {
    road?: string;
    neighbourhood?: string;
    suburb?: string;
    city?: string;
    town?: string;
    village?: string;
    state_district?: string;
  };
};

export async function reverseGeocodeLocation(
  latitude: number,
  longitude: number
): Promise<{ placeName: string; city: string | null }> {
  const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`;
  const response = await fetch(url, { headers: NOMINATIM_HEADERS });
  if (!response.ok) {
    return { placeName: "Selected location", city: null };
  }

  const data = (await response.json()) as NominatimReverseResult;
  const addr = data.address;
  const city =
    addr?.city ||
    addr?.town ||
    addr?.village ||
    addr?.state_district ||
    null;

  const parts = [addr?.road, addr?.neighbourhood, addr?.suburb].filter(
    (part): part is string => Boolean(part)
  );

  const placeName =
    parts.length > 0
      ? parts.slice(0, 2).join(", ")
      : data.display_name?.split(",").slice(0, 2).join(",").trim() ||
        "Selected location";

  return { placeName, city };
}
