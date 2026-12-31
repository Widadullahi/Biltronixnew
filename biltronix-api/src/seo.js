// Premium SEO metadata, Schema.org JSON-LD builders, HTML meta injector,
// and dynamic robots.txt / sitemap.xml / llms.txt generators for Biltronix Automobile.

const SITE_NAME = 'Biltronix Automobile';
const BUSINESS_EMAIL = 'biltronixtech@gmail.com';
const BUSINESS_PHONE = '+2347060882711';
const WHATSAPP_URL = 'https://wa.me/2347060882711';

export const WORKSHOP_SERVICES_SEO = [
  {
    name: 'ECU, TCU Cloning and Programming',
    description: 'Bench and OBD cloning and programming of Engine Control Units (ECU) and Transmission Control Units (TCU) with VIN and immobilizer sync.',
    minPrice: 150000,
    maxPrice: 200000,
  },
  {
    name: 'Mild Hybrid & EV Battery Repair and Restoration',
    description: 'High-voltage pack load testing, weak cell replacement, deep cell balancing, and BMS recalibration for mild hybrid, full hybrid, and EV batteries.',
    minPrice: 250000,
  },
  {
    name: 'ADAS Calibration',
    description: 'Static laser-aligned and dynamic road calibration for forward radar, windshield cameras, blind-spot sensors, and 360-degree surround view systems.',
    minPrice: 300000,
  },
  {
    name: 'Advanced Electrical Troubleshooting & Repairs',
    description: 'Oscilloscope CAN-Bus and LIN diagnostics, parasitic drain isolation, BCM repairs, and factory-grade wiring harness restoration.',
    minPrice: 200000,
  },
  {
    name: 'Engine & Suspension Troubleshooting & Repair',
    description: 'Precision diagnostics and repair for misfires, timing chains, cooling systems, air suspension, shock absorbers, and steering geometry.',
    minPrice: 100000,
  },
  {
    name: 'Air Conditioning Troubleshooting & Repair',
    description: 'Automotive HVAC diagnostics, UV leak tracing, compressor and condenser replacement, and OEM refrigerant recharging.',
    minPrice: 150000,
  },
  {
    name: 'Upgrade, Modification & Customization',
    description: 'OEM retrofits, wireless Apple CarPlay and Android Auto integration, ambient lighting, digital clusters, and factory feature coding.',
    minPrice: 200000,
  },
  {
    name: 'Language Change',
    description: 'Full instrument cluster, infotainment, and navigation region software conversion to English for imported Chinese, Japanese, Korean, and European vehicles.',
    minPrice: 1200000,
  },
  {
    name: 'Pre-Purchase Inspection',
    description: 'Independent 30-checkpoint physical and 150+ point mechanical & all-module OBD computer pre-purchase inspection with NHTSA VIN decoding and signed PDF report.',
    minPrice: 30000,
  },
  {
    name: 'Training & Apprenticeship',
    description: 'Hands-on automotive diagnostics, auto electronics, ECU programming, and hybrid safety training cohorts.',
    minPrice: 250000,
  },
  {
    name: 'Automotive Consultation',
    description: 'One-on-one technical consultation, repair quote second opinions, fleet maintenance advisory, and vehicle sourcing guidance.',
    minPrice: 0,
  },
];

