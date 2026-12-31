import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import SiteHeader from '../components/layout/SiteHeader.jsx';
import FloatingWhatsApp from '../components/static/FloatingWhatsApp.jsx';
import { fetchCarTips } from '../lib/sanityClient.js';
import {
  BUSINESS_EMAIL,
  GOOGLE_BOOKING_FORM_URL,
  WHATSAPP_NUMBER,
} from '../lib/contactConfig.js';

const SAVED_TIPS_STORAGE_KEY = 'biltronix_saved_car_tips';
const PREVIEW_WORD_LIMIT = 24;

const FALLBACK_CAR_TIPS = [
  {
    title: 'Preventing ECU & Wiring Harness Corrosion in Humid Climates',
    category: 'Electrical & ECU',
    imageUrl: '/studio/ecu-bench.jpg',
    body: 'Moisture intrusion around engine-bay grommets, cowl drains, and ECU connectors is one of the leading causes of intermittent misfires, CAN-bus communication faults, and no-start conditions.\n\nKeep the windshield cowl tray clear of leaves so rainwater drains cleanly away from the firewall harness. Avoid high-pressure water sprays directly over the ECU housing, fuse box, or ignition coils during engine washes.\n\nIf your dashboard flashes multiple unrelated warning lights after heavy rain, have the module connectors inspected and cleaned with electronics-safe contact cleaner before pin oxidation permanently damages the board.',
  },
  {
    title: 'Recognizing Early Brake Pad, Rotor & Fluid Wear',
    category: 'Brakes & Safety',
    imageUrl: '/studio/store-brakes.jpg',
    body: 'Brake pads rarely fail without warning. High-pitched squealing during light braking, steering wheel vibration on highway deceleration, or a soft pedal that travels deeper than usual all point to overdue brake service.\n\nBeyond pads and rotors, brake fluid is hygroscopic—it absorbs moisture over time, lowering its boiling point and corroding internal ABS valves. Flush and replace brake fluid every 2 years to maintain firm pedal response and protect costly ABS pump modules.',
  },
  {
    title: 'Choosing the Right Synthetic Oil & OEM Filter Interval',
    category: 'Engine Care',
    imageUrl: '/studio/store-motor-oil.jpg',
    body: 'Modern turbocharged and direct-injection engines rely on tight oil passages and variable valve timing solenoids that clog rapidly when low-grade oil breaks down under stop-and-go heat.\n\nAlways match the exact viscosity grade and manufacturer approval spec printed on your oil cap or owner manual, and pair every oil service with a quality OEM-spec filter. In heavy city traffic, changing full-synthetic oil every 7,500–8,000 km prevents timing chain stretch and turbo bearing wear.',
  },
  {
    title: 'Protecting Hybrid & EV High-Voltage Battery Health',
    category: 'Hybrid & Battery',
    imageUrl: '/studio/ev-battery.jpg',
    body: 'High-voltage battery packs are engineered for longevity, provided their cooling system stays unobstructed. Many hybrid sedans draw cabin air through a rear-seat intake vent to cool the traction battery—dust and lint can silently choke that intake filter.\n\nHave the hybrid battery cooling fan and intake filter cleaned during routine servicing, avoid leaving the vehicle parked at 0% state of charge for weeks, and schedule a cell-balance scan if you notice sudden drops in fuel economy or rapid battery bar swings.',
  },
  {
    title: 'Why Car AC Loses Cooling Power in Traffic',
    category: 'AC & Cooling',
    imageUrl: '/studio/ac-repair-car.jpg',
    body: 'When your air conditioning blows cold on the highway but turns warm at traffic lights, the culprit is rarely just low refrigerant. Weak radiator cooling fans, a clogged condenser fin stack, or a failing compressor control valve can spike high-side pressure whenever airflow slows.\n\nReplacing the cabin air filter every 15,000 km and servicing the AC system with proper vacuum evacuation and exact refrigerant weight measurement restores crisp cabin cooling and prevents compressor seizure.',
  },
  {
    title: 'When ADAS Cameras & Radar Sensors Require Recalibration',
    category: 'Electrical & ECU',
    imageUrl: '/studio/adas-calibration.jpg',
    body: 'Forward collision warning, lane-keeping assist, and adaptive cruise control depend on millimeter-precise sensor alignment. Even a 1-degree shift in a windshield camera or bumper radar translates into meters of aiming error down the road.\n\nAlways request static or dynamic ADAS recalibration after a windshield replacement, front bumper repair, suspension ride-height work, or four-wheel alignment so safety interventions trigger accurately.',
  },
  {
    title: 'Keep Engine Air Intake & Throttle Body Clean',
    category: 'Engine Care',
    imageUrl: '/studio/store-air-filter.jpg',
    body: 'Dusty roads load engine air filters far faster than factory ideal-condition schedules assume. A restricted filter forces the engine to work harder, dulls throttle response, and can contaminate the Mass Air Flow (MAF) sensor.\n\nInspect the air filter element at every oil change and replace it whenever pleated grooves appear dark or packed with fine grit. Clean airflow directly improves combustion efficiency and fuel economy.',
  },
  {
    title: 'Diagnosing Parasitic Battery Drain & Alternator Ripple',
    category: 'Electrical & ECU',
    imageUrl: '/studio/electrical-diag-car.jpg',
    body: 'If a healthy 12V battery goes flat overnight after sitting parked, an electronic module may be failing to enter sleep mode—or an aftermarket tracker, dashcam, or stereo may be wired to constant power instead of switched ignition.\n\nRather than repeatedly replacing batteries, a proper oscilloscope and millivolt fuse-drop test pinpoints the exact circuit drawing current without waking up the rest of the vehicle network.',
  },
  {
    title: 'Tire Pressure, Rotation & Alignment Discipline',
    category: 'Maintenance',
    imageUrl: '/studio/hero-sedan.jpg',
    body: 'Check cold tire pressures at least twice a month against the placard inside the driver door jamb—not the maximum pressure molded on the tire sidewall. Under-inflated tires overheat sidewalls, increase stopping distances, and waste fuel.\n\nRotate tires every 8,000–10,000 km and book a four-wheel alignment after hitting deep potholes to prevent feathering, uneven shoulder wear, and premature wheel-bearing noise.',
  },
];

