import React, { useCallback, useEffect, useRef, useState } from 'react';

interface CustomerReview {
  id: number;
  name: string;
  service: string;
  text: string;
}

const CUSTOMER_REVIEWS: CustomerReview[] = [
  {
    id: 1,
    name: 'مهسا',
    service: 'پاکسازی پوست',
    text: 'بعد یه جلسه پاکسازی پوستم انقدر سبک و شفاف شد که خودمم باورم نمیشد، خیلی تمیز و باحوصله کار می‌کنن.',
  },
  {
    id: 2,
    name: 'نگار',
    service: 'فشیال',
    text: 'فشیالشون عالی بود، اصلا پوستم قرمز نشد و همون روز اول برق و طراوتشو دیدم.',
  },
  {
    id: 3,
    name: 'سارا',
    service: 'درما پیلینگ',
    text: 'برای درما پیلینگ اومدم، جای جوشای قدیمیم خیلی کمتر شده و بافت پوستم کلی صاف‌تره.',
  },
  {
    id: 4,
    name: 'پریسا',
    service: 'فشیال',
    text: 'محیطش خیلی آروم و تمیزه، آدم حس آرامش می‌گیره و کارشونم واقعا حرفه‌ایه.',
  },
  {
    id: 5,
    name: 'شیوا',
    service: 'پاکسازی پوست',
    text: 'قبلا چند جا پاکسازی رفته بودم ولی اینجا هم موادش باکیفیت‌تره هم خیلی اصولی انجام میدن.',
  },
  {
    id: 6,
    name: 'ترانه',
    service: 'فشیال',
    text: 'پوستم خیلی خشک و کدر بود، بعد فشیال آبرسانی حسابی جون گرفت و نرم شد.',
  },
  {
    id: 7,
    name: 'آرزو',
    service: 'درما پیلینگ',
    text: 'درما پیلینگ برام معجزه کرد، لک‌های صورتم خیلی کمرنگ شده و اصلا اذیت نشدم.',
  },
  {
    id: 8,
    name: 'نسترن',
    service: 'پاکسازی پوست',
    text: 'از وقتی میام اینجا دیگه نیاز به کرم‌پودر ندارم، انقدر پوستم تمیز و یکدست شده.',
  },
  {
    id: 9,
    name: 'هانیه',
    service: 'فشیال',
    text: 'برخوردشون خیلی محترمانه و صمیمیه، قبل کارم قشنگ وضعیت پوستتو چک می‌کنن.',
  },
  {
    id: 10,
    name: 'مینا',
    service: 'پاکسازی پوست',
    text: 'وقت‌دهیشون خیلی منظمه، سر ساعت کارم شروع شد و اصلا معطل نشدم.',
  },
  {
    id: 11,
    name: 'فرناز',
    service: 'پاکسازی پوست',
    text: 'پاکسازی عمیقشون تمام جوشای سرسیاه بینیم رو بدون درد و فشار اضافه برد.',
  },
  {
    id: 12,
    name: 'یلدا',
    service: 'فشیال',
    text: 'فشیال تخصصی انجام دادم، تا چند هفته پوستم عین آینه برق می‌زد و سرحال بود.',
  },
  {
    id: 13,
    name: 'رکسانا',
    service: 'درما پیلینگ',
    text: 'خیلی خوبه که مراحل کارو توضیح میدن و هر چی به پوستت بیاد همونو استفاده می‌کنن.',
  },
  {
    id: 14,
    name: 'هدیه',
    service: 'درما پیلینگ',
    text: 'بعد درما پیلینگ پوسته‌ریزی اذیت‌کننده‌ای نداشتم و نتیجه‌ش فوق‌العاده تمیز بود.',
  },
  {
    id: 15,
    name: 'نیلوفر',
    service: 'پاکسازی پوست',
    text: 'همه‌چیز استریل و مرتب بود، خیالم از بابت بهداشت کاملا راحت شد.',
  },
  {
    id: 16,
    name: 'طناز',
    service: 'پاکسازی پوست',
    text: 'دو جلسه پاکسازی اومدم و منافذ باز صورتم خیلی جمع‌تر شده، واقعا راضیم.',
  },
  {
    id: 17,
    name: 'مریم',
    service: 'فشیال',
    text: 'کارشون اصلا سرسری نیست، کلی وقت میذارن و با دقت روی پوست کار می‌کنن.',
  },
  {
    id: 18,
    name: 'الهام',
    service: 'فشیال',
    text: 'واسه مراسمم فشیال گرفتم، میکاپم عالی روی پوست خوابید و اصلا نماسید.',
  },
  {
    id: 19,
    name: 'غزل',
    service: 'درما پیلینگ',
    text: 'موادشون بوی خوب و ملایمی داره و پوست حساسم کوچک‌ترین واکنشی نشون نداد.',
  },
  {
    id: 20,
    name: 'بهاره',
    service: 'پاکسازی پوست',
    text: 'رزرو وقت خیلی راحت بود و نتیجه‌ی کارم فراتر از چیزی بود که انتظار داشتم.',
  },
];

