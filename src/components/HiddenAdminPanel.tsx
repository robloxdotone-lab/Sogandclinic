import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  BellOff,
  Check,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Phone,
  Trash2,
  X,
} from 'lucide-react';
import { JALALI_MONTHS, toPersianDigits } from '../utils/jalali';

type BookingStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled';

interface AdminBookingItem {
  id: string;
  treatment: string;
  year: number;
  month: number;
  day: number;
  fullName: string;
  mobile: string;
  status: BookingStatus;
  createdAt: string;
}

const STATUS_LABELS: Record<BookingStatus, string> = {
  pending: 'در انتظار تایید',
  confirmed: 'تایید شده',
  completed: 'انجام شده',
  cancelled: 'لغو شده',
};

function playNotificationChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // Ignore audio block if page hasn't received user gesture yet
  }
}

export default function HiddenAdminPanel() {
  // Token kept strictly in JS/React memory (never localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);

  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [bookings, setBookings] = useState<AdminBookingItem[]>([]);
  const [loadingBookings, setLoadingBookings] = useState(false);
  const [filterStatus, setFilterStatus] = useState<'all' | BookingStatus>('all');
  const [liveAlert, setLiveAlert] = useState<AdminBookingItem | null>(null);
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'unsupported';
    }
    return Notification.permission;
  });

  useEffect(() => {
    let cancelled = false;
    async function checkAuthStatus() {
      try {
        const res = await fetch('/api/admin/auth-status');
        if (res.ok) {
          const data = (await res.json()) as { needsSetup?: boolean };
          if (!cancelled) {
            setNeedsSetup(Boolean(data.needsSetup));
          }
        }
      } catch {
        // Keep login view on transient error
      } finally {
        if (!cancelled) {
          setCheckingStatus(false);
        }
      }
    }
    void checkAuthStatus();
    return () => {
      cancelled = true;
    };
  }, []);

  const fetchBookings = useCallback(async (activeToken: string) => {
    setLoadingBookings(true);
    try {
      const res = await fetch('/api/admin/bookings', {
        headers: {
          Authorization: `Bearer ${activeToken}`,
        },
      });
      if (res.status === 401) {
        setToken(null);
        setAuthError('نشست مدیریت منقضی شد. دوباره وارد شوید.');
        return;
      }
      if (res.ok) {
        const data = (await res.json()) as { bookings: AdminBookingItem[] };
        setBookings(data.bookings ?? []);
      }
    } finally {
      setLoadingBookings(false);
    }
  }, []);

  // Load initial list & subscribe to live Bearer-authenticated SSE push stream
  useEffect(() => {
    if (!token) return;
    void fetchBookings(token);

    const abortController = new AbortController();
    let reconnectTimer: number | null = null;

    async function connectStream(activeToken: string) {
      try {
        const res = await fetch('/api/admin/stream', {
          headers: {
            Authorization: `Bearer ${activeToken}`,
          },
          signal: abortController.signal,
        });

        if (res.status === 401) {
          setToken(null);
          return;
        }
        if (!res.ok || !res.body) {
          throw new Error('Stream unavailable');
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (!abortController.signal.aborted) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const blocks = buffer.split('\n\n');
          buffer = blocks.pop() ?? '';

          for (const block of blocks) {
            const lines = block.split('\n');
            let eventName = '';
            let dataLine = '';
            for (const line of lines) {
              if (line.startsWith('event:')) {
                eventName = line.slice('event:'.length).trim();
              } else if (line.startsWith('data:')) {
                dataLine = line.slice('data:'.length).trim();
              }
            }

            if (eventName === 'new-booking' && dataLine) {
              try {
                const newItem = JSON.parse(dataLine) as AdminBookingItem;
                setBookings((prev) => {
                  if (prev.some((b) => b.id === newItem.id)) return prev;
                  return [newItem, ...prev];
                });
                setLiveAlert(newItem);
                playNotificationChime();

                if (
                  typeof window !== 'undefined' &&
                  'Notification' in window &&
                  Notification.permission === 'granted'
                ) {
                  try {
                    new Notification('نوبت جدید ثبت شد | کلینیک سوگند', {
                      body: `${newItem.fullName} · ${newItem.treatment} · ${toPersianDigits(
                        newItem.day
                      )} ${JALALI_MONTHS[newItem.month - 1]} · ${toPersianDigits(
                        newItem.mobile
                      )}`,
                    });
                  } catch {
                    // Ignore restricted browser frames
                  }
                }
              } catch {
                // Ignore malformed event JSON
              }
            }
          }
        }
      } catch {
        if (!abortController.signal.aborted) {
          reconnectTimer = window.setTimeout(() => {
            void connectStream(activeToken);
          }, 3000);
        }
      }
    }

    void connectStream(token);

    return () => {
      abortController.abort();
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
      }
    };
  }, [token, fetchBookings]);

  const handleAuthSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (authSubmitting) return;

    if (!password) {
      setAuthError('لطفاً رمز عبور را وارد کنید.');
      return;
    }

    setAuthSubmitting(true);
    setAuthError(null);

    const endpoint = needsSetup ? '/api/admin/setup' : '/api/admin/login';

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ password }),
      });

      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'ورود ناموفق بود.');
        if (res.status === 409) {
          setNeedsSetup(false);
        }
        return;
      }

      setNeedsSetup(false);
      setPassword('');
      setToken(data.token);
    } catch {
      setAuthError('خطا در برقراری ارتباط با سرور.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleRequestNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const permission = await Notification.requestPermission();
      setNotificationPermission(permission);
    } catch {
      // Ignore browser permission prompt error
    }
  };

  const handleUpdateStatus = async (bookingId: string, nextStatus: BookingStatus) => {
    if (!token) return;
    const res = await fetch(`/api/admin/bookings/${encodeURIComponent(bookingId)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status: nextStatus }),
    });

    if (res.status === 401) {
      setToken(null);
      return;
    }

    if (res.ok) {
      const updated = (await res.json()) as AdminBookingItem;
      setBookings((prev) =>
        prev.map((item) => (item.id === bookingId ? updated : item))
      );
    }
  };

  const handleDeleteBooking = async (bookingId: string) => {
    if (!token) return;
    const res = await fetch(`/api/admin/bookings/${encodeURIComponent(bookingId)}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (res.status === 401) {
      setToken(null);
      return;
    }

    if (res.ok) {
      setBookings((prev) => prev.filter((item) => item.id !== bookingId));
    }
  };

  const filteredBookings =
    filterStatus === 'all'
      ? bookings
      : bookings.filter((b) => b.status === filterStatus);

  if (checkingStatus) {
    return (
      <main className="min-h-screen bg-[#F6F5F2] flex items-center justify-center p-6">
        <p className="text-sm text-stone-600">در حال بررسی...</p>
      </main>
    );
  }

  if (!token) {
    return (
      <main className="min-h-screen bg-[#F6F5F2] flex items-center justify-center p-6">
        <div className="w-full max-w-sm rounded-3xl bg-white border border-stone-200 p-7 space-y-6">
          <div className="text-center space-y-2">
            <div className="mx-auto w-11 h-11 rounded-2xl bg-stone-100 flex items-center justify-center text-stone-800">
              <Lock className="w-5 h-5" />
            </div>
            <h1 className="text-lg font-semibold text-stone-900">
              {needsSetup ? 'تنظیم رمز ورود مدیریت' : 'ورود به مدیریت'}
            </h1>
            <p className="text-xs text-stone-500 leading-relaxed">
              {needsSetup
                ? 'برای فعال‌سازی پنل مدیریت کلینیک سوگند، رمز ورود مورد نظر خود را ثبت کنید.'
                : 'رمز ورود مدیریت کلینیک تخصصی سوگند را وارد کنید.'}
            </p>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="admin-passcode"
                className="block text-xs font-medium text-stone-700"
              >
                رمز ورود
              </label>
              <div className="relative">
                <input
                  id="admin-passcode"
                  type={showPassword ? 'text' : 'password'}
                  dir="ltr"
                  required
                  autoComplete={needsSetup ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (authError) setAuthError(null);
                  }}
                  placeholder="••••••••••••"
                  className="w-full rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 pl-11 text-sm text-left text-stone-900 focus:outline-none focus:border-stone-400 focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'مخفی کردن رمز' : 'نمایش رمز'}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-500 hover:text-stone-800 cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {authError && (
              <p className="text-xs text-rose-700 bg-rose-50 rounded-xl py-2 px-3">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              className="w-full py-3 px-5 rounded-2xl bg-stone-900 text-white text-sm font-medium hover:bg-stone-800 transition-colors cursor-pointer disabled:opacity-60"
            >
              {authSubmitting
                ? 'در حال بررسی...'
                : needsSetup
                  ? 'ثبت رمز و ورود'
                  : 'ورود به پنل'}
            </button>
          </form>

          <div className="text-center">
            <a
              href="/"
              className="inline-block text-xs text-stone-500 hover:text-stone-800 transition-colors"
            >
              بازگشت به صفحه رزرو
            </a>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#F6F5F2] text-stone-900 py-10 px-4 sm:px-8">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Top Bar */}
        <header className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-stone-200">
          <div>
            <h1 className="text-xl font-semibold text-stone-900">
              مدیریت نوبت‌ها — کلینیک تخصصی سوگند
            </h1>
            <p className="text-xs text-stone-500 mt-1">
              لیست زنده رزروهای مشتریان و اطلاع‌رسانی فوری
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            {notificationPermission !== 'unsupported' && (
              <button
                type="button"
                onClick={handleRequestNotifications}
                className={`inline-flex items-center gap-2 py-2 px-3.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                  notificationPermission === 'granted'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-white border-stone-200 text-stone-800 hover:bg-stone-50'
                }`}
              >
                {notificationPermission === 'granted' ? (
                  <>
                    <Bell className="w-3.5 h-3.5" />
                    <span>نوتیفیکیشن مرورگر فعال است</span>
                  </>
                ) : (
                  <>
                    <BellOff className="w-3.5 h-3.5" />
                    <span>فعال‌سازی نوتیفیکیشن مرورگر</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setToken(null);
                setBookings([]);
                setLiveAlert(null);
              }}
              className="inline-flex items-center gap-1.5 py-2 px-3.5 rounded-xl text-xs font-medium bg-white border border-stone-200 text-stone-700 hover:text-stone-900 cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>خروج</span>
            </button>
          </div>
        </header>

        {/* Live New Booking Alert Banner */}
        {liveAlert && (
          <div
            role="status"
            className="rounded-2xl bg-stone-900 text-white p-4 sm:p-5 flex items-center justify-between gap-4"
          >
            <div className="space-y-1">
              <p className="text-xs text-stone-300 font-medium">نوبت جدید دریافت شد</p>
              <p className="text-sm font-medium">
                {liveAlert.fullName} — {liveAlert.treatment} —{' '}
                <span className="tabular-nums">
                  {toPersianDigits(liveAlert.day)}{' '}
                  {JALALI_MONTHS[liveAlert.month - 1]}
                </span>{' '}
                —{' '}
                <span className="tabular-nums" dir="ltr">
                  {toPersianDigits(liveAlert.mobile)}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLiveAlert(null)}
              aria-label="بستن اعلان"
              className="p-1.5 rounded-lg hover:bg-white/10 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-stone-200/70 rounded-xl">
            {(
              [
                ['all', 'همه'],
                ['pending', 'در انتظار'],
                ['confirmed', 'تایید شده'],
                ['completed', 'انجام شده'],
                ['cancelled', 'لغو شده'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilterStatus(key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  filterStatus === key
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <span className="text-xs text-stone-500 tabular-nums">
            مجموع: {toPersianDigits(filteredBookings.length)} نوبت
          </span>
        </div>

        {/* Bookings List */}
        {loadingBookings ? (
          <div className="rounded-2xl bg-white border border-stone-200 p-10 text-center text-sm text-stone-500">
            در حال دریافت نوبت‌ها...
          </div>
        ) : filteredBookings.length === 0 ? (
          <div className="rounded-2xl bg-white border border-stone-200 p-10 text-center text-sm text-stone-500">
            هنوز نوبتی در این بخش ثبت نشده است.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredBookings.map((item) => (
              <article
                key={item.id}
                className="rounded-2xl bg-white border border-stone-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-semibold text-stone-900">
                      {item.fullName}
                    </span>
                    <span className="text-stone-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-sm font-medium text-stone-700">
                      {item.treatment}
                    </span>
                    <span className="text-stone-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-xs text-stone-600">
                      {STATUS_LABELS[item.status]}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-stone-600 tabular-nums">
                    <span>
                      تاریخ: {toPersianDigits(item.day)}{' '}
                      {JALALI_MONTHS[item.month - 1]} {toPersianDigits(item.year)}
                    </span>
                    <span className="text-stone-300" aria-hidden="true">
                      ·
                    </span>
                    <a
                      href={`tel:${item.mobile}`}
                      dir="ltr"
                      className="inline-flex items-center gap-1 font-medium text-stone-800 hover:underline"
                    >
                      <Phone className="w-3 h-3" />
                      <span>{toPersianDigits(item.mobile)}</span>
                    </a>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {item.status !== 'confirmed' && (
                    <button
                      type="button"
                      onClick={() => handleUpdateStatus(item.id, 'confirmed')}
                      className="inline-flex items-center gap-1 py-1.5 px-3 rounded-xl text-xs font-medium bg-stone-900 text-white hover:bg-stone-800 cursor-pointer whitespace-nowrap"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>تایید</span>
                    </button>
                  )}

                  {item.status !== 'completed' && (
                    <button
                      type="button"
                      onClick={() => handleUpdateStatus(item.id, 'completed')}
                      className="py-1.5 px-3 rounded-xl text-xs font-medium bg-stone-100 text-stone-800 hover:bg-stone-200 cursor-pointer whitespace-nowrap"
                    >
                      انجام شد
                    </button>
                  )}

                  {item.status !== 'cancelled' && (
                    <button
                      type="button"
                      onClick={() => handleUpdateStatus(item.id, 'cancelled')}
                      className="py-1.5 px-3 rounded-xl text-xs font-medium bg-stone-100 text-stone-700 hover:bg-stone-200 cursor-pointer whitespace-nowrap"
                    >
                      لغو
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleDeleteBooking(item.id)}
                    aria-label="حذف نوبت"
                    className="p-2 rounded-xl text-stone-500 hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
