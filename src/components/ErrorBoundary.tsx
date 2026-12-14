import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
}

export default class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-screen bg-[#F6F5F2] flex items-center justify-center p-6 text-center"
        >
          <div className="max-w-sm w-full rounded-3xl bg-white border border-stone-200 p-6 space-y-4">
            <h2 className="text-lg font-semibold text-stone-900">
              خطای موقت در ارتباط
            </h2>
            <p className="text-sm text-stone-600 leading-relaxed">
              لطفاً صفحه را مجدداً بارگذاری کنید و دوباره تلاش کنید.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-2.5 px-4 rounded-xl bg-stone-900 text-white text-sm font-medium cursor-pointer"
            >
              بارگذاری مجدد
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
