import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import SiteHeader from '../components/layout/SiteHeader.jsx';
import FloatingWhatsApp from '../components/static/FloatingWhatsApp.jsx';
import DiagnosticCar3D from '../components/three/DiagnosticCar3D.jsx';
import InteractiveServicesSection from '../components/static/InteractiveServicesSection.jsx';
import {
  BUSINESS_EMAIL,
  GOOGLE_BOOKING_FORM_URL,
  WHATSAPP_NUMBER,
} from '../lib/contactConfig.js';

const workshopMetrics = [
  { value: '4,200+', label: 'Repairs & Calibrations', detail: 'German, Japanese, EV & luxury models' },
  { value: '98%', label: 'First-Visit Resolution', detail: 'OEM-level diagnostics & programming' },
  { value: '11', label: 'Specialist Divisions', detail: 'Cloning, ADAS, HV battery, AC & more' },
  { value: '150+', label: 'Inspection Checkpoints', detail: 'From ₦30,000 per vehicle' },
];

const serviceCategories = [
  'All Services',
  'ECU, Coding & ADAS',
  'Hybrid & Electrical',
  'Mechanical & AC',
  'Inspection, Training & Advisory',
];

const repairServices = [
  {
    number: '01',
    title: 'ECU, TCU Cloning and Programming',
    price: '₦150,000 – ₦200,000',
    baseMin: 150000,
    baseMax: 200000,
    turnaround: 'Same Day – 24 Hours',
    category: 'ECU, Coding & ADAS',
    scope: 'Engine Control · Transmission Control · Module Programming',
    description:
      'Exact bench and OBD cloning and programming of Engine Control Units (ECU) and Transmission Control Units (TCU), transferring full calibration, VIN, and immobilizer data to replacement modules.',
    deliverables: [
      'Full EEPROM & flash memory extraction',
      'VIN, key & immobilizer synchronization',
      'Bench checksum & communication verification',
      'Live post-install road & telemetry scan',
    ],
    image: '/studio/ecu-bench.jpg',
    subsystem3d: 'ecu',
  },
  {
    number: '02',
    title: 'Mild Hybrid & EV Battery Repair and Restoration',
    price: 'From ₦250,000',
    baseMin: 250000,
    turnaround: '1 – 3 Days',
    category: 'Hybrid & Electrical',
    scope: 'High-Voltage Pack · Cell Balancing · Module Restoration',
    description:
      'Diagnostic load testing, weak cell replacement, pack reconditioning, and thermal management servicing to restore range and reliability on mild hybrid, full hybrid, and EV batteries.',
    deliverables: [
      'Cell-by-cell voltage & internal resistance audit',
      'Weak module replacement & deep balancing',
      'Busbar cleaning & BMS fault recalibration',
      'Inverter coolant & thermal safety check',
    ],
    image: '/studio/ev-battery.jpg',
    subsystem3d: 'battery',
  },
  {
    number: '03',
    title: 'ADAS Calibration',
    price: 'From ₦300,000',
    baseMin: 300000,
    turnaround: '2 – 4 Hours',
    category: 'ECU, Coding & ADAS',
    scope: 'Radar · Forward Camera · Blind Spot · Lane Assist',
    description:
      'Static and dynamic factory-spec calibration for forward collision radar, windshield cameras, 360° surround view, and lane-keep sensors after glass, suspension, or bumper work.',
    deliverables: [
      'Laser-aligned target board static calibration',
      'Dynamic road-drive verification procedure',
      'Front radar, lane-keep & 360° camera sync',
      'Pre- and post-calibration OEM print report',
    ],
    image: '/studio/adas-calibration.jpg',
    subsystem3d: 'adas',
  },
  {
    number: '04',
    title: 'Advanced Electrical Troubleshooting & Repairs',
    price: 'From ₦200,000',
    baseMin: 200000,
    turnaround: 'Same Day – 48 Hours',
    category: 'Hybrid & Electrical',
    scope: 'CAN-Bus · Harness Repair · Parasitic Drain · Modules',
    description:
      'Deep electrical fault isolation across multiplex wiring networks, body control modules, no-start faults, intermittent shorts, charging systems, and stubborn battery drains.',
    deliverables: [
      'Oscilloscope CAN-Bus & LIN network tracing',
      'Parasitic battery draw isolation & repair',
      'Factory-grade loom splicing & waterproofing',
      'Alternator, starter & BCM fault resolution',
    ],
    image: '/studio/electrical-diag-car.jpg',
    subsystem3d: 'ecu',
  },
  {
    number: '05',
    title: 'Engine & Suspension Troubleshooting & Repair',
    price: 'From ₦100,000',
    baseMin: 100000,
    turnaround: 'Same Day – 3 Days',
    category: 'Mechanical & AC',
    scope: 'Engine Diagnostics · Timing · Shocks · Control Arms · Steering',
    description:
      'Thorough mechanical fault tracing and repair for engine misfires, oil leaks, cooling faults, timing systems, air suspension, shock absorbers, bushings, and steering geometry.',
    deliverables: [
      'Compression, fuel trim & live misfire testing',
      'Timing chain, belt & cooling overhaul',
      'Shock absorber, air strut & bushing replacement',
      'Steering rack & suspension geometry check',
    ],
    image: '/studio/engine-bay.jpg',
    subsystem3d: 'engine',
  },
  {
    number: '06',
    title: 'Air Conditioning Troubleshooting & Repair',
    price: 'From ₦150,000',
    baseMin: 150000,
    turnaround: '2 – 6 Hours',
    category: 'Mechanical & AC',
    scope: 'Compressor · Leak Detection · Evaporator · Climate Control',
    description:
      'Complete automotive HVAC diagnostics, UV leak tracing, compressor and condenser replacement, blower motor repair, and precision refrigerant recharging for tropical heat.',
    deliverables: [
      'High/low-side pressure & UV dye leak test',
      'Compressor, condenser & expansion valve service',
      'Vacuum flush & measured OEM refrigerant charge',
      'Dual-zone blend door & vent temperature check',
    ],
    image: '/studio/ac-repair-car.jpg',
    subsystem3d: 'ac',
  },
  {
    number: '07',
    title: 'Upgrade, Modification & Customization',
    price: 'From ₦200,000',
    baseMin: 200000,
    turnaround: '1 – 3 Days',
    category: 'ECU, Coding & ADAS',
    scope: 'OEM Retrofits · Feature Coding · Infotainment · Lighting',
    description:
      'Clean factory-grade retrofits, Apple CarPlay / Android Auto integration, ambient lighting, digital cluster upgrades, body/trim enhancements, and OEM feature activation.',
    deliverables: [
      'Wireless CarPlay & Android Auto integration',
      'OEM ambient lighting & digital cluster retrofit',
      'Factory hidden feature & comfort coding',
      'Clean non-invasive plug-and-play harness work',
    ],
    image: '/studio/carplay-ambient.jpg',
    subsystem3d: 'cockpit',
  },
  {
    number: '08',
    title: 'Language Change',
    price: 'From ₦1,200,000',
    baseMin: 1200000,
    turnaround: '1 – 2 Days',
    category: 'ECU, Coding & ADAS',
    scope: 'Cluster & Infotainment Conversion · Imported Vehicles',
    description:
      'Full system language conversion (e.g., Chinese, Japanese, Korean, or European region software to English) across instrument clusters, head units, and navigation systems.',
    deliverables: [
      'Full English menu & voice prompt conversion',
      'Instrument cluster & center display region flash',
      'Radio frequency & unit (km/h, °C) adaptation',
      'Preservation of all OEM driver-assist settings',
    ],
    image: '/computerized Diagnostics.jpg',
    subsystem3d: 'cockpit',
  },
  {
    number: '09',
    title: 'Pre-Purchase Inspection',
    price: 'From ₦30,000 / vehicle',
    baseMin: 30000,
    unitSuffix: '/ vehicle',
    turnaround: '90 Minutes',
    category: 'Inspection, Training & Advisory',
    scope: '150+ Point Audit · Computer Scan · Digital PDF Report',
    description:
      'Independent mechanical, structural, and full-module computer inspection before you buy any used or imported vehicle, delivered with photo documentation and verdict.',
    deliverables: [
      'Full 150+ point mechanical & chassis checklist',
      'All-module OBD-II & mileage tampering scan',
      'Paint depth, flood & accident frame check',
      'Signed digital PDF report with photo evidence',
    ],
    image: '/prepurchase-inspection.jpg',
    portalLink: '/inspection-app',
  },
  {
    number: '10',
    title: 'Training & Apprenticeship',
    price: 'From ₦250,000',
    baseMin: 250000,
    turnaround: 'Structured Cohorts',
    category: 'Inspection, Training & Advisory',
    scope: 'Hands-On Diagnostics · Auto Electronics · Hybrid Systems',
    description:
      'Structured practical workshop training and mentorship for aspiring technicians and mechanics covering modern diagnostics, electrical troubleshooting, ECU work, and hybrid safety.',
    deliverables: [
      'Live bay diagnostics on modern vehicles',
      'Wiring diagrams, oscilloscope & CAN-Bus labs',
      'ECU/TCU programming & hybrid safety protocols',
      'Certificate of practical completion & mentorship',
    ],
    image: '/images/hero-repair-workshop.jpg',
  },
  {
    number: '11',
    title: 'Automotive Consultation',
    price: 'Available on Request',
    baseMin: 0,
    turnaround: 'Flexible Scheduling',
    category: 'Inspection, Training & Advisory',
    scope: 'Technical Second Opinions · Fleet Advisory · Repair Planning',
    description:
      'Direct one-on-one technical consultation for complex unresolved faults, second opinions on major repair quotes, vehicle sourcing decisions, and workshop equipment guidance.',
    deliverables: [
      'Second opinion on major repair or engine quotes',
      'Remote or in-bay fault code & symptom review',
      'Fleet maintenance & diagnostic tool advisory',
      'Tailored repair priority & budget roadmap',
    ],
    image: '/repair-troubleshooting.jpeg',
  },
];

