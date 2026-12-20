/**
 * SEO & Schema.org Structured Data Generators
 * Bursa Kumaş Dünyası (bursakumasdunyasi.com)
 */

export const SITE_URL = 'https://bursakumasdunyasi.com';
export const SITE_NAME = 'Bursa Kumaş Dünyası';

export function getOrganizationSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: SITE_NAME,
    url: SITE_URL,
    logo: `${SITE_URL}/logo.svg`,
    contactPoint: {
      '@type': 'ContactPoint',
      telephone: '+90-542-393-98-16',
      contactType: 'customer service',
      areaServed: 'TR',
      availableLanguage: 'Turkish',
    },
    address: {
      '@type': 'PostalAddress',
      streetAddress: 'Anadolu, 2. Kanarya Sk. No:3/A',
      postalCode: '16350',
      addressLocality: 'Yıldırım',
      addressRegion: 'Bursa',
      addressCountry: 'TR',
    },
    sameAs: [
      'https://www.instagram.com/bursakumasdunyasi',
      'https://www.facebook.com/bursakumasdunyasi',
    ],
  };
}

/** Mağaza (yerel işletme) bilgisi: adres, telefon, çalışma saatleri */
export function getLocalBusinessSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Store',
    '@id': `${SITE_URL}/#magaza`,
    name: SITE_NAME,
    url: SITE_URL,
    image: `${SITE_URL}/logo.svg`,
    logo: `${SITE_URL}/logo.svg`,
    telephone: '+90-542-393-98-16',
    email: 'destek@bursakumasdunyasi.com',
    priceRange: '₺₺',
    address: {
      '@type': 'PostalAddress',
      streetAddress: 'Anadolu Mah. 2. Kanarya Sk. No:3/A',
      postalCode: '16350',
      addressLocality: 'Yıldırım',
      addressRegion: 'Bursa',
      addressCountry: 'TR',
    },
    hasMap: 'https://www.google.com/maps?q=Bursa+Kuma%C5%9F+D%C3%BCnyas%C4%B1+Y%C4%B1ld%C4%B1r%C4%B1m',
    openingHoursSpecification: [
      {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
        opens: '09:00',
        closes: '18:00',
      },
    ],
    sameAs: [
      'https://www.instagram.com/bursakumasdunyasi',
      'https://www.facebook.com/bursakumasdunyasi',
    ],
  };
}

const stripHtml = (v: unknown) => String(v || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const absUrl = (u: unknown) => {
  const s = String(u || '');
  if (!s) return s;
  return /^https?:\/\//i.test(s) ? s : `${SITE_URL}${s.startsWith('/') ? '' : '/'}${s}`;
};

/** Stok takibi kapalı ürünler satışta kabul edilir; takipliyse stok > 0 olmalı */
export function isProductInStock(product: any) {
  if (Number(product.track_stock) !== 1) return true;
  return Number(product.stock_meter) > 0;
}

export interface ProductSchemaShipping {
  cost: number; // TL
}

export function getProductSchema(product: any, reviews: any[] = [], shipping?: ProductSchemaShipping) {
  const ratingValue = reviews.length > 0
    ? (reviews.reduce((acc, r) => acc + r.rating, 0) / reviews.length).toFixed(1)
    : '5.0';

  return {
    '@context': 'https://schema.org/',
    '@type': 'Product',
    name: product.name,
    image: [absUrl(product.main_image_url)].filter(Boolean),
    description: stripHtml(product.short_description || product.description || product.name).substring(0, 5000),
    sku: product.sku,
    mpn: product.sku,
    brand: {
      '@type': 'Brand',
      name: 'Bursa Kumaş Dünyası',
    },
    offers: {
      '@type': 'Offer',
      url: `${SITE_URL}/urun/${product.slug}`,
      priceCurrency: 'TRY',
      price: (product.discount_price || product.base_price).toString(),
      priceValidUntil: '2027-12-31',
      itemCondition: 'https://schema.org/NewCondition',
      availability: isProductInStock(product) ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      ...(shipping && {
        shippingDetails: {
          '@type': 'OfferShippingDetails',
          shippingRate: { '@type': 'MonetaryAmount', value: String(Math.max(0, Number(shipping.cost) || 0)), currency: 'TRY' },
          shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'TR' },
          deliveryTime: {
            '@type': 'ShippingDeliveryTime',
            handlingTime: { '@type': 'QuantitativeValue', minValue: 1, maxValue: 3, unitCode: 'DAY' },
            transitTime: { '@type': 'QuantitativeValue', minValue: 1, maxValue: 3, unitCode: 'DAY' },
          },
        },
      }),
      seller: {
        '@type': 'Organization',
        name: SITE_NAME,
      },
    },
    ...(reviews.length > 0 && {
      aggregateRating: {
        '@type': 'AggregateRating',
        ratingValue: ratingValue,
        reviewCount: reviews.length.toString(),
      },
    }),
  };
}

export function getBreadcrumbSchema(items: Array<{ name: string; url: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: `${SITE_URL}${item.url}`,
    })),
  };
}

export function getArticleSchema(article: any) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.title,
    image: [article.cover_image],
    datePublished: article.published_at || article.created_at,
    dateModified: article.updated_at || article.created_at,
    author: {
      '@type': 'Person',
      name: article.author || 'Bursa Kumaş Dünyası Uzman Ekibi',
    },
    publisher: {
      '@type': 'Organization',
      name: SITE_NAME,
      logo: {
        '@type': 'ImageObject',
        url: `${SITE_URL}/logo.svg`,
      },
    },
    description: article.summary,
  };
}
