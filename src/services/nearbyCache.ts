import type { Merchant } from '../types';

export const NEARBY_CACHE_TTL_MS = 3 * 60 * 1000; // 3 minutes

interface NearbyCacheEntry {
  results: Merchant[];
  expiresAt: number;
}

const nearbyStoresCache = new Map<string, NearbyCacheEntry>();

export function buildNearbyCacheKey(lat: number, lng: number, radiusKm: number): string {
  return `${lat.toFixed(4)}:${lng.toFixed(4)}:${Math.round(radiusKm)}`;
}

export function getCachedNearbyStores(
  lat: number,
  lng: number,
  radiusKm: number,
  now = Date.now()
): Merchant[] | null {
  const key = buildNearbyCacheKey(lat, lng, radiusKm);
  const entry = nearbyStoresCache.get(key);
  if (!entry) return null;

  if (now >= entry.expiresAt) {
    nearbyStoresCache.delete(key);
    return null;
  }
  return entry.results;
}

export function setCachedNearbyStores(
  lat: number,
  lng: number,
  radiusKm: number,
  results: Merchant[],
  now = Date.now()
): void {
  const key = buildNearbyCacheKey(lat, lng, radiusKm);
  nearbyStoresCache.set(key, {
    results,
    expiresAt: now + NEARBY_CACHE_TTL_MS,
  });
}

export function clearNearbyStoresCache(): void {
  nearbyStoresCache.clear();
}