const commonSymptoms = [
  {
    label: 'Faulty ECU / Gearbox Module Needs Replacement',
    service: 'ECU, TCU Cloning and Programming',
    note: 'Need ECU or TCU cloning and programming to transfer data onto a replacement module.',
  },
  {
    label: 'Hybrid / EV Battery Warning or Weak Range',
    service: 'Mild Hybrid & EV Battery Repair and Restoration',
    note: 'Hybrid or EV battery warning displayed — need cell testing and restoration.',
  },
  {
    label: 'Radar, Lane Assist or Camera Fault After Repair',
    service: 'ADAS Calibration',
    note: 'ADAS / radar / forward camera warning active — need factory calibration.',
  },
  {
    label: 'Persistent Electrical Fault or Battery Drain',
    service: 'Advanced Electrical Troubleshooting & Repairs',
    note: 'Experiencing electrical faults, warning lights, or parasitic battery drain.',
  },
  {
    label: 'Engine Knocking, Suspension Noise or Weak AC',
    service: 'Engine & Suspension Troubleshooting & Repair',
    note: 'Noticed engine/suspension noise or cooling/AC issue that needs troubleshooting.',
  },
  {
    label: 'Imported Vehicle Screen Stuck in Foreign Language',
    service: 'Language Change',
    note: 'Need instrument cluster and infotainment language converted to English.',
  },
];

