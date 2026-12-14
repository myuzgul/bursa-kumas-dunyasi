import type { Metadata } from 'next';
import { CartPageClient } from '@/components/storefront/CartPageClient';

export const metadata: Metadata = {
  title: 'Sepetim | Bursa Kumaş Dünyası',
  robots: { index: false, follow: true },
  alternates: { canonical: 'https://bursakumasdunyasi.com/sepet' },
};

export default function SepetPage() {
  return <CartPageClient />;
}
