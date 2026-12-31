import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { GOOGLE_BOOKING_FORM_URL, WHATSAPP_NUMBER } from '../../lib/contactConfig.js';

function formatNaira(amount) {
  if (!amount || amount <= 0) return 'Custom Quote';
  const rounded = Math.round(amount / 5000) * 5000;
  return `₦${rounded === 0 ? amount.toLocaleString('en-NG') : rounded.toLocaleString('en-NG')}`;
}

function getShortServiceLabel(service) {
  const shortMap = {
    '01': 'ECU / TCU',
    '02': 'Hybrid & EV',
    '03': 'ADAS',
    '04': 'Electrical',
    '05': 'Engine Bay',
    '06': 'AC Service',
    '07': 'Upgrades',
    '08': 'Language',
    '09': 'Inspection',
    '10': 'Training',
    '11': 'Advisory',
  };
  return shortMap[service.number] || service.title.split(' ').slice(0, 2).join(' ');
}

export default function InteractiveServicesSection({
  services,
  categories,
  onInspect3D,
}) {
  const [activeCategory, setActiveCategory] = useState('All Services');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState('cards');
  const [selectedNumber, setSelectedNumber] = useState(services[0]?.number || '01');
  const [estimateNumbers, setEstimateNumbers] = useState([]);
  const [macroZoom, setMacroZoom] = useState(1.04);
  const [mobileShowAll, setMobileShowAll] = useState(false);
  const [mobileExpandedNumber, setMobileExpandedNumber] = useState(null);

  const sectionRef = useRef(null);
  const stageRef = useRef(null);
  const parallaxRef = useRef(null);
  const sheenRef = useRef(null);
  const chapterRefs = useRef([]);
  const spotlightRef = useRef(null);
  const suppressScrollSyncUntilRef = useRef(0);

  // Smooth damped 3D depth parallax (pointer + scroll depth)
  const motionRef = useRef({
    targetRx: 0,
    targetRy: 0,
    curRx: 0,
    curRy: 0,
    scrollShiftY: 0,
    targetShiftY: 0,
    sheenX: 50,
    sheenY: 50,
    hovered: false,
  });

  const filteredServices = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return services.filter((item) => {
      const matchesCat = activeCategory === 'All Services' || item.category === activeCategory;
      const matchesQuery =
        !query ||
        item.title.toLowerCase().includes(query) ||
        item.scope.toLowerCase().includes(query) ||
        item.description.toLowerCase().includes(query) ||
        item.price.toLowerCase().includes(query);
      return matchesCat && matchesQuery;
    });
  }, [services, activeCategory, searchQuery]);

  // Keep selectedNumber valid whenever filters narrow the list
  useEffect(() => {
    if (filteredServices.length === 0) return;
    const stillVisible = filteredServices.some((s) => s.number === selectedNumber);
    if (!stillVisible) {
      setSelectedNumber(filteredServices[0].number);
    }
  }, [filteredServices, selectedNumber]);

  const selectedService =
    filteredServices.find((s) => s.number === selectedNumber) ||
    services.find((s) => s.number === selectedNumber) ||
    filteredServices[0] ||
    services[0];

  const activeStageIndex = Math.max(
    0,
    filteredServices.findIndex((s) => s.number === selectedService?.number)
  );

  // Smooth pointer + scroll 3D parallax animation loop for the sticky stage
  useEffect(() => {
    if (viewMode !== 'cards') return undefined;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return undefined;

    let rafId = 0;
    const animate = () => {
      const m = motionRef.current;
      m.curRx += (m.targetRx - m.curRx) * 0.08;
      m.curRy += (m.targetRy - m.curRy) * 0.08;
      m.scrollShiftY += (m.targetShiftY - m.scrollShiftY) * 0.08;

      if (parallaxRef.current) {
        parallaxRef.current.style.transform = `perspective(1500px) rotateX(${m.curRx.toFixed(
          3
        )}deg) rotateY(${m.curRy.toFixed(3)}deg) translate3d(0, ${m.scrollShiftY.toFixed(
          2
        )}px, 0)`;
      }
      if (sheenRef.current) {
        sheenRef.current.style.background = `radial-gradient(640px circle at ${m.sheenX.toFixed(
          1
        )}% ${m.sheenY.toFixed(1)}%, rgba(255,255,255,0.24), transparent 58%)`;
        sheenRef.current.style.opacity = m.hovered ? '1' : '0';
      }

      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(rafId);
  }, [viewMode]);

  // Scroll choreography: activates chapters naturally as user scrolls step by step
  useEffect(() => {
    if (viewMode !== 'cards') return undefined;
    const nodes = chapterRefs.current.slice(0, filteredServices.length).filter(Boolean);
    if (!nodes.length || typeof window === 'undefined' || !('IntersectionObserver' in window)) {
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (Date.now() < suppressScrollSyncUntilRef.current) return;
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const serviceNum = entry.target.getAttribute('data-service-number');
            if (serviceNum) setSelectedNumber(serviceNum);
          }
        });
      },
      { rootMargin: '-30% 0px -38% 0px', threshold: 0.2 }
    );

    nodes.forEach((node) => observer.observe(node));

    const onScroll = () => {
      const el = sectionRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const total = Math.max(1, rect.height - window.innerHeight * 0.4);
      const ratio = Math.min(1, Math.max(0, -rect.top / total));
      motionRef.current.targetShiftY = (ratio - 0.5) * -18;
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', onScroll);
    };
  }, [viewMode, filteredServices]);

  const handleStagePointerMove = (e) => {
    const el = stageRef.current;
    if (!el || e.pointerType !== 'mouse') return;
    const rect = el.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    motionRef.current.targetRx = (0.5 - ny) * 6;
    motionRef.current.targetRy = (nx - 0.5) * 7.5;
    motionRef.current.sheenX = nx * 100;
    motionRef.current.sheenY = ny * 100;
    motionRef.current.hovered = true;
  };

  const handleStagePointerLeave = () => {
    motionRef.current.targetRx = 0;
    motionRef.current.targetRy = 0;
    motionRef.current.hovered = false;
  };

  const estimateItems = useMemo(
    () => services.filter((s) => estimateNumbers.includes(s.number)),
    [services, estimateNumbers]
  );

  const estimateSummary = useMemo(() => {
    const priced = estimateItems.filter((s) => s.baseMin > 0);
    const totalBase = priced.reduce((sum, s) => sum + s.baseMin, 0);
    const hasCustom = estimateItems.some((s) => !s.baseMin);
    return { totalBase, hasCustom, count: estimateItems.length };
  }, [estimateItems]);

  const toggleEstimateItem = (number) => {
    setEstimateNumbers((prev) =>
      prev.includes(number) ? prev.filter((n) => n !== number) : [...prev, number]
    );
  };

  const handleSelectService = (service, scrollToDetails = false) => {
    if (!service) return;
    if (scrollToDetails) {
      // Prevent IntersectionObserver from overriding selection while smooth-scrolling down to specs
      suppressScrollSyncUntilRef.current = Date.now() + 1400;
    } else {
      suppressScrollSyncUntilRef.current = Date.now() + 500;
    }
    setSelectedNumber(service.number);
    if (scrollToDetails) {
      requestAnimationFrame(() => {
        spotlightRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    }
  };

  const handleSelectStageTab = (service, idx) => {
    suppressScrollSyncUntilRef.current = Date.now() + 1000;
    setSelectedNumber(service.number);
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(min-width: 1024px)').matches &&
      chapterRefs.current[idx]
    ) {
      chapterRefs.current[idx].scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const handleStepStage = (delta) => {
    if (filteredServices.length <= 1) return;
    const nextIdx = (activeStageIndex + delta + filteredServices.length) % filteredServices.length;
    handleSelectStageTab(filteredServices[nextIdx], nextIdx);
  };

  const whatsappEstimateUrl = useMemo(() => {
    const lines = estimateItems.map((s) => `• ${s.title} (${s.price})`);
    const msg = `Hello Biltronix, I built a service estimate on your website:\n${lines.join('\n')}${
      estimateSummary.totalBase > 0
        ? `\nEstimated Starting Total: From ${formatNaira(estimateSummary.totalBase)}`
        : ''
    }\nPlease confirm availability and quote.`;
    return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`;
  }, [estimateItems, estimateSummary]);

  return (
    <section
      id="repairs"
      ref={sectionRef}
      aria-label="Workshop Services and Starting Rates"
      className="relative w-full scroll-mt-24 border-y border-white/90 bg-white/65 py-10 sm:py-14 lg:py-24"
    >
      <div className="w-full px-4 sm:px-6 lg:px-10 xl:px-14 2xl:px-20">
        {/* Full-Width Editorial Header + Search & View Switcher */}
        <div className="mb-5 flex flex-col gap-4 sm:mb-8 lg:mb-10 lg:flex-row lg:items-end lg:justify-between lg:gap-6">
          <div className="max-w-3xl">
            <p className="m-0 mb-1.5 text-xs font-semibold tracking-wider text-brand-copper-dark lg:mb-2">
              Workshop Services &amp; Starting Rates
            </p>
            <h2 className="m-0 font-heading text-2xl font-bold tracking-tight text-slate-900 sm:text-4xl lg:text-5xl [text-wrap:balance]">
              Specialized Repair, Calibration &amp; Technical Services
            </h2>
            <p className="m-0 mt-2 text-sm leading-relaxed text-slate-600 lg:mt-3 lg:text-base">
              <span className="lg:hidden">
                Tap any service to view deliverables, estimate rates, or book directly.
              </span>
              <span className="hidden lg:inline">
                Scroll step by step through our 11 specialist workshop divisions to inspect each bay,
                zoom into the equipment, build a multi-service estimate, or click View Specs for full
                deliverables.
              </span>
            </p>
          </div>

          {/* Search + View Toggle */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 sm:w-72 sm:flex-none">
              <i
                className="fas fa-search pointer-events-none absolute left-3.5 top-1/2 z-10 -translate-y-1/2 text-xs text-slate-400"
                aria-hidden="true"
              ></i>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ECU, ADAS, battery, AC..."
                aria-label="Search workshop services"
                className="glass-input-light w-full rounded-xl py-2.5 pl-9 pr-8 text-xs font-medium outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-700"
                >
                  <i className="fas fa-times" aria-hidden="true"></i>
                </button>
              )}
            </div>

            <div
              className="glass-surface-light hidden rounded-xl p-1 lg:inline-flex"
              role="group"
              aria-label="Switch services layout"
            >
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all duration-200 whitespace-nowrap shrink-0 ${
                  viewMode === 'cards'
                    ? 'bg-primary text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Step-by-Step
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all duration-200 whitespace-nowrap shrink-0 ${
                  viewMode === 'table'
                    ? 'bg-primary text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Rate Card
              </button>
            </div>
          </div>
        </div>

        {/* Interactive Category Tabs (single-row swipe strip on mobile) */}
        <div className="mb-5 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-4 lg:mb-10">
          <div
            className="glass-surface-light flex max-w-full flex-nowrap items-center gap-1 overflow-x-auto rounded-xl p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:flex-wrap"
            role="tablist"
            aria-label="Filter workshop services by category"
          >
            {categories.map((category) => (
              <button
                key={category}
                type="button"
                role="tab"
                aria-selected={activeCategory === category}
                onClick={() => {
                  setActiveCategory(category);
                  setMobileExpandedNumber(null);
                }}
                className={`rounded-lg px-3 py-2 text-xs font-semibold transition-all duration-200 active:scale-[0.98] whitespace-nowrap shrink-0 sm:px-3.5 ${
                  activeCategory === category
                    ? 'bg-primary text-white shadow-sm'
                    : 'text-slate-600 hover:bg-white/80 hover:text-slate-900'
                }`}
              >
                {category}
              </button>
            ))}
          </div>
          <p className="m-0 font-mono text-xs font-medium text-slate-500 tabular-nums">
            Showing {filteredServices.length} of {services.length} services
          </p>
        </div>

        {/* Live Multi-Service Estimate Builder Bar */}
        {estimateSummary.count > 0 && (
          <div className="animate-spotlight glass-surface-light mb-8 rounded-2xl border-primary/30 p-5 sm:p-6">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-xs font-bold text-primary">
                    Your Custom Estimate ({estimateSummary.count}{' '}
                    {estimateSummary.count === 1 ? 'service' : 'services'})
                  </span>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                    {estimateSummary.totalBase > 0
                      ? `From ${formatNaira(estimateSummary.totalBase)}${
                          estimateSummary.hasCustom ? ' + Consultation' : ''
                        }`
                      : 'Custom Consultation'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                  {estimateItems.map((item) => (
                    <button
                      key={`est-${item.number}`}
                      type="button"
                      onClick={() => toggleEstimateItem(item.number)}
                      className="inline-flex items-center gap-1.5 font-medium text-slate-700 transition-colors hover:text-error"
                      title="Click to remove from estimate"
                    >
                      <span>{item.title}</span>
                      <span className="text-slate-400">×</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <a
                  href={GOOGLE_BOOKING_FORM_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-shimmer inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2 text-xs font-bold text-white no-underline transition-all hover:-translate-y-0.5 hover:bg-brand-navy-deep whitespace-nowrap shrink-0"
                >
                  Book Selected ({estimateSummary.count})
                  <i className="fas fa-arrow-right text-[10px]" aria-hidden="true"></i>
                </a>
                <a
                  href={whatsappEstimateUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="glass-tile-light inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-slate-800 no-underline whitespace-nowrap shrink-0"
                >
                  <i className="fab fa-whatsapp text-sm text-emerald-600" aria-hidden="true"></i>
                  Send via WhatsApp
                </a>
                <button
                  type="button"
                  onClick={() => setEstimateNumbers([])}
                  className="px-2.5 py-2 text-xs font-semibold text-slate-500 hover:text-slate-900 whitespace-nowrap shrink-0"
                >
                  Clear
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Services Showcase: Step-by-Step Sticky Stage OR Compact Rate Card */}
        {filteredServices.length === 0 ? (
          <div className="glass-surface-light rounded-2xl border-dashed p-10 text-center">
            <p className="m-0 text-sm font-semibold text-slate-900">
              No services match “{searchQuery}”.
            </p>
            <p className="m-0 mt-1 text-xs text-slate-500">
              Try clearing your search or selecting All Services.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setActiveCategory('All Services');
              }}
              className="mt-4 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white whitespace-nowrap"
            >
              Show All {services.length} Services
            </button>
          </div>
        ) : viewMode === 'cards' ? (
          <>
            {/* Compact Mobile Visual Service Cards (each service paired with its own photo) */}
            <div className="lg:hidden">
              {(() => {
                const isFiltering = activeCategory !== 'All Services' || searchQuery.trim().length > 0;
                const MOBILE_PREVIEW_COUNT = 6;
                const visibleMobileServices =
                  mobileShowAll || isFiltering
                    ? filteredServices
                    : filteredServices.slice(0, MOBILE_PREVIEW_COUNT);
                const hiddenCount = filteredServices.length - visibleMobileServices.length;

                return (
                  <>
                    <div className="space-y-3">
                      {visibleMobileServices.map((service) => {
                        const isExpanded = mobileExpandedNumber === service.number;
                        const isInEstimate = estimateNumbers.includes(service.number);
                        return (
                          <article
                            key={`mob-${service.number}`}
                            className={`overflow-hidden rounded-2xl border bg-white/95 shadow-[0_6px_20px_rgba(15,23,42,0.05)] transition-all duration-200 ${
                              isExpanded
                                ? 'border-brand-copper/70 shadow-[0_14px_30px_rgba(0,31,63,0.1)]'
                                : 'border-slate-200/80'
                            }`}
                          >
                            <div
                              role="button"
                              tabIndex={0}
                              aria-expanded={isExpanded}
                              onClick={() => {
                                setSelectedNumber(service.number);
                                setMobileExpandedNumber((prev) =>
                                  prev === service.number ? null : service.number
                                );
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  setSelectedNumber(service.number);
                                  setMobileExpandedNumber((prev) =>
                                    prev === service.number ? null : service.number
                                  );
                                }
                              }}
                              className="flex cursor-pointer items-center gap-3 p-2.5"
                            >
                              {/* Paired Workshop Thumbnail */}
                              <div className="relative h-20 w-24 shrink-0 overflow-hidden rounded-xl bg-slate-900">
                                <img
                                  src={service.image}
                                  alt={service.title}
                                  loading="lazy"
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full object-cover"
                                />
                                <span className="absolute left-1.5 top-1.5 rounded bg-slate-950/75 px-1.5 py-0.5 font-mono text-[10px] font-bold text-brand-copper-light backdrop-blur-sm tabular-nums">
                                  {service.number}
                                </span>
                              </div>

                              {/* Compact Title, Rate & Turnaround */}
                              <div className="min-w-0 flex-1 py-0.5">
                                <h3 className="m-0 line-clamp-2 font-heading text-[15px] font-bold leading-snug text-slate-900">
                                  {service.title}
                                </h3>
                                <p className="m-0 mt-1 font-mono text-xs font-bold text-primary tabular-nums">
                                  {service.price}
                                </p>
                                <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                                  <span className="truncate">Est. {service.turnaround}</span>
                                  <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-brand-copper-dark">
                                    {isExpanded ? 'Less' : 'Details'}
                                    <i
                                      className={`fas fa-chevron-down text-[9px] transition-transform duration-200 ${
                                        isExpanded ? 'rotate-180' : ''
                                      }`}
                                      aria-hidden="true"
                                    />
                                  </span>
                                </div>
                              </div>
                            </div>

                            {/* Inline Expandable Summary & Actions */}
                            {isExpanded && (
                              <div className="border-t border-slate-200/75 bg-slate-50/70 px-3.5 py-3">
                                <p className="m-0 text-xs leading-relaxed text-slate-600">
                                  {service.description}
                                </p>

                                <ul className="m-0 mt-2.5 space-y-1.5 p-0 list-none">
                                  {service.deliverables.slice(0, 3).map((spec) => (
                                    <li
                                      key={spec}
                                      className="flex items-start gap-2 text-[11px] font-medium text-slate-700"
                                    >
                                      <i
                                        className="fas fa-check mt-0.5 text-[9px] text-brand-copper-dark"
                                        aria-hidden="true"
                                      />
                                      <span>{spec}</span>
                                    </li>
                                  ))}
                                </ul>

                                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-200/70 pt-3">
                                  <a
                                    href={GOOGLE_BOOKING_FORM_URL}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-bold text-white no-underline transition-colors active:scale-[0.98] whitespace-nowrap"
                                  >
                                    Book Service
                                    <i className="fas fa-arrow-right text-[9px]" aria-hidden="true" />
                                  </a>

                                  <button
                                    type="button"
                                    onClick={() => toggleEstimateItem(service.number)}
                                    className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-all active:scale-[0.98] whitespace-nowrap ${
                                      isInEstimate
                                        ? 'border-brand-copper bg-brand-copper text-slate-950'
                                        : 'border-slate-300 bg-white text-slate-800'
                                    }`}
                                  >
                                    <i
                                      className={`fas ${isInEstimate ? 'fa-check' : 'fa-plus'} text-[9px]`}
                                      aria-hidden="true"
                                    />
                                    {isInEstimate ? 'Added' : 'Estimate'}
                                  </button>

                                  {service.portalLink && (
                                    <Link
                                      to={service.portalLink}
                                      className="inline-flex min-h-[40px] w-full items-center justify-center rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-primary no-underline"
                                    >
                                      Open Inspection Portal →
                                    </Link>
                                  )}
                                </div>
                              </div>
                            )}
                          </article>
                        );
                      })}
                    </div>

                    {!isFiltering && filteredServices.length > MOBILE_PREVIEW_COUNT && (
                      <button
                        type="button"
                        onClick={() => setMobileShowAll((prev) => !prev)}
                        className="mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-xs font-bold text-primary shadow-sm transition-colors active:scale-[0.99]"
                      >
                        {mobileShowAll
                          ? 'Show fewer services'
                          : `Show ${hiddenCount} more services (${filteredServices.length} total)`}
                        <i
                          className={`fas fa-chevron-down text-[10px] transition-transform duration-200 ${
                            mobileShowAll ? 'rotate-180' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                    )}
                  </>
                );
              })()}
            </div>

            {/* Desktop Sticky Photorealistic Cinema Stage + Scroll Chapters */}
            <div className="hidden items-start gap-8 lg:grid lg:grid-cols-12 lg:gap-10">
              {/* Sticky Photorealistic 3D-Parallax Cinema Stage (Right Column on Desktop) */}
              <div className="order-1 lg:order-2 lg:sticky lg:top-24 lg:col-span-7">
              <div
                ref={stageRef}
                onPointerMove={handleStagePointerMove}
                onPointerLeave={handleStagePointerLeave}
                className="relative h-[400px] w-full overflow-hidden rounded-3xl border border-white/95 bg-[#eef3fa] shadow-[0_28px_70px_rgba(15,23,42,0.1)] sm:h-[490px] lg:h-[calc(100vh-130px)] lg:min-h-[540px] lg:max-h-[720px]"
              >
                {/* 3D Tilt & Scroll-Depth Image Layer */}
                <div
                  ref={parallaxRef}
                  className="absolute -inset-4 will-change-transform"
                  style={{ transformStyle: 'preserve-3d' }}
                >
                  {filteredServices.map((srv) => {
                    const isCurrent = srv.number === selectedService?.number;
                    return (
                      <div
                        key={`stage-${srv.number}`}
                        aria-hidden={!isCurrent}
                        className={`absolute inset-0 bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 transition-all duration-700 ease-out ${
                          isCurrent ? 'z-[2] opacity-100' : 'pointer-events-none z-[1] opacity-0'
                        }`}
                      >
                        <img
                          src={srv.image}
                          alt={srv.title}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover transition-transform duration-700 ease-out"
                          style={{
                            transform: isCurrent
                              ? `scale(${macroZoom})`
                              : `scale(${macroZoom + 0.08})`,
                          }}
                        />
                      </div>
                    );
                  })}
                </div>

                {/* Subtle bottom scrim for frosted dock legibility */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-[3] bg-gradient-to-t from-slate-950/65 via-transparent to-slate-950/15"
                />

                {/* Pointer specular sheen */}
                <div
                  ref={sheenRef}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-[4] opacity-0 transition-opacity duration-300"
                />

                {/* Quiet Top-Left Active Service Label & Top-Right Starting Rate */}
                {selectedService && (
                  <div className="pointer-events-none absolute left-4 right-4 top-4 z-10 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex max-w-[75%] items-center gap-2.5 rounded-xl border border-white/85 bg-white/90 px-3.5 py-2 shadow-sm backdrop-blur-md">
                      <span className="font-mono text-xs font-bold text-brand-copper-dark tabular-nums shrink-0">
                        {selectedService.number}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">/</span>
                      <span className="truncate text-xs font-semibold text-slate-900">
                        {selectedService.title}
                      </span>
                    </div>

                    <div className="rounded-xl border border-white/85 bg-white/90 px-3 py-2 font-mono text-xs font-bold text-primary shadow-sm backdrop-blur-md tabular-nums">
                      {selectedService.price}
                    </div>
                  </div>
                )}

                {/* Frosted Glass Bottom Control Dock */}
                <div className="absolute bottom-4 left-4 right-4 z-10 rounded-2xl border border-white/85 bg-white/90 p-3.5 shadow-[0_18px_40px_rgba(15,23,42,0.16)] backdrop-blur-xl">
                  <div className="flex flex-col gap-3">
                    {/* Scrollable Service Step Tabs + Prev/Next */}
                    <div className="flex items-center gap-2">
                      {filteredServices.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleStepStage(-1)}
                          aria-label="Previous service"
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs text-slate-700 transition-colors hover:bg-slate-200 hover:text-slate-950"
                        >
                          <i className="fas fa-chevron-left" aria-hidden="true"></i>
                        </button>
                      )}

                      <div className="flex flex-1 items-center gap-1.5 overflow-x-auto pb-0.5">
                        {filteredServices.map((srv, idx) => (
                          <button
                            key={`dock-${srv.number}`}
                            type="button"
                            onClick={() => handleSelectStageTab(srv, idx)}
                            className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                              selectedService?.number === srv.number
                                ? 'bg-primary text-white shadow-sm'
                                : 'bg-slate-100/90 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900'
                            }`}
                          >
                            {srv.number}. {getShortServiceLabel(srv)}
                          </button>
                        ))}
                      </div>

                      {filteredServices.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleStepStage(1)}
                          aria-label="Next service"
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs text-slate-700 transition-colors hover:bg-slate-200 hover:text-slate-950"
                        >
                          <i className="fas fa-chevron-right" aria-hidden="true"></i>
                        </button>
                      )}
                    </div>

                    {/* Bottom Controls: Detail Zoom + View Specs Auto-Scroll + Book Now */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 pt-2.5">
                      <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-700">
                        <span className="whitespace-nowrap">Detail Zoom</span>
                        <input
                          type="range"
                          min={1.0}
                          max={1.45}
                          step={0.01}
                          value={macroZoom}
                          onChange={(e) => setMacroZoom(parseFloat(e.target.value))}
                          aria-label="Inspect service bay photo zoom level"
                          className="h-1.5 w-24 cursor-pointer accent-primary sm:w-28"
                        />
                      </label>

                      <div className="flex flex-wrap items-center gap-2">
                        {selectedService && (
                          <button
                            type="button"
                            onClick={() => handleSelectService(selectedService, true)}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-primary hover:text-primary whitespace-nowrap shrink-0"
                          >
                            View Specs ↓
                          </button>
                        )}
                        <a
                          href={GOOGLE_BOOKING_FORM_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-shimmer rounded-lg bg-primary px-3.5 py-1.5 text-xs font-bold text-white no-underline transition-colors hover:bg-primary-light whitespace-nowrap shrink-0"
                        >
                          Book This →
                        </a>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Scroll-Choreographed Editorial Service Chapters (Left Column on Desktop) */}
            <div className="order-2 space-y-5 lg:order-1 lg:col-span-5 lg:space-y-6">
              {filteredServices.map((service, idx) => {
                const isActive = service.number === selectedService?.number;
                const isInEstimate = estimateNumbers.includes(service.number);
                return (
                  <article
                    key={service.number}
                    ref={(el) => {
                      chapterRefs.current[idx] = el;
                    }}
                    data-service-number={service.number}
                    onClick={() => handleSelectService(service, false)}
                    className={`cursor-pointer rounded-2xl p-6 transition-all duration-300 sm:p-7 ${
                      isActive
                        ? 'glass-surface-light -translate-y-0.5 border-brand-copper/60 shadow-[0_24px_54px_rgba(0,31,63,0.1)]'
                        : 'border border-slate-200/75 bg-white/70 opacity-85 hover:bg-white/95 hover:opacity-100'
                    }`}
                  >
                    {/* Top Metadata & Rate Row */}
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-brand-copper-dark">
                        {service.number} · {service.category}
                      </span>
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-xs font-bold text-primary tabular-nums">
                          {service.price}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleEstimateItem(service.number);
                          }}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-all active:scale-95 whitespace-nowrap shrink-0 ${
                            isInEstimate
                              ? 'border-brand-copper bg-brand-copper text-slate-950 shadow-sm'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-primary hover:text-primary'
                          }`}
                        >
                          <i
                            className={`fas ${isInEstimate ? 'fa-check' : 'fa-plus'} text-[9px]`}
                            aria-hidden="true"
                          ></i>
                          {isInEstimate ? 'In Estimate' : 'Estimate'}
                        </button>
                      </div>
                    </div>

                    <h3 className="m-0 font-heading text-xl font-bold text-slate-900 sm:text-2xl">
                      {service.title}
                    </h3>

                    <p className="m-0 mt-1.5 text-xs font-medium text-slate-500">
                      {service.scope}
                      <span aria-hidden="true"> · </span>
                      <span className="tabular-nums">Est. {service.turnaround}</span>
                    </p>

                    <p className="m-0 mt-2.5 text-sm leading-relaxed text-slate-600">
                      {service.description}
                    </p>

                    {/* Clean Unboxed Deliverables Preview */}
                    <div className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 border-t border-slate-200/75 pt-3.5 text-xs text-slate-500">
                      {service.deliverables.slice(0, 3).map((spec, sIdx) => (
                        <React.Fragment key={spec}>
                          <span className="font-medium text-slate-700">{spec}</span>
                          {sIdx < Math.min(service.deliverables.length, 3) - 1 && (
                            <span aria-hidden="true" className="text-slate-300">·</span>
                          )}
                        </React.Fragment>
                      ))}
                    </div>

                    {/* Action Row: Book Now + Studio View + View Specs (Auto-Scrolls to Breakdown) */}
                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/60 pt-4">
                      <a
                        href={GOOGLE_BOOKING_FORM_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-primary no-underline transition-colors hover:text-brand-copper-dark whitespace-nowrap shrink-0"
                      >
                        Schedule Service
                        <i className="fas fa-arrow-right text-[10px]" aria-hidden="true"></i>
                      </a>

                      <div className="flex items-center gap-4">
                        {service.subsystem3d && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onInspect3D(service.subsystem3d);
                            }}
                            className="bg-transparent p-0 text-xs font-semibold text-slate-600 transition-colors hover:text-primary whitespace-nowrap shrink-0"
                          >
                            Studio View
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSelectService(service, true);
                          }}
                          className="inline-flex items-center gap-1 bg-transparent p-0 text-xs font-bold text-brand-copper-dark transition-colors hover:text-primary whitespace-nowrap shrink-0"
                        >
                          View Specs
                          <i className="fas fa-arrow-down text-[9px]" aria-hidden="true"></i>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
            </div>
          </>
        ) : (
          <div className="animate-spotlight glass-surface-light overflow-hidden rounded-2xl">
            <div className="divide-y divide-slate-200/70">
              {filteredServices.map((service) => {
                const isSelected = selectedService?.number === service.number;
                const isAdded = estimateNumbers.includes(service.number);
                return (
                  <div
                    key={`table-${service.number}`}
                    onClick={() => handleSelectService(service, true)}
                    className={`flex cursor-pointer flex-col gap-3 px-6 py-4 transition-colors sm:flex-row sm:items-center sm:justify-between ${
                      isSelected ? 'bg-white/90' : 'hover:bg-white/60'
                    }`}
                  >
                    <div className="flex items-baseline gap-3">
                      <span className="w-6 shrink-0 font-mono text-xs font-bold text-brand-copper-dark tabular-nums">
                        {service.number}.
                      </span>
                      <div>
                        <p className="m-0 text-sm font-bold text-slate-900">{service.title}</p>
                        <p className="m-0 mt-0.5 text-xs text-slate-500">
                          {service.scope} · Est. {service.turnaround}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-4 pl-9 sm:justify-end sm:pl-0">
                      <span className="font-mono text-sm font-bold text-primary tabular-nums whitespace-nowrap">
                        {service.price}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectService(service, true);
                        }}
                        className="bg-transparent p-0 text-xs font-semibold text-brand-copper-dark transition-colors hover:text-primary whitespace-nowrap shrink-0"
                      >
                        View Specs
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleEstimateItem(service.number);
                        }}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all active:scale-95 whitespace-nowrap shrink-0 ${
                          isAdded
                            ? 'border-primary bg-primary text-white'
                            : 'border-slate-300 bg-white/80 text-slate-700 hover:border-primary hover:text-primary'
                        }`}
                      >
                        {isAdded ? '✓ Added' : '+ Estimate'}
                      </button>
                      <a
                        href={GOOGLE_BOOKING_FORM_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="text-xs font-bold text-primary no-underline hover:underline whitespace-nowrap shrink-0"
                      >
                        Book →
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Selected Service Deliverables & Booking Breakdown (Auto-scroll target for "View Specs") */}
        {selectedService && (
          <div
            ref={spotlightRef}
            key={selectedService.number}
            className="animate-spotlight glass-surface-light relative mt-8 hidden overflow-hidden rounded-2xl scroll-mt-24 lg:mt-12 lg:block"
          >
            <div className="grid lg:grid-cols-12">
              {/* Left Photo Stage */}
              <div className="relative min-h-[260px] overflow-hidden bg-slate-900 lg:col-span-5">
                <img
                  src={selectedService.image}
                  alt={selectedService.title}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover object-center transition-transform duration-700 hover:scale-105"
                />
                <div
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent"
                  aria-hidden="true"
                />
                <div className="absolute bottom-4 left-5 right-5 flex flex-wrap items-center justify-between gap-2 text-xs text-white">
                  <span className="rounded-md bg-black/45 px-2.5 py-1 font-mono font-semibold text-brand-copper-light backdrop-blur-md tabular-nums">
                    {selectedService.number} · {selectedService.category}
                  </span>
                  <span className="rounded-md bg-black/45 px-2.5 py-1 font-mono text-white/90 backdrop-blur-md tabular-nums">
                    Est. {selectedService.turnaround}
                  </span>
                </div>
              </div>

              {/* Right Interactive Breakdown & Price Estimator */}
              <div className="flex flex-col justify-between p-6 sm:p-8 lg:col-span-7">
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <p className="m-0 text-xs font-semibold text-brand-copper-dark">
                        Selected Service Specifications · {selectedService.scope}
                      </p>
                      <h3 className="m-0 mt-1 font-heading text-2xl font-bold text-slate-900 sm:text-3xl">
                        {selectedService.title}
                      </h3>
                    </div>
                    <div className="text-left sm:text-right">
                      <p className="m-0 text-[11px] font-medium text-slate-500">
                        Official Starting Rate
                      </p>
                      <p className="m-0 font-mono text-xl font-bold text-primary tabular-nums sm:text-2xl">
                        {selectedService.price}
                      </p>
                    </div>
                  </div>

                  <p className="m-0 mt-3 text-sm leading-relaxed text-slate-600">
                    {selectedService.description}
                  </p>

                  {/* Deliverables */}
                  <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
                    {selectedService.deliverables.map((item) => (
                      <div
                        key={item}
                        className="flex items-start gap-2.5 text-xs font-medium text-slate-700"
                      >
                        <i
                          className="fas fa-check mt-0.5 text-[10px] text-brand-copper-dark"
                          aria-hidden="true"
                        ></i>
                        <span>{item}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Action Row */}
                <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-slate-200/80 pt-5">
                  <a
                    href={GOOGLE_BOOKING_FORM_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-shimmer inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-xs font-bold text-white no-underline shadow-[0_10px_24px_rgba(0,31,63,0.2)] transition-all hover:-translate-y-0.5 hover:bg-brand-navy-deep active:scale-[0.98] whitespace-nowrap shrink-0"
                  >
                    Book This Service
                    <i className="fas fa-arrow-right text-[10px]" aria-hidden="true"></i>
                  </a>

                  <button
                    type="button"
                    onClick={() => toggleEstimateItem(selectedService.number)}
                    className={`glass-tile-light inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold active:scale-[0.98] whitespace-nowrap shrink-0 ${
                      estimateNumbers.includes(selectedService.number)
                        ? 'border-primary/50 text-primary'
                        : 'text-slate-800'
                    }`}
                  >
                    <i
                      className={`fas ${
                        estimateNumbers.includes(selectedService.number) ? 'fa-check' : 'fa-plus'
                      } text-[10px]`}
                      aria-hidden="true"
                    ></i>
                    {estimateNumbers.includes(selectedService.number)
                      ? 'Added to Estimate'
                      : 'Add to Estimate'}
                  </button>

                  {selectedService.subsystem3d && (
                    <button
                      type="button"
                      onClick={() => onInspect3D(selectedService.subsystem3d)}
                      className="glass-tile-light inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold text-slate-800 active:scale-[0.98] whitespace-nowrap shrink-0"
                    >
                      <i className="fas fa-expand text-xs text-brand-copper-dark" aria-hidden="true"></i>
                      Inspect in Studio
                    </button>
                  )}

                  {selectedService.portalLink && (
                    <Link
                      to={selectedService.portalLink}
                      className="glass-tile-light inline-flex min-h-[44px] items-center justify-center rounded-xl px-4 py-2.5 text-xs font-semibold text-slate-800 no-underline whitespace-nowrap shrink-0"
                    >
                      Open Inspection Portal
                    </Link>
                  )}

                  <a
                    href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
                      `Hello Biltronix, I would like a quote for ${selectedService.title} (${selectedService.price}).`
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="ml-auto inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 no-underline transition-colors hover:text-primary whitespace-nowrap shrink-0"
                  >
                    <i className="fab fa-whatsapp text-sm text-emerald-600" aria-hidden="true"></i>
                    WhatsApp Quote
                  </a>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