const HOME_FAQS = [
  {
    question: 'What specialized automotive repair services does Biltronix Automobile offer?',
    answer:
      'Biltronix Automobile specializes in ECU and TCU cloning & programming, Mild Hybrid & EV battery restoration, ADAS radar & camera calibration, advanced CAN-Bus electrical troubleshooting, engine & suspension repair, AC repair, OEM upgrades (CarPlay & ambient lighting), imported car language conversion, 150+ point pre-purchase inspections, and hands-on technician training.',
  },
  {
    question: 'How much does a pre-purchase vehicle inspection cost at Biltronix Automobile?',
    answer:
      'Pre-purchase vehicle inspections start from ₦30,000 per vehicle and include full mechanical and structural checks, all-module OBD-II scanning, NHTSA factory VIN specification verification, paint and accident checks, and a branded PDF report with photo evidence.',
  },
  {
    question: 'Can Biltronix Automobile clone a damaged ECU or TCU without losing immobilizer data?',
    answer:
      'Yes. Our bench and OBD ECU/TCU cloning service (₦150,000 – ₦200,000) extracts full EEPROM and flash memory, transfers calibration, VIN, key, and immobilizer synchronization to the replacement module, and verifies checksums and live telemetry after installation.',
  },
  {
    question: 'Do vehicles sold in the Biltronix Store include diagnostic scan reports?',
    answer:
      'Yes. Certified showroom vehicles at Biltronix Automobile undergo full mechanical and electronic verification, include factory VIN specifications, and offer downloadable PDF diagnostic scan reports directly on the storefront listing.',
  },
  {
    question: 'How do I confirm if an OEM car part fits my exact vehicle?',
    answer:
      'Every car part in the Biltronix Store lists compatible vehicle make, model, model years, OEM part number, engine/fitment details, and condition. You can also send your 17-character VIN to our Store Desk via WhatsApp for guaranteed factory fitment verification.',
  },
];

