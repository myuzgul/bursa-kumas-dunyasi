import React from 'react';
import { Header } from '@/components/storefront/Header';
import { Footer } from '@/components/storefront/Footer';
import { LiveTracker } from '@/components/analytics/LiveTracker';
import { NavigationProgress } from '@/components/storefront/NavigationProgress';
import { ScrollToTop } from '@/components/storefront/ScrollToTop';
import { KumasDanismani } from '@/components/storefront/KumasDanismani';

export default function StorefrontLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 w-full max-w-full overflow-x-hidden">
      <NavigationProgress />
      <LiveTracker />
      <Header />
      <main className="flex-1 w-full max-w-full overflow-x-hidden">
        {children}
      </main>
      <Footer />
      <ScrollToTop />
      <KumasDanismani />
    </div>
  );
}
