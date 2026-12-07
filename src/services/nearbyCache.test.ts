import test from 'node:test';
import assert from 'node:assert/strict';
import type { Merchant } from '../types';
import {
  buildNearbyCacheKey,
  clearNearbyStoresCache,
  getCachedNearbyStores,
  NEARBY_CACHE_TTL_MS,
  setCachedNearbyStores,
} from './nearbyCache.ts';

function makeMerchant(id: string): Merchant {
  return {
    id,
    ownerNameAr: 'أحمد',
    ownerNameEn: 'Ahmed',
    nameAr: 'متجر تجريبي',
    nameEn: 'Test Store',
    type: 'supermarket',
    logo: '',
    banner: '',
    areaId: 'area-1',
    addressAr: 'المنصورة',
    phone: '01000000000',
    rating: 4.5,
    reviewCount: 10,
    isOpen: true,
    status: 'approved',
    commissionRate: 10,
    delivery: {
      deliveryEnabled: true,
      deliveryFee: 10,
      deliveryTimeMin: 25,
      minOrder: 50,
    },
    categoryIds: ['cat-1'],
    createdAt: '2026-01-01T00:00:00Z',
  };
}

test('nearbyCache keys by rounded (lat, lng, radius) and expires after 3 minutes', () => {
  clearNearbyStoresCache();
  const sample = [makeMerchant('m-1')];
  const t0 = 1_000_000;

  assert.equal(buildNearbyCacheKey(31.04091, 31.37852, 3), '31.0409:31.3785:3');
  setCachedNearbyStores(31.04091, 31.37852, 3, sample, t0);

  // Cache hit within 3-minute TTL
  assert.deepEqual(getCachedNearbyStores(31.04092, 31.37851, 3, t0 + 60_000), sample);
  // Different radius is a cache miss
  assert.equal(getCachedNearbyStores(31.04091, 31.37852, 10, t0 + 60_000), null);
  // Expired after 3 minutes
  assert.equal(
    getCachedNearbyStores(31.04091, 31.37852, 3, t0 + NEARBY_CACHE_TTL_MS),
    null
  );
});
