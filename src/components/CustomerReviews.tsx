import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CUSTOMER_REVIEWS } from '../data/reviews';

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
