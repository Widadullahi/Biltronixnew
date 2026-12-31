import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { BUSINESS_EMAIL, WHATSAPP_NUMBER } from '../../lib/contactConfig.js';

const SITE_NAME = 'Biltronix Automobile';
const BUSINESS_PHONE = `+${WHATSAPP_NUMBER}`;
const WHATSAPP_URL = `https://wa.me/${WHATSAPP_NUMBER}`;

const ROUTE_SEO = {
  '/': {
    title: 'Biltronix Automobile | ECU Cloning, ADAS, Hybrid & Car Sales',
    description:
      'Factory-grade ECU & TCU cloning, Mild Hybrid & EV battery repair, ADAS calibration, pre-purchase car inspections, certified vehicles & OEM parts in Nigeria.',
    keywords:
      'Biltronix Automobile, ECU cloning Nigeria, TCU programming, ADAS calibration Lagos Abuja, hybrid EV battery repair Nigeria, Mercedes BMW Lexus specialist workshop, pre-purchase car inspection, car language change English, OEM car parts store',
    robots: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
    ogImage: '/studio/hero-sedan.jpg',
    ogImageAlt: 'Biltronix Automobile factory-grade diagnostic workshop and luxury automotive engineering bay',
    breadcrumb: [{ name: 'Home', path: '/' }],
  },
  '/sales': {
    title: 'Certified Vehicles & OEM Car Parts Store | Biltronix',
    description:
      'Shop 150-point inspected luxury vehicles with downloadable PDF scan reports, VIN-matched OEM car parts, and plug-and-play cabin upgrades at Biltronix Automobile.',
    keywords:
      'Biltronix store, inspected cars Nigeria, Mercedes BMW Lexus for sale Lagos Abuja, OEM car parts Nigeria, genuine brake kits, CarPlay ambient lighting retrofit, vehicle scan report PDF',
    robots: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
    ogImage: '/studio/store-showroom.jpg',
    ogImageAlt: 'Biltronix Automobile certified luxury vehicle showroom and OEM parts store',
    breadcrumb: [
      { name: 'Home', path: '/' },
      { name: 'Vehicles & OEM Parts Store', path: '/sales' },
    ],
  },
  '/car-tips': {
    title: 'Car Maintenance Tips & Technical Guides | Biltronix',
    description:
      'Expert workshop guides on engine care, ECU diagnostics, hybrid battery health, AC maintenance, and pre-purchase car buying checks from Biltronix technicians.',
    keywords:
      'car maintenance tips Nigeria, hybrid battery care, ECU diagnostics guide, pre-purchase car buying checklist, automotive maintenance advice, Biltronix car tips',
    robots: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
    ogImage: '/studio/engine-bay.jpg',
    ogImageAlt: 'Biltronix Automobile technical car maintenance and diagnostic guides',
    breadcrumb: [
      { name: 'Home', path: '/' },
      { name: 'Car Tips & Guides', path: '/car-tips' },
    ],
  },
  '/inspection-app': {
    title: 'Pre-Purchase Car Inspection Portal & PDF Reports | Biltronix',
    description:
      'Run 30-checkpoint vehicle inspections with NHTSA factory VIN decoding, photo evidence, repaint checks, and branded signed client PDF reports via Biltronix.',
    keywords:
      'pre-purchase car inspection Nigeria, vehicle inspection PDF report, NHTSA VIN decoder inspection app, auto inspector portal, used car verification Lagos Abuja',
    robots: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
    ogImage: '/images/hero-repair-workshop.jpg',
    ogImageAlt: 'Biltronix Pre-Purchase Vehicle Inspection Portal and Digital PDF Reporting',
    breadcrumb: [
      { name: 'Home', path: '/' },
      { name: 'Inspection Portal', path: '/inspection-app' },
    ],
  },
  '/inspection-app/dashboard': {
    title: 'Inspector Dashboard | Biltronix Automobile',
    description:
      'Authenticated inspector workspace for recording vehicle inspections, NHTSA VIN comparisons, and exporting signed PDF reports.',
    keywords: 'Biltronix inspector dashboard',
    robots: 'noindex, nofollow, noarchive',
    ogImage: '/images/hero-repair-workshop.jpg',
    ogImageAlt: 'Biltronix Inspector Dashboard',
    breadcrumb: [
      { name: 'Home', path: '/' },
      { name: 'Inspection Portal', path: '/inspection-app' },
    ],
  },
  '/admin': {
    title: 'Admin Operations Dashboard | Biltronix Automobile',
    description:
      'Internal Biltronix Automobile administration portal for managing showroom vehicles, OEM parts, car tips, bookings, and orders.',
    keywords: 'Biltronix admin portal',
    robots: 'noindex, nofollow, noarchive',
    ogImage: '/studio/hero-sedan.jpg',
    ogImageAlt: 'Biltronix Admin Portal',
    breadcrumb: [{ name: 'Home', path: '/' }],
  },
};

