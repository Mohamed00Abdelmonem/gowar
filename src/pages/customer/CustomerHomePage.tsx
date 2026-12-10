import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Map as MapIcon,
  MapPin,
  Search,
  Store as StoreIcon,
  Tag,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { StoreCard } from '../../components/common/StoreCard';
import { ProductCard } from '../../components/common/ProductCard';
import { EmptyState } from '../../components/common/EmptyState';
import { SafeImage } from '../../components/common/SafeImage';
import { LocationPickerModal } from '../../components/location/LocationPickerModal';
import { RadiusControl } from '../../components/location/RadiusControl';
import { PromoBannerCarousel } from '../../components/promotions/PromoBannerCarousel';
import { filterNearbyStores } from '../../services/locationService';
import { PRODUCT_IMAGES } from '../../utils/visuals';
import { usePageSeo } from '../../utils/seo';
import promoBannerImg from '../../assets/promo-banner.jpg';

const SEARCH_SUGGESTIONS = [
  { ar: 'لبن', en: 'Milk', image: PRODUCT_IMAGES.milk },
  { ar: 'جبنة', en: 'Cheese', image: PRODUCT_IMAGES.cheese },
  { ar: 'زيت', en: 'Oil', image: PRODUCT_IMAGES.oil },
  { ar: 'مكرونة', en: 'Pasta', image: PRODUCT_IMAGES.pasta },
  { ar: 'أرز', en: 'Rice', image: PRODUCT_IMAGES.rice },
  { ar: 'بيض', en: 'Eggs', image: PRODUCT_IMAGES.eggs },
  { ar: 'عيش', en: 'Bread', image: PRODUCT_IMAGES.bread },
];

const CATEGORY_PHOTO_FALLBACK: Record<string, string> = {
  ShoppingBasket: PRODUCT_IMAGES.rice,
  Milk: PRODUCT_IMAGES.milk,
  CupSoda: PRODUCT_IMAGES.juice,
  Cookie: PRODUCT_IMAGES.chips,
  Sparkles: PRODUCT_IMAGES.detergent,
  Croissant: PRODUCT_IMAGES.bread,
  Apple: PRODUCT_IMAGES.tomatoes,
  Home: PRODUCT_IMAGES.tissues,
};