export function resolveSiteOrigin(req) {
  const configured =
    typeof process !== 'undefined' && process?.env?.APP_URL
      ? String(process.env.APP_URL).trim().replace(/\/+$/, '')
      : '';
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured;
  }
  const forwardedProto = String(req?.headers?.['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim();
  const proto = forwardedProto || req?.protocol || 'https';
  const forwardedHost = String(req?.headers?.['x-forwarded-host'] || '')
    .split(',')[0]
    .trim();
  const host = forwardedHost || String(req?.headers?.host || 'localhost:3000').trim();
  return `${proto}://${host}`;
}

function escapeHtmlAttr(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeXml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function safeJsonLdString(data) {
  return JSON.stringify(data).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

function normalizePathname(rawPath) {
  const clean = String(rawPath || '/').split('?')[0].split('#')[0];
  if (!clean || clean === '/') return '/';
  return clean.replace(/\/+$/, '') || '/';
}

function buildOrganizationNode(origin) {
  return {
    '@type': 'Organization',
    '@id': `${origin}/#organization`,
    name: SITE_NAME,
    url: `${origin}/`,
    logo: {
      '@type': 'ImageObject',
      url: `${origin}/icons/icon-512.png`,
      width: 512,
      height: 512,
    },
    email: BUSINESS_EMAIL,
    telephone: BUSINESS_PHONE,
    sameAs: [WHATSAPP_URL],
    contactPoint: [
      {
        '@type': 'ContactPoint',
        telephone: BUSINESS_PHONE,
        email: BUSINESS_EMAIL,
        contactType: 'customer service',
        availableLanguage: ['English'],
        areaServed: 'NG',
      },
    ],
  };
}

function buildAutoRepairNode(origin) {
  return {
    '@type': 'AutoRepair',
    '@id': `${origin}/#workshop`,
    name: SITE_NAME,
    url: `${origin}/`,
    image: [
      `${origin}/studio/hero-sedan.jpg`,
      `${origin}/studio/ecu-bench.jpg`,
      `${origin}/studio/adas-calibration.jpg`,
      `${origin}/studio/ev-battery.jpg`,
    ],
    logo: `${origin}/icons/icon-512.png`,
    description:
      'Factory-grade automotive diagnostics, ECU & TCU cloning, Mild Hybrid & EV battery restoration, ADAS calibration, pre-purchase inspections, certified vehicles, and VIN-matched OEM parts in Nigeria.',
    telephone: BUSINESS_PHONE,
    email: BUSINESS_EMAIL,
    priceRange: '₦₦₦',
    currenciesAccepted: 'NGN',
    areaServed: [
      { '@type': 'Country', name: 'Nigeria' },
      { '@type': 'City', name: 'Lagos' },
      { '@type': 'City', name: 'Abuja' },
    ],
    openingHoursSpecification: [
      {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
        opens: '09:00',
        closes: '18:00',
      },
    ],
    hasOfferCatalog: {
      '@type': 'OfferCatalog',
      name: 'Biltronix Specialist Automotive Services',
      itemListElement: WORKSHOP_SERVICES_SEO.map((svc, idx) => ({
        '@type': 'Offer',
        position: idx + 1,
        ...(svc.minPrice > 0
          ? {
              priceSpecification: {
                '@type': 'PriceSpecification',
                priceCurrency: 'NGN',
                minPrice: svc.minPrice,
                ...(svc.maxPrice ? { maxPrice: svc.maxPrice } : {}),
              },
            }
          : {}),
        itemOffered: {
          '@type': 'Service',
          name: svc.name,
          description: svc.description,
          provider: { '@id': `${origin}/#organization` },
        },
      })),
    },
  };
}

function buildWebSiteNode(origin) {
  return {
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
}

function buildBreadcrumbNode(origin, items) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((entry, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: entry.name,
      item: `${origin}${entry.path}`,
    })),
  };
}

export function getRouteSeoPayload(rawPath, origin, dynamicData = {}) {
  const pathname = normalizePathname(rawPath);
  const canonicalUrl = pathname === '/' ? `${origin}/` : `${origin}${pathname}`;
  const orgNode = buildOrganizationNode(origin);
  const webSiteNode = buildWebSiteNode(origin);

  if (pathname === '/sales') {
    const stockItems = Array.isArray(dynamicData.stockItems) ? dynamicData.stockItems : [];
    const liveItemElements = stockItems.slice(0, 24).map((item, idx) => {
      const effectivePrice =
        item.offerPrice > 0 && item.unitPrice > 0 && item.offerPrice < item.unitPrice
          ? item.offerPrice
          : item.unitPrice || item.offerPrice || 0;
      const isVehicle = item.category === 'vehicle';
      const itemImage =
        item.primaryImageUrl && /^https?:\/\/|^\//i.test(item.primaryImageUrl)
          ? item.primaryImageUrl.startsWith('/')
            ? `${origin}${item.primaryImageUrl}`
            : item.primaryImageUrl
          : `${origin}/studio/store-showroom.jpg`;

      return {
        '@type': 'ListItem',
        position: idx + 1,
        item: {
          '@type': isVehicle ? 'Vehicle' : 'Product',
          name: item.name,
          description:
            item.description ||
            (isVehicle
              ? '150-point inspected certified showroom vehicle from Biltronix Automobile.'
              : 'VIN-matched genuine OEM car part or accessory from Biltronix Automobile.'),
          image: itemImage,
          ...(item.make ? { brand: { '@type': 'Brand', name: item.make } } : {}),
          ...(item.model ? { model: item.model } : {}),
          ...(isVehicle && item.vin ? { vehicleIdentificationNumber: item.vin } : {}),
          ...(!isVehicle && item.partNumber ? { mpn: item.partNumber, sku: item.partNumber } : {}),
          offers: {
            '@type': 'Offer',
            priceCurrency: 'NGN',
            ...(effectivePrice > 0 ? { price: effectivePrice } : {}),
            availability: item.soldOut
              ? 'https://schema.org/OutOfStock'
              : 'https://schema.org/InStock',
            seller: { '@id': `${origin}/#organization` },
            url: canonicalUrl,
          },
        },
      };
    });

    return {
      title: 'Certified Vehicles & OEM Car Parts Store | Biltronix',
      description:
        'Shop 150-point inspected luxury vehicles with downloadable PDF scan reports, VIN-matched OEM car parts, and plug-and-play cabin upgrades at Biltronix Automobile.',
      keywords:
        'Biltronix store, inspected cars Nigeria, Mercedes BMW Lexus for sale Lagos Abuja, OEM car parts Nigeria, genuine brake kits, CarPlay ambient lighting retrofit, vehicle scan report PDF',
      robots: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
      canonicalUrl,
      ogType: 'website',
      ogImage: `${origin}/studio/store-showroom.jpg`,
      ogImageAlt: 'Biltronix Automobile certified luxury vehicle showroom and OEM parts store',
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [
          orgNode,
          webSiteNode,
          {
            '@type': 'AutoPartsStore',
            '@id': `${origin}/sales#store`,
            name: 'Biltronix Showroom & OEM Parts Store',
            url: canonicalUrl,
            image: `${origin}/studio/store-showroom.jpg`,
            telephone: BUSINESS_PHONE,
            email: BUSINESS_EMAIL,
            priceRange: '₦₦₦',
            parentOrganization: { '@id': `${origin}/#organization` },
          },
          {
            '@type': 'CollectionPage',
            '@id': `${canonicalUrl}#webpage`,
            url: canonicalUrl,
            name: 'Certified Vehicles, OEM Car Parts & Accessories Store',
            isPartOf: { '@id': `${origin}/#website` },
            mainEntity: {
              '@type': 'ItemList',
              name: 'Biltronix Inventory Catalog',
              numberOfItems: liveItemElements.length || 10,
              ...(liveItemElements.length > 0 ? { itemListElement: liveItemElements } : {}),
            },
          },
          buildBreadcrumbNode(origin, [
            { name: 'Home', path: '/' },
            { name: 'Vehicles & OEM Parts Store', path: '/sales' },
          ]),
        ],
      },
    };
  }

  if (pathname === '/car-tips') {
    const tips = Array.isArray(dynamicData.carTips) ? dynamicData.carTips : [];
    const tipArticles = tips.slice(0, 20).map((tip, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      item: {
        '@type': 'Article',
        headline: tip.title,
        articleSection: tip.category || 'Maintenance',
        description: String(tip.body || '').slice(0, 220),
        author: { '@id': `${origin}/#organization` },
        publisher: { '@id': `${origin}/#organization` },
        mainEntityOfPage: canonicalUrl,
      },
    }));

    return {
      title: 'Car Maintenance Tips & Technical Guides | Biltronix',
      description:
        'Expert workshop guides on engine care, ECU diagnostics, hybrid battery health, AC maintenance, and pre-purchase car buying checks from Biltronix technicians.',
      keywords:
        'car maintenance tips Nigeria, hybrid battery care, ECU diagnostics guide, pre-purchase car buying checklist, automotive maintenance advice, Biltronix car tips',
      robots: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
      canonicalUrl,
      ogType: 'website',
      ogImage: `${origin}/studio/engine-bay.jpg`,
      ogImageAlt: 'Biltronix Automobile technical car maintenance and diagnostic guides',
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [
          orgNode,
          webSiteNode,
          {
            '@type': 'Blog',
            '@id': `${canonicalUrl}#blog`,
            url: canonicalUrl,
            name: 'Biltronix Car Maintenance Tips & Technical Guides',
            description:
              'Practical automotive maintenance, diagnostics, hybrid battery, and buying guides written by Biltronix workshop engineers.',
            publisher: { '@id': `${origin}/#organization` },
          },
          ...(tipArticles.length > 0
            ? [
                {
                  '@type': 'ItemList',
                  name: 'Automotive Technical Articles',
                  itemListElement: tipArticles,
                },
              ]
            : []),
          buildBreadcrumbNode(origin, [
            { name: 'Home', path: '/' },
            { name: 'Car Tips & Guides', path: '/car-tips' },
          ]),
        ],
      },
    };
  }

  if (pathname === '/inspection-app') {
    return {
      title: 'Pre-Purchase Car Inspection Portal & PDF Reports | Biltronix',
      description:
        'Run 30-checkpoint vehicle inspections with NHTSA factory VIN decoding, photo evidence, repaint checks, and branded signed client PDF reports via Biltronix.',
      keywords:
        'pre-purchase car inspection Nigeria, vehicle inspection PDF report, NHTSA VIN decoder inspection app, auto inspector portal, used car verification Lagos Abuja',
      robots: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
      canonicalUrl,
      ogType: 'website',
      ogImage: `${origin}/images/hero-repair-workshop.jpg`,
      ogImageAlt: 'Biltronix Pre-Purchase Vehicle Inspection Portal and Digital PDF Reporting',
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [
          orgNode,
          webSiteNode,
          {
            '@type': 'WebApplication',
            '@id': `${canonicalUrl}#app`,
            name: 'Biltronix Vehicle Inspection Portal',
            url: canonicalUrl,
            applicationCategory: 'BusinessApplication',
            operatingSystem: 'All',
            description:
              'Digital pre-purchase vehicle inspection platform featuring 30 structured system checkpoints, NHTSA factory VIN decoding vs physical comparison, photo attachments, and branded downloadable PDF reports.',
            provider: { '@id': `${origin}/#organization` },
            offers: {
              '@type': 'Offer',
              price: '30000',
              priceCurrency: 'NGN',
              description: 'Professional Pre-Purchase Vehicle Inspection starting rate',
            },
          },
          buildBreadcrumbNode(origin, [
            { name: 'Home', path: '/' },
            { name: 'Inspection Portal', path: '/inspection-app' },
          ]),
        ],
      },
    };
  }

  if (pathname === '/admin' || pathname === '/inspection-app/dashboard') {
    const isAdmin = pathname === '/admin';
    return {
      title: isAdmin
        ? 'Admin Operations Dashboard | Biltronix Automobile'
        : 'Inspector Dashboard | Biltronix Automobile',
      description: isAdmin
        ? 'Internal Biltronix Automobile administration portal for managing showroom vehicles, OEM parts, car tips, bookings, and orders.'
        : 'Authenticated inspector workspace for recording vehicle inspections, NHTSA VIN comparisons, and exporting signed PDF reports.',
      keywords: 'Biltronix Automobile portal',
      robots: 'noindex, nofollow, noarchive',
      canonicalUrl,
      ogType: 'website',
      ogImage: `${origin}/studio/hero-sedan.jpg`,
      ogImageAlt: 'Biltronix Automobile Portal',
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [orgNode, webSiteNode],
      },
    };
  }

  // Default: Landing Page (/)
  return {
    title: 'Biltronix Automobile | ECU Cloning, ADAS, Hybrid & Car Sales',
    description:
      'Factory-grade ECU & TCU cloning, Mild Hybrid & EV battery repair, ADAS calibration, pre-purchase car inspections, certified vehicles & OEM parts in Nigeria.',
    keywords:
      'Biltronix Automobile, ECU cloning Nigeria, TCU programming, ADAS calibration Lagos Abuja, hybrid EV battery repair Nigeria, Mercedes BMW Lexus specialist workshop, pre-purchase car inspection, car language change English, OEM car parts store',
    robots: 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
    canonicalUrl: `${origin}/`,
    ogType: 'website',
    ogImage: `${origin}/studio/hero-sedan.jpg`,
    ogImageAlt: 'Biltronix Automobile factory-grade diagnostic workshop and luxury automotive engineering bay',
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': [
        orgNode,
        buildAutoRepairNode(origin),
        webSiteNode,
        {
          '@type': 'FAQPage',
          '@id': `${origin}/#faq`,
          mainEntity: HOME_FAQS.map((faq) => ({
            '@type': 'Question',
            name: faq.question,
            acceptedAnswer: {
              '@type': 'Answer',
              text: faq.answer,
            },
          })),
        },
        buildBreadcrumbNode(origin, [{ name: 'Home', path: '/' }]),
      ],
    },
  };
}