const workshopProcess = [
  {
    step: '01',
    title: 'Check-In & Full Scan',
    copy: 'Every vehicle receives a documented intake check and OEM-level diagnostic scan before any repair or programming begins.',
  },
  {
    step: '02',
    title: 'Clear Diagnosis & Estimate',
    copy: 'We share exact fault codes, root-cause findings, OEM part requirements, and transparent Naira pricing for your approval.',
  },
  {
    step: '03',
    title: 'Specialist Execution',
    copy: 'Certified technicians carry out cloning, calibration, HV battery restoration, or mechanical repairs to factory spec.',
  },
  {
    step: '04',
    title: 'Verification & Handover',
    copy: 'We validate live module telemetry, clear stored errors, road-test the vehicle, and walk you through the completed work.',
  },
];

const servicedBrands = [
  { name: 'Mercedes-Benz', src: '/brands/mercedes-benz.png' },
  { name: 'BMW', src: '/brands/bmw.png' },
  { name: 'Toyota', src: '/brands/toyota.png' },
  { name: 'Lexus', src: '/brands/lexus.png' },
  { name: 'Honda', src: '/brands/honda.png' },
  { name: 'Audi', src: '/brands/audi-logo-2016.png' },
  { name: 'Porsche', src: '/brands/porsche-logo-2014.png' },
  { name: 'Land Rover', src: '/brands/land-rover-logo-2021.png' },
  { name: 'Ford', src: '/brands/ford.png' },
  { name: 'Volkswagen', src: '/brands/volkswagen-logo.png' },
  { name: 'Nissan', src: '/brands/nissan-logo-2020.png' },
  { name: 'Hyundai', src: '/brands/hyundai-logo-2011.png' },
  { name: 'Kia', src: '/brands/kia-logo-2021.png' },
  { name: 'Volvo', src: '/brands/volvo-logo-2021.png' },
  { name: 'Mazda', src: '/brands/mazda-logo-2018.v.png' },
  { name: 'Subaru', src: '/brands/subaru.png' },
];

function ScrollReveal({ children, className = '', delay = 0 }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) {
      setVisible(true);
      return undefined;
    }

    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) {
      setVisible(true);
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.06, rootMargin: '0px 0px -24px 0px' }
    );

    observer.observe(node);

    // Safety fallback so content never stays hidden on unusual viewport ratios
    const fallbackTimer = setTimeout(() => setVisible(true), 1200);

    return () => {
      observer.disconnect();
      clearTimeout(fallbackTimer);
    };
  }, []);

  return (
    <div
      ref={ref}
      style={delay ? { transitionDelay: `${delay}ms` } : undefined}
      className={`reveal-block ${visible ? 'is-visible' : ''} ${className}`}
    >
      {children}
    </div>
  );
}

function AnimatedMetricValue({ value }) {
  const ref = useRef(null);
  const match = String(value).match(/^([\d,]+)(.*)$/);
  const numericTarget = match ? parseInt(match[1].replace(/,/g, ''), 10) : null;
  const suffix = match ? match[2] : '';
  const hasComma = match ? match[1].includes(',') : false;

  const [display, setDisplay] = useState(value);
  const hasAnimatedRef = useRef(false);

  useEffect(() => {
    if (numericTarget === null || hasAnimatedRef.current) return undefined;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      hasAnimatedRef.current = true;
      setDisplay(value);
      return undefined;
    }

    let rafId = 0;
    const startAnimation = () => {
      if (hasAnimatedRef.current) return;
      hasAnimatedRef.current = true;
      const duration = 950;
      const startTime = performance.now();

      const tick = (now) => {
        const progress = Math.min((now - startTime) / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        const current = Math.round(numericTarget * eased);
        const formatted = hasComma ? current.toLocaleString('en-US') : String(current);
        setDisplay(`${formatted}${suffix}`);
        if (progress < 1) {
          rafId = requestAnimationFrame(tick);
        } else {
          setDisplay(value);
        }
      };

      rafId = requestAnimationFrame(tick);
    };

    const node = ref.current;
    if (!node || typeof window === 'undefined' || !('IntersectionObserver' in window)) {
      startAnimation();
      return () => cancelAnimationFrame(rafId);
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          startAnimation();
          observer.disconnect();
        }
      },
      { threshold: 0.2 }
    );

    observer.observe(node);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(rafId);
    };
  }, [value, numericTarget, suffix, hasComma]);

  return <span ref={ref}>{display}</span>;
}

