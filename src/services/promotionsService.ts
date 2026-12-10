import { apiRequest, IS_BACKEND_API_ENABLED } from './apiClient';
import promoBannerImg from '../assets/promo-banner.jpg';
import promoBasketImg from '../assets/promo-basket.png';
import type {
  AdminPromotion,
  Promotion,
  PromotionAnalyticsSummary,
  PromotionPricingModel,
  PromotionType,
} from '../types';
import {
  mapAdminPromotion,
  mapPublicPromotion,
  type BackendAdminPromotionPayload,
  type BackendPublicPromotionPayload,
} from './promotionsHelpers';

const DEMO_PROMOTIONS_KEY = 'gowar_demo_promotions_v3';
let memoryDemoPromotions: AdminPromotion[] | null = null;

function createDefaultDemoPromotions(): AdminPromotion[] {
  const now = Date.now();
  const startIso = new Date(now - 24 * 60 * 60 * 1000).toISOString();
  const endIso = new Date(now + 30 * 24 * 60 * 60 * 1000).toISOString();
  const createdIso = new Date(now - 24 * 60 * 60 * 1000).toISOString();
  return [
    {
      id: 'demo-promo-1',
      titleAr: 'عروض التوفير الأسبوعية على احتياجات البيت',
      titleEn: 'Weekly Neighborhood Grocery Deals',
      descriptionAr: 'خصومات تصل إلى 25% على الألبان والمشروبات ومنتجات السوبر ماركت القريبة منك.',
      descriptionEn: 'Save up to 25% on dairy, beverages, and daily essentials from nearby stores.',
      discountLabelAr: 'خصم حتى 25%',
      discountLabelEn: 'Up to 25% OFF',
      image: promoBannerImg,
      mobileImage: promoBasketImg,
      imageUrlRaw: promoBannerImg,
      mobileImageUrlRaw: promoBasketImg,
      promotionType: 'general',
      targetStoreId: null,
      targetProductId: null,
      targetCategoryId: null,
      targetAreaId: null,
      customDestination: '/stores',
      ctaTextAr: 'تسوق الآن',
      ctaTextEn: 'Shop Now',
      overlayColor: '#13442A',
      displayOrder: 0,
      startAt: startIso,
      endAt: endIso,
      isActive: true,
      isArchived: false,
      impressionsCount: 120,
      clicksCount: 18,
      ctr: 15,
      isPaidCampaign: false,
      sponsorMerchantId: null,
      campaignBudget: null,
      pricingModel: '',
      priorityBoost: 0,
      createdAt: createdIso,
      updatedAt: createdIso,
    },
    {
      id: 'demo-promo-2',
      titleAr: 'توصيل سريع من ماركت البركة',
      titleEn: 'Fast Delivery from El Baraka Market',
      descriptionAr: 'اطلب طلبات البيت اليومية الآن وتوصلك في أقل من 25 دقيقة.',
      descriptionEn: 'Order your daily groceries now with delivery under 25 minutes.',
      discountLabelAr: 'توصيل سريع',
      discountLabelEn: 'Fast Delivery',
      image: promoBannerImg,
      mobileImage: promoBasketImg,
      imageUrlRaw: promoBannerImg,
      mobileImageUrlRaw: promoBasketImg,
      promotionType: 'store',
      targetStoreId: 'm-1',
      targetStoreNameAr: 'ماركت البركة',
      targetStoreNameEn: 'El Baraka Market',
      targetProductId: null,
      targetCategoryId: null,
      targetAreaId: null,
      customDestination: '',
      ctaTextAr: 'ادخل المحل',
      ctaTextEn: 'Visit Store',
      overlayColor: '#1C1917',
      displayOrder: 1,
      startAt: startIso,
      endAt: endIso,
      isActive: true,
      isArchived: false,
      impressionsCount: 84,
      clicksCount: 11,
      ctr: 13.1,
      isPaidCampaign: false,
      sponsorMerchantId: null,
      campaignBudget: null,
      pricingModel: '',
      priorityBoost: 0,
      createdAt: createdIso,
      updatedAt: createdIso,
    },
  ];
}

function readDemoPromotions(): AdminPromotion[] {
  if (memoryDemoPromotions) return memoryDemoPromotions;
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(DEMO_PROMOTIONS_KEY);
      if (raw !== null) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          memoryDemoPromotions = parsed;
          return memoryDemoPromotions;
        }
      }
    } catch {
      // ignore storage errors
    }
  }
  const defaults = createDefaultDemoPromotions();
  writeDemoPromotions(defaults);
  return defaults;
}