export function injectSeoIntoHtml(htmlTemplate, seo) {
  if (!htmlTemplate || typeof htmlTemplate !== 'string') return htmlTemplate;

  const seoHeadBlock = [
    '<!-- BILTRONIX_SEO_START -->',
    `    <title>${escapeHtmlAttr(seo.title)}</title>`,
    `    <meta name="description" content="${escapeHtmlAttr(seo.description)}" />`,
    `    <meta name="keywords" content="${escapeHtmlAttr(seo.keywords)}" />`,
    `    <meta name="robots" content="${escapeHtmlAttr(seo.robots)}" />`,
    `    <meta name="author" content="${escapeHtmlAttr(SITE_NAME)}" />`,
    `    <meta name="application-name" content="${escapeHtmlAttr(SITE_NAME)}" />`,
    '    <meta name="geo.region" content="NG" />',
    `    <link rel="canonical" href="${escapeHtmlAttr(seo.canonicalUrl)}" />`,
    `    <meta property="og:site_name" content="${escapeHtmlAttr(SITE_NAME)}" />`,
    `    <meta property="og:locale" content="en_NG" />`,
    `    <meta property="og:type" content="${escapeHtmlAttr(seo.ogType || 'website')}" />`,
    `    <meta property="og:url" content="${escapeHtmlAttr(seo.canonicalUrl)}" />`,
    `    <meta property="og:title" content="${escapeHtmlAttr(seo.title)}" />`,
    `    <meta property="og:description" content="${escapeHtmlAttr(seo.description)}" />`,
    `    <meta property="og:image" content="${escapeHtmlAttr(seo.ogImage)}" />`,
    '    <meta property="og:image:type" content="image/jpeg" />',
    `    <meta property="og:image:width" content="1200" />`,
    `    <meta property="og:image:height" content="630" />`,
    `    <meta property="og:image:alt" content="${escapeHtmlAttr(seo.ogImageAlt)}" />`,
    '    <meta name="twitter:card" content="summary_large_image" />',
    `    <meta name="twitter:title" content="${escapeHtmlAttr(seo.title)}" />`,
    `    <meta name="twitter:description" content="${escapeHtmlAttr(seo.description)}" />`,
    `    <meta name="twitter:image" content="${escapeHtmlAttr(seo.ogImage)}" />`,
    `    <meta name="twitter:image:alt" content="${escapeHtmlAttr(seo.ogImageAlt)}" />`,
    `    <script id="biltronix-seo-jsonld" type="application/ld+json">${safeJsonLdString(seo.jsonLd)}</script>`,
    '    <!-- BILTRONIX_SEO_END -->',
  ].join('\n');

  const markerRegex = /<!-- BILTRONIX_SEO_START -->[\s\S]*?<!-- BILTRONIX_SEO_END -->/;
  if (markerRegex.test(htmlTemplate)) {
    return htmlTemplate.replace(markerRegex, seoHeadBlock);
  }
  return htmlTemplate.replace('</head>', `${seoHeadBlock}\n  </head>`);
}

