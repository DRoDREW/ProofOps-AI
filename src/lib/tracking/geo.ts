export const DEFAULT_FACILITY_ORIGIN = {
  lat: -6.2088,
  lng: 106.8215,
};

const EARTH_RADIUS_METERS = 6_371_000;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Computes great-circle distance in meters using the Haversine formula.
 */
export function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_METERS * c * 10) / 10;
}

export function isWithinGeofence(
  techLat: number,
  techLng: number,
  siteLat: number,
  siteLng: number,
  radiusMeters: number,
): { distanceMeters: number; withinGeofence: boolean } {
  const distanceMeters = haversineDistanceMeters(techLat, techLng, siteLat, siteLng);
  return {
    distanceMeters,
    withinGeofence: distanceMeters <= radiusMeters,
  };
}

export function inferSiteCoordinates(location?: string | null): { lat: number; lng: number } {
  const normalized = (location ?? "").toLowerCase();
  if (normalized.includes("lobby")) {
    return { lat: -6.2092, lng: 106.8221 };
  }
  if (normalized.includes("basement")) {
    return { lat: -6.2083, lng: 106.8209 };
  }
  if (normalized.includes("level 2") || normalized.includes("ac-003")) {
    return { lat: -6.2088, lng: 106.8215 };
  }
  return DEFAULT_FACILITY_ORIGIN;
}