export const CustomerHomePage: React.FC = () => {
  const {
    language,
    t,
    merchants,
    products,
    categories,
    customerLocation,
    setSearchRadiusKm,
  } = useApp();

  const globalCategories = useMemo(
    () => categories.filter((c) => c.isGlobal),
    [categories]
  );

  const [homeSearch, setHomeSearch] = useState('');
  const [homeFilter, setHomeFilter] = useState<
    | 'all'
    | 'lowest_fee'
    | 'free_delivery'
    | 'fastest'
    | 'top_rated'
    | 'open_now'
    | 'has_offers'
  >('all');
  const [locationPickerOpen, setLocationPickerOpen] = useState(false);
  const navigate = useNavigate();

  usePageSeo({
    title: t(
      'جوار | سوبر ماركت قريب منك وتوصيل طلبات البيت (Gowar)',
      'Gowar | Nearby Supermarkets & Local Grocery Delivery'
    ),
    description: t(
      'اطلب احتياجات البيت اليومية من أقرب سوبر ماركت وبقالة ومخبز حواليك عبر جوار. قارن الأسعار والمسافة واطلب مباشرة من المحل لباب بيتك.',
      'Order daily groceries from nearby neighborhood supermarkets, grocery stores, and bakeries with Gowar.'
    ),
    canonicalPath: '/',
  });

  const approvedMerchants = useMemo(
    () => merchants.filter((m) => m.status === 'approved'),
    [merchants]
  );

  // Nearby stores within customer selected search radius, sorted nearest first
  const nearbyEvaluated = useMemo(
    () =>
      filterNearbyStores(
        approvedMerchants,
        customerLocation,
        customerLocation.searchRadiusKm,
        'nearest'
      ),
    [approvedMerchants, customerLocation]
  );

  const storeIdsWithOffers = useMemo(() => {
    const ids = new Set<string>();
    for (const p of products) {
      if (p.isAvailable && (p.isOffer || (p.oldPrice && p.oldPrice > p.price))) {
        ids.add(p.merchantId);
      }
    }
    return ids;
  }, [products]);

  const filteredNearby = useMemo(() => {
    if (homeFilter === 'lowest_fee') {
      return filterNearbyStores(
        approvedMerchants,
        customerLocation,
        customerLocation.searchRadiusKm,
        'lowest_fee'
      );
    }
    if (homeFilter === 'free_delivery') {
      return nearbyEvaluated.filter(
        (item) =>
          !item.merchant.delivery.deliveryEnabled ||
          item.merchant.delivery.deliveryFee === 0 ||
          Boolean(item.merchant.delivery.freeDeliveryThreshold)
      );
    }
    if (homeFilter === 'fastest') {
      return [...nearbyEvaluated].sort(
        (a, b) => a.merchant.delivery.deliveryTimeMin - b.merchant.delivery.deliveryTimeMin
      );
    }
    if (homeFilter === 'top_rated') {
      return [...nearbyEvaluated].sort((a, b) => b.merchant.rating - a.merchant.rating);
    }
    if (homeFilter === 'open_now') {
      return nearbyEvaluated.filter((item) => item.merchant.isOpen);
    }
    if (homeFilter === 'has_offers') {
      return nearbyEvaluated.filter((item) => storeIdsWithOffers.has(item.merchant.id));
    }
    return nearbyEvaluated;
  }, [approvedMerchants, customerLocation, nearbyEvaluated, homeFilter, storeIdsWithOffers]);

  const popularStores = useMemo(
    () => [...approvedMerchants].sort((a, b) => b.rating - a.rating).slice(0, 3),
    [approvedMerchants]
  );

  const frequentProducts = useMemo(() => {
    const approvedIds = new Set(approvedMerchants.map((m) => m.id));
    return products
      .filter((p) => approvedIds.has(p.merchantId) && p.isBestSeller && p.isAvailable)
      .slice(0, 8);
  }, [products, approvedMerchants]);

  const offerProducts = useMemo(() => {
    const approvedIds = new Set(approvedMerchants.map((m) => m.id));
    return products
      .filter(
        (p) =>
          approvedIds.has(p.merchantId) &&
          p.isAvailable &&
          (p.isOffer || (p.oldPrice && p.oldPrice > p.price))
      )
      .slice(0, 4);
  }, [products, approvedMerchants]);

  const nearbyOfferProducts = useMemo(() => {
    const nearbyIds = new Set(nearbyEvaluated.map((item) => item.merchant.id));
    return products.filter(
      (p) =>
        nearbyIds.has(p.merchantId) &&
        p.isAvailable &&
        (p.isOffer || (p.oldPrice && p.oldPrice > p.price))
    );
  }, [products, nearbyEvaluated]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(`/stores?q=${encodeURIComponent(homeSearch.trim())}`);
  };

  const ArrowIcon = language === 'ar' ? ArrowLeft : ArrowRight;

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-3 sm:py-5 space-y-5 sm:space-y-8">
      {/* 1. Compact Search Bar + Visual Quick Search Chips */}
      <section className="space-y-3">
        <form onSubmit={handleSearch} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 sm:w-5 sm:h-5 text-[#6E6A66] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={homeSearch}
              onChange={(e) => setHomeSearch(e.target.value)}
              placeholder={t('بتدور على إيه؟ منتج، سوبر ماركت، أو بقالة...', 'What are you looking for? Product or store...')}
              className="w-full ps-10 sm:ps-11 pe-3.5 py-2.5 sm:py-3.5 rounded-xl bg-white border border-[#EAE6E1] text-xs sm:text-base text-[#1C1917] placeholder-[#6E6A66] shadow-2xs focus:outline-none focus:border-[#1B8E53] transition-colors"
            />
          </div>
          <button
            type="submit"
            className="px-4 sm:px-7 py-2.5 sm:py-3.5 rounded-xl bg-[#1B8E53] hover:bg-[#147242] text-white text-xs sm:text-sm font-extrabold shadow-2xs transition-colors shrink-0"
          >
            {t('ابحث', 'Search')}
          </button>
        </form>

        {/* Visual Quick Search Chips */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 -mx-3 px-3 sm:mx-0 sm:px-0">
          {SEARCH_SUGGESTIONS.map((item) => {
            const word = language === 'ar' ? item.ar : item.en;
            return (
              <Link
                key={item.en}
                to={`/stores?q=${encodeURIComponent(word)}`}
                className="inline-flex items-center gap-1.5 ps-1.5 pe-3 py-1 rounded-full bg-white hover:bg-[#E6F5EC] border border-[#EAE6E1] hover:border-[#1B8E53] text-xs font-bold text-[#1C1917] hover:text-[#1B8E53] whitespace-nowrap shadow-2xs transition-colors shrink-0"
              >
                <SafeImage
                  src={item.image}
                  alt={word}
                  className="w-6 h-6 rounded-full object-cover bg-[#FAF9F7] shrink-0"
                />
                <span>{word}</span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* 2.5 Promotional Banners & Offers Carousel */}
      <PromoBannerCarousel
        latitude={customerLocation.lat}
        longitude={customerLocation.lng}
        areaId={customerLocation.areaId}
      />

      {/* 3. Simple Quick Filter */}
      <section className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
        {(
          [
            { id: 'all', labelAr: 'كل المحلات', labelEn: 'All Stores' },
            { id: 'has_offers', labelAr: 'عروض', labelEn: 'Offers' },
            { id: 'lowest_fee', labelAr: 'أرخص سعر توصيل', labelEn: 'Cheapest Delivery' },
            { id: 'free_delivery', labelAr: 'توصيل مجاني', labelEn: 'Free Delivery' },
            { id: 'fastest', labelAr: 'أسرع توصيل', labelEn: 'Fastest' },
            { id: 'top_rated', labelAr: 'الأعلى تقييماً', labelEn: 'Top Rated' },
            { id: 'open_now', labelAr: 'مفتوح الآن', labelEn: 'Open Now' },
          ] as const
        ).map((item) => {
          const active = homeFilter === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setHomeFilter(item.id)}
              className={`px-4 py-2 rounded-full text-xs font-bold border whitespace-nowrap transition-colors ${active
                  ? 'bg-[#1B8E53] border-[#1B8E53] text-white'
                  : 'bg-white border-[#EAE6E1] text-[#1C1917] hover:border-[#1B8E53]'
                }`}
            >
              {language === 'ar' ? item.labelAr : item.labelEn}
            </button>
          );
        })}
      </section>

      {/* 4. Nearby Stores OR Offer Products (when "عروض" filter is selected) */}
      {homeFilter === 'has_offers' ? (
        <section className="space-y-3.5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-[#1C1917]">
                {t('عروض وتخفيضات المحلات', 'Store Offers & Deals')}
              </h2>
              <p className="text-xs text-[#6E6A66]">
                {t(
                  `المنتجات اللي عليها عروض ضمن نطاق ${customerLocation.searchRadiusKm} كم من موقعك`,
                  `Discounted products within ${customerLocation.searchRadiusKm} KM of your location`
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setHomeFilter('all')}
              className="text-xs font-bold text-[#1B8E53] hover:underline inline-flex items-center gap-1"
            >
              <span>{t('عرض كل المحلات', 'All Stores')}</span>
              <ArrowIcon className="w-3.5 h-3.5" />
            </button>
          </div>

          <RadiusControl matchingCount={nearbyOfferProducts.length} compact />

          {nearbyOfferProducts.length === 0 ? (
            <EmptyState
              icon={Tag}
              title={t(
                `مفيش عروض متاحة ضمن نطاق ${customerLocation.searchRadiusKm} كم`,
                `No offers available within ${customerLocation.searchRadiusKm} KM`
              )}
              description={t(
                'جرب تزود نطاق البحث عشان تشوف عروض أكتر من المحلات القريبة، أو ارجع لكل المحلات.',
                'Try expanding your search radius to see more offers nearby, or browse all stores.'
              )}
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setSearchRadiusKm(Math.min(20, customerLocation.searchRadiusKm + 5))
                    }
                    className="px-5 py-2.5 rounded-xl bg-[#1B8E53] text-white text-xs font-bold hover:bg-[#147242]"
                  >
                    {t('زود نطاق البحث', 'Expand Search Radius')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setHomeFilter('all')}
                    className="px-4 py-2.5 rounded-xl border border-[#EAE6E1] bg-white text-xs font-bold text-[#1C1917]"
                  >
                    {t('كل المحلات', 'All Stores')}
                  </button>
                </div>
              }
            />
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4">
              {nearbyOfferProducts.map((product) => (
                <ProductCard key={product.id} product={product} showStoreBadge />
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <MapPin className="w-4 h-4 sm:w-5 sm:h-5 text-rose-500 shrink-0" />
              <h2 className="text-base sm:text-xl font-extrabold text-[#1C1917] truncate">
                {t('المحلات القريبة منك', 'Nearby Stores')}
              </h2>
            </div>
            <Link
              to="/stores?view=map"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-white hover:bg-[#E6F5EC] border border-[#EAE6E1] hover:border-[#1B8E53] text-[11px] sm:text-xs font-bold text-[#1B8E53] transition-colors shrink-0"
            >
              <MapIcon className="w-3.5 h-3.5" />
              <span>{t('عرض على الخريطة', 'View on Map')}</span>
            </Link>
          </div>

          <RadiusControl matchingCount={filteredNearby.length} compact />

          {filteredNearby.length === 0 ? (
            <EmptyState
              icon={StoreIcon}
              title={t(
                `مفيش محلات ضمن نطاق ${customerLocation.searchRadiusKm} كم`,
                `No stores found within ${customerLocation.searchRadiusKm} KM`
              )}
              description={t(
                'جرب تزود نطاق البحث عشان تشوف المحلات الأقرب في الأحياء المجاورة أو غير موقعك.',
                'Try expanding your search radius or changing your delivery location.'
              )}
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setSearchRadiusKm(Math.min(20, customerLocation.searchRadiusKm + 5))
                    }
                    className="px-5 py-2.5 rounded-xl bg-[#1B8E53] text-white text-xs font-bold hover:bg-[#147242]"
                  >
                    {t('زود نطاق البحث', 'Expand Search Radius')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLocationPickerOpen(true)}
                    className="px-4 py-2.5 rounded-xl border border-[#EAE6E1] bg-white text-xs font-bold text-[#1C1917]"
                  >
                    {t('حدد مكان التوصيل', 'Change Location')}
                  </button>
                </div>
              }
            />
          ) : (
            <>
              {/* Mobile: Horizontal Carousel with 2 cards + peek of 3rd */}
              <div className="flex md:hidden gap-2.5 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1 -mx-3 px-3">
                {filteredNearby.slice(0, 10).map(({ merchant, distanceKm }) => (
                  <div
                    key={merchant.id}
                    className="w-[45%] min-w-[160px] max-w-[196px] shrink-0 snap-start"
                  >
                    <StoreCard
                      merchant={merchant}
                      variant="compact"
                      distanceKmOverride={distanceKm}
                    />
                  </div>
                ))}
              </div>

              {/* Desktop / Tablet: Responsive Grid */}
              <div className="hidden md:grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredNearby.slice(0, 6).map(({ merchant, distanceKm }) => (
                  <StoreCard
                    key={merchant.id}
                    merchant={merchant}
                    distanceKmOverride={distanceKm}
                  />
                ))}
              </div>
            </>
          )}
        </section>
      )}

      {/* 4.5 Browse Categories */}
      {globalCategories.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base sm:text-xl font-extrabold text-[#1C1917]">
              {t('تصفح الفئات', 'Browse Categories')}
            </h2>
            <Link
              to="/stores"
              className="text-xs font-bold text-[#1B8E53] hover:underline inline-flex items-center gap-1"
            >
              <span>{t('كل المحلات', 'All stores')}</span>
              <ArrowIcon className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="flex sm:grid sm:grid-cols-4 lg:grid-cols-8 gap-2.5 overflow-x-auto no-scrollbar pb-1 -mx-3 px-3 sm:mx-0 sm:px-0">
            {globalCategories.map((cat) => {
              const catName = language === 'ar' ? cat.nameAr : cat.nameEn;
              const photoSrc =
                cat.image || CATEGORY_PHOTO_FALLBACK[cat.icon] || PRODUCT_IMAGES.rice;
              return (
                <Link
                  key={cat.id}
                  to={`/stores?category=${encodeURIComponent(cat.id)}`}
                  className="group w-[88px] sm:w-auto shrink-0 bg-white rounded-2xl border border-[#EAE6E1] hover:border-[#1B8E53] p-2 sm:p-2.5 flex flex-col items-center gap-1.5 shadow-2xs hover:shadow-sm transition-all"
                >
                  <div className="w-full aspect-square rounded-xl overflow-hidden bg-[#FAF9F7]">
                    <SafeImage
                      src={photoSrc}
                      alt={catName}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                  <span className="text-[11px] sm:text-xs font-bold text-[#1C1917] group-hover:text-[#1B8E53] text-center line-clamp-1">
                    {catName}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* 5. Frequently Purchased Products */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-[#1C1917]">
              {t('طلبات البيت اليومية', 'Frequently Purchased Items')}
            </h2>
            <p className="text-xs text-[#6E6A66]">
              {t('أضف بضغطة واحدة — كل منتج معروض بسعر المحل الخاص بيه', 'Tap + to add — each item shows its store price')}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4">
          {frequentProducts.map((product) => (
            <ProductCard key={product.id} product={product} showStoreBadge />
          ))}
        </div>
      </section>

      {/* 6. Offers & Compact Weekly Deal Banner */}
      {offerProducts.length > 0 && (
        <section className="space-y-4">
          <div className="relative rounded-2xl overflow-hidden bg-[#0F3822] text-white p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <img
              src={promoBannerImg}
              alt={t('عروض المحلات', 'Store Offers')}
              className="absolute inset-0 w-full h-full object-cover object-left pointer-events-none"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#1C1917]/90 via-[#13442A]/70 to-[#1C1917]/45 pointer-events-none" />
            <div className="relative z-10 space-y-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-orange-200">
                <Tag className="w-3.5 h-3.5" />
                {t('عروض وتخفيضات المحلات', 'Weekly Store Offers')}
              </span>
              <h2 className="text-lg sm:text-xl font-extrabold">
                {t('عروض موفرة على احتياجات البيت', 'Save on daily neighborhood groceries')}
              </h2>
            </div>
            <Link
              to="/stores"
              className="relative z-10 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-[#1B8E53] text-xs font-extrabold self-start sm:self-auto shrink-0"
            >
              <span>{t('شوف كل المحلات', 'Browse Stores')}</span>
              <ArrowIcon className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
            {offerProducts.map((product) => (
              <ProductCard key={product.id} product={product} showStoreBadge />
            ))}
          </div>
        </section>
      )}

      {/* 7. Popular Stores */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg sm:text-xl font-extrabold text-[#1C1917]">
            {t('محلات مشهورة في منطقتك', 'Popular Neighborhood Stores')}
          </h2>
          <Link
            to="/stores"
            className="text-xs font-bold text-[#1B8E53] hover:underline inline-flex items-center gap-1"
          >
            <span>{t('كل المحلات', 'All stores')}</span>
            <ArrowIcon className="w-3.5 h-3.5" />
          </Link>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {popularStores.map((store) => (
            <StoreCard key={store.id} merchant={store} />
          ))}
        </div>
      </section>

      <LocationPickerModal
        open={locationPickerOpen}
        onClose={() => setLocationPickerOpen(false)}
      />
    </div>
  );
};
