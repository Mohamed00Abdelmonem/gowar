import React, { useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  ClipboardList,
  Heart,
  Home,
  LogIn,
  MapPin,
  Search,
  ShoppingCart,
  Store,
  Truck,
  User,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BrandLogo } from '../components/common/BrandLogo';
import { Modal } from '../components/common/Modal';
import { NotificationBell } from '../components/common/NotificationBell';
import { LocationOnboardingModal } from '../components/location/LocationOnboardingModal';
import { LocationPickerModal } from '../components/location/LocationPickerModal';
import { LocationHandDrop } from '../components/location/LocationHandDrop';
import {
  IS_BACKEND_API_ENABLED,
  getAccessToken,
  getStoredApiUser,
} from '../services/apiClient';
import { formatEGP } from '../utils/i18n';

export const CustomerLayout: React.FC = () => {
  const {
    language,
    t,
    authSession,
    activeCustomer,
    customerLocation,
    cart,
    merchants,
    products,
    pendingFavoriteStoreId,
    dismissFavoritePrompt,
  } = useApp();

  const isCustomerSignedIn =
    !IS_BACKEND_API_ENABLED ||
    Boolean(getAccessToken() && getStoredApiUser()?.role === 'customer');
  const favoritesCount = isCustomerSignedIn ? activeCustomer.favoriteMerchantIds.length : 0;

  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showHandDrop, setShowHandDrop] = useState(false);
  const locationSignature = `${customerLocation.lat.toFixed(4)}:${customerLocation.lng.toFixed(4)}:${customerLocation.formattedAddressAr}`;
  const prevLocationSigRef = useRef(locationSignature);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const startTimer = window.setTimeout(() => {
      setShowHandDrop(true);
    }, 120);

    return () => window.clearTimeout(startTimer);
  }, []);

  useEffect(() => {
    if (prevLocationSigRef.current === locationSignature) return;
    prevLocationSigRef.current = locationSignature;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const restartTimer = window.setTimeout(() => {
      setShowHandDrop(true);
    }, 80);

    return () => window.clearTimeout(restartTimer);
  }, [locationSignature]);

  useEffect(() => {
    if (!showHandDrop) return;
    const hideTimer = window.setTimeout(() => setShowHandDrop(false), 2600);
    return () => window.clearTimeout(hideTimer);
  }, [showHandDrop]);
  const navigate = useNavigate();
  const location = useLocation();
  const isFavoritesActive = location.pathname.startsWith('/favorites');

  const cartCount = cart.items.reduce((sum, item) => sum + item.quantity, 0);
  const cartMerchant = merchants.find((m) => m.id === cart.merchantId);
  const cartSubtotal = cart.items.reduce((sum, item) => {
    const prod = products.find((p) => p.id === item.productId);
    return sum + (prod ? prod.price * item.quantity : 0);
  }, 0);

  const addressLabel =
    language === 'ar'
      ? customerLocation.formattedAddressAr
      : customerLocation.formattedAddressEn;

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(`/stores?q=${encodeURIComponent(searchQuery.trim())}`);
  };

  const hideStickyCart =
    cartCount === 0 ||
    location.pathname === '/cart' ||
    location.pathname === '/checkout';

  return (
    <div
      className={`min-h-screen flex flex-col bg-[#FAF9F7] md:pb-0 ${
        !hideStickyCart ? 'pb-36' : 'pb-20'
      }`}
    >
      {/* Minimal, Calm Customer Header: Logo, Delivery Address, Search, Cart, Profile */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#EAE6E1]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 sm:py-3">
          <div className="flex items-center justify-between gap-2 sm:gap-4">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1 md:flex-initial">
              <Link to="/" className="shrink-0" aria-label="Gowar Home">
                <BrandLogo />
              </Link>

              {/* Mobile Compact Address Selector (in header row) */}
              <div className="relative flex md:hidden min-w-0 flex-1 max-w-[210px]">
                <button
                  type="button"
                  onClick={() => setLocationModalOpen(true)}
                  className={`flex w-full items-center gap-1.5 px-2 py-1.5 rounded-xl bg-[#FAF9F7] hover:bg-[#E6F5EC] border border-[#EAE6E1] text-start transition-colors min-w-0 ${
                    showHandDrop ? 'gowar-location-tap border-[#1B8E53]/50' : ''
                  }`}
                >
                  <MapPin className="w-3.5 h-3.5 text-[#1B8E53] shrink-0" />
                  <div className="min-w-0 flex-1">
                    <span className="block text-[9px] text-[#6E6A66] leading-none">
                      {t('التوصيل إلى:', 'Deliver to:')}
                    </span>
                    <span className="flex items-center gap-0.5 text-[11px] font-extrabold text-[#1C1917] truncate mt-0.5">
                      <span className="truncate">{addressLabel}</span>
                      <ChevronDown className="w-3 h-3 text-[#6E6A66] shrink-0" />
                    </span>
                  </div>
                </button>
              </div>

              {/* Desktop Address Selector */}
              <div className="relative hidden md:flex max-w-[260px] min-w-0">
                <button
                  type="button"
                  onClick={() => setLocationModalOpen(true)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl bg-[#FAF9F7] hover:bg-[#E6F5EC] border border-[#EAE6E1] text-start transition-colors max-w-[260px] min-w-0 ${
                    showHandDrop ? 'gowar-location-tap border-[#1B8E53]/50' : ''
                  }`}
                >
                  <MapPin className="w-4 h-4 text-[#1B8E53] shrink-0" />
                  <div className="min-w-0 flex-1">
                    <span className="block text-[11px] text-[#6E6A66] leading-none">
                      {t('التوصيل إلى', 'Delivering to')}
                    </span>
                    <span className="block text-xs font-bold text-[#1C1917] truncate mt-1">
                      {addressLabel}
                    </span>
                  </div>
                  <ChevronDown className="w-4 h-4 text-[#6E6A66] shrink-0" />
                </button>
              </div>
            </div>

            {/* Desktop Search */}
            <form
              onSubmit={handleSearchSubmit}
              className="hidden lg:flex flex-1 max-w-md items-center relative"
            >
              <Search className="w-4 h-4 text-[#6E6A66] absolute start-3.5 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('بتدور على إيه؟ منتج أو محل', 'What are you looking for? Product or store')}
                className="w-full ps-10 pe-4 py-2.5 rounded-xl bg-[#FAF9F7] border border-[#EAE6E1] text-sm text-[#1C1917] placeholder-[#6E6A66] focus:outline-none focus:border-[#1B8E53] focus:bg-white transition-colors"
              />
            </form>

            {/* Right Actions: Notifications, Favorites, Profile & Cart */}
            <div className="flex items-center gap-2 shrink-0">
              <NotificationBell audience="customer" />

              <Link
                to="/favorites"
                className={`relative inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl border text-xs font-bold transition-colors min-h-[40px] ${
                  isFavoritesActive
                    ? 'bg-[#E6F5EC] border-[#1B8E53] text-[#1B8E53]'
                    : 'border-[#EAE6E1] text-[#1C1917] hover:bg-[#FAF9F7]'
                }`}
                aria-label={t('المحلات المفضلة', 'Favorite Stores')}
                title={t('المحلات المفضلة', 'Favorite Stores')}
              >
                <Heart
                  className={`w-4 h-4 ${
                    isFavoritesActive || favoritesCount > 0
                      ? 'text-[#1B8E53] fill-[#1B8E53]'
                      : 'text-[#1B8E53]'
                  }`}
                />
                {favoritesCount > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[#1B8E53] text-white text-[10px] font-extrabold">
                    {favoritesCount}
                  </span>
                )}
              </Link>

              <Link
                to="/profile"
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#EAE6E1] text-xs font-bold text-[#1C1917] hover:bg-[#FAF9F7] transition-colors min-h-[40px]"
                aria-label={t('حسابي', 'Profile')}
              >
                <User className="w-4 h-4 text-[#1B8E53]" />
                <span className="hidden sm:inline max-w-[90px] truncate">
                  {language === 'ar'
                    ? activeCustomer.nameAr.split(' ')[0]
                    : activeCustomer.nameEn.split(' ')[0]}
                </span>
              </Link>

              <Link
                to="/cart"
                className={`${
                  !hideStickyCart ? 'hidden md:inline-flex' : 'inline-flex'
                } relative items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-2 rounded-xl bg-[#1B8E53] hover:bg-[#147242] text-white text-xs font-bold transition-colors min-h-[40px]`}
                aria-label={t('سلة الطلبات', 'Shopping Cart')}
              >
                <ShoppingCart className="w-4 h-4" />
                <span className="hidden sm:inline">{t('السلة', 'Cart')}</span>
                <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-white text-[#1B8E53] text-[11px] font-extrabold">
                  {cartCount}
                </span>
              </Link>
            </div>
          </div>

          {/* Mobile Delivery Location Bar removed — address selector is now compact in the top header */}
        </div>
      </header>

      {/* Page Body */}
      <main
        className={`relative z-20 flex-1 bg-[#FAF9F7] ${
          showHandDrop
            ? 'gowar-curtain-pull rounded-t-3xl shadow-[0_-12px_36px_rgba(28,25,23,0.12)] border-t border-[#EAE6E1]'
            : ''
        }`}
      >
        <LocationHandDrop visible={showHandDrop} />
        <Outlet />
      </main>

      {/* Clean Minimal Footer (Home page only) */}
      {location.pathname === '/' && (
        <footer className="bg-white border-t border-[#EAE6E1] mt-4">
          <div
            className={`max-w-7xl mx-auto px-4 sm:px-6 py-4 grid grid-cols-1 gap-3 ${
              authSession?.role === 'merchant' || authSession?.role === 'delivery'
                ? 'md:grid-cols-2 md:items-center'
                : ''
            }`}
          >
            <div className="space-y-1.5">
              <BrandLogo />
              <p className="text-xs text-[#6E6A66] max-w-md leading-snug">
                {t(
                  'كل احتياجات بيتك اليومية من السوبر ماركت والبقالة والأكشاك اللي حواليك، بتوصيل مباشر من المحل لباب بيتك.',
                  'Everything you need from neighborhood supermarkets, grocery stores, and kiosks around you.'
                )}
              </p>
            </div>
            {(authSession?.role === 'merchant' || authSession?.role === 'delivery') && (
              <div>
                <h4 className="text-xs font-bold text-[#1C1917] mb-1.5">
                  {t('لوحة التحكم', 'Dashboard')}
                </h4>
                <div className="flex flex-wrap gap-2">
                  {authSession.role === 'merchant' && (
                    <Link
                      to="/merchant"
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#FAF9F7] border border-[#EAE6E1] hover:border-[#1B8E53] hover:bg-[#E6F5EC]/60 text-xs font-bold text-[#1C1917] transition-colors"
                    >
                      <Store className="w-4 h-4 text-[#1B8E53] shrink-0" />
                      <span>{t('لوحة تحكم التاجر', 'Merchant Dashboard')}</span>
                    </Link>
                  )}
                  {authSession.role === 'delivery' && (
                    <Link
                      to="/delivery"
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#FAF9F7] border border-[#EAE6E1] hover:border-[#1B8E53] hover:bg-[#E6F5EC]/60 text-xs font-bold text-[#1C1917] transition-colors"
                    >
                      <Truck className="w-4 h-4 text-[#1B8E53] shrink-0" />
                      <span>{t('لوحة تحكم المندوب', 'Delivery Dashboard')}</span>
                    </Link>
                  )}
                </div>
              </div>
            )}
          </div>
          <div className="border-t border-[#EAE6E1] py-2 text-center text-[11px] text-[#6E6A66]">
            {t('© ٢٠٢٦ جوار (Gowar)', '© 2026 Gowar Marketplace')}
          </div>
        </footer>
      )}

      {/* Sticky Bottom Cart Summary Pill when items exist */}
      {!hideStickyCart && (
        <div className="fixed bottom-[74px] md:bottom-5 inset-x-3 md:inset-x-auto md:end-6 z-40">
          <Link
            to="/cart"
            className="max-w-md mx-auto md:w-88 flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-[#166D3F] hover:bg-[#125933] text-white shadow-xl shadow-[#166D3F]/25 border border-white/15 transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-xl bg-white/15 text-white flex items-center justify-center shrink-0">
                <ShoppingCart className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <span className="block text-xs sm:text-sm font-extrabold leading-tight">
                  {t(`عرض السلة (${cartCount})`, `View Cart (${cartCount})`)}
                </span>
                {cartMerchant && (
                  <span className="block text-[10px] text-emerald-100/90 truncate">
                    {language === 'ar' ? cartMerchant.nameAr : cartMerchant.nameEn}
                  </span>
                )}
              </div>
            </div>
            <span className="px-3 py-1 rounded-xl bg-white text-[#166D3F] text-xs sm:text-sm font-extrabold shrink-0">
              {formatEGP(cartSubtotal, language)}
            </span>
          </Link>
        </div>
      )}

      {/* Mobile Bottom Navigation: ONLY الرئيسية، المحلات، طلباتي، حسابي */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-[#EAE6E1] px-2 pt-1.5 pb-2 flex items-center justify-around shadow-[0_-4px_16px_rgba(0,0,0,0.05)]"
        aria-label={t('التنقل الرئيسي', 'Main navigation')}
      >
        {[
          { to: '/', icon: Home, label: t('الرئيسية', 'Home') },
          { to: '/stores', icon: Store, label: t('المحلات', 'Stores') },
          { to: '/orders', icon: ClipboardList, label: t('طلباتي', 'Orders') },
          { to: '/profile', icon: User, label: t('حسابي', 'Account') },
        ].map((item) => {
          const Icon = item.icon;
          const active =
            item.to === '/'
              ? location.pathname === '/'
              : location.pathname.startsWith(item.to);
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`flex flex-col items-center justify-center gap-0.5 min-w-[68px] min-h-[48px] px-3 py-1 rounded-xl text-xs font-bold transition-colors ${
                active ? 'text-[#1B8E53] bg-[#E6F5EC]' : 'text-[#6E6A66]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* First-time Customer Location Introduction Modal */}
      <LocationOnboardingModal
        onOpenManualPicker={() => setLocationModalOpen(true)}
      />

      {/* Interactive Map Location Picker Modal */}
      <LocationPickerModal
        open={locationModalOpen}
        onClose={() => setLocationModalOpen(false)}
      />

      {/* Login Prompt for Unauthenticated Favorite Action */}
      <Modal
        open={Boolean(pendingFavoriteStoreId)}
        onClose={dismissFavoritePrompt}
        title={t('حفظ المحل في المفضلة', 'Save Store to Favorites')}
        maxWidthClass="max-w-sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-[#1C1917] leading-relaxed">
            {t(
              'يجب تسجيل الدخول أولاً لحفظ المحلات في المفضلة والوصول إليها في أي وقت.',
              'Please sign in first to save stores to your favorites and access them anytime.'
            )}
          </p>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                const storeId = pendingFavoriteStoreId;
                dismissFavoritePrompt();
                navigate('/login', {
                  state: {
                    from: `${location.pathname}${location.search}`,
                    pendingFavoriteStoreId: storeId,
                  },
                });
              }}
              className="flex-1 py-2.5 px-4 rounded-xl bg-[#1B8E53] hover:bg-[#147242] text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5"
            >
              <LogIn className="w-4 h-4" />
              <span>{t('سجل الدخول الآن', 'Sign In Now')}</span>
            </button>
            <button
              type="button"
              onClick={dismissFavoritePrompt}
              className="px-4 py-2.5 rounded-xl border border-[#EAE6E1] text-xs sm:text-sm font-bold text-[#6E6A66]"
            >
              {t('إلغاء', 'Cancel')}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