function upsertMeta(attrName, attrValue, content) {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector(`meta[${attrName}="${attrValue}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href) {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector('link[rel="canonical"]');
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

export function upsertJsonLd(data, scriptId = 'biltronix-seo-jsonld') {
  if (typeof document === 'undefined' || !data) return;
  let script = document.getElementById(scriptId);
  if (!script) {
    script = document.createElement('script');
    script.id = scriptId;
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(data);
}

function buildClientJsonLd(pathname, origin, config) {
  const canonicalUrl = pathname === '/' ? `${origin}/` : `${origin}${pathname}`;
  const orgNode = {
    '@type': 'Organization',
    '@id': `${origin}/#organization`,
    name: SITE_NAME,
    url: `${origin}/`,
    logo: `${origin}/icons/icon-512.png`,
    email: BUSINESS_EMAIL,
    telephone: BUSINESS_PHONE,
    sameAs: [WHATSAPP_URL],
  };

  const webSiteNode = {
    '@type': 'WebSite',
    '@id': `${origin}/#website`,
    name: SITE_NAME,
    url: `${origin}/`,
    publisher: { '@id': `${origin}/#organization` },
    inLanguage: 'en-NG',
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${origin}/sales?q={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  };

  const breadcrumbNode = {
    '@type': 'BreadcrumbList',
    itemListElement: (config.breadcrumb || [{ name: 'Home', path: '/' }]).map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: `${origin}${item.path}`,
    })),
  };

  const graph = [orgNode, webSiteNode, breadcrumbNode];

  if (pathname === '/') {
    graph.push({
      '@type': 'AutoRepair',
      '@id': `${origin}/#workshop`,
      name: SITE_NAME,
      url: `${origin}/`,
      image: `${origin}/studio/hero-sedan.jpg`,
      telephone: BUSINESS_PHONE,
      email: BUSINESS_EMAIL,
      priceRange: '₦₦₦',
      currenciesAccepted: 'NGN',
      areaServed: ['Nigeria', 'Lagos', 'Abuja'],
      openingHoursSpecification: [
        {
          '@type': 'OpeningHoursSpecification',
          dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
          opens: '09:00',
          closes: '18:00',
        },
      ],
    });
  } else if (pathname === '/sales') {
    graph.push({
      '@type': 'AutoPartsStore',
      '@id': `${origin}/sales#store`,
      name: 'Biltronix Showroom & OEM Parts Store',
      url: canonicalUrl,
      image: `${origin}/studio/store-showroom.jpg`,
      telephone: BUSINESS_PHONE,
      email: BUSINESS_EMAIL,
      priceRange: '₦₦₦',
    });
  } else if (pathname === '/inspection-app') {
    graph.push({
      '@type': 'WebApplication',
      '@id': `${origin}/inspection-app#app`,
      name: 'Biltronix Vehicle Inspection Portal',
      url: canonicalUrl,
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'All',
      offers: {
        '@type': 'Offer',
        price: '30000',
        priceCurrency: 'NGN',
      },
    });
  } else if (pathname === '/car-tips') {
    graph.push({
      '@type': 'Blog',
      '@id': `${origin}/car-tips#blog`,
      name: 'Biltronix Car Maintenance Tips & Technical Guides',
      url: canonicalUrl,
      publisher: { '@id': `${origin}/#organization` },
    });
  }

  return { '@context': 'https://schema.org', '@graph': graph };
}

export default function SeoManager() {
  const { pathname } = useLocation();

  useEffect(() => {
    const cleanPath = pathname === '/' ? '/' : pathname.replace(/\/+$/, '') || '/';
    const config = ROUTE_SEO[cleanPath] || ROUTE_SEO['/'];
    const origin = window.location.origin;
    const canonicalUrl = cleanPath === '/' ? `${origin}/` : `${origin}${cleanPath}`;
    const absoluteOgImage = `${origin}${config.ogImage}`;

    document.title = config.title;
    upsertMeta('name', 'description', config.description);
    upsertMeta('name', 'keywords', config.keywords);
    upsertMeta('name', 'robots', config.robots);
    upsertMeta('name', 'author', SITE_NAME);
    upsertMeta('name', 'application-name', SITE_NAME);
    upsertCanonical(canonicalUrl);

    upsertMeta('property', 'og:site_name', SITE_NAME);
    upsertMeta('property', 'og:locale', 'en_NG');
    upsertMeta('property', 'og:type', 'website');
    upsertMeta('property', 'og:url', canonicalUrl);
    upsertMeta('property', 'og:title', config.title);
    upsertMeta('property', 'og:description', config.description);
    upsertMeta('property', 'og:image', absoluteOgImage);
    upsertMeta('property', 'og:image:alt', config.ogImageAlt);

    upsertMeta('name', 'twitter:card', 'summary_large_image');
    upsertMeta('name', 'twitter:title', config.title);
    upsertMeta('name', 'twitter:description', config.description);
    upsertMeta('name', 'twitter:image', absoluteOgImage);
    upsertMeta('name', 'twitter:image:alt', config.ogImageAlt);

    // Keep server-injected rich JSON-LD on first load if already present for same path;
    // update cleanly on client-side SPA navigations
    const existingScript = document.getElementById('biltronix-seo-jsonld');
    const prevPath = document.documentElement.dataset.seoPath;
    if (!existingScript || (prevPath && prevPath !== cleanPath)) {
      upsertJsonLd(buildClientJsonLd(cleanPath, origin, config));
    }
    document.documentElement.dataset.seoPath = cleanPath;
  }, [pathname]);

  return null;
}
