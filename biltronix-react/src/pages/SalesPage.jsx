import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import SiteHeader from '../components/layout/SiteHeader.jsx';
import FloatingWhatsApp from '../components/static/FloatingWhatsApp.jsx';
import { upsertJsonLd } from '../components/seo/SeoManager.jsx';
import {
  BUSINESS_EMAIL,
  GOOGLE_BOOKING_FORM_URL,
  WHATSAPP_NUMBER,
} from '../lib/contactConfig.js';
import { fetchStockItems } from '../lib/sanityClient.js';

const productFilters = [
  { label: 'All Products', value: 'all' },
  { label: 'Vehicles', value: 'vehicle' },
  { label: 'OEM Parts', value: 'part' },
  { label: 'Accessories', value: 'accessory' },
];

const SHOWROOM_SLIDES = [
  {
    id: 'vehicles',
    index: '01',
    kicker: 'Certified Showroom',
    title: '150-Point Inspected Vehicles',
    subtitle: 'Mercedes-Benz, BMW, Lexus & executive SUVs verified mechanically and electronically.',
    category: 'vehicle',
    image: '/studio/store-showroom.jpg',
    priceTag: 'From ₦28.5M',
  },
  {
    id: 'parts',
    index: '02',
    kicker: 'OEM Engineering',
    title: 'Genuine Brake, Fluid & Filter Kits',
    subtitle: 'VIN-matched OEM parts backed by workshop fitment and warranty coverage.',
    category: 'part',
    image: '/studio/store-brakes.jpg',
    priceTag: 'From ₦15,000',
  },
  {
    id: 'accessories',
    index: '03',
    kicker: 'Interior & Tech',
    title: 'Ambient Lighting, CarPlay & 4K Security',
    subtitle: 'Clean plug-and-play cabin retrofits installed to factory finish in our bay.',
    category: 'accessory',
    image: '/studio/carplay-ambient.jpg',
    priceTag: 'From ₦24,800',
  },
];

const storeProducts = [
  // Vehicles
  {
    id: 'veh-gle-450',
    title: 'Mercedes-Benz GLE 450 4MATIC',
    description:
      'Executive luxury SUV with panoramic roof, MBUX widescreen cockpit, mild-hybrid inline-6, and clean 150-point Biltronix diagnostic report.',
    category: 'vehicle',
    categoryLabel: 'Vehicle',
    specLine: '18,200 km · Automatic · Inspected',
    priceNum: 42500000,
    price: '₦45,000,000',
    offerPrice: '₦42,500,000',
    image: '/studio/store-showroom.jpg',
    fit: 'cover',
    highlights: [
      'Full 150-point mechanical & all-module OBD scan passed',
      'Mild-hybrid 48V battery health verified at 98%',
      'Clean title & immediate Lagos/Abuja delivery available',
    ],
  },
  {
    id: 'veh-s-class',
    title: 'Mercedes-Benz S-Class Executive',
    description:
      'Flagship saloon with Burmester audio, executive rear lounge package, active ambient lighting, and complete OEM service records.',
    category: 'vehicle',
    categoryLabel: 'Vehicle',
    specLine: '21,500 km · Automatic · Inspected',
    priceNum: 68000000,
    price: '₦68,000,000',
    image: '/vehicle/Mercedes-Benz_S-class.png',
    fit: 'contain',
    highlights: [
      'AIRMATIC suspension calibrated & leak-tested',
      'Zero fault codes across all 45 control modules',
      'Ready for test drive & independent verification',
    ],
  },
  {
    id: 'veh-bmw-x7',
    title: 'BMW X7 M60i xDrive',
    description:
      'Three-row flagship Sports Activity Vehicle with twin-turbo V8 performance, Merino leather cabin, and factory ADAS suite.',
    category: 'vehicle',
    categoryLabel: 'Vehicle',
    specLine: '14,800 km · xDrive AWD · Inspected',
    priceNum: 74000000,
    price: '₦74,000,000',
    image: '/vehicle/BMW_X7_M60i.png',
    fit: 'contain',
    highlights: [
      'ADAS radar & 360° camera factory calibration verified',
      'Full BMW ISTA diagnostic printout included',
      'Clean paint depth readings across all panels',
    ],
  },
  {
    id: 'veh-g-wagon',
    title: 'Mercedes-Benz G-Class AMG Line',
    description:
      'Iconic hand-built luxury SUV featuring triple locking differentials, Nappa leather interior, and pristine low-mileage provenance.',
    category: 'vehicle',
    categoryLabel: 'Vehicle',
    specLine: '19,400 km · 4MATIC · Inspected',
    priceNum: 115000000,
    price: '₦115,000,000',
    image: '/vehicle/Mercedes-Benz G-Wagon.png',
    fit: 'contain',
    highlights: [
      'Complete drivetrain, transfer case & ECU audit completed',
      'Factory paint verified with digital micrometer',
      'Private showroom viewing by appointment',
    ],
  },
  {
    id: 'veh-exec-sedan',
    title: 'Executive Sport Saloon (Certified)',
    description:
      'Sleek modern performance sedan with digital instrument cluster, adaptive LED optics, and verified full service documentation.',
    category: 'vehicle',
    categoryLabel: 'Vehicle',
    specLine: '26,000 km · Automatic · Inspected',
    priceNum: 34500000,
    price: '₦34,500,000',
    image: '/studio/hero-sedan.jpg',
    fit: 'cover',
    highlights: [
      '150-point Biltronix mechanical & electrical sign-off',
      'Fresh synthetic fluid & filter service completed',
      '90-day drivetrain inspection warranty included',
    ],
  },

  // OEM Parts
  {
    id: 'part-brake-kit',
    title: 'OEM Drilled Rotor & Ceramic Brake Pad Kit',
    description:
      'Precision-balanced ventilated brake rotors paired with low-dust OEM ceramic pads for confident, silent stopping power.',
    category: 'part',
    categoryLabel: 'OEM Part',
    specLine: 'VIN Fit-Checked · Warranty · In Stock',
    priceNum: 62000,
    price: '₦62,000',
    image: '/studio/store-brakes.jpg',
    fit: 'cover',
    highlights: [
      'Available for Mercedes-Benz, BMW, Lexus & Toyota models',
      'Low-dust ceramic compound with wear sensors',
      'Same-day workshop installation available',
    ],
  },
  {
    id: 'part-motor-oil',
    title: 'Full Synthetic Motor Oil 5W-30 (5L + Filter)',
    description:
      'High-thermal-stability API SP / ACEA full synthetic motor oil paired with an OEM pleated oil filter cartridge for tropical driving.',
    category: 'part',
    categoryLabel: 'OEM Part',
    specLine: '5 Liters + Filter · Genuine · In Stock',
    priceNum: 28500,
    price: '₦28,500',
    image: '/studio/store-motor-oil.jpg',
    fit: 'cover',
    highlights: [
      'Formulated for turbocharged, direct-injection & hybrid engines',
      'Includes matching OEM oil filter & drain crush washer',
      'Sealed factory packaging with batch verification',
    ],
  },
  {
    id: 'part-air-filter',
    title: 'OEM Engine & Activated Carbon Cabin Filter Kit',
    description:
      'Dual filtration kit pairing a high-flow pleated engine intake filter with an activated charcoal cabin filter for cleaner AC airflow.',
    category: 'part',
    categoryLabel: 'OEM Part',
    specLine: '2-Piece OEM Kit · Fit-Checked · In Stock',
    priceNum: 15000,
    price: '₦15,000',
    image: '/studio/store-air-filter.jpg',
    fit: 'cover',
    highlights: [
      'Restores crisp throttle response & fuel efficiency',
      'Activated carbon traps dust, soot & cabin odors',
      'Matched directly to your vehicle VIN',
    ],
  },

  // Accessories
  {
    id: 'acc-carplay-ambient',
    title: 'OEM Ambient Lighting & Wireless CarPlay Kit',
    description:
      'Factory-integrated multi-zone LED ambient lighting strips paired with wireless Apple CarPlay & Android Auto retrofit hardware.',
    category: 'accessory',
    categoryLabel: 'Accessory',
    specLine: 'Plug & Play · Bay Install · In Stock',
    priceNum: 220000,
    price: '₦220,000',
    image: '/studio/carplay-ambient.jpg',
    fit: 'cover',
    highlights: [
      'Zero wire-cutting — OEM-grade plug-and-play harness',
      'Controlled directly from original steering & center screen',
      'Professional installation available in our workshop',
    ],
  },
  {
    id: 'acc-dashcam-4k',
    title: '4K Dual-Channel Front & Rear Dash Camera',
    description:
      'Ultra-HD 4K front and 1080p rear security recording with Starvis night vision, built-in GPS telemetry, and hardwired parking guard.',
    category: 'accessory',
    categoryLabel: 'Accessory',
    specLine: '4K Front + Rear · GPS · In Stock',
    priceNum: 85000,
    price: '₦85,000',
    image: '/studio/store-dashcam.jpg',
    fit: 'cover',
    highlights: [
      'Concealed hardwire kit preserves battery with low-voltage cutoff',
      'Instant Wi-Fi clip download to iOS & Android',
      'Clean hidden-cable workshop fitting available',
    ],
  },
];

