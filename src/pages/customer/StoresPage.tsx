import React, { Suspense, lazy, useDeferredValue, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  List,
  Map as MapIcon,
  MapPin,
  Search,
  Store as StoreIcon,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { StoreCard } from '../../components/common/StoreCard';
import { ProductCard } from '../../components/common/ProductCard';
import { EmptyState } from '../../components/common/EmptyState';
import { SafeImage } from '../../components/common/SafeImage';
import { LocationPickerModal } from '../../components/location/LocationPickerModal';
import { RadiusControl } from '../../components/location/RadiusControl';

const NearbyStoresMap = lazy(() =>
  import('../../components/location/NearbyStoresMap').then((m) => ({ default: m.NearbyStoresMap }))
);
import {
  evaluateCoverageSupport,
  filterNearbyStores,
  formatDistanceShort,
  type NearbySortMode,
} from '../../services/locationService';
import { scoreSmartMatch } from '../../services/smartSearch';
import { formatEGP } from '../../utils/i18n';
import { usePageSeo } from '../../utils/seo';

const QUICK_TERMS_AR = ['لبن', 'بيض', 'جبنة', 'أرز', 'عيش', 'زيت', 'شيبسي', 'مناديل'];
const QUICK_TERMS_EN = ['Milk', 'Eggs', 'Cheese', 'Rice', 'Bread', 'Oil', 'Chips', 'Detergent'];

type SimpleFilter = 'nearest' | 'open_now' | 'lowest_fee';

export const StoresPage: React.FC = () => {
  const {
    language,
    t,
    areas,
    merchants,
    products,
    categories,
    customerLocation,
    setSearchRadiusKm,
  } = useApp();

  const coverage = useMemo(
    () =>
      evaluateCoverageSupport(
        { lat: customerLocation.lat, lng: customerLocation.lng },
        areas
      ),
    [customerLocation.lat, customerLocation.lng, areas]
  );
  const [searchParams, setSearchParams] = useSearchParams();

  const initialQuery = searchParams.get('q') ?? '';
  const initialCat = searchParams.get('category') ?? 'all';
  const initialView = searchParams.get('view') === 'map' ? 'map' : 'list';

  const [query, setQuery] = useState(initialQuery);
  const deferredQuery = useDeferredValue(query);
  const [selectedCategory, setSelectedCategory] = useState(initialCat);
  const [activeFilter, setActiveFilter] = useState<SimpleFilter>('nearest');
  const [viewMode, setViewMode] = useState<'list' | 'map'>(initialView);
  const [locationModalOpen, setLocationModalOpen] = useState(false);

  usePageSeo({
    title: t(
      'المحلات القريبة منك | سوبرماركت وسوبر ماركت قريب مني | جوار (Gowar Supermarket)',
      'Supermarket Near Me | Nearby Supermarkets & Grocery Stores | Gowar'
    ),
    description: t(
      'تصفح كل محلات السوبرماركت والسوبر ماركت والبقالة والمخابز القريبة من موقعك (Supermarket near me) على جوار، واعرف المسافة وسعر التوصيل واطلب أونلاين فوراً.',
      'Browse a supermarket near you on Gowar with live distance, delivery fees, and instant online ordering.'
    ),
    canonicalPath: '/stores',
  });

  const sortMode: NearbySortMode = activeFilter === 'lowest_fee' ? 'lowest_fee' : 'nearest';

  const storesInRadius = useMemo(
    () =>
      filterNearbyStores(
        merchants,
        customerLocation,
        customerLocation.searchRadiusKm,
        sortMode
      ),
    [merchants, customerLocation, sortMode]
  );

  const productsByMerchant = useMemo(() => {
    const map = new Map<string, typeof products>();
    for (const p of products) {
      const list = map.get(p.merchantId);
      if (list) list.push(p);
      else map.set(p.merchantId, [p]);
    }
    return map;
  }, [products]);

  const filteredStores = useMemo(() => {
    const q = deferredQuery.trim();
    const base = storesInRadius.filter(({ merchant: m }) => {
      if (activeFilter === 'open_now' && !m.isOpen) return false;
      if (selectedCategory !== 'all' && !m.categoryIds.includes(selectedCategory)) return false;
      return true;
    });

    if (!q) return base;

    const scored = base
      .map((evaluated, index) => {
        const { merchant: m } = evaluated;
        const storeScore = scoreSmartMatch(q, [
          m.nameAr,
          m.nameEn,
          m.addressAr,
          m.descriptionAr,
        ]);

        let bestProductScore = 0;
        const storeProducts = productsByMerchant.get(m.id) ?? [];
        for (const p of storeProducts) {
          const s = scoreSmartMatch(q, [p.nameAr, p.nameEn, p.descriptionAr]);
          if (s > bestProductScore) bestProductScore = s;
        }

        let bestCatScore = 0;
        for (const c of categories) {
          if (!m.categoryIds.includes(c.id)) continue;
          const s = scoreSmartMatch(q, [c.nameAr, c.nameEn]);
          if (s > bestCatScore) bestCatScore = s;
        }

        const totalScore =
          storeScore > 0
            ? storeScore * 1.2 + bestProductScore * 0.25
            : Math.max(bestProductScore, bestCatScore * 0.8);

        return { evaluated, totalScore, index };
      })
      .filter((entry) => entry.totalScore > 0);

    scored.sort((a, b) => b.totalScore - a.totalScore || a.index - b.index);
    return scored.map((entry) => entry.evaluated);
  }, [storesInRadius, deferredQuery, activeFilter, selectedCategory, productsByMerchant, categories]);

  // Group matching products strictly by store so customers never confuse single-store carts
  const groupedProductsByStore = useMemo(() => {
    const q = deferredQuery.trim();
    if (!q && selectedCategory === 'all') return [];

    return filteredStores
      .map((evaluated) => {
        const { merchant: store } = evaluated;
        const storeProducts = productsByMerchant.get(store.id) ?? [];
        const matched = storeProducts
          .filter((p) => {
            if (selectedCategory !== 'all' && p.categoryId !== selectedCategory) return false;
            return true;
          })
          .map((p) => {
            if (!q) return { product: p, score: 1 };
            const cat = categories.find((c) => c.id === p.categoryId);
            const score = scoreSmartMatch(q, [
              p.nameAr,
              p.nameEn,
              p.descriptionAr,
              cat?.nameAr,
              cat?.nameEn,
            ]);
            return { product: p, score };
          })
          .filter((entry) => entry.score > 0);

        if (q) {
          matched.sort((a, b) => b.score - a.score);
        }

        return { evaluated, items: matched.map((entry) => entry.product) };
      })
      .filter((group) => group.items.length > 0);
  }, [deferredQuery, selectedCategory, filteredStores, products, categories]);

  const clearAll = () => {
    setQuery('');
    setSelectedCategory('all');
    setActiveFilter('nearest');
    setSearchParams({});
  };

  const ArrowIcon = language === 'ar' ? ArrowLeft : ArrowRight;
  const quickTerms = language === 'ar' ? QUICK_TERMS_AR : QUICK_TERMS_EN;

  const filterChips: { id: SimpleFilter; label: string }[] = [
    { id: 'nearest', label: t('الأقرب ليك', 'Nearest') },
    { id: 'open_now', label: t('مفتوح دلوقتي', 'Open Now') },
    { id: 'lowest_fee', label: t('أقل رسوم توصيل', 'Lowest Delivery Fee') },
  ];

  const expandedTargetKm =
    customerLocation.searchRadiusKm < 5
      ? 5
      : customerLocation.searchRadiusKm < 10
        ? 10
        : 20;

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-3 sm:py-4 space-y-3">
      {/* Compact Location Header + Inline Search & Switcher + Filters */}
      <div className="bg-white rounded-2xl border border-[#EAE6E1] p-3 sm:p-4 space-y-2.5 shadow-2xs">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <button
              type="button"
              onClick={() => setLocationModalOpen(true)}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1B8E53] hover:underline text-start max-w-full"
            >
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              <span className="shrink-0">{t('الموقع:', 'Location:')}</span>
              <span className="text-[#1C1917] truncate">
                {language === 'ar'
                  ? customerLocation.formattedAddressAr
                  : customerLocation.formattedAddressEn}
              </span>
              <span className="underline shrink-0">{t('تغيير', 'Change')}</span>
            </button>
            <h1 className="text-base sm:text-xl font-extrabold text-[#1C1917] leading-tight">
              {t('المحلات القريبة منك', 'Nearby Stores')}
            </h1>
          </div>

          {(query || selectedCategory !== 'all' || activeFilter !== 'nearest') && (
            <button
              type="button"
              onClick={clearAll}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#FAF9F7] border border-[#EAE6E1] text-[11px] font-bold text-[#6E6A66] hover:text-[#1C1917] shrink-0"
            >
              <X className="w-3 h-3" />
              <span>{t('مسح', 'Reset')}</span>
            </button>
          )}
        </div>

        {/* Search Input + List/Map Switcher Side-by-Side */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[#6E6A66] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('بتدور على إيه؟ منتج أو محل', 'Search product or store')}
              className="w-full ps-9 pe-3 py-2 rounded-xl bg-[#FAF9F7] border border-[#EAE6E1] text-xs sm:text-sm focus:outline-none focus:border-[#1B8E53] focus:bg-white"
            />
          </div>

          {/* Compact List / Map Switcher */}
          <div className="inline-flex items-center rounded-xl bg-[#FAF9F7] border border-[#EAE6E1] p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition-colors ${
                viewMode === 'list'
                  ? 'bg-[#1B8E53] text-white'
                  : 'text-[#6E6A66] hover:text-[#1C1917]'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>{t('القائمة', 'List')}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('map')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold transition-colors ${
                viewMode === 'map'
                  ? 'bg-[#1B8E53] text-white'
                  : 'text-[#6E6A66] hover:text-[#1C1917]'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
              <span>{t('الخريطة', 'Map')}</span>
            </button>
          </div>
        </div>

        {/* Quick Search Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <span className="text-[11px] font-bold text-[#6E6A66] shrink-0">
            {t('مقترحات:', 'Try:')}
          </span>
          {quickTerms.map((term) => (
            <button
              key={term}
              type="button"
              onClick={() => setQuery(term)}
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap transition-colors shrink-0 ${
                query.trim() === term
                  ? 'bg-[#E6F5EC] border-[#1B8E53] text-[#1B8E53]'
                  : 'bg-[#FAF9F7] border-[#EAE6E1] text-[#1C1917] hover:border-[#1B8E53]'
              }`}
            >
              {term}
            </button>
          ))}
        </div>

        {/* Simple Filter Chips (hidden while searching) */}
        {!query.trim() && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-[#EAE6E1]">
            {filterChips.map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => setActiveFilter(chip.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-bold border transition-colors ${
                  activeFilter === chip.id
                    ? 'bg-[#1B8E53] text-white border-[#1B8E53]'
                    : 'bg-[#FAF9F7] text-[#1C1917] border-[#EAE6E1] hover:border-[#1B8E53]'
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Customer Search Radius Control */}
      <RadiusControl matchingCount={filteredStores.length} compact />

      {/* Map View */}
      {viewMode === 'map' && (
        <Suspense
          fallback={
            <div className="h-[380px] rounded-2xl border border-[#EAE6E1] bg-white flex items-center justify-center text-xs font-bold text-[#6E6A66]">
              {t('جاري تحميل الخريطة...', 'Loading map...')}
            </div>
          }
        >
          <NearbyStoresMap stores={filteredStores} />
        </Suspense>
      )}

      {/* Grouped Product Search Results (List mode or below map when searching) */}
      {groupedProductsByStore.length > 0 && (
        <section className="space-y-4">
          <div>
            <h2 className="text-lg font-extrabold text-[#1C1917]">
              {query.trim()
                ? t(`نتائج "${query.trim()}" حسب المحل`, `Results for "${query.trim()}" by Store`)
                : t('المنتجات حسب المحل', 'Products by Store')}
            </h2>
            <p className="text-xs text-[#6E6A66]">
              {t(
                'كل محل له سعره وتوصيله الخاص — اختر المحل اللي يناسبك وأضف منتجاته للسلة',
                'Each store sets its own price and delivery — add items from one store at a time'
              )}
            </p>
          </div>

          <div className="space-y-5">
            {groupedProductsByStore.map(({ evaluated, items }) => {
              const { merchant: store, distanceKm, isDeliverable, deliveryStatus } = evaluated;
              return (
                <div
                  key={store.id}
                  className="bg-white rounded-2xl border border-[#EAE6E1] p-4 sm:p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#EAE6E1]">
                    <Link
                      to={`/stores/${store.id}`}
                      className="flex items-center gap-3 min-w-0 group"
                    >
                      <SafeImage
                        src={store.logo}
                        alt={store.nameAr}
                        className="w-11 h-11 rounded-xl border border-[#EAE6E1] object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm sm:text-base font-extrabold text-[#1C1917] group-hover:text-[#1B8E53]">
                            {language === 'ar' ? store.nameAr : store.nameEn}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                              store.isOpen
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {store.isOpen ? t('مفتوح دلوقتي', 'Open') : t('مغلق', 'Closed')}
                          </span>
                          {!isDeliverable && (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
                              {deliveryStatus === 'pickup_only'
                                ? t('استلام فقط', 'Pickup only')
                                : t('خارج نطاق التوصيل', 'Outside delivery area')}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#6E6A66] mt-0.5">
                          {t('التوصيل:', 'Delivery:')}{' '}
                          <strong className="text-[#1B8E53]">
                            {isDeliverable
                              ? formatEGP(store.delivery.deliveryFee, language)
                              : t('غير متاح', 'Unavailable')}
                          </strong>{' '}
                          • {store.delivery.deliveryTimeMin} {t('دقيقة', 'min')} •{' '}
                          {formatDistanceShort(distanceKm, language)}
                        </p>
                      </div>
                    </Link>

                    <Link
                      to={`/stores/${store.id}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E6F5EC] text-[#1B8E53] hover:bg-[#1B8E53] hover:text-white text-xs font-bold transition-colors"
                    >
                      <span>{t('شوف كل المحل', 'Open Store')}</span>
                      <ArrowIcon className="w-3.5 h-3.5" />
                    </Link>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4">
                    {items.map((prod) => (
                      <ProductCard key={prod.id} product={prod} />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Stores Directory */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-[#1C1917]">
            {t('المحلات المتاحة', 'Available Stores')} ({filteredStores.length})
          </h2>
          <span className="text-[11px] text-[#6E6A66]">
            {t('المسافات محسوبة بشكل تقريبي من موقعك', 'Distances are approximate straight-line')}
          </span>
        </div>

        {filteredStores.length === 0 ? (
          <EmptyState
            icon={StoreIcon}
            title={
              !coverage.isSupported
                ? t(
                    'هذه المنطقة خارج نطاق تغطية جوار حالياً',
                    'This location is outside Gowar’s supported coverage'
                  )
                : t(
                    `مفيش محلات ضمن نطاق ${customerLocation.searchRadiusKm} كم`,
                    `No stores found within ${customerLocation.searchRadiusKm} KM`
                  )
            }
            description={
              !coverage.isSupported
                ? t(
                    'نعمل حالياً في المنصورة والمناطق المتاحة. يمكنك تغيير موقعك لاختيار المنصورة أو أي منطقة مدعومة.',
                    'Gowar currently serves Mansoura and active supported neighborhoods. Change your location to browse supported stores.'
                  )
                : t(
                    'زود نطاق البحث لتشوف محلات أكتر حول موقعك، أو امسح التصفية الحالية.',
                    'Increase your search radius to discover nearby stores, or reset active filters.'
                  )
            }
            action={
              <div className="flex flex-wrap justify-center gap-2">
                {customerLocation.searchRadiusKm < 20 && (
                  <button
                    type="button"
                    onClick={() => setSearchRadiusKm(expandedTargetKm)}
                    className="px-5 py-2.5 rounded-xl bg-[#1B8E53] text-white text-xs font-bold hover:bg-[#147242]"
                  >
                    {t(
                      `زود نطاق البحث إلى ${expandedTargetKm} كم`,
                      `Expand Radius to ${expandedTargetKm} KM`
                    )}
                  </button>
                )}
                {(query || selectedCategory !== 'all' || activeFilter !== 'nearest') && (
                  <button
                    type="button"
                    onClick={clearAll}
                    className="px-5 py-2.5 rounded-xl border border-[#EAE6E1] bg-white text-[#1C1917] text-xs font-bold"
                  >
                    {t('مسح التصفية', 'Reset Filters')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setLocationModalOpen(true)}
                  className="px-4 py-2.5 rounded-xl border border-[#EAE6E1] bg-white text-[#1B8E53] text-xs font-bold"
                >
                  {t('تغيير الموقع', 'Change Location')}
                </button>
              </div>
            }
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredStores.map(({ merchant, distanceKm }) => (
              <StoreCard
                key={merchant.id}
                merchant={merchant}
                distanceKmOverride={distanceKm}
              />
            ))}
          </div>
        )}
      </section>

      <LocationPickerModal
        open={locationModalOpen}
        onClose={() => setLocationModalOpen(false)}
      />
    </div>
  );
};