export default function CustomerReviews() {
  const total = CUSTOMER_REVIEWS.length;
  const [virtualIndex, setVirtualIndex] = useState(total);
  const [enableTransition, setEnableTransition] = useState(true);
  const [dragOffset, setDragOffset] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [cardsPerView, setCardsPerView] = useState(3);

  const startXRef = useRef<number | null>(null);
  const startYRef = useRef<number | null>(null);
  const isHorizontalDragRef = useRef<boolean | null>(null);

  useEffect(() => {
    const updateCardsPerView = () => {
      if (window.innerWidth < 640) {
        setCardsPerView(1);
      } else if (window.innerWidth < 1024) {
        setCardsPerView(2);
      } else {
        setCardsPerView(3);
      }
    };

    updateCardsPerView();
    window.addEventListener('resize', updateCardsPerView);
    return () => window.removeEventListener('resize', updateCardsPerView);
  }, []);

  const stepBy = useCallback(
    (delta: number) => {
      setEnableTransition(true);
      setVirtualIndex((prev) => {
        const next = prev + delta;
        if (next < 1) return total;
        if (next >= total * 3 - cardsPerView) return total;
        return next;
      });
    },
    [total, cardsPerView]
  );

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion || isDragging || isHovered) {
      return;
    }

    const timer = window.setInterval(() => {
      stepBy(1);
    }, 3600);

    return () => window.clearInterval(timer);
  }, [stepBy, isDragging, isHovered]);

  const handleTransitionEnd = () => {
    if (virtualIndex >= total * 2 || virtualIndex < total) {
      const normalized = total + (((virtualIndex % total) + total) % total);
      setEnableTransition(false);
      setVirtualIndex(normalized);
    }
  };

  useEffect(() => {
    if (!enableTransition && !isDragging) {
      const id = window.requestAnimationFrame(() => {
        setEnableTransition(true);
      });
      return () => window.cancelAnimationFrame(id);
    }
  }, [enableTransition, isDragging]);

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    startXRef.current = event.clientX;
    startYRef.current = event.clientY;
    isHorizontalDragRef.current = null;
    setIsDragging(true);
    setEnableTransition(false);
    setDragOffset(0);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || startXRef.current === null || startYRef.current === null) {
      return;
    }

    const deltaX = event.clientX - startXRef.current;
    const deltaY = event.clientY - startYRef.current;

    if (isHorizontalDragRef.current === null) {
      if (Math.abs(deltaX) > 6 || Math.abs(deltaY) > 6) {
        isHorizontalDragRef.current = Math.abs(deltaX) >= Math.abs(deltaY);
      }
    }

    if (isHorizontalDragRef.current) {
      setDragOffset(deltaX);
    }
  };

  const finishDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    const threshold = 48;
    setIsDragging(false);
    setEnableTransition(true);

    if (dragOffset > threshold) {
      stepBy(-1);
    } else if (dragOffset < -threshold) {
      stepBy(1);
    }

    startXRef.current = null;
    startYRef.current = null;
    isHorizontalDragRef.current = null;
    setDragOffset(0);
  };

  const extendedReviews = [...CUSTOMER_REVIEWS, ...CUSTOMER_REVIEWS, ...CUSTOMER_REVIEWS];
  const cardWidthPercent = 100 / cardsPerView;
  const trackShiftPercent = virtualIndex * cardWidthPercent;

  return (
    <section
      aria-labelledby="reviews-heading"
      className="w-full max-w-5xl mx-auto px-5 sm:px-8 py-14 sm:py-20"
    >
      <div className="mb-8 text-center space-y-2">
        <h2
          id="reviews-heading"
          className="text-xl sm:text-2xl font-semibold text-stone-900 tracking-tight"
        >
          نظر مشتریان ما
        </h2>
        <p className="text-sm text-stone-500">
          تجربه واقعی مراجعین فشیال، درما پیلینگ و پاکسازی پوست
        </p>
      </div>

      <div
        dir="ltr"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        className="overflow-hidden select-none cursor-grab active:cursor-grabbing touch-pan-y"
        aria-roledescription="carousel"
        aria-label="نظرات مشتریان"
      >
        <div
          onTransitionEnd={handleTransitionEnd}
          className={`flex ${
            enableTransition && !isDragging
              ? 'transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]'
              : ''
          }`}
          style={{
            transform: `translate3d(calc(-${trackShiftPercent}% + ${dragOffset}px), 0, 0)`,
          }}
        >
          {extendedReviews.map((review, idx) => (
            <div
              key={`${review.id}-${idx}`}
              dir="rtl"
              className="shrink-0 px-2 sm:px-2.5"
              style={{ width: `${cardWidthPercent}%` }}
            >
              <article className="h-full rounded-2xl bg-white/85 border border-stone-200/80 p-5 sm:p-6 flex flex-col justify-between gap-4">
                <p className="text-sm text-stone-800 leading-7">
                  «{review.text}»
                </p>
                <div className="flex items-center gap-2 text-xs text-stone-500">
                  <span className="font-medium text-stone-700">{review.name}</span>
                  <span aria-hidden="true">·</span>
                  <span>{review.service}</span>
                </div>
              </article>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