const FALLBACK_STUDIO_POOL = [
  '/studio/engine-bay.jpg',
  '/studio/electrical-diag-car.jpg',
  '/studio/ecu-bench.jpg',
  '/studio/store-brakes.jpg',
  '/studio/store-motor-oil.jpg',
  '/studio/ev-battery.jpg',
  '/studio/ac-repair-car.jpg',
  '/studio/adas-calibration.jpg',
  '/studio/store-air-filter.jpg',
];

function resolveTipImage(tip, index = 0) {
  if (tip?.imageUrl && String(tip.imageUrl).trim()) {
    return String(tip.imageUrl).trim();
  }
  const haystack = `${tip?.category || ''} ${tip?.title || ''} ${tip?.body || ''}`.toLowerCase();
  if (haystack.includes('ecu') || haystack.includes('tcu') || haystack.includes('module')) {
    return '/studio/ecu-bench.jpg';
  }
  if (haystack.includes('adas') || haystack.includes('radar') || haystack.includes('sensor')) {
    return '/studio/adas-calibration.jpg';
  }
  if (haystack.includes('hybrid') || haystack.includes('ev') || haystack.includes('battery')) {
    return '/studio/ev-battery.jpg';
  }
  if (haystack.includes('ac') || haystack.includes('air cond') || haystack.includes('cool')) {
    return '/studio/ac-repair-car.jpg';
  }
  if (haystack.includes('brake') || haystack.includes('safety') || haystack.includes('rotor')) {
    return '/studio/store-brakes.jpg';
  }
  if (haystack.includes('oil') || haystack.includes('lubric')) {
    return '/studio/store-motor-oil.jpg';
  }
  if (haystack.includes('filter') || haystack.includes('intake') || haystack.includes('fuel')) {
    return '/studio/store-air-filter.jpg';
  }
  if (haystack.includes('electr') || haystack.includes('wire') || haystack.includes('scan')) {
    return '/studio/electrical-diag-car.jpg';
  }
  if (haystack.includes('engine') || haystack.includes('warm')) {
    return '/studio/engine-bay.jpg';
  }
  return FALLBACK_STUDIO_POOL[index % FALLBACK_STUDIO_POOL.length];
}

