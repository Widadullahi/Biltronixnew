import React, { useEffect, useRef, useState } from 'react';
import { GOOGLE_BOOKING_FORM_URL } from '../../lib/contactConfig.js';

const SUBSYSTEMS = [
  {
    id: 'overview',
    shortLabel: 'Studio View',
    title: 'Interactive Diagnostic Studio',
    service: 'Advanced Electrical Troubleshooting & Repairs',
    price: 'From ₦100,000',
    summary: 'Select any hotspot on the vehicle or launch Cinema Reel to inspect real workshop procedures.',
    image: '/studio/hero-sedan.jpg',
    focalPos: '50% 54%',
    zoomScale: 1.04,
    hotspot: null,
  },
  {
    id: 'ecu',
    shortLabel: 'ECU / TCU',
    title: 'ECU, TCU Cloning and Programming',
    service: 'ECU, TCU Cloning and Programming',
    price: '₦150,000 – ₦200,000',
    summary: 'Exact bench and OBD cloning and programming transferring full EEPROM, VIN, and immobilizer calibration data.',
    image: '/studio/ecu-bench.jpg',
    focalPos: '50% 52%',
    zoomScale: 1.07,
    hotspot: { x: 35, y: 50, label: 'ECU & TCU' },
  },
  {
    id: 'battery',
    shortLabel: 'Hybrid / EV',
    title: 'Mild Hybrid & EV Battery Restoration',
    service: 'Mild Hybrid & EV Battery Repair and Restoration',
    price: 'From ₦250,000',
    summary: 'High-voltage pack diagnostics, weak cell replacement, copper busbar servicing, and deep balancing.',
    image: '/studio/ev-battery.jpg',
    focalPos: '52% 56%',
    zoomScale: 1.06,
    hotspot: { x: 56, y: 63, label: 'Hybrid / EV Pack' },
  },
  {
    id: 'adas',
    shortLabel: 'ADAS Calibration',
    title: 'ADAS Calibration',
    service: 'ADAS Calibration',
    price: 'From ₦300,000',
    summary: 'Static and dynamic forward collision radar, windshield camera, and lane-assist alignment to OEM spec.',
    image: '/studio/adas-calibration.jpg',
    focalPos: '50% 50%',
    zoomScale: 1.06,
    hotspot: { x: 21, y: 59, label: 'ADAS Calibration' },
  },
  {
    id: 'engine',
    shortLabel: 'Engine',
    title: 'Engine & Suspension Repair',
    service: 'Engine & Suspension Troubleshooting & Repair',
    price: 'From ₦100,000',
    summary: 'Oscilloscope powertrain diagnostics, twin-turbo & timing systems, cooling overhaul, and suspension geometry.',
    image: '/studio/engine-bay.jpg',
    focalPos: '52% 52%',
    zoomScale: 1.06,
    hotspot: { x: 43, y: 65, label: 'Engine & Suspension' },
  },
  {
    id: 'ac',
    shortLabel: 'AC / HVAC',
    title: 'Air Conditioning Troubleshooting',
    service: 'Air Conditioning Troubleshooting & Repair',
    price: 'From ₦150,000',
    summary: 'Condenser, compressor, UV leak tracing, and precision cabin cooling calibration.',
    image: '/studio/ac-repair-car.jpg',
    focalPos: '50% 48%',
    zoomScale: 1.05,
    hotspot: null,
  },
  {
    id: 'cockpit',
    shortLabel: 'Language',
    title: 'Language Change & Upgrades',
    service: 'Language Change',
    price: 'From ₦1,200,000',
    summary: 'Full instrument cluster and infotainment language conversion plus OEM feature retrofits.',
    image: '/studio/carplay-ambient.jpg',
    focalPos: '50% 50%',
    zoomScale: 1.05,
    hotspot: { x: 54, y: 42, label: 'Cockpit & Language' },
  },
];

const REEL_ORDER = ['overview', 'ecu', 'battery', 'adas', 'engine', 'cockpit'];

