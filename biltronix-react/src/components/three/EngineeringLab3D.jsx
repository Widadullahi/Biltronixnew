import React, { useEffect, useRef, useState } from 'react';
import { GOOGLE_BOOKING_FORM_URL } from '../../lib/contactConfig.js';

const LAB_CHAPTERS = [
  {
    id: 'ecu',
    step: '01',
    kicker: 'Electronics & Programming Bench',
    title: 'ECU, TCU Cloning and Programming',
    rate: '₦150,000 – ₦200,000',
    serviceName: 'ECU, TCU Cloning and Programming',
    image: '/studio/ecu-bench.jpg',
    copy: 'Full EEPROM and microprocessor flash extraction, cloning, and module programming performed on ESD-safe optical benches—preserving VIN, immobilizer keys, and factory maps with zero board damage.',
    specs: ['Full Flash & EEPROM Dump', 'Bench Checksum Validation', 'Same-Day Turnaround'],
  },
  {
    id: 'battery',
    step: '02',
    kicker: 'High-Voltage Energy Systems',
    title: 'Mild Hybrid & EV Battery Restoration',
    rate: 'From ₦250,000',
    serviceName: 'Mild Hybrid & EV Battery Repair and Restoration',
    image: '/studio/ev-battery.jpg',
    copy: 'Cell-by-cell internal resistance profiling, weak module replacement, copper busbar reconditioning, and active balancing to restore factory EV range and BMS health.',
    specs: ['Prismatic Cell Load Profiling', 'Copper Busbar Servicing', 'BMS Thermal Recalibration'],
  },
  {
    id: 'adas',
    step: '03',
    kicker: 'Optical & Radar Alignment',
    title: 'ADAS Calibration',
    rate: 'From ₦300,000',
    serviceName: 'ADAS Calibration',
    image: '/studio/adas-calibration.jpg',
    copy: 'Sub-millimeter static and dynamic alignment of forward collision radar, windshield stereo cameras, lane-keep optics, and blind-spot arrays using OEM target frames.',
    specs: ['Forward Radar Geometry', 'Windshield Optical Alignment', 'OEM Road Verification'],
  },
  {
    id: 'engine',
    step: '04',
    kicker: 'Powertrain & Mechanical Precision',
    title: 'Engine & Suspension Engineering',
    rate: 'From ₦100,000',
    serviceName: 'Engine & Suspension Troubleshooting & Repair',
    image: '/studio/engine-bay.jpg',
    copy: 'Oscilloscope-verified timing diagnostics, turbocharger boost recovery, cooling system overhauls, and precision suspension geometry restoration for luxury and daily vehicles.',
    specs: ['Live Telemetry Oscilloscope', 'Boost & Timing Calibration', 'Full Chassis Geometry'],
  },
];