function writeDemoPromotions(items: AdminPromotion[]): void {
  const sorted = [...items].sort((a, b) => a.displayOrder - b.displayOrder);
  memoryDemoPromotions = sorted;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(DEMO_PROMOTIONS_KEY, JSON.stringify(sorted));
    } catch {
      // ignore storage quota errors
    }
  }
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

async function buildDemoPromotionFromFormData(
  formData: FormData,
  existing?: AdminPromotion
): Promise<AdminPromotion> {
  const nowIso = new Date().toISOString();
  const str = (key: string, fallback = '') => {
    const val = formData.get(key);
    return typeof val === 'string' ? val : fallback;
  };
  const optStr = (key: string): string | null => {
    const val = formData.get(key);
    return typeof val === 'string' && val.trim() ? val.trim() : null;
  };

  let desktopImage = existing?.image ?? '';
  let desktopRaw = existing?.imageUrlRaw ?? '';
  const imageFile = formData.get('image');
  const imageUrlField = str('image_url').trim();
  if (imageFile instanceof File && imageFile.size > 0) {
    desktopImage = await fileToDataUrl(imageFile);
  } else if (imageUrlField) {
    desktopImage = imageUrlField;
    desktopRaw = imageUrlField;
  }

  let mobileImage = existing?.mobileImage ?? desktopImage;
  let mobileRaw = existing?.mobileImageUrlRaw ?? '';
  const mobileFile = formData.get('mobile_image');
  const mobileUrlField = str('mobile_image_url').trim();
  if (mobileFile instanceof File && mobileFile.size > 0) {
    mobileImage = await fileToDataUrl(mobileFile);
  } else if (mobileUrlField) {
    mobileImage = mobileUrlField;
    mobileRaw = mobileUrlField;
  } else if (!mobileImage) {
    mobileImage = desktopImage;
  }

  const promoType = (str('promotion_type', existing?.promotionType ?? 'general') ||
    'general') as PromotionType;
  const pricingModel = str('pricing_model', existing?.pricingModel ?? '') as PromotionPricingModel;
  const titleAr = str('title', existing?.titleAr ?? '').trim();

  return {
    id: existing?.id ?? `demo-promo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    titleAr,
    titleEn: str('title_en', existing?.titleEn ?? titleAr).trim() || titleAr,
    descriptionAr: str('description', existing?.descriptionAr ?? ''),
    descriptionEn: str('description_en', existing?.descriptionEn ?? ''),
    discountLabelAr: str('discount_label', existing?.discountLabelAr ?? ''),
    discountLabelEn: str('discount_label_en', existing?.discountLabelEn ?? ''),
    image: desktopImage,
    mobileImage,
    imageUrlRaw: desktopRaw,
    mobileImageUrlRaw: mobileRaw,
    promotionType: promoType,
    targetStoreId: promoType === 'store' ? optStr('target_store') : null,
    targetProductId: promoType === 'product' ? optStr('target_product') : null,
    targetCategoryId: promoType === 'category' ? optStr('target_category') : null,
    targetAreaId: promoType === 'general' ? optStr('target_area') : null,
    customDestination:
      promoType === 'general'
        ? str('custom_destination', existing?.customDestination ?? '/stores') || '/stores'
        : '',
    ctaTextAr: str('cta_text', existing?.ctaTextAr ?? 'تسوق الآن') || 'تسوق الآن',
    ctaTextEn: str('cta_text_en', existing?.ctaTextEn ?? 'Shop Now') || 'Shop Now',
    overlayColor: str('overlay_color', existing?.overlayColor ?? '#1C1917') || '#1C1917',
    displayOrder: Number(str('display_order', String(existing?.displayOrder ?? 0))) || 0,
    startAt: str('start_at', existing?.startAt ?? nowIso),
    endAt: str('end_at', existing?.endAt ?? nowIso),
    isActive: formData.has('is_active')
      ? str('is_active') === 'true'
      : (existing?.isActive ?? true),
    isArchived: existing?.isArchived ?? false,
    impressionsCount: existing?.impressionsCount ?? 0,
    clicksCount: existing?.clicksCount ?? 0,
    ctr: existing?.ctr ?? 0,
    isPaidCampaign: formData.has('is_paid_campaign')
      ? str('is_paid_campaign') === 'true'
      : (existing?.isPaidCampaign ?? false),
    sponsorMerchantId: existing?.sponsorMerchantId ?? null,
    campaignBudget: optStr('campaign_budget') ?? existing?.campaignBudget ?? null,
    pricingModel,
    priorityBoost: Number(str('priority_boost', String(existing?.priorityBoost ?? 0))) || 0,
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
  };
}

export {
  ALLOWED_BANNER_MIME_TYPES,
  MAX_BANNER_FILE_BYTES,
  mapAdminPromotion,
  mapPublicPromotion,
  resolvePromotionDestination,
  validateBannerImageFile,
  validatePromotionDraft,
} from './promotionsHelpers';
export type {
  BackendAdminPromotionPayload,
  BackendPublicPromotionPayload,
  PromotionDraftValidationInput,
} from './promotionsHelpers';

export const promotionsApi = {
  async fetchPublicPromotions(params?: {
    latitude?: number;
    longitude?: number;
    areaId?: string;
  }): Promise<Promotion[]> {
    if (!IS_BACKEND_API_ENABLED) {
      const now = Date.now();
      return readDemoPromotions().filter((p) => {
        if (p.isArchived || !p.isActive) return false;
        const startMs = new Date(p.startAt).getTime();
        const endMs = new Date(p.endAt).getTime();
        if (Number.isFinite(startMs) && startMs > now) return false;
        if (Number.isFinite(endMs) && endMs < now) return false;
        if (params?.areaId && p.targetAreaId && p.targetAreaId !== params.areaId) return false;
        return true;
      });
    }
    const qs = new URLSearchParams();
    if (
      params?.latitude !== undefined &&
      params?.longitude !== undefined &&
      Number.isFinite(params.latitude) &&
      Number.isFinite(params.longitude)
    ) {
      qs.set('latitude', String(params.latitude));
      qs.set('longitude', String(params.longitude));
    }
    if (params?.areaId) {
      qs.set('area_id', params.areaId);
    }
    const query = qs.toString();
    const list = await apiRequest<BackendPublicPromotionPayload[]>(
      `/promotions/${query ? `?${query}` : ''}`,
      { skipAuth: true }
    );
    return Array.isArray(list) ? list.map(mapPublicPromotion) : [];
  },

  trackView(promotionId: string): Promise<{ tracked: boolean; counted: boolean }> {
    if (!IS_BACKEND_API_ENABLED) {
      const list = readDemoPromotions();
      const target = list.find((p) => p.id === promotionId);
      if (target) {
        target.impressionsCount += 1;
        target.ctr =
          target.impressionsCount > 0
            ? Number(((target.clicksCount / target.impressionsCount) * 100).toFixed(2))
            : 0;
        writeDemoPromotions(list);
      }
      return Promise.resolve({ tracked: Boolean(target), counted: Boolean(target) });
    }
    return apiRequest(`/promotions/${promotionId}/track-view/`, {
      method: 'POST',
      skipAuth: true,
    });
  },

  trackClick(promotionId: string): Promise<{ tracked: boolean; counted: boolean }> {
    if (!IS_BACKEND_API_ENABLED) {
      const list = readDemoPromotions();
      const target = list.find((p) => p.id === promotionId);
      if (target) {
        target.clicksCount += 1;
        target.ctr =
          target.impressionsCount > 0
            ? Number(((target.clicksCount / target.impressionsCount) * 100).toFixed(2))
            : 0;
        writeDemoPromotions(list);
      }
      return Promise.resolve({ tracked: Boolean(target), counted: Boolean(target) });
    }
    return apiRequest(`/promotions/${promotionId}/track-click/`, {
      method: 'POST',
      skipAuth: true,
    });
  },

  async fetchAdminPromotions(): Promise<AdminPromotion[]> {
    if (!IS_BACKEND_API_ENABLED) return readDemoPromotions();
    const res = await apiRequest<
      BackendAdminPromotionPayload[] | { results: BackendAdminPromotionPayload[] }
    >('/admin/promotions/?page_size=100');
    const items = Array.isArray(res) ? res : res.results ?? [];
    return items.map(mapAdminPromotion);
  },

  async fetchAdminAnalytics(): Promise<PromotionAnalyticsSummary> {
    if (!IS_BACKEND_API_ENABLED) {
      const list = readDemoPromotions().filter((p) => !p.isArchived);
      const now = Date.now();
      let activeLiveCount = 0;
      let scheduledCount = 0;
      let expiredCount = 0;
      let totalImpressions = 0;
      let totalClicks = 0;
      for (const p of list) {
        const startMs = new Date(p.startAt).getTime();
        const endMs = new Date(p.endAt).getTime();
        if (endMs < now) expiredCount += 1;
        else if (p.isActive && startMs > now) scheduledCount += 1;
        else if (p.isActive) activeLiveCount += 1;
        totalImpressions += p.impressionsCount;
        totalClicks += p.clicksCount;
      }
      return {
        totalPromotions: list.length,
        activeLiveCount,
        scheduledCount,
        expiredCount,
        totalImpressions,
        totalClicks,
        overallCtr:
          totalImpressions > 0 ? Number(((totalClicks / totalImpressions) * 100).toFixed(2)) : 0,
      };
    }
    const res = await apiRequest<{
      total_promotions: number;
      active_live_count: number;
      scheduled_count: number;
      expired_count: number;
      total_impressions: number;
      total_clicks: number;
      overall_ctr: number;
    }>('/admin/promotions/analytics/');
    return {
      totalPromotions: res.total_promotions,
      activeLiveCount: res.active_live_count,
      scheduledCount: res.scheduled_count,
      expiredCount: res.expired_count,
      totalImpressions: res.total_impressions,
      totalClicks: res.total_clicks,
      overallCtr: res.overall_ctr,
    };
  },

  async createAdminPromotion(formData: FormData): Promise<AdminPromotion> {
    if (!IS_BACKEND_API_ENABLED) {
      const created = await buildDemoPromotionFromFormData(formData);
      const list = readDemoPromotions();
      writeDemoPromotions([...list, created]);
      return created;
    }
    const res = await apiRequest<BackendAdminPromotionPayload>('/admin/promotions/', {
      method: 'POST',
      body: formData,
    });
    return mapAdminPromotion(res);
  },

  async updateAdminPromotion(id: string, formData: FormData): Promise<AdminPromotion> {
    if (!IS_BACKEND_API_ENABLED) {
      const list = readDemoPromotions();
      const idx = list.findIndex((p) => p.id === id);
      if (idx === -1) throw new Error('Promotion not found');
      const updated = await buildDemoPromotionFromFormData(formData, list[idx]);
      list[idx] = updated;
      writeDemoPromotions(list);
      return updated;
    }
    const res = await apiRequest<BackendAdminPromotionPayload>(`/admin/promotions/${id}/`, {
      method: 'PATCH',
      body: formData,
    });
    return mapAdminPromotion(res);
  },

  async toggleAdminPromotionActive(id: string): Promise<AdminPromotion> {
    if (!IS_BACKEND_API_ENABLED) {
      const list = readDemoPromotions();
      const idx = list.findIndex((p) => p.id === id);
      if (idx === -1) throw new Error('Promotion not found');
      const updated: AdminPromotion = {
        ...list[idx],
        isActive: !list[idx].isActive,
        updatedAt: new Date().toISOString(),
      };
      list[idx] = updated;
      writeDemoPromotions(list);
      return updated;
    }
    const res = await apiRequest<BackendAdminPromotionPayload>(
      `/admin/promotions/${id}/toggle-active/`,
      { method: 'POST' }
    );
    return mapAdminPromotion(res);
  },

  archiveAdminPromotion(id: string): Promise<void> {
    if (!IS_BACKEND_API_ENABLED) {
      const list = readDemoPromotions().map((p) =>
        p.id === id
          ? { ...p, isArchived: true, isActive: false, updatedAt: new Date().toISOString() }
          : p
      );
      writeDemoPromotions(list);
      return Promise.resolve();
    }
    return apiRequest(`/admin/promotions/${id}/`, { method: 'DELETE' });
  },

  reorderAdminPromotions(items: Array<{ id: string; display_order: number }>): Promise<void> {
    if (!IS_BACKEND_API_ENABLED) {
      const orderMap = new Map(items.map((item) => [item.id, item.display_order]));
      const list = readDemoPromotions().map((p) =>
        orderMap.has(p.id)
          ? { ...p, displayOrder: orderMap.get(p.id)!, updatedAt: new Date().toISOString() }
          : p
      );
      writeDemoPromotions(list);
      return Promise.resolve();
    }
    return apiRequest('/admin/promotions/reorder/', {
      method: 'POST',
      body: { items },
    });
  },
};
