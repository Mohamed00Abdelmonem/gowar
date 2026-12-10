import React, { useEffect, useRef, useState } from 'react';
import { Compass, Minus, Plus } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  clampSearchRadiusKm,
  MAX_SEARCH_RADIUS_KM,
  MIN_SEARCH_RADIUS_KM,
  QUICK_RADIUS_OPTIONS,
} from '../../services/locationService';

const SLIDER_DEBOUNCE_MS = 400;
const PRESET_DEBOUNCE_MS = 150;

interface RadiusControlProps {
  matchingCount: number;
  compact?: boolean;
}

export const RadiusControl: React.FC<RadiusControlProps> = ({
  matchingCount,
  compact = false,
}) => {
  const { language, t, customerLocation, setSearchRadiusKm } = useApp();
  const committedRadiusKm = customerLocation.searchRadiusKm;

  // Decoupled UI state so slider drag and +/- buttons respond instantaneously
  const [radiusUI, setRadiusUI] = useState<number>(committedRadiusKm);
  const debounceTimerRef = useRef<number | null>(null);
  const lastDispatchedRadiusRef = useRef<number>(committedRadiusKm);

  useEffect(() => {
    setRadiusUI(committedRadiusKm);
    lastDispatchedRadiusRef.current = committedRadiusKm;
  }, [committedRadiusKm]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const scheduleRadiusCommit = (nextRadius: number, delayMs: number) => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
    }

    if (nextRadius === lastDispatchedRadiusRef.current) {
      return;
    }

    debounceTimerRef.current = window.setTimeout(() => {
      debounceTimerRef.current = null;
      if (nextRadius === lastDispatchedRadiusRef.current) return;
      lastDispatchedRadiusRef.current = nextRadius;
      void setSearchRadiusKm(nextRadius);
    }, delayMs);
  };

  const handleContinuousAdjust = (rawRadius: number) => {
    const next = clampSearchRadiusKm(rawRadius);
    setRadiusUI(next);
    scheduleRadiusCommit(next, SLIDER_DEBOUNCE_MS);
  };

  const handlePresetClick = (presetKm: number) => {
    const next = clampSearchRadiusKm(presetKm);
    if (next === radiusUI && next === lastDispatchedRadiusRef.current) {
      return;
    }
    setRadiusUI(next);
    scheduleRadiusCommit(next, PRESET_DEBOUNCE_MS);
  };

  return (
    <div
      className={`bg-white rounded-2xl border border-[#EAE6E1] shadow-2xs ${
        compact ? 'px-3.5 py-2.5 space-y-2' : 'p-3.5 sm:p-4 space-y-3'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {!compact && (
            <div className="w-8 h-8 rounded-xl bg-[#E6F5EC] text-[#1B8E53] flex items-center justify-center shrink-0">
              <Compass className="w-4 h-4" />
            </div>
          )}
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-extrabold text-[#1C1917] truncate">
              {t('نطاق البحث:', 'Search Radius:')}{' '}
              <span className="text-[#1B8E53]">
                {radiusUI} {language === 'ar' ? 'كم' : 'KM'}
              </span>
            </div>
            {!compact && (
              <p className="text-[11px] text-[#6E6A66]">
                {t(
                  'تحكم في المسافة القصوى للمحلات الظاهرة حول موقعك',
                  'Adjust how far to discover neighborhood stores'
                )}
              </p>
            )}
          </div>
        </div>

        <span
          className={`shrink-0 font-extrabold ${
            compact
              ? 'text-[11px] sm:text-xs text-[#1B8E53]'
              : 'px-3 py-1 rounded-full bg-[#E6F5EC] text-[#1B8E53] text-xs'
          }`}
        >
          {matchingCount} {t('محل متاح', matchingCount === 1 ? 'store' : 'stores')}
        </span>
      </div>

      {/* Slider + +/- Step Controls */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => handleContinuousAdjust(radiusUI - 1)}
          disabled={radiusUI <= MIN_SEARCH_RADIUS_KM}
          className={`${
            compact ? 'w-6 h-6 rounded-lg' : 'w-8 h-8 rounded-xl'
          } bg-[#FAF9F7] border border-[#EAE6E1] flex items-center justify-center text-[#1C1917] hover:border-[#1B8E53] disabled:opacity-40 shrink-0`}
          aria-label={t('تقليل نطاق البحث', 'Decrease radius')}
        >
          <Minus className="w-3 h-3" />
        </button>

        <input
          type="range"
          min={MIN_SEARCH_RADIUS_KM}
          max={MAX_SEARCH_RADIUS_KM}
          step={1}
          value={radiusUI}
          onChange={(e) => handleContinuousAdjust(Number(e.target.value))}
          aria-label={t('نطاق البحث بالكيلومتر', 'Search radius in kilometers')}
          className="flex-1 accent-[#1B8E53] h-1.5 bg-[#F5F2EE] rounded-lg cursor-pointer"
        />

        <button
          type="button"
          onClick={() => handleContinuousAdjust(radiusUI + 1)}
          disabled={radiusUI >= MAX_SEARCH_RADIUS_KM}
          className={`${
            compact ? 'w-6 h-6 rounded-lg' : 'w-8 h-8 rounded-xl'
          } bg-[#FAF9F7] border border-[#EAE6E1] flex items-center justify-center text-[#1C1917] hover:border-[#1B8E53] disabled:opacity-40 shrink-0`}
          aria-label={t('زيادة نطاق البحث', 'Increase radius')}
        >
          <Plus className="w-3 h-3" />
        </button>

        {!compact && (
          <span className="min-w-[54px] text-center px-2.5 py-1 rounded-xl bg-[#1C1917] text-white text-xs font-extrabold shrink-0">
            {radiusUI} {language === 'ar' ? 'كم' : 'KM'}
          </span>
        )}
      </div>

      {/* Quick Preset Pills */}
      <div className="flex items-center justify-between sm:justify-start gap-1.5 overflow-x-auto no-scrollbar">
        {QUICK_RADIUS_OPTIONS.map((km) => {
          const active = radiusUI === km;
          return (
            <button
              key={km}
              type="button"
              onClick={() => handlePresetClick(km)}
              className={`px-2.5 sm:px-3 py-1 rounded-full text-[11px] sm:text-xs font-bold border whitespace-nowrap transition-colors shrink-0 ${
                active
                  ? 'bg-[#1B8E53] text-white border-[#1B8E53]'
                  : 'bg-[#FAF9F7] text-[#1C1917] border-[#EAE6E1] hover:border-[#1B8E53]'
              }`}
            >
              {km} {language === 'ar' ? 'كم' : 'KM'}
            </button>
          );
        })}
      </div>
    </div>
  );
};