function getTipKey(tip) {
  return String(tip?._id || tip?.title || '').trim().toLowerCase();
}

function estimateReadMinutes(body) {
  const words = String(body || '').trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 140));
}

function trimWords(input, limit = PREVIEW_WORD_LIMIT) {
  const clean = String(input || '').replace(/\s+/g, ' ').trim();
  const words = clean.split(' ').filter(Boolean);
  if (words.length <= limit) return clean;
  return `${words.slice(0, limit).join(' ')}…`;
}

export default function CarTipsPage() {
  const [tips, setTips] = useState([]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [showSavedOnly, setShowSavedOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [selectedTip, setSelectedTip] = useState(null);
  const [savedKeys, setSavedKeys] = useState(() => {
    try {
      const raw = window.localStorage.getItem(SAVED_TIPS_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [heroTilt, setHeroTilt] = useState({ rotateX: 0, rotateY: 0 });

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        const remoteTips = await fetchCarTips(120);
        if (!active) return;
        const source =
          Array.isArray(remoteTips) && remoteTips.length > 0 ? remoteTips : FALLBACK_CAR_TIPS;
        const normalized = source.map((tip, index) => ({
          ...tip,
          category: String(tip.category || 'Maintenance').trim() || 'Maintenance',
          resolvedImage: resolveTipImage(tip, index),
          tipKey: getTipKey(tip) || `tip-${index}`,
          readMinutes: estimateReadMinutes(tip.body),
        }));
        setTips(normalized);
      } catch {
        if (!active) return;
        setTips(
          FALLBACK_CAR_TIPS.map((tip, index) => ({
            ...tip,
            resolvedImage: resolveTipImage(tip, index),
            tipKey: getTipKey(tip) || `tip-${index}`,
            readMinutes: estimateReadMinutes(tip.body),
          }))
        );
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(SAVED_TIPS_STORAGE_KEY, JSON.stringify(savedKeys));
    } catch {
      // ignore localStorage write errors
    }
  }, [savedKeys]);

  useEffect(() => {
    if (!selectedTip) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setSelectedTip(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedTip]);

  const toggleSaved = (tipKey) => {
    setSavedKeys((prev) =>
      prev.includes(tipKey) ? prev.filter((item) => item !== tipKey) : [...prev, tipKey]
    );
  };

  const categories = useMemo(
    () => [
      'All',
      ...Array.from(new Set(tips.map((tip) => String(tip.category || 'Maintenance').trim()).filter(Boolean))),
    ],
    [tips]
  );

  const featuredTip = tips[0] || {
    ...FALLBACK_CAR_TIPS[0],
    resolvedImage: FALLBACK_CAR_TIPS[0].imageUrl,
    tipKey: getTipKey(FALLBACK_CAR_TIPS[0]),
    readMinutes: estimateReadMinutes(FALLBACK_CAR_TIPS[0].body),
  };

  const filteredTips = useMemo(() => {
    const nq = query.trim().toLowerCase();
    return tips.filter((tip) => {
      if (showSavedOnly && !savedKeys.includes(tip.tipKey)) return false;
      const catMatch = category === 'All' || tip.category === category;
      const qMatch =
        !nq ||
        String(tip.title || '').toLowerCase().includes(nq) ||
        String(tip.body || '').toLowerCase().includes(nq) ||
        String(tip.category || '').toLowerCase().includes(nq);
      return catMatch && qMatch;
    });
  }, [category, query, savedKeys, showSavedOnly, tips]);

  const handleStageMouseMove = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - 0.5;
    const y = (event.clientY - rect.top) / rect.height - 0.5;
    setHeroTilt({
      rotateX: Number((-y * 6).toFixed(2)),
      rotateY: Number((x * 7).toFixed(2)),
    });
  };

  const resetStageTilt = () => setHeroTilt({ rotateX: 0, rotateY: 0 });

  const whatsappShareUrl = selectedTip
    ? `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
        `Hello Biltronix, I just read your car tip "${selectedTip.title}" and would like to ask about my vehicle.`
      )}`
    : `https://wa.me/${WHATSAPP_NUMBER}`;

  return (
    <div className="min-h-screen bg-[#f4f7fb] text-slate-900">
      <SiteHeader variant="light" />

      {/* ── Editorial Light Mode Hero ── */}
      <section className="glass-ambient-light relative overflow-hidden border-b border-slate-200/80">
        <div className="relative z-10 w-full px-4 py-12 sm:px-6 lg:px-10 lg:py-16 xl:px-14 2xl:px-20">
          <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Left Copy — Placed Directly on Clean Page Canvas */}
            <div className="lg:col-span-5">
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-brand-copper-dark">
                Biltronix Technical Journal
              </p>

              <h1 className="mt-4 font-heading text-[clamp(2.25rem,3.6vw,3.6rem)] font-bold leading-[1.06] tracking-[-0.03em] text-slate-900">
                Car Care Guides &amp; Technician Advice
              </h1>

              <p className="mt-5 max-w-xl text-base leading-7 text-slate-600">
                Practical preventative maintenance, electrical troubleshooting notes, and vehicle
                longevity guides written by our diagnostic and engineering specialists.
              </p>

              {/* Direct-on-canvas typographic metadata strip */}
              <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2 border-y border-slate-200/90 py-3.5 text-sm text-slate-600">
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {tips.length || FALLBACK_CAR_TIPS.length} Field Guides
                </span>
                <span className="hidden h-3.5 w-px bg-slate-300 sm:inline-block" aria-hidden="true" />
                <span className="font-medium text-slate-700">
                  {Math.max(1, categories.length - 1)} Technical Topics
                </span>
                <span className="hidden h-3.5 w-px bg-slate-300 sm:inline-block" aria-hidden="true" />
                <span className="font-medium text-slate-700">Workshop-Verified</span>
              </div>

              {/* Primary & Secondary CTAs */}
              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <a
                  href="#guides-catalog"
                  className="btn-shimmer inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-3.5 text-sm font-semibold text-white no-underline shadow-[0_10px_26px_rgba(0,31,63,0.18)] transition hover:-translate-y-0.5 hover:bg-brand-navy-deep whitespace-nowrap"
                >
                  Browse All Guides
                  <i className="fas fa-arrow-down text-xs" aria-hidden="true" />
                </a>

                <a
                  href={GOOGLE_BOOKING_FORM_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3.5 text-sm font-semibold text-slate-800 no-underline transition hover:-translate-y-0.5 hover:border-primary hover:text-primary whitespace-nowrap"
                >
                  Book a Diagnostic
                  <i className="fas fa-arrow-up-right-from-square text-xs" aria-hidden="true" />
                </a>
              </div>
            </div>

            {/* Right Column — Featured Guide 3D Spotlight Stage */}
            <div
              className="lg:col-span-7"
              onMouseMove={handleStageMouseMove}
              onMouseLeave={resetStageTilt}
            >
              <article
                onClick={() => setSelectedTip(featuredTip)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && setSelectedTip(featuredTip)}
                className="group relative cursor-pointer overflow-hidden rounded-3xl border border-white/80 bg-white shadow-[0_24px_64px_rgba(15,23,42,0.12)] transition-transform duration-300 ease-out"
                style={{
                  transform: `perspective(1100px) rotateX(${heroTilt.rotateX}deg) rotateY(${heroTilt.rotateY}deg)`,
                }}
              >
                <div className="relative min-h-[340px] w-full overflow-hidden bg-slate-900 sm:min-h-0 sm:aspect-[16/10]">
                  <img
                    src={featuredTip.resolvedImage}
                    alt={featuredTip.title}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition duration-700 group-hover:scale-[1.04]"
                  />
                  <div
                    className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/65 to-slate-950/15"
                    aria-hidden="true"
                  />

                  {/* Bottom editorial caption directly over dark scrim */}
                  <div className="absolute inset-x-0 bottom-0 p-5 sm:p-8">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-copper-light sm:text-xs sm:tracking-[0.2em]">
                      Featured Guide &middot; {featuredTip.category} &middot;{' '}
                      <span className="tabular-nums">{featuredTip.readMinutes} min read</span>
                    </p>
                    <h2 className="mt-2 max-w-2xl font-heading text-xl font-bold leading-snug text-white sm:mt-2.5 sm:text-3xl">
                      {featuredTip.title}
                    </h2>
                    <p className="mt-2 line-clamp-2 max-w-2xl text-xs leading-relaxed text-slate-200/95 sm:mt-2.5 sm:line-clamp-3 sm:text-sm">
                      {trimWords(featuredTip.body, 22)}
                    </p>
                    <div className="mt-3.5 inline-flex items-center gap-2 text-xs font-semibold text-white sm:mt-4 sm:text-sm">
                      Read Featured Guide
                      <i
                        className="fas fa-arrow-right text-xs transition-transform group-hover:translate-x-1"
                        aria-hidden="true"
                      />
                    </div>
                  </div>
                </div>
              </article>
            </div>
          </div>
        </div>
      </section>

      {/* ── Filter Bar + Guides Grid ── */}
      <main id="guides-catalog" className="w-full px-4 py-12 sm:px-6 lg:px-10 lg:py-16 xl:px-14 2xl:px-20">
        {/* Toolbar */}
        <div className="glass-surface-light mb-10 flex flex-col gap-4 rounded-2xl p-4 lg:flex-row lg:items-center lg:justify-between">
          {/* Category Segment Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            {categories.map((item) => {
              const active = !showSavedOnly && category === item;
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => {
                    setShowSavedOnly(false);
                    setCategory(item);
                  }}
                  className={`rounded-xl px-4 py-2 text-sm font-semibold transition whitespace-nowrap ${
                    active
                      ? 'bg-primary text-white shadow-[0_8px_20px_rgba(0,31,63,0.18)]'
                      : 'border border-slate-200/80 bg-white/80 text-slate-600 hover:border-slate-300 hover:text-slate-900'
                  }`}
                >
                  {item}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setShowSavedOnly((prev) => !prev)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition whitespace-nowrap ${
                showSavedOnly
                  ? 'bg-brand-copper text-slate-950 shadow-sm'
                  : 'border border-slate-200/80 bg-white/80 text-slate-600 hover:border-slate-300 hover:text-slate-900'
              }`}
            >
              <i className={`fa${showSavedOnly ? 's' : 'r'} fa-bookmark text-xs`} aria-hidden="true" />
              Saved
              <span className="font-mono text-xs tabular-nums">({savedKeys.length})</span>
            </button>
          </div>

          {/* Search Input */}
          <div className="flex w-full items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 lg:w-80">
            <i className="fas fa-search text-xs text-slate-400" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search ECU, brakes, oil, AC…"
              className="w-full border-0 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
              aria-label="Search car care guides"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="text-xs font-semibold text-slate-400 hover:text-slate-700"
                aria-label="Clear search"
              >
                <i className="fas fa-times" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Results Meta */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-heading text-2xl font-bold tracking-tight text-slate-900">
              {showSavedOnly
                ? 'Saved Reading List'
                : category === 'All'
                  ? 'All Technical Guides'
                  : `${category} Guides`}
            </h2>
            <p className="mt-1 text-sm text-slate-500 tabular-nums">
              Showing {filteredTips.length} {filteredTips.length === 1 ? 'guide' : 'guides'}
              {query.trim() ? ` matching “${query.trim()}”` : ''}
            </p>
          </div>
        </div>

        {/* Content States */}
        {loading ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((item) => (
              <div
                key={item}
                className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm"
              >
                <div className="aspect-[16/10] w-full animate-pulse rounded-xl bg-slate-200/70" />
                <div className="mt-4 h-3 w-24 animate-pulse rounded bg-slate-200/70" />
                <div className="mt-3 h-5 w-4/5 animate-pulse rounded bg-slate-200/80" />
                <div className="mt-2 h-4 w-full animate-pulse rounded bg-slate-100" />
                <div className="mt-1.5 h-4 w-2/3 animate-pulse rounded bg-slate-100" />
              </div>
            ))}
          </div>
        ) : filteredTips.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
              <i className="fas fa-book-open" aria-hidden="true" />
            </div>
            <h3 className="font-heading text-lg font-semibold text-slate-900">
              {showSavedOnly ? 'No saved guides yet' : 'No matching guides found'}
            </h3>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">
              {showSavedOnly
                ? 'Bookmark any guide using the ribbon icon on a card so you can reference it later.'
                : 'Try clearing your search filter or switching back to all technical categories.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setCategory('All');
                setShowSavedOnly(false);
              }}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-navy-deep"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
            {filteredTips.map((tip, index) => {
              const isSaved = savedKeys.includes(tip.tipKey);
              return (
                <article
                  key={`${tip.tipKey}-${index}`}
                  onClick={() => setSelectedTip(tip)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => e.key === 'Enter' && setSelectedTip(tip)}
                  aria-label={`Read guide: ${tip.title}`}
                  className="group flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_8px_24px_rgba(15,23,42,0.04)] transition duration-300 hover:-translate-y-1 hover:border-slate-300 hover:shadow-[0_18px_40px_rgba(15,23,42,0.09)]"
                >
                  {/* Clean Photo Frame — No Pill Clutter */}
                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100">
                    <img
                      src={tip.resolvedImage}
                      alt={tip.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.04]"
                    />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSaved(tip.tipKey);
                      }}
                      aria-label={isSaved ? `Remove ${tip.title} from saved` : `Save ${tip.title}`}
                      className={`absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-xl backdrop-blur-md transition ${
                        isSaved
                          ? 'bg-primary text-white shadow-md'
                          : 'bg-white/90 text-slate-700 hover:bg-white hover:text-primary'
                      }`}
                    >
                      <i className={`fa${isSaved ? 's' : 'r'} fa-bookmark text-xs`} aria-hidden="true" />
                    </button>
                  </div>

                  {/* Editorial Card Body */}
                  <div className="flex flex-1 flex-col p-6">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-brand-copper-dark">
                      <span>{tip.category}</span>
                      <span className="text-slate-300" aria-hidden="true">&middot;</span>
                      <span className="font-mono font-medium text-slate-500 tabular-nums">
                        {tip.readMinutes} min read
                      </span>
                    </div>

                    <h3 className="mt-2.5 font-heading text-lg font-bold leading-snug text-slate-900 transition-colors group-hover:text-primary">
                      {tip.title || 'Untitled Guide'}
                    </h3>

                    <p className="mt-2.5 flex-1 text-sm leading-relaxed text-slate-600">
                      {trimWords(tip.body, PREVIEW_WORD_LIMIT)}
                    </p>

                    <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 text-sm font-semibold text-primary">
                      <span>Read Full Guide</span>
                      <i
                        className="fas fa-arrow-right text-xs transition-transform group-hover:translate-x-1"
                        aria-hidden="true"
                      />
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Bottom Workshop Consultation Banner */}
        <section className="mt-16 overflow-hidden rounded-3xl border border-slate-200/90 bg-white p-8 shadow-[0_14px_40px_rgba(15,23,42,0.05)] sm:p-10">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-copper-dark">
                Need Hands-On Diagnostics?
              </p>
              <h2 className="mt-2 font-heading text-2xl font-bold text-slate-900 sm:text-3xl">
                Not sure what warning light or symptom your car is showing?
              </h2>
              <p className="mt-2.5 text-sm leading-7 text-slate-600">
                Book a full OEM-level diagnostic scan or pre-purchase inspection with Biltronix
                engineers. Open Mon – Sat, 9:00 AM – 6:00 PM.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <a
                href={GOOGLE_BOOKING_FORM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-shimmer inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-3.5 text-sm font-semibold text-white no-underline shadow-[0_10px_24px_rgba(0,31,63,0.18)] transition hover:bg-brand-navy-deep whitespace-nowrap"
              >
                Book an Appointment
                <i className="fas fa-arrow-up-right-from-square text-xs" aria-hidden="true" />
              </a>
              <Link
                to="/inspection-app"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3.5 text-sm font-semibold text-slate-800 no-underline transition hover:border-primary hover:text-primary whitespace-nowrap"
              >
                Inspection Portal
              </Link>
            </div>
          </div>
        </section>
      </main>

      <FloatingWhatsApp />

      {/* ── Article Reader Modal ── */}
      {selectedTip && (
        <div
          className="fixed inset-0 z-[150] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          onClick={() => setSelectedTip(null)}
          role="dialog"
          aria-modal="true"
          aria-label={selectedTip.title}
        >
          <div
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Cover Image */}
            <div className="relative aspect-[16/9] w-full overflow-hidden bg-slate-100">
              <img
                src={selectedTip.resolvedImage}
                alt={selectedTip.title}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              <button
                type="button"
                onClick={() => setSelectedTip(null)}
                aria-label="Close article"
                className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-xl bg-white/95 text-slate-700 shadow-md transition hover:bg-white hover:text-slate-950"
              >
                <i className="fas fa-times" aria-hidden="true" />
              </button>
            </div>

            {/* Article Body */}
            <div className="p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-brand-copper-dark">
                  <span>{selectedTip.category}</span>
                  <span className="text-slate-300" aria-hidden="true">&middot;</span>
                  <span className="font-mono text-slate-500 tabular-nums">
                    {selectedTip.readMinutes} min read
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleSaved(selectedTip.tipKey)}
                    className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                      savedKeys.includes(selectedTip.tipKey)
                        ? 'border-primary bg-primary text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-primary hover:text-primary'
                    }`}
                  >
                    <i
                      className={`fa${savedKeys.includes(selectedTip.tipKey) ? 's' : 'r'} fa-bookmark`}
                      aria-hidden="true"
                    />
                    {savedKeys.includes(selectedTip.tipKey) ? 'Saved' : 'Save Guide'}
                  </button>
                  <a
                    href={whatsappShareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 no-underline transition hover:border-emerald-600 hover:text-emerald-700"
                  >
                    <i className="fab fa-whatsapp text-sm text-emerald-600" aria-hidden="true" />
                    Ask a Technician
                  </a>
                </div>
              </div>

              <h2 className="mt-4 font-heading text-2xl font-bold leading-tight text-slate-900 sm:text-3xl">
                {selectedTip.title || 'Untitled Guide'}
              </h2>

              <div className="mt-5 space-y-4 text-[15px] leading-8 text-slate-600">
                {String(selectedTip.body || 'No content available.')
                  .split(/\n+/)
                  .filter(Boolean)
                  .map((paragraph, idx) => (
                    <p key={idx}>{paragraph}</p>
                  ))}
              </div>

              {/* Action Footer */}
              <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-6">
                <a
                  href={GOOGLE_BOOKING_FORM_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-white no-underline transition hover:bg-brand-navy-deep"
                >
                  Book a Service Check
                  <i className="fas fa-arrow-up-right-from-square text-xs" aria-hidden="true" />
                </a>
                <button
                  type="button"
                  onClick={() => setSelectedTip(null)}
                  className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 hover:text-slate-950"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Consistent Full-Width Light Footer ── */}
      <footer className="border-t border-slate-200/80 bg-white py-10 text-sm text-slate-500">
        <div className="flex w-full flex-col gap-6 px-4 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-10 xl:px-14 2xl:px-20">
          <div>
            <p className="font-heading text-base font-bold tracking-[0.14em] text-primary">
              BILTRONIX AUTOMOBILE
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Mon – Sat, 9:00 AM – 6:00 PM &middot; {BUSINESS_EMAIL}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-slate-600">
            <Link to="/" className="no-underline hover:text-primary">
              Repairs
            </Link>
            <Link to="/sales" className="no-underline hover:text-primary">
              Store
            </Link>
            <Link to="/inspection-app" className="no-underline hover:text-primary">
              Inspection Portal
            </Link>
            <a
              href={GOOGLE_BOOKING_FORM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="no-underline hover:text-primary"
            >
              Book Appointment
            </a>
            <span className="text-slate-400">
              © {new Date().getFullYear()} Biltronix Automobile
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
