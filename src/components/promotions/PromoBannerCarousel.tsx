import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { promotionsApi, resolvePromotionDestination } from '../../services/promotionsService';
import type { Promotion } from '../../types';

const VIEWED_PROMOS_KEY = 'gowar_viewed_promos_session_v1';
const AUTO_SLIDE_MS = 5500;

function getSessionViewedSet(): Set<string> {
  try {
    const raw = sessionStorage.getItem(VIEWED_PROMOS_KEY);
    return raw ? new Set(JSON.parse(raw) as string[]) : new Set<string>();
  } catch {
    return new Set<string>();
  }
}

function markSessionViewed(id: string): void {
  try {
    const set = getSessionViewedSet();
    set.add(id);
    sessionStorage.setItem(VIEWED_PROMOS_KEY, JSON.stringify(Array.from(set)));
  } catch {
    // Ignore storage errors
  }
}

interface PromoBannerCarouselProps {
  latitude?: number;
  longitude?: number;
  areaId?: string;
}

export const PromoBannerCarousel: React.FC<PromoBannerCarouselProps> = ({
  latitude,
  longitude,
  areaId,
}) => {
  const { language, t } = useApp();
  const navigate = useNavigate();

  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [hasSwitchedSlide, setHasSwitchedSlide] = useState<boolean>(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const touchStartX = useRef<number | null>(null);
  const touchDeltaX = useRef<number>(0);
  const isRtl = language === 'ar';

  useEffect(() => {
    let cancelled = false;
    promotionsApi
      .fetchPublicPromotions({ latitude, longitude, areaId })
      .then((items) => {
        if (!cancelled) {
          setPromotions(items);
          setActiveIndex(0);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPromotions([]);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [latitude, longitude, areaId]);

  const total = promotions.length;
  const safeIndex = total > 0 ? activeIndex % total : 0;

  const goNext = useCallback(() => {
    if (total <= 1) return;
    setHasSwitchedSlide(true);
    setActiveIndex((prev) => (prev + 1) % total);
  }, [total]);

  const goPrev = useCallback(() => {
    if (total <= 1) return;
    setHasSwitchedSlide(true);
    setActiveIndex((prev) => (prev - 1 + total) % total);
  }, [total]);

  // Auto-sliding with reduced-motion respect
  useEffect(() => {
    if (total <= 1 || isPaused) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const timer = window.setInterval(goNext, AUTO_SLIDE_MS);
    return () => window.clearInterval(timer);
  }, [total, isPaused, goNext]);

  // Track impression only when banner is actually visible in viewport & once per session
  useEffect(() => {
    if (total === 0) return;
    const activePromo = promotions[safeIndex];
    if (!activePromo) return;

    const viewed = getSessionViewedSet();
    if (viewed.has(activePromo.id)) return;

    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      markSessionViewed(activePromo.id);
      void promotionsApi.trackView(activePromo.id).catch(() => undefined);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          if (!getSessionViewedSet().has(activePromo.id)) {
            markSessionViewed(activePromo.id);
            void promotionsApi.trackView(activePromo.id).catch(() => undefined);
          }
          observer.disconnect();
        }
      },
      { threshold: 0.45 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [promotions, safeIndex, total]);

  const handleBannerClick = (promo: Promotion) => {
    void promotionsApi.trackClick(promo.id).catch(() => undefined);
    const { href, isExternal } = resolvePromotionDestination(promo);
    if (isExternal) {
      window.open(href, '_blank', 'noopener,noreferrer');
    } else {
      navigate(href);
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    setIsPaused(true);
    touchStartX.current = e.touches[0].clientX;
    touchDeltaX.current = 0;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    touchDeltaX.current = e.touches[0].clientX - touchStartX.current;
  };

  const handleTouchEnd = () => {
    const delta = touchDeltaX.current;
    touchStartX.current = null;
    touchDeltaX.current = 0;
    setIsPaused(false);
    if (Math.abs(delta) < 40) return;
    if (isRtl) {
      if (delta > 0) goNext();
      else goPrev();
    } else {
      if (delta < 0) goNext();
      else goPrev();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (isRtl) goNext();
      else goPrev();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      if (isRtl) goPrev();
      else goNext();
    }
  };

  if (loading) {
    return (
      <section aria-label={t('العروض الترويجية', 'Promotional Offers')}>
        <div className="w-full aspect-[16/8] sm:aspect-[21/7] min-h-[180px] max-h-[340px] rounded-2xl bg-[#EAE6E1]/60 animate-pulse" />
      </section>
    );
  }

  if (total === 0) {
    return null;
  }

  return (
    <section
      ref={containerRef}
      aria-roledescription="carousel"
      aria-label={t('العروض الترويجية', 'Promotional Offers')}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className="relative w-full pt-7 sm:pt-11 focus:outline-none"
    >
      {/* Main Banner with overflow-visible so the optional 3D pop-out image breaks above the top edge */}
      <div className="relative w-full overflow-visible rounded-2xl sm:rounded-3xl shadow-md">
        {promotions.map((promo, idx) => {
          const isActive = idx === safeIndex;
          const title = language === 'ar' ? promo.titleAr : promo.titleEn;
          const description =
            language === 'ar' ? promo.descriptionAr : promo.descriptionEn;
          const discountLabel =
            language === 'ar' ? promo.discountLabelAr : promo.discountLabelEn;
          const ctaText = language === 'ar' ? promo.ctaTextAr : promo.ctaTextEn;
          const overlayHex = promo.overlayColor || '#13442A';
          const hasPopoutThumbnail = Boolean(
            promo.mobileImage && promo.mobileImage !== promo.image
          );

          return (
            <div
              key={promo.id}
              role="group"
              aria-roledescription="slide"
              aria-label={`${idx + 1} / ${total}: ${title}`}
              aria-hidden={!isActive}
              onClick={() => isActive && handleBannerClick(promo)}
              className={`w-full min-h-[168px] sm:min-h-[210px] flex items-center rounded-2xl sm:rounded-3xl transition-opacity duration-500 ease-out select-none ${
                promo.image ? 'bg-transparent' : 'bg-[#1B5E32]'
              } ${
                isActive
                  ? 'relative opacity-100 z-10 cursor-pointer'
                  : 'absolute inset-0 opacity-0 z-0 pointer-events-none'
              }`}
            >
              {/* Full-bleed dynamic background image chosen from dashboard */}
              {promo.image && (
                <div className="absolute inset-0 rounded-2xl sm:rounded-3xl overflow-hidden pointer-events-none">
                  <img
                    src={promo.image}
                    alt={title}
                    loading={idx === 0 ? 'eager' : 'lazy'}
                    decoding="async"
                    className="w-full h-full object-cover object-center"
                  />
                  <div
                    className="absolute inset-0"
                    style={{
                      background: isRtl
                        ? `linear-gradient(270deg, ${overlayHex}E8 0%, ${overlayHex}B3 48%, ${overlayHex}26 100%)`
                        : `linear-gradient(90deg, ${overlayHex}E8 0%, ${overlayHex}B3 48%, ${overlayHex}26 100%)`,
                    }}
                  />
                </div>
              )}

              {/* Optional Frameless 3D Pop-Out Thumbnail Image chosen from dashboard */}
              {hasPopoutThumbnail && (
                <div className="pointer-events-none absolute bottom-1 sm:bottom-2 end-1.5 sm:end-6 w-[43%] sm:w-[36%] max-w-[270px] flex items-end justify-center z-20">
                  <img
                    src={promo.mobileImage}
                    alt=""
                    loading={idx === 0 ? 'eager' : 'lazy'}
                    decoding="async"
                    style={
                      isActive
                        ? { animationDelay: hasSwitchedSlide ? '60ms' : '1550ms' }
                        : undefined
                    }
                    className={`h-[190px] sm:h-[248px] w-auto max-w-full object-contain object-bottom drop-shadow-[0_14px_22px_rgba(0,0,0,0.36)] ${
                      isActive ? 'gowar-basket-slide-in' : ''
                    }`}
                  />
                </div>
              )}

              {/* RTL Text Content & Orange CTA cleanly aligned on the start (right) side */}
              <div
                className={`relative z-10 flex flex-col justify-center ps-4 sm:ps-8 py-4 sm:py-6 space-y-1.5 sm:space-y-2.5 text-white ${
                  hasPopoutThumbnail ? 'pe-[43%] sm:pe-[40%]' : 'pe-4 sm:pe-8 max-w-xl'
                }`}
              >
                {discountLabel && (
                  <span className="inline-flex items-center gap-1 self-start px-2.5 py-0.5 rounded-full bg-white/15 backdrop-blur-xs border border-white/20 text-amber-200 text-[10px] sm:text-xs font-extrabold">
                    <Sparkles className="w-3 h-3 shrink-0" />
                    <span>{discountLabel}</span>
                  </span>
                )}

                <h2 className="text-sm sm:text-xl lg:text-2xl font-extrabold leading-snug line-clamp-2 drop-shadow-xs">
                  {title}
                </h2>

                {description && (
                  <p className="text-[11px] sm:text-sm text-emerald-50/90 line-clamp-2 leading-snug">
                    {description}
                  </p>
                )}

                <div className="pt-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleBannerClick(promo);
                    }}
                    className="gowar-promo-cta-pulse inline-flex items-center gap-1.5 px-4 sm:px-5 py-1.5 sm:py-2.5 rounded-xl bg-[#1B8E53] hover:bg-[#147242] border border-white/25 text-white text-xs sm:text-sm font-extrabold transition-colors"
                  >
                    <span>{ctaText}</span>
                    {isRtl ? (
                      <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                    ) : (
                      <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          );
        })}

        {/* Previous / Next Controls */}
        {total > 1 && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goPrev();
              }}
              aria-label={t('البانر السابق', 'Previous banner')}
              className="hidden sm:flex items-center justify-center w-9 h-9 rounded-full bg-black/25 hover:bg-black/50 text-white backdrop-blur-xs absolute top-1/2 -translate-y-1/2 start-3 z-30 transition-colors"
            >
              {isRtl ? (
                <ChevronRight className="w-5 h-5" />
              ) : (
                <ChevronLeft className="w-5 h-5" />
              )}
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goNext();
              }}
              aria-label={t('البانر التالي', 'Next banner')}
              className="hidden sm:flex items-center justify-center w-9 h-9 rounded-full bg-black/25 hover:bg-black/50 text-white backdrop-blur-xs absolute top-1/2 -translate-y-1/2 end-3 z-30 transition-colors"
            >
              {isRtl ? (
                <ChevronLeft className="w-5 h-5" />
              ) : (
                <ChevronRight className="w-5 h-5" />
              )}
            </button>
          </>
        )}
      </div>

      {/* Pagination Indicators cleanly below banner */}
      {total > 1 && (
        <div
          role="tablist"
          aria-label={t('مؤشرات البانرات', 'Banner pagination')}
          className="mt-2.5 flex items-center justify-center gap-1.5"
        >
          {promotions.map((promo, idx) => {
            const active = idx === safeIndex;
            return (
              <button
                key={promo.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-current={active ? 'true' : undefined}
                aria-label={t(`عرض البانر ${idx + 1}`, `Show banner ${idx + 1}`)}
                onClick={() => {
                  setHasSwitchedSlide(true);
                  setActiveIndex(idx);
                }}
                className={`h-1.5 rounded-full transition-all ${
                  active ? 'w-6 bg-[#1B8E53]' : 'w-1.5 bg-[#D6D3CE] hover:bg-[#1B8E53]/60'
                }`}
              />
            );
          })}
        </div>
      )}
    </section>
  );
};