export function buildRobotsTxt(origin) {
  return [
    'User-agent: *',
    'Allow: /',
    'Allow: /sales',
    'Allow: /car-tips',
    'Allow: /inspection-app',
    'Disallow: /admin',
    'Disallow: /inspection-app/dashboard',
    'Disallow: /api/',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');
}

export function buildSitemapXml(origin) {
  const lastmod = new Date().toISOString().split('T')[0];
  const entries = [
    {
      loc: `${origin}/`,
      changefreq: 'weekly',
      priority: '1.0',
      images: [
        { loc: `${origin}/studio/hero-sedan.jpg`, title: 'Biltronix Automobile Specialist Workshop' },
        { loc: `${origin}/studio/ecu-bench.jpg`, title: 'ECU & TCU Cloning and Programming Bench' },
        { loc: `${origin}/studio/adas-calibration.jpg`, title: 'ADAS Radar & Camera Calibration' },
        { loc: `${origin}/studio/ev-battery.jpg`, title: 'Mild Hybrid & EV Battery Repair' },
      ],
    },
    {
      loc: `${origin}/sales`,
      changefreq: 'daily',
      priority: '0.9',
      images: [
        { loc: `${origin}/studio/store-showroom.jpg`, title: 'Biltronix Certified Luxury Vehicles Showroom' },
        { loc: `${origin}/studio/store-brakes.jpg`, title: 'VIN-Matched OEM Brake & Service Parts' },
        { loc: `${origin}/studio/carplay-ambient.jpg`, title: 'OEM Ambient Lighting & Wireless CarPlay Upgrades' },
      ],
    },
    {
      loc: `${origin}/inspection-app`,
      changefreq: 'weekly',
      priority: '0.85',
      images: [
        { loc: `${origin}/images/hero-repair-workshop.jpg`, title: 'Pre-Purchase Vehicle Inspection & PDF Reporting Portal' },
      ],
    },
    {
      loc: `${origin}/car-tips`,
      changefreq: 'weekly',
      priority: '0.8',
      images: [
        { loc: `${origin}/studio/engine-bay.jpg`, title: 'Automotive Maintenance Tips & Technical Guides' },
        { loc: `${origin}/studio/store-motor-oil.jpg`, title: 'Routine Oil, Filter & Vehicle Care Guides' },
      ],
    },
  ];

  const urlsXml = entries
    .map((entry) => {
      const imagesXml = entry.images
        .map(
          (img) =>
            `    <image:image>\n      <image:loc>${escapeXml(img.loc)}</image:loc>\n      <image:title>${escapeXml(img.title)}</image:title>\n    </image:image>`
        )
        .join('\n');
      return [
        '  <url>',
        `    <loc>${escapeXml(entry.loc)}</loc>`,
        `    <lastmod>${lastmod}</lastmod>`,
        `    <changefreq>${entry.changefreq}</changefreq>`,
        `    <priority>${entry.priority}</priority>`,
        imagesXml,
        '  </url>',
      ].join('\n');
    })
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
    urlsXml,
    '</urlset>',
    '',
  ].join('\n');
}