function formatNaira(num) {
  return `₦${Number(num || 0).toLocaleString('en-NG')}`;
}

function normalizeLiveStockItem(item) {
  const categoryMap = {
    vehicle: { value: 'vehicle', label: 'Vehicle', fallbackImage: '/studio/store-showroom.jpg' },
    'car-parts': { value: 'part', label: 'OEM Part', fallbackImage: '/studio/store-brakes.jpg' },
    accessories: { value: 'accessory', label: 'Accessory', fallbackImage: '/studio/carplay-ambient.jpg' },
  };
  const cat = categoryMap[item.category] || categoryMap['car-parts'];
  const rawImages = [
    item.primaryImageUrl,
    item.featureImageUrl,
    ...(Array.isArray(item.otherImageUrls) ? item.otherImageUrls : []),
  ].filter(Boolean);
  const images = Array.from(new Set(rawImages));
  const coverImage = images[0] || cat.fallbackImage;

  const unitPrice = Number(item.unitPrice || 0);
  const offerRaw = Number(item.offerPrice || 0);
  const hasDiscount = offerRaw > 0 && unitPrice > 0 && offerRaw < unitPrice;
  const effectivePriceNum = hasDiscount ? offerRaw : (unitPrice || offerRaw);

  const specParts = [];
  const fitmentLabel = [item.make, item.model].filter(Boolean).join(' ');
  const yearLabel = item.compatibleYears || (item.year > 0 ? String(item.year) : '');

  if (cat.value === 'vehicle') {
    if (item.mileage) specParts.push(item.mileage);
    if (item.transmission) specParts.push(item.transmission);
    if (item.condition) specParts.push(item.condition);
    if (!specParts.length && item.fuelType) specParts.push(item.fuelType);
    if (item.hasScanReport) specParts.push('Scan PDF');
  } else if (cat.value === 'part') {
    if (fitmentLabel) {
      specParts.push(yearLabel ? `${fitmentLabel} (${yearLabel})` : fitmentLabel);
    } else if (yearLabel) {
      specParts.push(yearLabel);
    }
    if (item.condition) specParts.push(item.condition);
    specParts.push(item.soldOut ? 'Sold Out' : 'In Stock');
  } else {
    specParts.push(item.soldOut ? 'Sold Out' : 'In Stock');
    specParts.push('Workshop Fitting Available');
  }

  const highlights = [];
  if (cat.value === 'vehicle') {
    if (item.condition) highlights.push(`Condition: ${item.condition}`);
    if (item.color) highlights.push(`Exterior Color: ${item.color}`);
    if (item.transmission || item.fuelType) {
      highlights.push(`Powertrain: ${[item.transmission, item.fuelType].filter(Boolean).join(' · ')}`);
    }
    if (item.vinSpecs?.engine) highlights.push(`Factory Engine: ${item.vinSpecs.engine}`);
    if (item.vinSpecs?.driveType) highlights.push(`Drive Type: ${item.vinSpecs.driveType}`);
    if (item.hasScanReport) highlights.push('Full diagnostic / inspection scan report (PDF) available for download');
    if (highlights.length === 0) highlights.push('Verified by Biltronix technical team');
  } else if (cat.value === 'part') {
    if (fitmentLabel) {
      highlights.push(`Compatible Vehicle: ${fitmentLabel}${yearLabel ? ` (${yearLabel})` : ''}`);
    }
    if (item.partNumber) highlights.push(`OEM / Part Number: ${item.partNumber}`);
    if (item.engineSpec) highlights.push(`Engine / Fitment: ${item.engineSpec}`);
    if (item.warranty) highlights.push(`Warranty: ${item.warranty}`);
    highlights.push('Genuine quality verified by Biltronix Store Desk');
    highlights.push('Professional bay installation available on request');
  } else {
    highlights.push('Genuine quality verified by Biltronix Store Desk');
    highlights.push('Same-day pickup or Lagos/Abuja dispatch available');
    highlights.push('Professional bay installation available on request');
  }

  return {
    id: `live-${item._id}`,
    title: item.name || 'Untitled Item',
    description:
      item.description ||
      (cat.value === 'vehicle'
        ? 'Verified showroom vehicle available for inspection and immediate delivery.'
        : 'Genuine automotive component available through Biltronix Store Desk.'),
    category: cat.value,
    categoryLabel: cat.label,
    specLine: specParts.join(' · ') || (item.soldOut ? 'Sold' : 'Available'),
    priceNum: effectivePriceNum,
    price: formatNaira(unitPrice || effectivePriceNum),
    offerPrice: hasDiscount ? formatNaira(offerRaw) : '',
    image: coverImage,
    images: images.length > 0 ? images : [coverImage],
    fit: 'cover',
    soldOut: Boolean(item.soldOut),
    make: item.make || '',
    model: item.model || '',
    year: item.year || 0,
    compatibleYears: item.compatibleYears || '',
    partNumber: item.partNumber || '',
    engineSpec: item.engineSpec || '',
    condition: item.condition || '',
    warranty: item.warranty || '',
    vin: item.vin || '',
    vinSpecs: item.vinSpecs && typeof item.vinSpecs === 'object' ? item.vinSpecs : null,
    hasScanReport: Boolean(item.hasScanReport && item.scanReportDownloadUrl),
    scanReportFileName: item.scanReportFileName || 'scan-report.pdf',
    scanReportDownloadUrl: item.scanReportDownloadUrl || '',
    highlights,
    isLive: true,
  };
}

