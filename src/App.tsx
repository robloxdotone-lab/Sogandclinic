import { useEffect, useState } from 'react';
import CherryBlossomRain from './components/CherryBlossomRain';
import CustomerReviews from './components/CustomerReviews';
import ErrorBoundary from './components/ErrorBoundary';
import HiddenAdminPanel from './components/HiddenAdminPanel';
import LiquidGlassBooking from './components/LiquidGlassBooking';

function isHiddenAdminRoute(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.location.pathname === '/admin' ||
    window.location.hash === '#/admin'
  );
}

export default function App() {
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(() =>
    isHiddenAdminRoute()
  );

  useEffect(() => {
    const syncRoute = () => setIsAdminRoute(isHiddenAdminRoute());
    window.addEventListener('hashchange', syncRoute);
    window.addEventListener('popstate', syncRoute);
    return () => {
      window.removeEventListener('hashchange', syncRoute);
      window.removeEventListener('popstate', syncRoute);
    };
  }, []);

  if (isAdminRoute) {
    return (
      <ErrorBoundary>
        <HiddenAdminPanel />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <main className="relative min-h-screen bg-[#F6F5F2] text-stone-900">
        <CherryBlossomRain />

        {/* Luminous Liquid Glass Booking Stage */}
        <section className="relative overflow-hidden py-14 sm:py-20 px-4 sm:px-6">
          {/* Soft organic skincare backdrop so Liquid Glass refraction shines */}
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none select-none"
          >
            <img
              src="/src/assets/images/liquid_glass_skincare_bg_1797265096569.jpg"
              alt=""
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center scale-105 opacity-95"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-[#F6F5F2]/25 via-transparent to-[#F6F5F2]" />
          </div>

          <div className="relative z-10 max-w-2xl mx-auto">
            <header className="text-center mb-8 sm:mb-10 space-y-2">
              <h1 className="font-brand-display text-3xl sm:text-4xl font-bold text-stone-900 tracking-tight leading-snug [text-wrap:balance]">
                <span className="block">رزرو نوبت</span>
                <span className="block mt-1">کلینیک تخصصی سوگند</span>
              </h1>
              <p className="text-sm sm:text-base text-stone-700 pt-1">
                سالها تجربه در حوزه اسکین تراپی
              </p>
            </header>

            <LiquidGlassBooking />
          </div>
        </section>

        {/* 20 Customer Reviews Below Booking */}
        <CustomerReviews />
      </main>
    </ErrorBoundary>
  );
}