export default function EngineeringLab3D({ onBookService }) {
  const sectionRef = useRef(null);
  const stageRef = useRef(null);
  const parallaxRef = useRef(null);
  const sheenRef = useRef(null);
  const chapterRefs = useRef([]);

  const [activeChapterId, setActiveChapterId] = useState('ecu');
  const [macroZoom, setMacroZoom] = useState(1.04);

  const activeChapter = LAB_CHAPTERS.find((c) => c.id === activeChapterId) || LAB_CHAPTERS[0];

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

  useEffect(() => {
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
  }, []);

  // Scroll choreography: activates chapters naturally as user scrolls through the story
  useEffect(() => {
    const nodes = chapterRefs.current.filter(Boolean);
    if (!nodes.length || typeof window === 'undefined' || !('IntersectionObserver' in window)) {
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const chapterId = entry.target.getAttribute('data-chapter-id');
            if (chapterId) setActiveChapterId(chapterId);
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
  }, []);

  const handlePointerMove = (e) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    motionRef.current.targetRx = (0.5 - ny) * 6;
    motionRef.current.targetRy = (nx - 0.5) * 7.5;
    motionRef.current.sheenX = nx * 100;
    motionRef.current.sheenY = ny * 100;
    motionRef.current.hovered = true;
  };

  const handlePointerLeave = () => {
    motionRef.current.targetRx = 0;
    motionRef.current.targetRy = 0;
    motionRef.current.hovered = false;
  };

  return (
    <section
      ref={sectionRef}
      aria-label="Inside the Biltronix Workshop Studio"
      className="relative w-full border-y border-white/90 bg-white/65 py-16 lg:py-24"
    >
      <div className="w-full px-4 sm:px-6 lg:px-10 xl:px-14 2xl:px-20">
        {/* Clean Editorial Header */}
        <div className="mb-10 flex flex-col gap-4 lg:mb-14 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <p className="m-0 mb-2 text-xs font-semibold tracking-wider text-brand-copper-dark">
              Inside Our Specialist Bays
            </p>
            <h2 className="m-0 font-heading text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl lg:text-5xl [text-wrap:balance]">
              Real Factory-Grade Engineering, Step by Step
            </h2>
          </div>
          <p className="m-0 max-w-md text-sm leading-relaxed text-slate-600">
            Scroll through our four flagship diagnostic and repair benches or select any bay to
            inspect the equipment, zoom in on detail, and schedule your slot.
          </p>
        </div>

        {/* Full-Width Split: Editorial Scroll Chapters (Left) + Sticky Photorealistic 3D-Parallax Stage (Right) */}
        <div className="grid items-start gap-8 lg:grid-cols-12 lg:gap-10">
          {/* Sticky Photorealistic Cinema Stage */}
          <div className="order-1 lg:order-2 lg:sticky lg:top-24 lg:col-span-7">
            <div
              ref={stageRef}
              onPointerMove={handlePointerMove}
              onPointerLeave={handlePointerLeave}
              className="relative h-[400px] w-full overflow-hidden rounded-3xl border border-white/95 bg-[#eef3fa] shadow-[0_28px_70px_rgba(15,23,42,0.1)] sm:h-[490px] lg:h-[calc(100vh-130px)] lg:min-h-[540px] lg:max-h-[720px]"
            >
              {/* 3D Tilt & Scroll-Depth Layer */}
              <div
                ref={parallaxRef}
                className="absolute -inset-4 will-change-transform"
                style={{ transformStyle: 'preserve-3d' }}
              >
                {LAB_CHAPTERS.map((chap) => {
                  const isCurrent = chap.id === activeChapterId;
                  return (
                    <div
                      key={chap.id}
                      aria-hidden={!isCurrent}
                      className={`absolute inset-0 transition-all duration-700 ease-out ${
                        isCurrent ? 'z-[2] opacity-100' : 'pointer-events-none z-[1] opacity-0'
                      }`}
                    >
                      <img
                        src={chap.image}
                        alt={chap.title}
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

              {/* Subtle bottom scrim for glass dock legibility */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-[3] bg-gradient-to-t from-slate-950/60 via-transparent to-transparent"
              />

              {/* Pointer specular sheen */}
              <div
                ref={sheenRef}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-[4] opacity-0 transition-opacity duration-300"
              />

              {/* Quiet Top-Left Chapter Label */}
              <div className="pointer-events-none absolute left-4 top-4 z-10 flex items-center gap-2.5 rounded-xl border border-white/85 bg-white/88 px-3.5 py-2 shadow-sm backdrop-blur-md">
                <span className="font-mono text-xs font-bold text-brand-copper-dark tabular-nums">
                  {activeChapter.step}
                </span>
                <span aria-hidden="true" className="text-slate-300">/</span>
                <span className="text-xs font-semibold text-slate-900">
                  {activeChapter.title}
                </span>
              </div>

              {/* Frosted Glass Bottom Control Dock */}
              <div className="absolute bottom-4 left-4 right-4 z-10 rounded-2xl border border-white/85 bg-white/88 p-3.5 shadow-[0_18px_40px_rgba(15,23,42,0.16)] backdrop-blur-xl">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  {/* Chapter Selector Tabs */}
                  <div className="flex items-center gap-1.5 overflow-x-auto">
                    {LAB_CHAPTERS.map((chap) => (
                      <button
                        key={chap.id}
                        type="button"
                        onClick={() => setActiveChapterId(chap.id)}
                        className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all whitespace-nowrap ${
                          activeChapterId === chap.id
                            ? 'bg-primary text-white shadow-sm'
                            : 'bg-slate-100/90 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900'
                        }`}
                      >
                        {chap.step}.{' '}
                        {chap.id === 'ecu'
                          ? 'ECU / TCU'
                          : chap.id === 'battery'
                          ? 'Hybrid & EV'
                          : chap.id === 'adas'
                          ? 'ADAS Calibration'
                          : 'Engine Bay'}
                      </button>
                    ))}
                  </div>

                  {/* Detail Zoom Control + Book Button */}
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-700">
                      <span className="whitespace-nowrap">Detail Zoom</span>
                      <input
                        type="range"
                        min={1.0}
                        max={1.45}
                        step={0.01}
                        value={macroZoom}
                        onChange={(e) => setMacroZoom(parseFloat(e.target.value))}
                        aria-label="Inspect workshop photo zoom level"
                        className="h-1.5 w-24 cursor-pointer accent-primary sm:w-28"
                      />
                    </label>

                    {onBookService && (
                      <button
                        type="button"
                        onClick={() => onBookService(activeChapter.serviceName)}
                        className="btn-shimmer rounded-lg bg-primary px-3.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-primary-light whitespace-nowrap"
                      >
                        Book This →
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Scroll-Choreographed Editorial Chapters (Left Column on Desktop) */}
          <div className="order-2 space-y-5 lg:order-1 lg:col-span-5 lg:space-y-6">
            {LAB_CHAPTERS.map((chap, idx) => {
              const isActive = chap.id === activeChapterId;
              return (
                <article
                  key={chap.id}
                  ref={(el) => {
                    chapterRefs.current[idx] = el;
                  }}
                  data-chapter-id={chap.id}
                  onClick={() => setActiveChapterId(chap.id)}
                  className={`cursor-pointer rounded-2xl p-6 transition-all duration-300 sm:p-7 ${
                    isActive
                      ? 'glass-surface-light -translate-y-0.5 border-brand-copper/60 shadow-[0_24px_54px_rgba(0,31,63,0.1)]'
                      : 'border border-slate-200/70 bg-white/60 opacity-80 hover:bg-white/90 hover:opacity-100'
                  }`}
                >
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-brand-copper-dark">
                      {chap.step} · {chap.kicker}
                    </span>
                    <span className="font-mono text-xs font-bold text-primary tabular-nums">
                      {chap.rate}
                    </span>
                  </div>

                  <h3 className="m-0 font-heading text-xl font-bold text-slate-900 sm:text-2xl">
                    {chap.title}
                  </h3>

                  <p className="m-0 mt-2.5 text-sm leading-relaxed text-slate-600">{chap.copy}</p>

                  <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-200/75 pt-3.5 text-xs text-slate-500">
                    {chap.specs.map((spec, sIdx) => (
                      <React.Fragment key={spec}>
                        <span className="font-medium text-slate-700">{spec}</span>
                        {sIdx < chap.specs.length - 1 && (
                          <span aria-hidden="true" className="text-slate-300">·</span>
                        )}
                      </React.Fragment>
                    ))}
                  </div>

                  {isActive && (
                    <div className="mt-5 flex items-center justify-between gap-3">
                      <span className="text-xs font-semibold text-primary">
                        Viewing bay photo
                      </span>
                      <a
                        href={GOOGLE_BOOKING_FORM_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-copper-dark no-underline transition-colors hover:text-primary"
                      >
                        Schedule Service
                        <i className="fas fa-arrow-right text-[10px]" aria-hidden="true"></i>
                      </a>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