export function buildLlmsTxt(origin) {
  const serviceLines = WORKSHOP_SERVICES_SEO.map((svc) => {
    const rate =
      svc.minPrice > 0
        ? svc.maxPrice
          ? `₦${svc.minPrice.toLocaleString('en-NG')} – ₦${svc.maxPrice.toLocaleString('en-NG')}`
          : `From ₦${svc.minPrice.toLocaleString('en-NG')}`
        : 'Available on Request';
    return `- **${svc.name}** (${rate}): ${svc.description}`;
  }).join('\n');

  return `# Biltronix Automobile

> Factory-grade automotive diagnostics, ECU/TCU cloning, Mild Hybrid & EV battery restoration, ADAS calibration, certified vehicle sales, VIN-matched OEM parts, and digital pre-purchase inspections in Nigeria.

## Primary Pages
- [Home & Workshop Services](${origin}/): Full catalog of 11 specialized repair, calibration, and technical divisions with starting NGN rates and interactive estimate builder.
- [Certified Vehicles & OEM Parts Store](${origin}/sales): 150-point inspected luxury vehicles with downloadable diagnostic scan report PDFs, VIN-matched OEM car parts (make, model, year & OEM part number fitment), and plug-and-play cabin upgrades.
- [Pre-Purchase Inspection Portal](${origin}/inspection-app): 30-checkpoint vehicle inspection system with NHTSA factory VIN decoding vs. physical vehicle comparison, photo evidence, and signed downloadable PDF reports.
- [Car Maintenance Tips & Technical Guides](${origin}/car-tips): Workshop-authored maintenance, engine care, hybrid battery, and buying guides.

## Specialist Workshop Services & Starting Rates
${serviceLines}

## Contact & Operating Hours
- Email: ${BUSINESS_EMAIL}
- Phone / WhatsApp: ${BUSINESS_PHONE} (${WHATSAPP_URL})
- Workshop Hours: Monday – Saturday, 9:00 AM – 6:00 PM WAT
- Service Region: Nigeria (Lagos & Abuja)
`;
}