function StoreProductCard({
  product,
  index,
  isSaved,
  inBagQty,
  onToggleSave,
  onAddToBag,
  onQuickView,
}) {
  const cardRef = useRef(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });

  const handlePointerMove = (e) => {
    if (e.pointerType !== 'mouse') return;
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    setTilt({
      rx: (0.5 - py) * 5.5,
      ry: (px - 0.5) * 6.5,
      gx: Math.round(px * 100),
      gy: Math.round(py * 100),
      active: true,
    });
  };

  const handlePointerLeave = () => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
  };

  return (
    <article
      ref={cardRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onClick={() => onQuickView(product)}
      style={{
        animationDelay: `${Math.min(index * 45, 280)}ms`,
        transform: tilt.active
          ? `perspective(950px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translateY(-5px)`
          : 'perspective(950px) rotateX(0deg) rotateY(0deg) translateY(0px)',
        transition: tilt.active
          ? 'transform 110ms ease-out, border-color 180ms ease, box-shadow 180ms ease'
          : 'transform 300ms cubic-bezier(0.16, 1, 0.3, 1), border-color 180ms ease, box-shadow 220ms ease',
      }}
      className="animate-service-card glass-surface-light group relative flex cursor-pointer flex-col overflow-hidden rounded-2xl will-change-transform hover:border-brand-copper/60 hover:shadow-[0_22px_48px_rgba(0,31,63,0.11)]"
    >
      {/* Subtle warm specular sheen */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-20 transition-opacity duration-200"
        style={{
          opacity: tilt.active ? 1 : 0,
          background: `radial-gradient(340px circle at ${tilt.gx}% ${tilt.gy}%, rgba(207, 167, 138, 0.18), transparent 62%)`,
        }}
      />

      {/* Image Frame (65–70% visual presence) */}
      <div
        className={`relative aspect-[4/3] w-full overflow-hidden ${
          product.fit === 'contain'
            ? 'bg-gradient-to-b from-[#f1f5f9] via-[#e9eff6] to-[#dde6f0]'
            : 'bg-slate-100'
        }`}
      >
        <img
          src={product.image}
          alt={product.title}
          referrerPolicy="no-referrer"
          loading="lazy"
          className={`h-full w-full transition-transform duration-700 ease-out group-hover:scale-[1.06] ${
            product.fit === 'contain' ? 'object-contain p-5' : 'object-cover object-center'
          }`}
        />

        {/* Single quiet Save toggle button (functional affordance) */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSave(product.id);
          }}
          aria-label={isSaved ? `Remove ${product.title} from saved` : `Save ${product.title}`}
          className={`absolute right-3.5 top-3.5 z-10 flex h-9 w-9 items-center justify-center rounded-xl border backdrop-blur-md transition-all active:scale-95 ${
            isSaved
              ? 'border-primary bg-primary text-white shadow-sm'
              : 'border-white/60 bg-white/85 text-slate-700 hover:bg-white hover:text-primary'
          }`}
        >
          <i className={`${isSaved ? 'fas' : 'far'} fa-heart text-xs`} aria-hidden="true"></i>
        </button>

        {Array.isArray(product.images) && product.images.length > 1 && (
          <span className="absolute bottom-3 left-3 z-10 inline-flex items-center gap-1.5 rounded-lg bg-slate-950/65 px-2.5 py-1 font-mono text-[11px] font-semibold text-white backdrop-blur-md tabular-nums">
            <i className="far fa-images text-[10px]" aria-hidden="true"></i>
            {product.images.length} Photos
          </span>
        )}

        {product.soldOut && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-slate-950/45 backdrop-blur-[1px]">
            <span className="rounded-lg bg-white/95 px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-slate-900 shadow-sm">
              Sold Out
            </span>
          </div>
        )}
      </div>

      {/* Clean Unboxed Card Body (Zero pill spam) */}
      <div className="relative z-10 flex flex-1 flex-col justify-between p-5">
        <div>
          <p className="m-0 mb-1.5 text-xs font-medium text-slate-500">
            <span className="font-semibold text-brand-copper-dark">{product.categoryLabel}</span>
            <span aria-hidden="true"> · </span>
            <span>{product.specLine}</span>
          </p>

          <h3 className="m-0 font-heading text-lg font-bold leading-snug text-slate-900 transition-colors group-hover:text-primary">
            {product.title}
          </h3>

          <div className="mt-2 flex items-baseline gap-2.5">
            {product.offerPrice ? (
              <>
                <span className="font-mono text-lg font-bold text-primary tabular-nums">
                  {product.offerPrice}
                </span>
                <span className="font-mono text-xs font-medium text-slate-400 line-through tabular-nums">
                  {product.price}
                </span>
              </>
            ) : (
              <span className="font-mono text-lg font-bold text-primary tabular-nums">
                {product.price}
              </span>
            )}
          </div>

          <p className="m-0 mt-2.5 line-clamp-2 text-sm leading-relaxed text-slate-600">
            {product.description}
          </p>
        </div>

        <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-200/75 pt-3.5">
          <button
            type="button"
            disabled={product.soldOut}
            onClick={(e) => {
              e.stopPropagation();
              if (!product.soldOut) onAddToBag(product);
            }}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-all active:scale-95 whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50 ${
              inBagQty > 0
                ? 'bg-brand-copper text-slate-950 shadow-sm hover:bg-brand-copper-light'
                : 'bg-primary text-white hover:bg-brand-navy-deep'
            }`}
          >
            <i
              className={`fas ${product.soldOut ? 'fa-ban' : inBagQty > 0 ? 'fa-check' : 'fa-shopping-bag'} text-[10px]`}
              aria-hidden="true"
            ></i>
            {product.soldOut
              ? 'Sold Out'
              : inBagQty > 0
                ? `In Bag (${inBagQty})`
                : product.category === 'vehicle'
                  ? 'Add to Inquiry'
                  : 'Add to Bag'}
          </button>

          <div className="flex items-center gap-3">
            {product.hasScanReport && product.scanReportDownloadUrl && (
              <a
                href={product.scanReportDownloadUrl}
                download={product.scanReportFileName || 'scan-report.pdf'}
                onClick={(e) => e.stopPropagation()}
                title="Download diagnostic scan report PDF"
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary no-underline transition-colors hover:text-brand-copper-dark whitespace-nowrap"
              >
                <i className="fas fa-file-pdf text-rose-600" aria-hidden="true"></i>
                Scan PDF
              </a>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onQuickView(product);
              }}
              className="inline-flex items-center gap-1 bg-transparent p-0 text-xs font-semibold text-slate-600 transition-colors hover:text-primary whitespace-nowrap"
            >
              Details
              <i className="fas fa-arrow-right text-[10px]" aria-hidden="true"></i>
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}

export default function SalesPage() {
  const [searchParams] = useSearchParams();
  const [activeFilter, setActiveFilter] = useState('all');
  const [search, setSearch] = useState(() => searchParams.get('q') || '');
  const [sortBy, setSortBy] = useState('featured');
  const [savedOnly, setSavedOnly] = useState(false);
  const [savedIds, setSavedIds] = useState([]);
  const [bagItems, setBagItems] = useState([]);
  const [bagOpen, setBagOpen] = useState(false);
  const [quickViewProduct, setQuickViewProduct] = useState(null);
  const [quickViewImageIndex, setQuickViewImageIndex] = useState(0);
  const [liveProducts, setLiveProducts] = useState([]);

  useEffect(() => {
    const q = searchParams.get('q');
    if (q) setSearch(q);
  }, [searchParams]);

  useEffect(() => {
    let cancelled = false;
    fetchStockItems(300)
      .then((rows) => {
        if (cancelled || !Array.isArray(rows)) return;
        setLiveProducts(rows.map(normalizeLiveStockItem));
      })
      .catch(() => {
        // Keep curated catalog available if live stock fetch fails
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setQuickViewImageIndex(0);
  }, [quickViewProduct]);

  const allProducts = useMemo(() => {
    if (liveProducts.length === 0) return storeProducts;
    const liveTitles = new Set(liveProducts.map((p) => p.title.trim().toLowerCase()));
    const fallback = storeProducts.filter((p) => !liveTitles.has(p.title.trim().toLowerCase()));
    return [...liveProducts, ...fallback];
  }, [liveProducts]);

  useEffect(() => {
    if (typeof window === 'undefined' || allProducts.length === 0) return;
    const origin = window.location.origin;
    const canonicalUrl = `${origin}/sales`;
    const itemListElement = allProducts.slice(0, 24).map((item, idx) => {
      const imageUrl = item.image && item.image.startsWith('/')
        ? `${origin}${item.image}`
        : item.image || `${origin}/studio/store-showroom.jpg`;
      const isVehicle = item.category === 'vehicle';
      return {
        '@type': 'ListItem',
        position: idx + 1,
        item: {
          '@type': isVehicle ? 'Vehicle' : 'Product',
          name: item.title,
          description: item.description,
          image: imageUrl,
          ...(item.make ? { brand: { '@type': 'Brand', name: item.make } } : {}),
          ...(item.model ? { model: item.model } : {}),
          ...(isVehicle && item.vin ? { vehicleIdentificationNumber: item.vin } : {}),
          ...(!isVehicle && item.partNumber ? { mpn: item.partNumber, sku: item.partNumber } : {}),
          offers: {
            '@type': 'Offer',
            priceCurrency: 'NGN',
            ...(item.priceNum > 0 ? { price: item.priceNum } : {}),
            availability: item.soldOut
              ? 'https://schema.org/OutOfStock'
              : 'https://schema.org/InStock',
            url: canonicalUrl,
          },
        },
      };
    });
    upsertJsonLd(
      {
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        name: 'Biltronix Certified Vehicles, OEM Parts & Accessories',
        url: canonicalUrl,
        numberOfItems: itemListElement.length,
        itemListElement,
      },
      'biltronix-sales-catalog-jsonld'
    );
    return () => {
      const el = document.getElementById('biltronix-sales-catalog-jsonld');
      if (el) el.remove();
    };
  }, [allProducts]);

  // Hero Showroom Interactive Stage state
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);
  const heroStageRef = useRef(null);
  const heroTiltRef = useRef(null);
  const heroSheenRef = useRef(null);
  const heroTargetTilt = useRef({ rx: 0, ry: 0, sx: 50, sy: 50 });
  const heroCurrentTilt = useRef({ rx: 0, ry: 0, sx: 50, sy: 50 });
  const catalogRef = useRef(null);

  const activeSlide = SHOWROOM_SLIDES[activeSlideIndex] || SHOWROOM_SLIDES[0];

  // Smooth spring RAF loop for Hero 3D Showroom parallax
  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      const cur = heroCurrentTilt.current;
      const tgt = heroTargetTilt.current;
      cur.rx += (tgt.rx - cur.rx) * 0.1;
      cur.ry += (tgt.ry - cur.ry) * 0.1;
      cur.sx += (tgt.sx - cur.sx) * 0.1;
      cur.sy += (tgt.sy - cur.sy) * 0.1;

      if (heroTiltRef.current) {
        heroTiltRef.current.style.transform = `perspective(1200px) rotateX(${cur.rx.toFixed(
          2
        )}deg) rotateY(${cur.ry.toFixed(2)}deg) translateZ(0)`;
      }
      if (heroSheenRef.current) {
        heroSheenRef.current.style.background = `radial-gradient(500px circle at ${cur.sx.toFixed(
          1
        )}% ${cur.sy.toFixed(1)}%, rgba(255,255,255,0.28), transparent 60%)`;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Gentle auto-advance on showroom showcase
  useEffect(() => {
    if (!autoPlay) return undefined;
    const timer = setInterval(() => {
      setActiveSlideIndex((prev) => (prev + 1) % SHOWROOM_SLIDES.length);
    }, 5200);
    return () => clearInterval(timer);
  }, [autoPlay]);

  const handleHeroPointerMove = (e) => {
    const el = heroStageRef.current;
    if (!el || e.pointerType !== 'mouse') return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    heroTargetTilt.current = {
      rx: (0.5 - py) * 6.5,
      ry: (px - 0.5) * 8.5,
      sx: px * 100,
      sy: py * 100,
    };
  };

  const handleHeroPointerLeave = () => {
    heroTargetTilt.current = { rx: 0, ry: 0, sx: 50, sy: 50 };
  };

  const categoryCounts = useMemo(
    () => ({
      all: allProducts.length,
      vehicle: allProducts.filter((p) => p.category === 'vehicle').length,
      part: allProducts.filter((p) => p.category === 'part').length,
      accessory: allProducts.filter((p) => p.category === 'accessory').length,
    }),
    [allProducts]
  );

  const filteredProducts = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    const list = allProducts.filter((product) => {
      const matchesFilter = activeFilter === 'all' || product.category === activeFilter;
      const matchesSaved = !savedOnly || savedIds.includes(product.id);
      const matchesSearch =
        !normalizedSearch ||
        product.title.toLowerCase().includes(normalizedSearch) ||
        product.description.toLowerCase().includes(normalizedSearch) ||
        product.specLine.toLowerCase().includes(normalizedSearch) ||
        (product.vin && product.vin.toLowerCase().includes(normalizedSearch)) ||
        (product.make && product.make.toLowerCase().includes(normalizedSearch)) ||
        (product.model && product.model.toLowerCase().includes(normalizedSearch)) ||
        (product.compatibleYears && product.compatibleYears.toLowerCase().includes(normalizedSearch)) ||
        (product.partNumber && product.partNumber.toLowerCase().includes(normalizedSearch)) ||
        (product.engineSpec && product.engineSpec.toLowerCase().includes(normalizedSearch));
      return matchesFilter && matchesSaved && matchesSearch;
    });

    if (sortBy === 'price-asc') {
      return [...list].sort((a, b) => a.priceNum - b.priceNum);
    }
    if (sortBy === 'price-desc') {
      return [...list].sort((a, b) => b.priceNum - a.priceNum);
    }
    return list;
  }, [allProducts, activeFilter, search, sortBy, savedOnly, savedIds]);

  const toggleSave = (id) => {
    setSavedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const addToBag = (product) => {
    setBagItems((prev) => {
      const existing = prev.find((item) => item.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.id === product.id ? { ...item, qty: item.qty + 1 } : item
        );
      }
      return [...prev, { ...product, qty: 1 }];
    });
  };

  const updateBagQty = (id, delta) => {
    setBagItems((prev) =>
      prev
        .map((item) => (item.id === id ? { ...item, qty: item.qty + delta } : item))
        .filter((item) => item.qty > 0)
    );
  };

  const totalBagCount = useMemo(
    () => bagItems.reduce((sum, item) => sum + item.qty, 0),
    [bagItems]
  );

  const totalBagAmount = useMemo(
    () => bagItems.reduce((sum, item) => sum + item.priceNum * item.qty, 0),
    [bagItems]
  );

  const whatsappBagUrl = useMemo(() => {
    const lines = bagItems.map(
      (item) => `• ${item.title} × ${item.qty} (${formatNaira(item.priceNum * item.qty)})`
    );
    const message = `Hello Biltronix Store Desk, I would like to order / inquire about:\n${lines.join(
      '\n'
    )}\nTotal: ${formatNaira(totalBagAmount)}\nPlease confirm availability and delivery/fitting.`;
    return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
  }, [bagItems, totalBagAmount]);

  const jumpToCategory = (categoryValue) => {
    setActiveFilter(categoryValue);
    setSavedOnly(false);
    catalogRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#f4f7fb] text-slate-900">
      <SiteHeader variant="light" />

      {/* ── Full-Width Luminous Light Showroom Hero ── */}
      <section
        className="glass-ambient-light relative w-full overflow-hidden border-b border-white/80"
        aria-label="Biltronix Certified Vehicles and OEM Parts Showroom"
      >
        {/* Soft architectural ambient light blooms */}
        <div
          aria-hidden="true"
          className="animate-orb-slow pointer-events-none absolute -left-24 -top-24 h-[26rem] w-[26rem] rounded-full bg-sky-300/30 blur-[110px]"
        />
        <div
          aria-hidden="true"
          className="animate-orb-reverse pointer-events-none absolute right-[10%] top-8 h-[24rem] w-[24rem] rounded-full bg-amber-200/40 blur-[110px]"
        />

        <div className="relative w-full px-4 py-8 sm:px-6 sm:py-11 lg:px-10 lg:py-14 xl:px-14 2xl:px-20">
          <div className="grid items-center gap-8 lg:grid-cols-12 lg:gap-10 xl:gap-12">
            {/* Left Editorial Column directly on clean light canvas (no extra background box) */}
            <div className="flex flex-col justify-center lg:col-span-5 lg:pr-4">
              <p
                style={{ animationDelay: '0ms' }}
                className="animate-hero-rise m-0 mb-3 text-xs font-semibold tracking-wider text-brand-copper-dark"
              >
                Biltronix Showroom &amp; OEM Parts
              </p>

              <h1
                style={{ animationDelay: '70ms' }}
                className="animate-hero-rise m-0 mb-4 font-heading text-[clamp(2.25rem,4vw,3.85rem)] font-bold leading-[1.04] tracking-tight text-slate-900 [text-wrap:balance]"
              >
                Certified Vehicles,{' '}
                <span className="text-primary">OEM Parts &amp; Accessories</span>
              </h1>

              <p
                style={{ animationDelay: '140ms' }}
                className="animate-hero-rise m-0 mb-6 max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base"
              >
                Every vehicle passes our 150-point mechanical and full-module diagnostic audit.
                Every part and cabin retrofit is VIN-matched for factory fitment with workshop
                installation available.
              </p>

              {/* Direct-on-canvas category directory */}
              <div
                style={{ animationDelay: '210ms' }}
                className="animate-hero-rise mb-7 grid grid-cols-3 gap-4 border-y border-slate-300/60 py-4"
              >
                {[
                  { label: 'Vehicles', count: `${categoryCounts.vehicle} Units`, value: 'vehicle' },
                  { label: 'OEM Parts', count: `${categoryCounts.part} Kits`, value: 'part' },
                  { label: 'Accessories', count: `${categoryCounts.accessory} Upgrades`, value: 'accessory' },
                ].map((cat) => (
                  <button
                    key={cat.value}
                    type="button"
                    onClick={() => jumpToCategory(cat.value)}
                    className="group bg-transparent p-0 text-left transition-colors"
                  >
                    <p className="m-0 flex items-center gap-1.5 text-xs font-semibold text-slate-900 transition-colors group-hover:text-primary sm:text-sm">
                      <span>{cat.label}</span>
                      <i
                        className="fas fa-arrow-right text-[9px] text-slate-400 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-brand-copper-dark"
                        aria-hidden="true"
                      ></i>
                    </p>
                    <p className="m-0 mt-0.5 font-mono text-[11px] font-semibold text-brand-copper-dark tabular-nums">
                      {cat.count}
                    </p>
                  </button>
                ))}
              </div>

              {/* Primary + Secondary CTAs */}
              <div
                style={{ animationDelay: '270ms' }}
                className="animate-hero-rise flex flex-wrap items-center gap-3"
              >
                <button
                  type="button"
                  onClick={() =>
                    catalogRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }
                  className="btn-shimmer inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-bold text-white shadow-[0_14px_30px_rgba(0,31,63,0.22)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-primary-light active:scale-[0.98] whitespace-nowrap"
                >
                  Browse Inventory
                  <i className="fas fa-arrow-down text-xs" aria-hidden="true"></i>
                </button>

                <button
                  type="button"
                  onClick={() => setBagOpen(true)}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-300/90 bg-transparent px-5 py-3 text-sm font-semibold text-slate-900 transition-all hover:border-primary hover:text-primary active:scale-[0.98] whitespace-nowrap"
                >
                  <i className="fas fa-shopping-bag text-xs text-brand-copper-dark" aria-hidden="true"></i>
                  Order Bag
                  <span className="font-mono text-xs font-bold text-primary tabular-nums">
                    ({totalBagCount})
                  </span>
                </button>

                <a
                  href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
                    'Hello Biltronix Store Desk, I need help sourcing a vehicle or OEM part by VIN.'
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-2 px-2 py-2 text-sm font-semibold text-slate-700 no-underline transition-colors hover:text-primary whitespace-nowrap"
                >
                  <i className="fab fa-whatsapp text-base text-emerald-600" aria-hidden="true"></i>
                  VIN Part Sourcing
                </a>
              </div>

              <div
                style={{ animationDelay: '330ms' }}
                className="animate-hero-rise mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-600"
              >
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <i className="far fa-clock text-brand-copper-dark" aria-hidden="true"></i>
                  Mon – Sat, 9 AM – 6 PM
                </span>
                <a
                  href="tel:+2347060882711"
                  className="inline-flex items-center gap-1.5 font-mono font-semibold text-slate-900 no-underline transition-colors hover:text-primary whitespace-nowrap"
                >
                  <i className="fas fa-phone-alt text-brand-copper-dark" aria-hidden="true"></i>
                  +234 706 088 2711
                </a>
              </div>
            </div>

            {/* Right Interactive 3D Pointer-Parallax Showroom Stage */}
            <div
              style={{ animationDelay: '150ms' }}
              className="animate-hero-rise lg:col-span-7"
            >
              <div
                ref={heroStageRef}
                onPointerMove={handleHeroPointerMove}
                onPointerLeave={handleHeroPointerLeave}
                className="relative w-full select-none"
              >
                <div
                  ref={heroTiltRef}
                  className="glass-surface-light relative overflow-hidden rounded-[1.5rem] shadow-[0_28px_68px_rgba(0,31,63,0.14)] will-change-transform"
                >
                  {/* Main 16:10 / 16:9 Photorealistic Showroom Stage */}
                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-900 sm:aspect-[16/9]">
                    {SHOWROOM_SLIDES.map((slide, idx) => (
                      <img
                        key={slide.id}
                        src={slide.image}
                        alt={slide.title}
                        referrerPolicy="no-referrer"
                        className={`absolute inset-0 h-full w-full object-cover object-center transition-all duration-700 ease-out ${
                          idx === activeSlideIndex
                            ? 'scale-[1.02] opacity-100'
                            : 'pointer-events-none scale-105 opacity-0'
                        }`}
                      />
                    ))}

                    {/* Specular light sheen */}
                    <div
                      ref={heroSheenRef}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 z-10 mix-blend-overlay"
                    />

                    {/* Measured bottom contrast scrim for legibility */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-slate-950/75 via-slate-950/15 to-transparent"
                    />

                    {/* Top-right pause/play & slide index */}
                    <div className="absolute right-4 top-4 z-20 flex items-center gap-2">
                      <span className="rounded-lg bg-black/45 px-2.5 py-1 font-mono text-[11px] font-semibold text-white backdrop-blur-md tabular-nums">
                        {activeSlide.index} / 0{SHOWROOM_SLIDES.length}
                      </span>
                      <button
                        type="button"
                        onClick={() => setAutoPlay((v) => !v)}
                        aria-label={autoPlay ? 'Pause showroom reel' : 'Play showroom reel'}
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-black/45 text-xs text-white backdrop-blur-md transition-colors hover:bg-black/70"
                      >
                        <i className={`fas ${autoPlay ? 'fa-pause' : 'fa-play'}`} aria-hidden="true"></i>
                      </button>
                    </div>

                    {/* Bottom overlay editorial caption */}
                    <div className="absolute bottom-4 left-5 right-5 z-20 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
                      <div className="max-w-lg text-white">
                        <p className="m-0 text-xs font-semibold text-brand-copper-light">
                          {activeSlide.kicker} · {activeSlide.priceTag}
                        </p>
                        <h2 className="m-0 mt-1 font-heading text-xl font-bold leading-tight text-white sm:text-2xl">
                          {activeSlide.title}
                        </h2>
                        <p className="m-0 mt-1 hidden text-xs leading-relaxed text-white/85 sm:block">
                          {activeSlide.subtitle}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => jumpToCategory(activeSlide.category)}
                        className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-xl bg-white/95 px-4 py-2 text-xs font-bold text-slate-900 shadow-sm backdrop-blur-md transition-all hover:bg-white sm:self-auto whitespace-nowrap"
                      >
                        View {activeSlide.kicker.split(' ')[0]}
                        <i className="fas fa-arrow-right text-[10px]" aria-hidden="true"></i>
                      </button>
                    </div>
                  </div>

                  {/* Interactive Slide Selector Bar */}
                  <div className="grid grid-cols-3 divide-x divide-slate-200/80 border-t border-slate-200/80 bg-white/90">
                    {SHOWROOM_SLIDES.map((slide, idx) => {
                      const isCurrent = idx === activeSlideIndex;
                      return (
                        <button
                          key={slide.id}
                          type="button"
                          onClick={() => {
                            setActiveSlideIndex(idx);
                            setAutoPlay(false);
                          }}
                          className={`px-3.5 py-3 text-left transition-colors sm:px-5 ${
                            isCurrent ? 'bg-white' : 'bg-transparent hover:bg-slate-50/90'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className={`font-mono text-[11px] font-bold tabular-nums ${
                                isCurrent ? 'text-brand-copper-dark' : 'text-slate-400'
                              }`}
                            >
                              {slide.index}
                            </span>
                            <span
                              className={`h-1.5 w-8 rounded-full transition-all ${
                                isCurrent ? 'bg-primary' : 'bg-slate-200'
                              }`}
                              aria-hidden="true"
                            />
                          </div>
                          <p
                            className={`m-0 mt-1 truncate text-xs font-semibold ${
                              isCurrent ? 'text-slate-900' : 'text-slate-500'
                            }`}
                          >
                            {slide.kicker}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Full-Width Catalog & Interactive Filter Toolbar ── */}
      <main
        ref={catalogRef}
        className="glass-ambient-light relative w-full scroll-mt-20 px-4 py-12 sm:px-6 lg:px-10 lg:py-16 xl:px-14 2xl:px-20"
      >
        {/* Filter + Search + Sort + Bag Row */}
        <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div
            className="glass-surface-light inline-flex flex-wrap items-center gap-1 rounded-xl p-1"
            role="tablist"
            aria-label="Filter store products"
          >
            {productFilters.map((filter) => (
              <button
                key={filter.value}
                type="button"
                role="tab"
                aria-selected={!savedOnly && activeFilter === filter.value}
                onClick={() => {
                  setActiveFilter(filter.value);
                  setSavedOnly(false);
                }}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-all duration-200 whitespace-nowrap ${
                  !savedOnly && activeFilter === filter.value
                    ? 'bg-primary text-white shadow-sm'
                    : 'text-slate-600 hover:bg-white/80 hover:text-slate-900'
                }`}
              >
                {filter.label}
                <span className="ml-1.5 font-mono text-[11px] opacity-75 tabular-nums">
                  {categoryCounts[filter.value]}
                </span>
              </button>
            ))}

            {savedIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSavedOnly((v) => !v)}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
                  savedOnly
                    ? 'bg-brand-copper text-slate-950 shadow-sm'
                    : 'text-slate-600 hover:bg-white/80 hover:text-slate-900'
                }`}
              >
                Saved ({savedIds.length})
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 sm:w-64 sm:flex-none">
              <i
                className="fas fa-search pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs text-slate-400"
                aria-hidden="true"
              ></i>
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search model, part, or accessory..."
                aria-label="Search store inventory"
                className="glass-input-light w-full rounded-xl py-2.5 pl-9 pr-4 text-xs font-medium outline-none"
              />
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Sort products"
              className="glass-input-light rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-700 outline-none"
            >
              <option value="featured">Sort: Featured</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
            </select>

            <button
              type="button"
              onClick={() => setBagOpen(true)}
              className="glass-surface-light inline-flex min-h-[38px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold text-primary transition-colors hover:border-primary/40 whitespace-nowrap"
            >
              <i className="fas fa-shopping-bag text-brand-copper-dark" aria-hidden="true"></i>
              Bag · <span className="font-mono tabular-nums">{totalBagCount}</span>
            </button>
          </div>
        </div>

        {/* Product Grid */}
        {filteredProducts.length === 0 ? (
          <div className="glass-surface-light rounded-2xl border-dashed p-12 text-center">
            <p className="m-0 text-base font-bold text-slate-900">No matching items found</p>
            <p className="m-0 mt-1.5 text-xs text-slate-500">
              Try clearing your search or switching back to All Products.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setActiveFilter('all');
                setSavedOnly(false);
              }}
              className="mt-4 rounded-xl bg-primary px-5 py-2.5 text-xs font-bold text-white"
            >
              Show All Inventory
            </button>
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {filteredProducts.map((product, idx) => {
              const bagEntry = bagItems.find((b) => b.id === product.id);
              return (
                <StoreProductCard
                  key={product.id}
                  product={product}
                  index={idx}
                  isSaved={savedIds.includes(product.id)}
                  inBagQty={bagEntry ? bagEntry.qty : 0}
                  onToggleSave={toggleSave}
                  onAddToBag={addToBag}
                  onQuickView={setQuickViewProduct}
                />
              );
            })}
          </div>
        )}

        {/* Sourcing & Workshop Fitment Strip */}
        <section
          aria-label="Custom VIN Sourcing and Installation"
          className="mt-16 glass-surface-light flex flex-col justify-between gap-6 rounded-2xl p-6 sm:p-8 lg:flex-row lg:items-center lg:p-10"
        >
          <div className="max-w-2xl">
            <p className="m-0 mb-1.5 text-xs font-semibold tracking-wider text-brand-copper-dark">
              Custom VIN Sourcing &amp; Workshop Fitting
            </p>
            <h2 className="m-0 font-heading text-2xl font-bold text-slate-900 sm:text-3xl [text-wrap:balance]">
              Looking for a Specific Module, Trim, or Vehicle?
            </h2>
            <p className="m-0 mt-2 text-sm leading-relaxed text-slate-600">
              Send your VIN or vehicle requirements to our procurement desk. We source authentic
              OEM parts, replacement ECUs, hybrid battery modules, and inspected vehicles—and fit
              them cleanly in our service bay.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <a
              href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
                'Hello Biltronix Store Desk, I want to source a specific OEM part or vehicle.'
              )}`}
              target="_blank"
              rel="noreferrer"
              className="btn-shimmer inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3 text-xs font-bold text-white no-underline whitespace-nowrap"
            >
              <i className="fab fa-whatsapp text-sm" aria-hidden="true"></i>
              Request via WhatsApp
            </a>
            <a
              href={GOOGLE_BOOKING_FORM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="glass-tile-light inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-5 py-3 text-xs font-semibold text-slate-900 no-underline whitespace-nowrap"
            >
              Book Bay Installation
              <i className="fas fa-external-link-alt text-[10px]" aria-hidden="true"></i>
            </a>
          </div>
        </section>
      </main>

      {/* ── Quick View Product Modal ── */}
      {quickViewProduct && (() => {
        const galleryImages = Array.isArray(quickViewProduct.images) && quickViewProduct.images.length > 0
          ? quickViewProduct.images
          : [quickViewProduct.image];
        const safeImgIndex = Math.min(quickViewImageIndex, galleryImages.length - 1);
        const activeImg = galleryImages[safeImgIndex] || quickViewProduct.image;
        const vinSpecs = quickViewProduct.vinSpecs;
        const vinSpecEntries = vinSpecs
          ? [
              { label: 'Engine', value: vinSpecs.engine },
              { label: 'Body', value: vinSpecs.bodyClass },
              { label: 'Drive', value: vinSpecs.driveType },
              { label: 'Transmission', value: vinSpecs.transmission },
              { label: 'Fuel', value: vinSpecs.fuelType },
              { label: 'Origin', value: vinSpecs.plantCountry },
            ].filter((entry) => entry.value)
          : [];
        const partFitmentEntries = quickViewProduct.category === 'part'
          ? [
              {
                label: 'Fits Vehicle',
                value: [quickViewProduct.make, quickViewProduct.model].filter(Boolean).join(' '),
              },
              {
                label: 'Year(s)',
                value: quickViewProduct.compatibleYears || (quickViewProduct.year > 0 ? String(quickViewProduct.year) : ''),
              },
              { label: 'OEM / Part #', value: quickViewProduct.partNumber },
              { label: 'Condition', value: quickViewProduct.condition },
              { label: 'Engine / Fitment', value: quickViewProduct.engineSpec },
              { label: 'Warranty', value: quickViewProduct.warranty },
            ].filter((entry) => entry.value)
          : [];

        return (
        <div
          className="fixed inset-0 z-[180] flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={quickViewProduct.title}
          onClick={() => setQuickViewProduct(null)}
        >
          <div
            className="glass-surface-light animate-spotlight relative max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setQuickViewProduct(null)}
              aria-label="Close product details"
              className="absolute right-4 top-4 z-20 flex h-9 w-9 items-center justify-center rounded-xl bg-white/90 text-slate-700 shadow-sm hover:bg-white hover:text-slate-950"
            >
              <i className="fas fa-times text-sm" aria-hidden="true"></i>
            </button>

            <div className="grid md:grid-cols-12">
              <div className="flex flex-col bg-slate-100 md:col-span-6">
                <div
                  className={`relative flex-1 min-h-[260px] ${
                    quickViewProduct.fit === 'contain'
                      ? 'flex items-center justify-center bg-gradient-to-b from-slate-100 to-slate-200/70 p-6'
                      : 'bg-slate-900'
                  }`}
                >
                  <img
                    src={activeImg}
                    alt={`${quickViewProduct.title} photo ${safeImgIndex + 1}`}
                    referrerPolicy="no-referrer"
                    className={
                      quickViewProduct.fit === 'contain'
                        ? 'max-h-[320px] w-full object-contain'
                        : 'h-full max-h-[380px] w-full object-cover'
                    }
                  />

                  {galleryImages.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setQuickViewImageIndex((prev) => (prev - 1 + galleryImages.length) % galleryImages.length)
                        }
                        aria-label="Previous photo"
                        className="absolute left-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-slate-950/60 text-white backdrop-blur-md transition hover:bg-slate-950/85"
                      >
                        <i className="fas fa-chevron-left text-xs" aria-hidden="true"></i>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setQuickViewImageIndex((prev) => (prev + 1) % galleryImages.length)
                        }
                        aria-label="Next photo"
                        className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-slate-950/60 text-white backdrop-blur-md transition hover:bg-slate-950/85"
                      >
                        <i className="fas fa-chevron-right text-xs" aria-hidden="true"></i>
                      </button>
                      <span className="absolute bottom-3 right-3 rounded-lg bg-slate-950/65 px-2.5 py-1 font-mono text-[11px] font-semibold text-white backdrop-blur-md tabular-nums">
                        {safeImgIndex + 1} / {galleryImages.length}
                      </span>
                    </>
                  )}
                </div>

                {galleryImages.length > 1 && (
                  <div className="flex gap-2 overflow-x-auto border-t border-slate-200 bg-white/95 p-3">
                    {galleryImages.map((imgUrl, idx) => (
                      <button
                        key={`qv-thumb-${idx}`}
                        type="button"
                        onClick={() => setQuickViewImageIndex(idx)}
                        aria-label={`View photo ${idx + 1}`}
                        className={`relative h-14 w-16 shrink-0 overflow-hidden rounded-lg border-2 transition ${
                          idx === safeImgIndex
                            ? 'border-primary ring-2 ring-primary/20'
                            : 'border-slate-200 opacity-75 hover:opacity-100'
                        }`}
                      >
                        <img
                          src={imgUrl}
                          alt={`${quickViewProduct.title} thumbnail ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-col justify-between p-6 md:col-span-6">
                <div>
                  <p className="m-0 text-xs font-medium text-slate-500">
                    <span className="font-semibold text-brand-copper-dark">
                      {quickViewProduct.categoryLabel}
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span>{quickViewProduct.specLine}</span>
                  </p>
                  <h3 className="m-0 mt-1.5 font-heading text-2xl font-bold text-slate-900">
                    {quickViewProduct.title}
                  </h3>

                  <div className="mt-2.5 flex items-baseline gap-2.5">
                    {quickViewProduct.offerPrice ? (
                      <>
                        <span className="font-mono text-2xl font-bold text-primary tabular-nums">
                          {quickViewProduct.offerPrice}
                        </span>
                        <span className="font-mono text-sm text-slate-400 line-through tabular-nums">
                          {quickViewProduct.price}
                        </span>
                      </>
                    ) : (
                      <span className="font-mono text-2xl font-bold text-primary tabular-nums">
                        {quickViewProduct.price}
                      </span>
                    )}
                  </div>

                  <p className="m-0 mt-3 text-sm leading-relaxed text-slate-600">
                    {quickViewProduct.description}
                  </p>

                  {(quickViewProduct.vin || vinSpecEntries.length > 0) && (
                    <div className="mt-4 rounded-xl border border-slate-200/90 bg-slate-50/80 p-3.5">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-primary">
                          Factory VIN Specification
                        </span>
                        {quickViewProduct.vin && (
                          <span className="font-mono text-[11px] font-semibold text-slate-600">
                            {quickViewProduct.vin}
                          </span>
                        )}
                      </div>
                      {vinSpecEntries.length > 0 && (
                        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
                          {vinSpecEntries.map((entry) => (
                            <div key={entry.label} className="truncate">
                              <span className="text-slate-500">{entry.label}: </span>
                              <span className="font-semibold text-slate-800">{entry.value}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {partFitmentEntries.length > 0 && (
                    <div className="mt-4 rounded-xl border border-slate-200/90 bg-slate-50/80 p-3.5">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-primary">
                          Vehicle Compatibility &amp; Part Specs
                        </span>
                        {quickViewProduct.partNumber && (
                          <span className="font-mono text-[11px] font-semibold text-slate-600">
                            {quickViewProduct.partNumber}
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
                        {partFitmentEntries.map((entry) => (
                          <div key={entry.label} className="truncate" title={`${entry.label}: ${entry.value}`}>
                            <span className="text-slate-500">{entry.label}: </span>
                            <span className="font-semibold text-slate-800">{entry.value}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {quickViewProduct.hasScanReport && quickViewProduct.scanReportDownloadUrl && (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/20 bg-primary/[0.04] px-4 py-3">
                      <div className="min-w-0">
                        <p className="m-0 flex items-center gap-1.5 text-xs font-bold text-slate-900">
                          <i className="fas fa-file-pdf text-rose-600" aria-hidden="true"></i>
                          Diagnostic Scan Report Ready
                        </p>
                        <p className="m-0 mt-0.5 truncate text-[11px] text-slate-600">
                          {quickViewProduct.scanReportFileName || 'vehicle-scan-report.pdf'}
                        </p>
                      </div>
                      <a
                        href={quickViewProduct.scanReportDownloadUrl}
                        download={quickViewProduct.scanReportFileName || 'scan-report.pdf'}
                        className="inline-flex min-h-[36px] shrink-0 items-center justify-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-bold text-white no-underline shadow-sm transition hover:bg-brand-navy-deep whitespace-nowrap"
                      >
                        <i className="fas fa-download text-[10px]" aria-hidden="true"></i>
                        Download PDF
                      </a>
                    </div>
                  )}

                  <ul className="m-0 mt-4 list-none space-y-2 border-t border-slate-200/80 p-0 pt-4">
                    {quickViewProduct.highlights.map((hl) => (
                      <li
                        key={hl}
                        className="flex items-start gap-2 text-xs font-medium text-slate-700"
                      >
                        <i
                          className="fas fa-check mt-0.5 text-[10px] text-brand-copper-dark"
                          aria-hidden="true"
                        ></i>
                        <span>{hl}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6 flex flex-wrap items-center gap-2.5 pt-2">
                  <button
                    type="button"
                    disabled={quickViewProduct.soldOut}
                    onClick={() => {
                      if (quickViewProduct.soldOut) return;
                      addToBag(quickViewProduct);
                      setQuickViewProduct(null);
                      setBagOpen(true);
                    }}
                    className="btn-shimmer inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-xs font-bold text-white whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <i className={`fas ${quickViewProduct.soldOut ? 'fa-ban' : 'fa-shopping-bag'} text-[11px]`} aria-hidden="true"></i>
                    {quickViewProduct.soldOut
                      ? 'Sold Out'
                      : quickViewProduct.category === 'vehicle'
                        ? 'Add to Inquiry Bag'
                        : 'Add to Bag'}
                  </button>

                  <a
                    href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
                      `Hello Biltronix Store, I am interested in ${quickViewProduct.title} (${
                        quickViewProduct.offerPrice || quickViewProduct.price
                      })${quickViewProduct.vin ? ` [VIN: ${quickViewProduct.vin}]` : ''}${
                        quickViewProduct.category === 'part' && (quickViewProduct.make || quickViewProduct.model)
                          ? ` [Fits: ${[quickViewProduct.make, quickViewProduct.model, quickViewProduct.compatibleYears].filter(Boolean).join(' ')}]`
                          : ''
                      }${quickViewProduct.partNumber ? ` [Part #: ${quickViewProduct.partNumber}]` : ''}.`
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="glass-tile-light inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold text-slate-800 no-underline whitespace-nowrap"
                  >
                    <i className="fab fa-whatsapp text-sm text-emerald-600" aria-hidden="true"></i>
                    WhatsApp
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
        );
      })()}

      {/* ── Slide-Over Order & Inquiry Bag Drawer ── */}
      {bagOpen && (
        <div
          className="fixed inset-0 z-[190] flex justify-end bg-slate-950/50 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Order and inquiry bag"
          onClick={() => setBagOpen(false)}
        >
          <div
            className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="m-0 font-heading text-lg font-bold text-slate-900">
                  Your Order &amp; Inquiry Bag
                </h2>
                <p className="m-0 text-xs text-slate-500">
                  {totalBagCount} {totalBagCount === 1 ? 'item' : 'items'} selected
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBagOpen(false)}
                aria-label="Close bag"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              >
                <i className="fas fa-times text-sm" aria-hidden="true"></i>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5">
              {bagItems.length === 0 ? (
                <div className="py-16 text-center">
                  <p className="m-0 text-sm font-semibold text-slate-900">Your bag is empty</p>
                  <p className="m-0 mt-1 text-xs text-slate-500">
                    Add OEM parts, accessories, or vehicles to request an instant quote or delivery.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {bagItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex gap-3.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3"
                    >
                      <img
                        src={item.image}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className={`h-16 w-20 shrink-0 rounded-lg bg-white ${
                          item.fit === 'contain' ? 'object-contain p-1' : 'object-cover'
                        }`}
                      />
                      <div className="flex flex-1 flex-col justify-between">
                        <div className="flex items-start justify-between gap-2">
                          <p className="m-0 text-xs font-bold text-slate-900">{item.title}</p>
                          <button
                            type="button"
                            onClick={() => updateBagQty(item.id, -item.qty)}
                            aria-label={`Remove ${item.title}`}
                            className="text-xs text-slate-400 hover:text-rose-600"
                          >
                            ×
                          </button>
                        </div>
                        <div className="mt-2 flex items-center justify-between">
                          <span className="font-mono text-xs font-bold text-primary tabular-nums">
                            {formatNaira(item.priceNum * item.qty)}
                          </span>
                          <div className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2 py-0.5">
                            <button
                              type="button"
                              onClick={() => updateBagQty(item.id, -1)}
                              className="text-xs font-bold text-slate-600 hover:text-primary"
                              aria-label="Decrease quantity"
                            >
                              −
                            </button>
                            <span className="font-mono text-xs font-semibold tabular-nums">
                              {item.qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateBagQty(item.id, 1)}
                              className="text-xs font-bold text-slate-600 hover:text-primary"
                              aria-label="Increase quantity"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {bagItems.length > 0 && (
              <div className="space-y-3 border-t border-slate-200 bg-slate-50/80 px-6 py-5">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-semibold text-slate-600">Estimated Subtotal</span>
                  <span className="font-mono text-xl font-bold text-primary tabular-nums">
                    {formatNaira(totalBagAmount)}
                  </span>
                </div>
                <a
                  href={whatsappBagUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-shimmer flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-xs font-bold text-white no-underline"
                >
                  <i className="fab fa-whatsapp text-sm" aria-hidden="true"></i>
                  Send Order via WhatsApp
                </a>
                <a
                  href={GOOGLE_BOOKING_FORM_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 no-underline hover:border-primary hover:text-primary"
                >
                  Book Inspection / Installation Form
                  <i className="fas fa-external-link-alt text-[10px]" aria-hidden="true"></i>
                </a>
              </div>
            )}
          </div>
        </div>
      )}

      <FloatingWhatsApp />

      {/* ── Full-Width Clean Light Footer ── */}
      <footer className="w-full border-t border-slate-200/80 bg-white/80 py-10 text-sm text-slate-600 backdrop-blur-md">
        <div className="flex w-full flex-col justify-between gap-4 px-4 sm:flex-row sm:items-center sm:px-6 lg:px-10 xl:px-14 2xl:px-20">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
            <span className="font-heading font-bold tracking-[0.14em] text-primary">
              BILTRONIX STORE
            </span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <a
              href={`mailto:${BUSINESS_EMAIL}`}
              className="text-slate-600 no-underline hover:text-primary"
            >
              {BUSINESS_EMAIL}
            </a>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span>Mon – Sat, 9:00 AM – 6:00 PM</span>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs">
            <Link to="/" className="text-slate-600 no-underline hover:text-primary">
              Repairs
            </Link>
            <Link to="/inspection-app" className="text-slate-600 no-underline hover:text-primary">
              Inspection Portal
            </Link>
            <Link to="/car-tips" className="text-slate-600 no-underline hover:text-primary">
              Car Tips
            </Link>
            <span className="text-slate-400">
              © {new Date().getFullYear()} Biltronix Automobile
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
