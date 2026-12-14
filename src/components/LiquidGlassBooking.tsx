import React, { useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  JALALI_MONTHS,
  formatMobileForStorage,
  getCurrentJalaliDate,
  getJalaliMonthDays,
  isValidIranianMobile,
  toPersianDigits,
} from '../utils/jalali';

export type SkincareService = 'فشیال' | 'درما پیلینگ' | 'پاکسازی پوست';

const SERVICES: SkincareService[] = ['فشیال', 'درما پیلینگ', 'پاکسازی پوست'];
const FULL_NAME_MIN = 3;
const FULL_NAME_MAX = 80;

export interface BookingRecord {
  id: string;
  treatment: SkincareService;
  month: number;
  day: number;
  year: number;
  fullName: string;
  mobile: string;
  createdAt: string;
}

const STORAGE_KEY = 'skincare_last_booking_v2';

function loadSavedBooking(): BookingRecord | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BookingRecord;
    if (parsed && parsed.fullName && parsed.mobile && parsed.month && parsed.day) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export default function LiquidGlassBooking() {
  const today = useMemo(() => getCurrentJalaliDate(), []);

  const [treatment, setTreatment] = useState<SkincareService>('فشیال');
  const [selectedMonth, setSelectedMonth] = useState<number>(today.month);
  const [selectedDay, setSelectedDay] = useState<number>(today.day);
  const [fullName, setFullName] = useState<string>('');
  const [mobile, setMobile] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [errors, setErrors] = useState<{ fullName?: string; mobile?: string }>({});
  const [confirmedBooking, setConfirmedBooking] = useState<BookingRecord | null>(() =>
    loadSavedBooking()
  );

  const daysInSelectedMonth = useMemo(
    () => getJalaliMonthDays(today.year, selectedMonth),
    [today.year, selectedMonth]
  );

  const daysArray = useMemo(
    () => Array.from({ length: daysInSelectedMonth }, (_, index) => index + 1),
    [daysInSelectedMonth]
  );

  const handleSelectMonth = (monthNumber: number) => {
    setSelectedMonth(monthNumber);
    const maxDays = getJalaliMonthDays(today.year, monthNumber);
    if (selectedDay > maxDays) {
      setSelectedDay(maxDays);
    }
  };

  const handlePrevMonth = () => {
    const nextMonth = selectedMonth === 1 ? 12 : selectedMonth - 1;
    handleSelectMonth(nextMonth);
  };

  const handleNextMonth = () => {
    const nextMonth = selectedMonth === 12 ? 1 : selectedMonth + 1;
    handleSelectMonth(nextMonth);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    const trimmedName = fullName.trim().slice(0, FULL_NAME_MAX);
    const normalizedMobile = formatMobileForStorage(mobile);
    const nextErrors: { fullName?: string; mobile?: string } = {};

    if (trimmedName.length < FULL_NAME_MIN) {
      nextErrors.fullName = 'لطفاً نام و نام خانوادگی خود را وارد کنید.';
    }

    if (!isValidIranianMobile(mobile) || !/^09[0-9]{9}$/.test(normalizedMobile)) {
      nextErrors.mobile = 'شماره موبایل معتبر وارد کنید (مثال: ۰۹۱۲۳۴۵۶۷۸۹).';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSubmitError(null);
    setIsSubmitting(true);

    const safeYear = Math.min(1450, Math.max(1400, today.year));

    const apiBase = (
      (import.meta.env.VITE_BOOKING_API_URL as string | undefined) ?? ''
    )
      .trim()
      .replace(/\/+$/, '')
      .replace(/\/api\/bookings$/, '');

    const isAppsScript = /^https:\/\/script\.google\.com\/macros\//i.test(apiBase);
    const endpoint = isAppsScript ? apiBase : `${apiBase}/api/bookings`;

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        redirect: 'follow',
        headers: {
          'Content-Type': isAppsScript
            ? 'text/plain;charset=utf-8'
            : 'application/json',
        },
        body: JSON.stringify({
          treatment,
          year: safeYear,
          month: selectedMonth,
          day: selectedDay,
          fullName: trimmedName,
          mobile: normalizedMobile,
        }),
      });

      const rawText = await response.text();
      let data: (Partial<BookingRecord> & { error?: string }) | null = null;
      try {
        data = JSON.parse(rawText) as Partial<BookingRecord> & { error?: string };
      } catch {
        data = null;
      }

      if (!data) {
        setIsSubmitting(false);
        setSubmitError('پاسخ معتبری از سرور دریافت نشد. لطفاً دوباره تلاش کنید.');
        return;
      }

      if (!response.ok || data.error) {
        setIsSubmitting(false);
        setSubmitError(data.error || 'ثبت نوبت با خطا مواجه شد.');
        return;
      }

      const record: BookingRecord = {
        id: data.id ?? `bk_${Date.now()}`,
        treatment: (data.treatment as SkincareService) ?? treatment,
        month: data.month ?? selectedMonth,
        day: data.day ?? selectedDay,
        year: data.year ?? safeYear,
        fullName: data.fullName ?? trimmedName,
        mobile: data.mobile ?? normalizedMobile,
        createdAt: data.createdAt ?? new Date().toISOString(),
      };

      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
      } catch {
        // Ignore storage quota issues
      }

      setIsSubmitting(false);
      setConfirmedBooking(record);
    } catch {
      setIsSubmitting(false);
      setSubmitError('ارتباط با سرور برقرار نشد. لطفاً دوباره تلاش کنید.');
    }
  };

  const handleNewBooking = () => {
    setConfirmedBooking(null);
    setFullName('');
    setMobile('');
    setErrors({});
    setSubmitError(null);
  };

  return (
    <div className="liquid-glass-card w-full max-w-[460px] mx-auto p-6 sm:p-8">
      <div className="relative z-10">
        {confirmedBooking ? (
          <div className="py-4 text-center space-y-6">
            <div className="mx-auto w-12 h-12 rounded-full liquid-glass-active-pill flex items-center justify-center text-stone-900">
              <Check className="w-5 h-5" strokeWidth={2.2} />
            </div>

            <div className="space-y-2">
              <h2 className="text-xl font-semibold text-stone-900">
                نوبت شما ثبت شد
              </h2>
              <p className="text-sm text-stone-700 leading-relaxed">
                اطلاعات رزرو برای کلینیک تخصصی سوگند ثبت گردید.
              </p>
            </div>

            <div className="liquid-glass-recessed p-5 text-right space-y-3 text-sm">
              <div className="flex items-center justify-between gap-4">
                <span className="text-stone-600">خدمت</span>
                <span className="font-medium text-stone-900">{confirmedBooking.treatment}</span>
              </div>
              <div className="h-px bg-white/45" />
              <div className="flex items-center justify-between gap-4">
                <span className="text-stone-600">تاریخ</span>
                <span className="font-medium text-stone-900 tabular-nums">
                  {toPersianDigits(confirmedBooking.day)}{' '}
                  {JALALI_MONTHS[confirmedBooking.month - 1]}
                </span>
              </div>
              <div className="h-px bg-white/45" />
              <div className="flex items-center justify-between gap-4">
                <span className="text-stone-600">نام</span>
                <span className="font-medium text-stone-900">{confirmedBooking.fullName}</span>
              </div>
              <div className="h-px bg-white/45" />
              <div className="flex items-center justify-between gap-4">
                <span className="text-stone-600">موبایل</span>
                <span className="font-medium text-stone-900 tabular-nums" dir="ltr">
                  {toPersianDigits(confirmedBooking.mobile)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleNewBooking}
              className="w-full py-3.5 px-5 rounded-2xl text-sm font-medium text-stone-900 liquid-glass-active-pill hover:opacity-90 transition-opacity cursor-pointer"
            >
              رزرو نوبت جدید
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            {/* Service Selector */}
            <div className="space-y-2">
              <span className="block text-xs font-medium text-stone-700 px-1">
                انتخاب خدمت
              </span>
              <div
                className="liquid-glass-recessed p-1.5 grid grid-cols-3 gap-1"
                role="radiogroup"
                aria-label="انتخاب خدمت پوست"
              >
                {SERVICES.map((item) => {
                  const isActive = treatment === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      role="radio"
                      aria-checked={isActive}
                      onClick={() => setTreatment(item)}
                      className={`py-2.5 px-2 rounded-[14px] text-xs sm:text-[13px] font-medium whitespace-nowrap transition-all duration-150 cursor-pointer ${
                        isActive
                          ? 'liquid-glass-active-pill text-stone-900'
                          : 'text-stone-700 hover:text-stone-900'
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Jalali Month & Day Picker */}
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-medium text-stone-700">
                  تاریخ شمسی (ماه و روز)
                </span>
                <span className="text-xs font-medium text-stone-900 tabular-nums">
                  {toPersianDigits(selectedDay)} {JALALI_MONTHS[selectedMonth - 1]}
                </span>
              </div>

              <div className="liquid-glass-recessed p-3.5 space-y-3">
                {/* Month Bar */}
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handlePrevMonth}
                    aria-label="ماه قبل"
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-stone-800 hover:bg-white/50 transition-colors cursor-pointer shrink-0"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>

                  <label className="sr-only" htmlFor="jalali-month-select">
                    ماه شمسی
                  </label>
                  <select
                    id="jalali-month-select"
                    value={selectedMonth}
                    onChange={(e) => handleSelectMonth(Number(e.target.value))}
                    className="flex-1 text-center text-sm font-semibold text-stone-900 bg-transparent py-1.5 px-2 rounded-xl hover:bg-white/40 focus:outline-none focus:bg-white/60 transition-colors cursor-pointer"
                  >
                    {JALALI_MONTHS.map((monthName, idx) => (
                      <option key={monthName} value={idx + 1} className="text-stone-900 bg-white">
                        {monthName}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={handleNextMonth}
                    aria-label="ماه بعد"
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-stone-800 hover:bg-white/50 transition-colors cursor-pointer shrink-0"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                </div>

                <div className="h-px bg-white/45" />

                {/* Day Grid */}
                <div
                  className="grid grid-cols-7 gap-1"
                  role="listbox"
                  aria-label="انتخاب روز ماه"
                >
                  {daysArray.map((dayNum) => {
                    const isSelected = selectedDay === dayNum;
                    return (
                      <button
                        key={dayNum}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => setSelectedDay(dayNum)}
                        className={`h-8 sm:h-9 rounded-xl text-xs sm:text-[13px] font-medium tabular-nums transition-all duration-150 cursor-pointer flex items-center justify-center ${
                          isSelected
                            ? 'liquid-glass-active-pill text-stone-950 font-semibold'
                            : 'text-stone-800 hover:bg-white/45'
                        }`}
                      >
                        {toPersianDigits(dayNum)}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Full Name (Mandatory) */}
            <div className="space-y-1.5">
              <label
                htmlFor="customer-fullname"
                className="block text-xs font-medium text-stone-700 px-1"
              >
                نام و نام خانوادگی <span className="text-stone-500">*</span>
              </label>
              <input
                id="customer-fullname"
                type="text"
                required
                maxLength={FULL_NAME_MAX}
                autoComplete="name"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  if (errors.fullName) setErrors((prev) => ({ ...prev, fullName: undefined }));
                }}
                placeholder="مثال: سارا محمدی"
                className="liquid-glass-input w-full rounded-2xl px-4 py-3 text-sm text-stone-900 placeholder:text-stone-500/80"
              />
              {errors.fullName && (
                <p className="text-xs text-rose-700 px-1 pt-0.5">{errors.fullName}</p>
              )}
            </div>

            {/* Mobile Number (Mandatory) */}
            <div className="space-y-1.5">
              <label
                htmlFor="customer-mobile"
                className="block text-xs font-medium text-stone-700 px-1"
              >
                شماره موبایل <span className="text-stone-500">*</span>
              </label>
              <input
                id="customer-mobile"
                type="tel"
                inputMode="tel"
                dir="ltr"
                required
                autoComplete="tel"
                value={mobile}
                onChange={(e) => {
                  setMobile(e.target.value);
                  if (errors.mobile) setErrors((prev) => ({ ...prev, mobile: undefined }));
                }}
                placeholder="09123456789"
                className="liquid-glass-input w-full rounded-2xl px-4 py-3 text-sm text-left tabular-nums text-stone-900 placeholder:text-stone-500/80"
              />
              {errors.mobile && (
                <p className="text-xs text-rose-700 px-1 pt-0.5">{errors.mobile}</p>
              )}
            </div>

            {submitError && (
              <p className="text-xs text-rose-700 px-1">{submitError}</p>
            )}

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isSubmitting}
              className="liquid-glass-cta w-full rounded-2xl py-3.5 px-6 text-sm font-medium text-white cursor-pointer disabled:opacity-60"
            >
              {isSubmitting ? 'در حال ثبت...' : 'ثبت رزرو وقت'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