function ScrollProgressBar() {
  const barRef = useRef(null);

  useEffect(() => {
    let rafId = 0;
    const update = () => {
      rafId = 0;
      const doc = document.documentElement;
      const scrollable = Math.max(1, doc.scrollHeight - window.innerHeight);
      const progress = Math.min(1, Math.max(0, window.scrollY / scrollable));
      if (barRef.current) {
        barRef.current.style.transform = `scaleX(${progress})`;
      }
    };
    const onScroll = () => {
      if (!rafId) rafId = requestAnimationFrame(update);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    update();
    return () => {
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed left-0 right-0 top-0 z-50 h-[2.5px] bg-transparent"
    >
      <div
        ref={barRef}
        className="scroll-progress-bar h-full w-full bg-gradient-to-r from-primary via-brand-copper-dark to-sky-500"
        style={{ transform: 'scaleX(0)' }}
      />
    </div>
  );
}

export default function HomePage() {
  const location = useLocation();
  const hero3DRef = useRef(null);
  const bookingSectionRef = useRef(null);

  const [focus3DRequest, setFocus3DRequest] = useState(null);

  useEffect(() => {
    if (location.hash === '#book-repair' && bookingSectionRef.current) {
      bookingSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [location.hash]);

  const handleInspectIn3D = (subsystemId) => {
    setFocus3DRequest({ id: subsystemId, seq: Date.now() });
    if (hero3DRef.current) {
      hero3DRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#f4f7fb] text-slate-900">
      <ScrollProgressBar />
      <SiteHeader variant="light" />

      {/* ── Full-Width Luminous Light Studio Hero & 3D Diagnostic Stage ── */}
      <section
        className="glass-ambient-light relative w-full overflow-hidden border-b border-white/80"
        aria-label="Biltronix Automotive Repair Center"
      >
        {/* Slowly drifting soft studio light blooms refracting through frosted glass */}
        <div
          aria-hidden="true"
          className="animate-orb-slow pointer-events-none absolute -left-24 -top-24 h-[26rem] w-[26rem] rounded-full bg-sky-300/35 blur-[110px]"
        />
        <div
          aria-hidden="true"
          className="animate-orb-reverse pointer-events-none absolute right-[12%] top-6 h-[24rem] w-[24rem] rounded-full bg-amber-200/45 blur-[105px]"
        />
        <div
          aria-hidden="true"
          className="animate-orb-slow pointer-events-none absolute bottom-0 left-1/3 h-80 w-80 rounded-full bg-indigo-200/35 blur-[115px]"
        />

        <div className="relative flex w-full flex-col justify-between px-4 py-7 sm:px-6 sm:py-10 lg:min-h-[calc(100vh-72px)] lg:px-10 lg:py-12 xl:px-14 2xl:px-20">
          <div className="grid flex-1 items-center gap-8 lg:grid-cols-12 lg:gap-10 xl:gap-12">
            {/* Left Editorial Column placed directly on the page canvas (no box/background) */}
            <div className="flex flex-col justify-center py-2 lg:col-span-5 lg:pr-4">
              <p
                style={{ animationDelay: '0ms' }}
                className="animate-hero-rise m-0 mb-3 text-xs font-semibold tracking-wider text-brand-copper-dark"
              >
                Biltronix Automotive Atelier
              </p>

              <h1
                style={{ animationDelay: '70ms' }}
                className="animate-hero-rise m-0 mb-4 font-heading text-[clamp(2.25rem,4.1vw,4rem)] font-bold leading-[1.03] tracking-tight text-slate-900 [text-wrap:balance]"
              >
                Precision Repairs,{' '}
                <span className="text-primary">Diagnostics &amp; Electronics</span>
              </h1>

              <p
                style={{ animationDelay: '140ms' }}
                className="animate-hero-rise m-0 mb-6 max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base"
              >
                Factory-grade ECU, TCU cloning and programming, mild hybrid &amp; EV battery
                restoration, ADAS calibration, electrical, engine, suspension, AC repairs, language
                conversion, inspections, training, and technical consultation.
              </p>

              {/* Clean typographic starting-rate links directly on page canvas */}
              <div
                style={{ animationDelay: '210ms' }}
                className="animate-hero-rise mb-7 grid grid-cols-2 gap-x-6 gap-y-3 border-y border-slate-300/60 py-4"
              >
                {[
                  { label: 'ECU, TCU Cloning & Programming', rate: '₦150k – ₦200k', subsystem: 'ecu' },
                  { label: 'Hybrid & EV Battery', rate: 'From ₦250k', subsystem: 'battery' },
                  { label: 'ADAS Calibration', rate: 'From ₦300k', subsystem: 'adas' },
                  { label: 'Engine, AC & Electrical', rate: 'From ₦100k', subsystem: 'engine' },
                ].map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => handleInspectIn3D(item.subsystem)}
                    className="group bg-transparent p-0 text-left transition-colors"
                  >
                    <p className="m-0 flex items-center gap-1.5 text-xs font-semibold text-slate-900 transition-colors group-hover:text-primary sm:text-[13px]">
                      <span>{item.label}</span>
                      <i
                        className="fas fa-arrow-right text-[9px] text-slate-400 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-brand-copper-dark"
                        aria-hidden="true"
                      ></i>
                    </p>
                    <p className="m-0 mt-0.5 font-mono text-[11px] font-semibold text-brand-copper-dark tabular-nums">
                      {item.rate}
                    </p>
                  </button>
                ))}
              </div>

              {/* Primary & secondary actions directly on canvas */}
              <div
                style={{ animationDelay: '280ms' }}
                className="animate-hero-rise flex flex-wrap items-center gap-3"
              >
                <a
                  href={GOOGLE_BOOKING_FORM_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-shimmer inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-bold text-white no-underline shadow-[0_14px_30px_rgba(0,31,63,0.22)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-primary-light hover:shadow-[0_18px_36px_rgba(0,31,63,0.28)] active:scale-[0.98] sm:px-7 whitespace-nowrap"
                >
                  Book a Repair
                  <i className="fas fa-arrow-right text-xs" aria-hidden="true"></i>
                </a>
                <a
                  href="#repairs"
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-300/90 bg-transparent px-5 py-3 text-sm font-semibold text-slate-900 no-underline transition-all hover:border-primary hover:text-primary active:scale-[0.98] whitespace-nowrap"
                >
                  All 11 Services
                  <i className="fas fa-arrow-down text-xs" aria-hidden="true"></i>
                </a>
                <a
                  href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
                    'Hello Biltronix Service Desk, I would like a consultation or repair quote for my vehicle.'
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-2 px-2 py-2 text-sm font-semibold text-slate-700 no-underline transition-colors hover:text-primary whitespace-nowrap"
                >
                  <i className="fab fa-whatsapp text-base text-emerald-600" aria-hidden="true"></i>
                  WhatsApp
                </a>
              </div>

              {/* Clean workshop hours & direct call strip */}
              <div
                style={{ animationDelay: '340ms' }}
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

            {/* Right Expansive Interactive Studio Stage */}
            <div
              ref={hero3DRef}
              style={{ animationDelay: '150ms' }}
              className="animate-hero-rise lg:col-span-7"
            >
              <DiagnosticCar3D focusRequest={focus3DRequest} />
            </div>
          </div>

          {/* Full-Width 4-Column Frosted Glass Proof Strip with Animated Counters */}
          <div className="mt-8 grid grid-cols-2 gap-3.5 sm:mt-10 sm:gap-5 lg:grid-cols-4">
            {workshopMetrics.map((metric, idx) => (
              <div
                key={metric.label}
                style={{ animationDelay: `${280 + idx * 75}ms` }}
                className="glass-surface-light animate-hero-rise rounded-2xl px-5 py-4 transition-all duration-300 hover:-translate-y-1 hover:border-brand-copper/50 hover:shadow-[0_22px_45px_rgba(0,31,63,0.09)]"
              >
                <p className="m-0 font-mono text-2xl font-bold text-primary tabular-nums sm:text-3xl">
                  <AnimatedMetricValue value={metric.value} />
                </p>
                <p className="m-0 mt-1 text-xs font-semibold text-slate-900 sm:text-sm">
                  {metric.label}
                </p>
                <p className="m-0 mt-0.5 text-[11px] text-slate-500 sm:text-xs">{metric.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <main className="glass-ambient-light relative w-full space-y-20 pb-16 lg:space-y-24 lg:pb-20">
        {/* ── Full-Width Step-by-Step Interactive Services & Starting Rates Showcase (ALL 11 SERVICES) ── */}
        <InteractiveServicesSection
          services={repairServices}
          categories={serviceCategories}
          onInspect3D={handleInspectIn3D}
        />

        {/* ── Full-Width Quick Symptom Triage Strip ── */}
        <section
          className="w-full px-4 sm:px-6 lg:px-10 xl:px-14 2xl:px-20"
          aria-label="Common vehicle symptoms"
        >
          <ScrollReveal>
            <div className="glass-surface-light rounded-2xl p-6 sm:p-8 lg:p-10">
              <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="m-0 mb-1.5 text-xs font-semibold tracking-wider text-brand-copper-dark">
                    Not Sure Which Service Fits?
                  </p>
                  <h2 className="m-0 font-heading text-2xl font-bold text-slate-900 sm:text-3xl">
                    Start with the Issue You Are Facing
                  </h2>
                </div>
                <p className="m-0 text-xs text-slate-500">
                  Select any symptom to open our official booking form
                </p>
              </div>

              <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                {commonSymptoms.map((symptom, idx) => (
                  <ScrollReveal key={symptom.label} delay={idx * 55}>
                    <a
                      href={GOOGLE_BOOKING_FORM_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="glass-tile-light group flex h-full w-full items-center justify-between gap-3 rounded-xl px-4 py-4 text-left no-underline active:scale-[0.985]"
                    >
                      <div>
                        <p className="m-0 text-sm font-semibold text-slate-900 transition-colors group-hover:text-primary">
                          {symptom.label}
                        </p>
                        <p className="m-0 mt-1 text-xs text-slate-500">
                          Recommended: {symptom.service}
                        </p>
                      </div>
                      <i
                        className="fas fa-arrow-right shrink-0 text-xs text-slate-400 transition-all duration-200 group-hover:translate-x-1 group-hover:text-brand-copper-dark"
                        aria-hidden="true"
                      ></i>
                    </a>
                  </ScrollReveal>
                ))}
              </div>
            </div>
          </ScrollReveal>
        </section>

        {/* ── Full-Width Workshop Process + Edge-to-Edge Animated Marquee ── */}
        <section
          className="relative w-full overflow-hidden border-y border-white/90 bg-white/55 py-16 backdrop-blur-md lg:py-20"
          aria-label="Workshop process and supported brands"
        >
          <div
            aria-hidden="true"
            className="animate-orb-slow pointer-events-none absolute -left-24 top-10 h-80 w-80 rounded-full bg-amber-200/40 blur-[110px]"
          />
          <div
            aria-hidden="true"
            className="animate-orb-reverse pointer-events-none absolute -right-24 bottom-8 h-96 w-96 rounded-full bg-sky-200/45 blur-[120px]"
          />

          <div className="relative w-full px-4 sm:px-6 lg:px-10 xl:px-14 2xl:px-20">
            <ScrollReveal>
              <div className="mb-10 max-w-3xl">
                <p className="m-0 mb-2 text-xs font-semibold tracking-wider text-brand-copper-dark">
                  Transparent Workshop Standards
                </p>
                <h2 className="m-0 font-heading text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl lg:text-5xl [text-wrap:balance]">
                  How Every Job Moves Through Our Service Bay
                </h2>
                <p className="m-0 mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
                  No guesswork or trial-and-error part swaps. Every electronic, hybrid, and mechanical
                  job follows a documented four-stage engineering protocol.
                </p>
              </div>
            </ScrollReveal>

            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
              {workshopProcess.map((item, idx) => (
                <ScrollReveal key={item.step} delay={idx * 85}>
                  <div className="glass-surface-light card-3d-lift group h-full space-y-2.5 rounded-2xl p-6 hover:border-brand-copper/50">
                    <p className="m-0 font-mono text-2xl font-bold text-brand-copper-dark tabular-nums transition-transform duration-300 group-hover:translate-x-0.5">
                      {item.step}.
                    </p>
                    <h3 className="m-0 font-heading text-lg font-semibold text-slate-900">
                      {item.title}
                    </h3>
                    <p className="m-0 text-sm leading-relaxed text-slate-600">{item.copy}</p>
                  </div>
                </ScrollReveal>
              ))}
            </div>
          </div>

          {/* Full-Bleed Animated Marques Marquee */}
          <div className="relative mt-14 border-t border-slate-200/75 pt-10">
            <div className="mb-6 flex w-full flex-col gap-1 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-10 xl:px-14 2xl:px-20">
              <p className="m-0 text-sm font-semibold text-slate-900">
                Makes &amp; Marques We Diagnose, Program and Repair
              </p>
              <p className="m-0 text-xs text-slate-500">
                OEM diagnostic &amp; calibration tools for German, Japanese, British, Korean, Chinese &amp; US vehicles
              </p>
            </div>

            <div className="relative w-full overflow-hidden py-2">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 z-10 w-12 bg-gradient-to-r from-[#f8fafd] to-transparent sm:w-24"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 z-10 w-12 bg-gradient-to-l from-[#f8fafd] to-transparent sm:w-24"
              />

              <div className="brand-marquee-track items-center gap-10 px-4 sm:gap-14">
                {[...servicedBrands, ...servicedBrands].map((brand, idx) => (
                  <div
                    key={`${brand.name}-${idx}`}
                    className="flex shrink-0 items-center justify-center bg-transparent py-2"
                    title={brand.name}
                  >
                    <img
                      src={brand.src}
                      alt={brand.name}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="h-10 w-auto bg-transparent object-contain opacity-90 transition-all duration-300 hover:scale-110 hover:opacity-100 sm:h-11"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ── Full-Width Live Repair, Training & Consultation Booking Atelier ── */}
        <section
          id="book-repair"
          ref={bookingSectionRef}
          className="w-full scroll-mt-24 px-4 sm:px-6 lg:px-10 xl:px-14 2xl:px-20"
          aria-label="Schedule a repair, training, or consultation"
        >
          <div className="grid items-start gap-8 lg:grid-cols-12 lg:gap-10">
            {/* Left Workshop Info Column */}
            <ScrollReveal className="space-y-6 lg:col-span-5">
              <div>
                <p className="m-0 mb-2 text-xs font-semibold tracking-wider text-brand-copper-dark">
                  Schedule Service Bay or Advisory
                </p>
                <h2 className="m-0 font-heading text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl [text-wrap:balance]">
                  Book a Repair, Inspection, Training or Consultation
                </h2>
                <p className="m-0 mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
                  Reserve your slot online. Our service desk confirms your bay schedule, technician
                  assignment, and exact quote via WhatsApp or phone.
                </p>
              </div>

              <div className="space-y-4 border-t border-slate-200/80 pt-6 text-sm">
                <div className="flex items-start gap-3">
                  <i className="fas fa-clock mt-1 w-4 text-center text-brand-copper-dark" aria-hidden="true"></i>
                  <div>
                    <p className="m-0 font-semibold text-slate-900">Workshop Hours</p>
                    <p className="m-0 text-slate-600">Monday – Saturday, 9:00 AM – 6:00 PM</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <i className="fab fa-whatsapp mt-1 w-4 text-center text-emerald-600" aria-hidden="true"></i>
                  <div>
                    <p className="m-0 font-semibold text-slate-900">Direct Service Desk</p>
                    <a
                      href={`https://wa.me/${WHATSAPP_NUMBER}`}
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono text-slate-700 underline underline-offset-2 transition-colors hover:text-primary"
                    >
                      +234 706 088 2711
                    </a>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <i className="fas fa-envelope mt-1 w-4 text-center text-brand-copper-dark" aria-hidden="true"></i>
                  <div>
                    <p className="m-0 font-semibold text-slate-900">Service &amp; Training Desk</p>
                    <a
                      href={`mailto:${BUSINESS_EMAIL}`}
                      className="text-slate-700 underline underline-offset-2 transition-colors hover:text-primary"
                    >
                      {BUSINESS_EMAIL}
                    </a>
                  </div>
                </div>
              </div>

              <div className="glass-surface-light rounded-2xl p-5 transition-all duration-300 hover:-translate-y-0.5 hover:border-brand-copper/50 sm:p-6">
                <p className="m-0 text-sm font-semibold text-slate-900">
                  Need Technical Consultation or Apprenticeship Details?
                </p>
                <p className="m-0 mt-1.5 text-xs leading-relaxed text-slate-600">
                  Message our master technicians directly on WhatsApp with fault codes, dashboard
                  photos, or questions about our hands-on training cohorts (starting from ₦250,000).
                </p>
                <a
                  href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
                    'Hello Biltronix, I would like to book a technical consultation or inquire about training/apprenticeship.'
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="group mt-3.5 inline-flex items-center gap-2 text-xs font-semibold text-primary no-underline transition-colors hover:text-brand-copper-dark"
                >
                  Chat on WhatsApp Now
                  <i
                    className="fas fa-arrow-right text-[10px] transition-transform duration-200 group-hover:translate-x-1"
                    aria-hidden="true"
                  ></i>
                </a>
              </div>
            </ScrollReveal>

            {/* Right Official Google Form Booking Card (No separate on-site form) */}
            <ScrollReveal delay={110} className="lg:col-span-7">
              <div className="glass-surface-light flex h-full flex-col justify-between rounded-2xl p-6 sm:p-8 lg:p-10">
                <div>
                  <p className="m-0 mb-2 text-xs font-semibold tracking-wider text-brand-copper-dark">
                    Official Online Booking Form
                  </p>
                  <h3 className="m-0 font-heading text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                    Book Directly Through Our Official Form
                  </h3>
                  <p className="m-0 mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
                    All vehicle details, service selections, preferred dates, and contact fields are
                    collected directly on the official Biltronix Google Form so our service desk can
                    confirm your slot right away.
                  </p>

                  <div className="mt-6 grid gap-3.5 border-y border-slate-200/80 py-6 sm:grid-cols-3">
                    {[
                      {
                        step: '01',
                        title: 'Open Official Form',
                        copy: 'Select your repair, calibration, training, or consultation request.',
                      },
                      {
                        step: '02',
                        title: 'Bay Confirmation',
                        copy: 'Our desk reviews your submission and confirms timing & quote.',
                      },
                      {
                        step: '03',
                        title: 'Drop-Off & Service',
                        copy: 'Bring your vehicle in at your confirmed workshop slot.',
                      },
                    ].map((item) => (
                      <div key={item.step} className="space-y-1">
                        <p className="m-0 font-mono text-xs font-bold text-brand-copper-dark tabular-nums">
                          {item.step}
                        </p>
                        <p className="m-0 text-sm font-bold text-slate-900">{item.title}</p>
                        <p className="m-0 text-xs leading-relaxed text-slate-600">{item.copy}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-7 flex flex-wrap items-center gap-3.5">
                  <a
                    href={GOOGLE_BOOKING_FORM_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-shimmer inline-flex min-h-[50px] items-center justify-center gap-2.5 rounded-xl bg-primary px-7 py-3 text-sm font-bold text-white no-underline shadow-[0_14px_30px_rgba(0,31,63,0.22)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-primary-light hover:shadow-[0_18px_36px_rgba(0,31,63,0.28)] active:scale-[0.98] whitespace-nowrap"
                  >
                    Open Official Booking Form
                    <i className="fas fa-external-link-alt text-xs" aria-hidden="true"></i>
                  </a>

                  <a
                    href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
                      'Hello Biltronix Service Desk, I would like to schedule a vehicle repair or diagnostic appointment.'
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="glass-tile-light inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-slate-800 no-underline whitespace-nowrap"
                  >
                    <i className="fab fa-whatsapp text-base text-emerald-600" aria-hidden="true"></i>
                    Book via WhatsApp
                  </a>
                </div>
              </div>
            </ScrollReveal>
          </div>
        </section>

        {/* ── Full-Width Beyond Repairs: Inspection Portal, Parts Store & Car Tips ── */}
        <section
          className="w-full px-4 sm:px-6 lg:px-10 xl:px-14 2xl:px-20"
          aria-label="Additional Biltronix services"
        >
          <ScrollReveal>
            <div className="mb-8 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="m-0 mb-1.5 text-xs font-semibold tracking-wider text-brand-copper-dark">
                  More from Biltronix
                </p>
                <h2 className="m-0 font-heading text-2xl font-bold text-slate-900 sm:text-3xl">
                  Inspection Portal, OEM Parts Store &amp; Car Care Guides
                </h2>
              </div>
            </div>
          </ScrollReveal>

          <div className="grid gap-6 md:grid-cols-3">
            {[
              {
                kicker: 'From ₦30,000 / Vehicle · 150+ Checkpoints',
                title: 'Digital Inspection Portal',
                copy: 'Conduct structured pre-purchase and post-repair vehicle audits with photo evidence, digital signatures, and instant PDF reports.',
                to: '/inspection-app',
                cta: 'Open Inspection Portal',
              },
              {
                kicker: 'OEM Components & Verified Vehicles',
                title: 'Parts & Vehicle Store',
                copy: 'Order genuine brake kits, synthetic oils, batteries, filters, and browse our workshop-inspected vehicles ready for delivery.',
                to: '/sales',
                cta: 'Browse Parts & Vehicles',
              },
              {
                kicker: 'Workshop Advisories · Fault Prevention',
                title: 'Car Maintenance Tips',
                copy: 'Practical guides from our master technicians on preventing costly ECU, electrical, hybrid battery, engine, and AC faults.',
                to: '/car-tips',
                cta: 'Read Maintenance Tips',
              },
            ].map((card, idx) => (
              <ScrollReveal key={card.title} delay={idx * 90}>
                <div className="glass-surface-light card-3d-lift group flex h-full flex-col justify-between rounded-2xl p-6 hover:border-brand-copper/50">
                  <div>
                    <p className="m-0 mb-2 font-mono text-xs font-semibold text-brand-copper-dark">
                      {card.kicker}
                    </p>
                    <h3 className="m-0 mb-2 font-heading text-xl font-bold text-slate-900 transition-colors group-hover:text-primary">
                      {card.title}
                    </h3>
                    <p className="m-0 text-sm leading-relaxed text-slate-600">{card.copy}</p>
                  </div>
                  <Link
                    to={card.to}
                    className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-primary no-underline transition-colors hover:text-brand-copper-dark"
                  >
                    {card.cta}
                    <i
                      className="fas fa-arrow-right text-xs transition-transform duration-200 group-hover:translate-x-1"
                      aria-hidden="true"
                    ></i>
                  </Link>
                </div>
              </ScrollReveal>
            ))}
          </div>
        </section>
      </main>

      <FloatingWhatsApp />

      {/* ── Full-Width Clean Light Architectural Footer ── */}
      <footer className="w-full border-t border-slate-200/80 bg-white/85 text-slate-900 backdrop-blur-xl">
        <div className="w-full px-4 py-12 sm:px-6 lg:px-10 xl:px-14 2xl:px-20">
          <div className="grid gap-8 md:grid-cols-4">
            <div>
              <div className="mb-4 flex items-center gap-2.5">
                <img
                  src="/logo.jpg"
                  alt="Biltronix Automobile"
                  referrerPolicy="no-referrer"
                  className="h-9 w-9 rounded-lg border border-slate-200 object-cover shadow-sm"
                />
                <span className="font-heading text-base font-bold tracking-[0.14em] text-primary">
                  BILTRONIX AUTOMOBILE
                </span>
              </div>
              <p className="m-0 text-sm leading-relaxed text-slate-600">
                ECU, TCU cloning and programming, mild hybrid &amp; EV battery restoration, ADAS
                calibration, advanced electrical, engine, suspension &amp; AC repairs, language
                conversion, training, and consultation.
              </p>
            </div>

            <div>
              <h4 className="mb-4 text-sm font-semibold text-slate-900">Specialist Services</h4>
              <ul className="m-0 list-none space-y-2 p-0 text-sm text-slate-600">
                <li>
                  <a
                    href={GOOGLE_BOOKING_FORM_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-slate-600 no-underline transition-colors hover:text-primary"
                  >
                    ECU, TCU Cloning and Programming
                  </a>
                </li>
                <li>
                  <a
                    href={GOOGLE_BOOKING_FORM_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-slate-600 no-underline transition-colors hover:text-primary"
                  >
                    Hybrid &amp; EV Battery Repair
                  </a>
                </li>
                <li>
                  <a
                    href={GOOGLE_BOOKING_FORM_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-slate-600 no-underline transition-colors hover:text-primary"
                  >
                    ADAS Calibration
                  </a>
                </li>
                <li>
                  <a
                    href={GOOGLE_BOOKING_FORM_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-slate-600 no-underline transition-colors hover:text-primary"
                  >
                    Language Change &amp; Upgrades
                  </a>
                </li>
                <li>
                  <a
                    href={GOOGLE_BOOKING_FORM_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-slate-600 no-underline transition-colors hover:text-primary"
                  >
                    Training &amp; Consultation
                  </a>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="mb-4 text-sm font-semibold text-slate-900">Quick Links</h4>
              <ul className="m-0 list-none space-y-2 p-0 text-sm">
                <li>
                  <a href="#repairs" className="text-slate-600 no-underline transition-colors hover:text-primary">
                    Services &amp; Rate Card
                  </a>
                </li>
                <li>
                  <a
                    href={GOOGLE_BOOKING_FORM_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-slate-600 no-underline transition-colors hover:text-primary"
                  >
                    Book a Service
                  </a>
                </li>
                <li>
                  <Link to="/inspection-app" className="text-slate-600 no-underline transition-colors hover:text-primary">
                    Inspection Portal
                  </Link>
                </li>
                <li>
                  <Link to="/sales" className="text-slate-600 no-underline transition-colors hover:text-primary">
                    Parts &amp; Vehicle Store
                  </Link>
                </li>
                <li>
                  <Link to="/car-tips" className="text-slate-600 no-underline transition-colors hover:text-primary">
                    Car Maintenance Tips
                  </Link>
                </li>
                <li>
                  <Link to="/admin" className="text-slate-600 no-underline transition-colors hover:text-primary">
                    Admin Dashboard
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="mb-4 text-sm font-semibold text-slate-900">Service Desk</h4>
              <ul className="m-0 list-none space-y-2.5 p-0 text-sm text-slate-600">
                <li>
                  <a
                    href={`https://wa.me/${WHATSAPP_NUMBER}`}
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono text-slate-700 no-underline transition-colors hover:text-primary"
                  >
                    +234 706 088 2711
                  </a>
                </li>
                <li>
                  <a
                    href={`mailto:${BUSINESS_EMAIL}`}
                    className="text-slate-700 no-underline transition-colors hover:text-primary"
                  >
                    {BUSINESS_EMAIL}
                  </a>
                </li>
                <li>Mon – Sat: 9:00 AM – 6:00 PM</li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-slate-200/80 pt-6 text-xs text-slate-500 sm:flex-row">
            <p className="m-0">© {new Date().getFullYear()} Biltronix Automobile. All rights reserved.</p>
            <a
              href={`https://wa.me/${WHATSAPP_NUMBER}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 font-medium text-slate-700 no-underline transition-colors hover:text-primary"
            >
              <i className="fab fa-whatsapp text-base text-emerald-600" aria-hidden="true"></i>
              Message Service Desk on WhatsApp
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
