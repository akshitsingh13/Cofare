import { Linking } from "react-native";
import * as Location from "expo-location";

export type LatLng = {
  latitude: number;
  longitude: number;
};

let cachedCoords: LatLng | null = null;

export async function getFastCurrentPosition(
  onFresh?: (coords: LatLng) => void
): Promise<LatLng | null> {
  if (cachedCoords) {
    // Refine in background
    Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    })
      .then((pos) => {
        const fresh = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        };
        cachedCoords = fresh;
        onFresh?.(fresh);
      })
      .catch(() => {});
    return cachedCoords;
  }

  const lastKnown = await Location.getLastKnownPositionAsync({
    maxAge: 120000,
  });

  if (lastKnown) {
    const fast = {
      latitude: lastKnown.coords.latitude,
      longitude: lastKnown.coords.longitude,
    };
    cachedCoords = fast;
    Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    })
      .then((pos) => {
        const fresh = {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        };
        cachedCoords = fresh;
        onFresh?.(fresh);
      })
      .catch(() => {});
    return fast;
  }

  const current = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.Balanced,
  });
  const coords = {
    latitude: current.coords.latitude,
    longitude: current.coords.longitude,
  };
  cachedCoords = coords;
  return coords;
}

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
  place_id?: number;
  lat: string;
  lon: string;
  name?: string;
  display_name?: string;
};

export type PlaceSuggestion = {
  id: string;
  name: string;
  subtitle: string;
  latitude: number;
  longitude: number;
};

type PhotonFeature = {
  geometry: {
    coordinates: [number, number]; // [lng, lat]
  };
  properties: {
    osm_id?: number;
    name?: string;
    street?: string;
    district?: string;
    city?: string;
    state?: string;
    country?: string;
  };
};

type PhotonResponse = {
  features?: PhotonFeature[];
};

export async function searchPlaceSuggestions(
  query: string,
  city: CityInfo
): Promise<PlaceSuggestion[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  // Photon is an OpenStreetMap-based autocomplete API that finds shops, schools, offices, and landmarks
  const url =
    `https://photon.komoot.io/api/?q=${encodeURIComponent(trimmed)}` +
    `&lat=${city.latitude}&lon=${city.longitude}&limit=6`;

  const response = await fetch(url, { headers: NOMINATIM_HEADERS });
  if (!response.ok) return [];

  const data = (await response.json()) as PhotonResponse;
  const features = data.features ?? [];
  const suggestions: PlaceSuggestion[] = [];

  for (let i = 0; i < features.length; i++) {
    const f = features[i];
    const [longitude, latitude] = f.geometry.coordinates;
    if (
      typeof latitude !== "number" ||
      typeof longitude !== "number" ||
      Number.isNaN(latitude) ||
      Number.isNaN(longitude)
    ) {
      continue;
    }

    const p = f.properties;
    const name = p.name || p.street || p.district || p.city || trimmed;
    const subtitleParts = [p.street, p.district, p.city, p.state].filter(
      (part): part is string => Boolean(part) && part !== name
    );

    suggestions.push({
      id: String(p.osm_id ?? `${latitude}-${longitude}-${i}`),
      name,
      subtitle: subtitleParts.slice(0, 3).join(", "),
      latitude,
      longitude,
    });
  }

  return suggestions;
}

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

export function openRouteInGoogleMaps(
  pickupLat: number,
  pickupLng: number,
  dropLat: number,
  dropLng: number
): Promise<void> {
  const url = `https://www.google.com/maps/dir/?api=1&origin=${pickupLat},${pickupLng}&destination=${dropLat},${dropLng}`;
  return Linking.openURL(url);
}