export default function DiagnosticCar3D({ onSelectService, focusRequest }) {
  const stageRef = useRef(null);
  const tiltLayerRef = useRef(null);
  const sheenRef = useRef(null);

  const [activeId, setActiveId] = useState('overview');
  const [cinemaReel, setCinemaReel] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 640
  );

  const activeSubsystem = SUBSYSTEMS.find((s) => s.id === activeId) || SUBSYSTEMS[0];

  // Smooth damped 3D camera parallax following pointer without React re-renders
  const tiltTargetRef = useRef({ rx: 0, ry: 0, sx: 50, sy: 50, active: false });
  const tiltCurrentRef = useRef({ rx: 0, ry: 0, sx: 50, sy: 50 });

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return undefined;

    let rafId = 0;
    const loop = () => {
      const target = tiltTargetRef.current;
      const cur = tiltCurrentRef.current;
      cur.rx += (target.rx - cur.rx) * 0.085;
      cur.ry += (target.ry - cur.ry) * 0.085;
      cur.sx += (target.sx - cur.sx) * 0.085;
      cur.sy += (target.sy - cur.sy) * 0.085;

      if (tiltLayerRef.current) {
        tiltLayerRef.current.style.transform = `perspective(1400px) rotateX(${cur.rx.toFixed(
          3
        )}deg) rotateY(${cur.ry.toFixed(3)}deg) scale3d(1.015, 1.015, 1)`;
      }
      if (sheenRef.current) {
        sheenRef.current.style.background = `radial-gradient(620px circle at ${cur.sx.toFixed(
          1
        )}% ${cur.sy.toFixed(1)}%, rgba(255,255,255,0.28), transparent 58%)`;
        sheenRef.current.style.opacity = target.active ? '1' : '0';
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handlePointerMove = (e) => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    tiltTargetRef.current = {
      rx: (0.5 - ny) * 6.5,
      ry: (nx - 0.5) * 8.5,
      sx: nx * 100,
      sy: ny * 100,
      active: true,
    };
  };

  const handlePointerLeave = () => {
    tiltTargetRef.current = { rx: 0, ry: 0, sx: 50, sy: 50, active: false };
  };

  // Cinema Reel auto-tour through real workshop bays
  useEffect(() => {
    if (!cinemaReel) return undefined;
    let idx = Math.max(0, REEL_ORDER.indexOf(activeId));
    const timer = window.setInterval(() => {
      idx = (idx + 1) % REEL_ORDER.length;
      setActiveId(REEL_ORDER[idx]);
    }, 3600);
    return () => window.clearInterval(timer);
  }, [cinemaReel]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!focusRequest?.id) return;
    const match = SUBSYSTEMS.find((s) => s.id === focusRequest.id);
    if (!match) return;
    setCinemaReel(false);
    setDockCollapsed(false);
    setActiveId(match.id);
  }, [focusRequest]);

  const handleSelectSubsystem = (id) => {
    setCinemaReel(false);
    setDockCollapsed(false);
    setActiveId(id);
  };

  return (
    <div
      ref={stageRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`relative h-full w-full overflow-hidden rounded-2xl border border-white/95 bg-[#eef3fa] shadow-[0_28px_70px_rgba(15,23,42,0.1)] transition-[min-height] duration-300 sm:aspect-auto sm:min-h-[520px] lg:min-h-[600px] ${
        dockCollapsed ? 'aspect-[16/10] min-h-[240px]' : 'min-h-[420px]'
      }`}
      aria-label="Interactive photorealistic Biltronix diagnostic vehicle studio"
    >
      {/* 3D Perspective Parallax Stage */}
      <div
        ref={tiltLayerRef}
        className="absolute inset-0 h-full w-full will-change-transform"
        style={{ transformStyle: 'preserve-3d' }}
      >
        {/* Crossfading photorealistic studio images */}
        {SUBSYSTEMS.map((item) => {
          const isCurrent = item.id === activeId;
          return (
            <div
              key={item.id}
              aria-hidden={!isCurrent}
              className={`absolute inset-0 transition-all duration-700 ease-out ${
                isCurrent ? 'z-[2] opacity-100' : 'pointer-events-none z-[1] opacity-0'
              }`}
            >
              <img
                src={item.image}
                alt={item.title}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover transition-transform duration-[1100ms] ease-out"
                style={{
                  objectPosition: item.focalPos,
                  transform: isCurrent
                    ? `scale(${item.zoomScale})`
                    : `scale(${item.zoomScale + 0.06})`,
                }}
              />
            </div>
          );
        })}

        {/* Subtle editorial studio vignette so controls stay crystal-clear without darkening the light studio */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[3] bg-gradient-to-t from-slate-950/55 via-transparent to-white/10"
        />

        {/* Dynamic pointer-tracked specular light sheen */}
        <div
          ref={sheenRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[4] opacity-0 transition-opacity duration-300"
        />

        {/* Interactive Anatomy Hotspots over the Studio Sedan (Overview mode) */}
        {activeId === 'overview' && (
          <div className="absolute inset-0 z-[6]">
            {SUBSYSTEMS.filter((s) => s.hotspot).map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => handleSelectSubsystem(sub.id)}
                style={{ left: `${sub.hotspot.x}%`, top: `${sub.hotspot.y}%` }}
                className="group absolute -translate-x-1/2 -translate-y-1/2 flex items-center gap-1.5 rounded-full border border-white/90 bg-white/95 p-1 text-[11px] font-semibold text-slate-900 shadow-[0_6px_18px_rgba(15,23,42,0.28)] backdrop-blur-md transition-all duration-200 hover:scale-105 hover:border-brand-copper hover:bg-primary hover:text-white active:scale-95 sm:px-2.5 sm:py-1.5"
              >
                <span className="flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[9px] leading-none text-white transition-colors group-hover:bg-brand-copper group-hover:text-slate-950">
                  +
                </span>
                <span className="hidden whitespace-nowrap sm:inline">{sub.hotspot.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Minimal Top-Left Context Label */}
      <div className="pointer-events-none absolute left-3 top-3 z-10 flex items-center gap-2 rounded-xl border border-white/80 bg-white/85 px-3.5 py-1.5 text-[11px] font-medium text-slate-700 shadow-sm backdrop-blur-md sm:left-4 sm:top-4">
        <span className="font-semibold text-primary">Interactive Studio</span>
        <span aria-hidden="true" className="text-slate-300">·</span>
        <span>{activeId === 'overview' ? 'Tap any hotspot' : activeSubsystem.shortLabel}</span>
      </div>

      {/* Top-Right Return to Studio button when inspecting a close-up bay */}
      {activeId !== 'overview' && (
        <button
          type="button"
          onClick={() => handleSelectSubsystem('overview')}
          className="absolute right-3 top-3 z-10 inline-flex items-center gap-1.5 rounded-xl border border-white/85 bg-white/90 px-3 py-1.5 text-[11px] font-semibold text-slate-800 shadow-sm backdrop-blur-md transition-all hover:bg-white hover:text-primary sm:right-4 sm:top-4"
        >
          <i className="fas fa-arrow-left text-[10px]" aria-hidden="true"></i>
          Full Vehicle View
        </button>
      )}

      {/* Collapsible Unified Bottom Glass Control Dock */}
      <div className="absolute bottom-3 left-3 right-3 z-10 flex flex-col items-center">
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className="mb-1.5 inline-flex items-center gap-1.5 rounded-lg border border-white/90 bg-white/95 px-3 py-1 text-[11px] font-semibold text-slate-800 shadow-md backdrop-blur-md transition-colors hover:border-primary hover:text-primary"
        >
          <span>{dockCollapsed ? '▴ Show Studio Controls' : '▾ Hide Controls'}</span>
        </button>

        {!dockCollapsed && (
          <div className="w-full rounded-2xl border border-white/90 bg-white/95 p-3 text-slate-900 shadow-[0_18px_40px_rgba(15,23,42,0.18)] backdrop-blur-xl">
            {/* Top row: Active view info + Cinema Reel + Direct Book */}
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-2.5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="m-0 text-xs font-bold text-slate-900 sm:text-sm">
                    {activeSubsystem.title}
                  </p>
                  <span className="font-mono text-xs font-bold text-brand-copper-dark tabular-nums">
                    {activeSubsystem.price}
                  </span>
                </div>
                <p className="m-0 mt-0.5 truncate text-[11px] text-slate-600">
                  {activeSubsystem.summary}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCinemaReel((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-all whitespace-nowrap ${
                    cinemaReel
                      ? 'border-brand-copper-dark bg-brand-copper-dark text-white shadow-sm'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-primary hover:text-primary'
                  }`}
                >
                  <i className={`fas ${cinemaReel ? 'fa-pause' : 'fa-play'} text-[9px]`} aria-hidden="true"></i>
                  {cinemaReel ? 'Pause Reel' : 'Cinema Reel'}
                </button>

                {activeSubsystem.id !== 'overview' && (
                  <a
                    href={GOOGLE_BOOKING_FORM_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-shimmer rounded-lg bg-primary px-3 py-1.5 text-[11px] font-bold text-white no-underline transition-colors hover:bg-primary-light whitespace-nowrap"
                  >
                    Book →
                  </a>
                )}
              </div>
            </div>

            {/* Bottom row: Subsystem focus buttons */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {SUBSYSTEMS.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => handleSelectSubsystem(sub.id)}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-all whitespace-nowrap shrink-0 ${
                    activeId === sub.id
                      ? 'bg-primary text-white shadow-sm'
                      : 'bg-slate-100/90 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900'
                  }`}
                >
                  {sub.shortLabel}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
