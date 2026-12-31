import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Link, useLocation } from 'react-router-dom';
import { GOOGLE_BOOKING_FORM_URL } from '../../lib/contactConfig.js';

const navLinks = [
  { label: 'Repairs', to: '/', icon: 'fa-wrench', hint: 'Diagnostics & service' },
  { label: 'Store', to: '/sales', icon: 'fa-car', hint: 'Vehicles, parts & gear' },
  { label: 'Car Tips', to: '/car-tips', icon: 'fa-lightbulb', hint: 'Care & owner guides' },
  { label: 'Inspection', to: '/inspection-app', icon: 'fa-clipboard-check', hint: 'Pre-purchase portal' },
  { label: 'Admin', to: '/admin', icon: 'fa-shield-alt', hint: 'Staff management' },
];

export default function SiteHeader({ variant = 'light' }) {
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [itemsVisible, setItemsVisible] = useState(false);
  const isDark = variant === 'dark';

  // Close drawer automatically on route changes
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  // Body scroll lock, Escape key handler, and staggered entrance trigger
  useEffect(() => {
    if (!mobileMenuOpen) {
      setItemsVisible(false);
      return undefined;
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const rafId = window.requestAnimationFrame(() => {
      setItemsVisible(true);
    });

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileMenuOpen]);

  const drawer = (
    <div
      className={`fixed inset-0 z-[200] lg:hidden transition-[visibility] duration-300 ${
        mobileMenuOpen ? 'visible pointer-events-auto' : 'invisible pointer-events-none'
      }`}
      aria-hidden={!mobileMenuOpen}
    >
      {/* Dimmed blurred backdrop scrim */}
      <div
        onClick={() => setMobileMenuOpen(false)}
        className={`absolute inset-0 bg-[#001326]/55 backdrop-blur-[6px] transition-opacity duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          mobileMenuOpen ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Solid-backed luxury slide-over drawer */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Mobile navigation menu"
        className={`absolute inset-y-0 right-0 flex w-[min(86vw,340px)] flex-col transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform ${
          isDark ? 'mobile-drawer-dark border-l border-white/10 text-white' : 'mobile-drawer-light border-l border-slate-200/80 text-slate-900'
        } ${mobileMenuOpen ? 'translate-x-0' : 'translate-x-full'}`}
      >
        {/* Drawer Header */}
        <div
          className={`flex items-center justify-between border-b px-5 py-4 ${
            isDark ? 'border-white/10' : 'border-slate-200/80'
          }`}
        >
          <Link
            to="/"
            onClick={() => setMobileMenuOpen(false)}
            className={`flex items-center gap-2.5 no-underline whitespace-nowrap ${
              isDark ? 'text-white' : 'text-primary'
            }`}
          >
            <img
              src={isDark ? '/whitelogo.png' : '/logo.jpg'}
              alt="Biltronix Automobile"
              referrerPolicy="no-referrer"
              className={`h-8 w-8 shrink-0 rounded-lg object-cover ${
                isDark ? 'border border-white/15 bg-white/5' : 'logo-brand-tint border border-slate-200'
              }`}
            />
            <span className="font-heading text-base font-bold tracking-[0.18em]">
              BILTRONIX
            </span>
          </Link>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
            className={`flex h-11 w-11 items-center justify-center rounded-xl border transition-all duration-200 active:scale-95 ${
              isDark
                ? 'border-white/15 bg-white/5 text-slate-200 hover:bg-white/15 hover:text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-100 hover:text-primary'
            }`}
          >
            <i className="fas fa-times text-base" aria-hidden="true" />
          </button>
        </div>

        {/* Navigation Links with staggered entrance */}
        <nav className="flex-1 overflow-y-auto px-4 py-5" aria-label="Mobile links">
          <div className="flex flex-col gap-1.5">
            {navLinks.map((link, index) => {
              const isActive = location.pathname === link.to;
              const delayMs = mobileMenuOpen ? 50 + index * 42 : 0;

              return (
                <Link
                  key={link.to}
                  to={link.to}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => setMobileMenuOpen(false)}
                  style={{ transitionDelay: `${delayMs}ms` }}
                  className={`mobile-nav-item-enter group flex min-h-[56px] items-center justify-between rounded-xl px-3.5 py-2.5 no-underline active:scale-[0.985] ${
                    itemsVisible ? 'is-open' : ''
                  } ${
                    isDark
                      ? isActive
                        ? 'bg-brand-copper text-slate-950 shadow-[0_8px_24px_rgba(207,167,138,0.22)]'
                        : 'text-slate-100 hover:bg-white/10'
                      : isActive
                        ? 'bg-primary text-white shadow-[0_10px_24px_rgba(0,31,63,0.2)]'
                        : 'text-slate-800 hover:bg-slate-200/60 hover:text-primary'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors duration-200 ${
                        isDark
                          ? isActive
                            ? 'bg-slate-950/15 text-slate-950'
                            : 'bg-white/10 text-brand-copper group-hover:bg-white/15'
                          : isActive
                            ? 'bg-white/15 text-white'
                            : 'bg-slate-100 text-primary group-hover:bg-white'
                      }`}
                    >
                      <i className={`fas ${link.icon} text-sm`} aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <span className="block truncate text-[0.95rem] font-semibold leading-tight">
                        {link.label}
                      </span>
                      <span
                        className={`mt-0.5 block truncate text-xs leading-tight ${
                          isDark
                            ? isActive
                              ? 'text-slate-900/75'
                              : 'text-slate-400'
                            : isActive
                              ? 'text-white/75'
                              : 'text-slate-500'
                        }`}
                      >
                        {link.hint}
                      </span>
                    </div>
                  </div>

                  <i
                    className={`fas fa-chevron-right shrink-0 text-[11px] transition-transform duration-200 group-hover:translate-x-0.5 ${
                      isDark
                        ? isActive
                          ? 'text-slate-950/70'
                          : 'text-slate-500 group-hover:text-white'
                        : isActive
                          ? 'text-white/80'
                          : 'text-slate-400 group-hover:text-primary'
                    }`}
                    aria-hidden="true"
                  />
                </Link>
              );
            })}
          </div>
        </nav>

        {/* Pinned Drawer Action Footer */}
        <div
          style={{ transitionDelay: mobileMenuOpen ? '250ms' : '0ms' }}
          className={`mobile-nav-item-enter border-t px-4 py-4 ${
            itemsVisible ? 'is-open' : ''
          } ${isDark ? 'border-white/10 bg-[#040a16]' : 'border-slate-200/80 bg-white/90'}`}
        >
          <a
            href={GOOGLE_BOOKING_FORM_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setMobileMenuOpen(false)}
            className={`btn-shimmer flex min-h-[48px] w-full items-center justify-center gap-2.5 rounded-xl px-5 py-3 text-sm font-semibold no-underline transition-all duration-200 active:scale-[0.98] ${
              isDark
                ? 'bg-brand-copper text-slate-950 shadow-[0_10px_28px_rgba(207,167,138,0.28)] hover:bg-brand-copper-light'
                : 'bg-primary text-white shadow-[0_12px_28px_rgba(0,31,63,0.24)] hover:bg-brand-navy-deep'
            }`}
          >
            <i className="fas fa-calendar-check text-sm" aria-hidden="true" />
            <span>Book a Repair</span>
          </a>
          <p
            className={`mt-3 text-center text-[11px] leading-snug ${
              isDark ? 'text-slate-400' : 'text-slate-500'
            }`}
          >
            Biltronix Automobile · Diagnostics, Parts &amp; Sales
          </p>
        </div>
      </aside>
    </div>
  );

  return (
    <>
      <header
        className={`sticky top-0 z-[100] w-full backdrop-blur-2xl transition-colors duration-200 ${
          isDark
            ? 'border-b border-white/10 bg-[#060d1b]/95 text-white shadow-[0_12px_36px_rgba(0,0,0,0.45)]'
            : 'border-b border-slate-200/70 bg-white/85 text-text-primary shadow-[0_8px_30px_rgba(15,23,42,0.06)]'
        }`}
      >
        <nav
          className="flex w-full items-center justify-between gap-8 px-4 py-3.5 sm:px-6 lg:px-10 xl:px-14 2xl:px-20"
          aria-label="Primary navigation"
        >
          {/* Zone 1: Clean single-line brand wordmark */}
          <Link
            to="/"
            className={`flex shrink-0 items-center gap-3 no-underline whitespace-nowrap ${
              isDark ? 'text-white' : 'text-text-primary'
            }`}
          >
            <img
              src={isDark ? '/whitelogo.png' : '/logo.jpg'}
              alt="Biltronix Automobile"
              referrerPolicy="no-referrer"
              className={`h-9 w-9 shrink-0 rounded-lg object-cover ${
                isDark
                  ? 'border border-white/15 bg-white/5'
                  : 'logo-brand-tint border border-slate-200'
              }`}
            />
            <span
              className={`font-heading text-lg font-bold tracking-[0.18em] whitespace-nowrap ${
                isDark ? 'text-white' : 'text-primary'
              }`}
            >
              BILTRONIX
            </span>
          </Link>

          {/* Zone 2: Concise single-line text navigation links */}
          <div className="hidden lg:flex items-center gap-8">
            {navLinks.map((link) => {
              const isActive = location.pathname === link.to;
              return (
                <Link
                  key={link.to}
                  to={link.to}
                  className={`relative py-1 text-sm font-medium no-underline transition-colors whitespace-nowrap shrink-0 ${
                    isDark
                      ? isActive
                        ? 'text-brand-copper after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[2px] after:bg-brand-copper'
                        : 'text-slate-300 hover:text-white'
                      : isActive
                        ? 'text-primary after:absolute after:bottom-0 after:left-0 after:right-0 after:h-[2px] after:bg-primary'
                        : 'text-slate-600 hover:text-primary'
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </div>

          {/* Zone 3: Single primary action */}
          <div className="hidden lg:flex shrink-0 items-center">
            <a
              href={GOOGLE_BOOKING_FORM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={`btn-shimmer inline-flex items-center justify-center rounded-xl px-5 py-2.5 text-sm font-semibold no-underline transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] whitespace-nowrap shrink-0 ${
                isDark
                  ? 'bg-brand-copper text-slate-950 shadow-[0_8px_24px_rgba(207,167,138,0.28)] hover:bg-brand-copper-light'
                  : 'bg-primary text-white shadow-[0_8px_22px_rgba(0,31,63,0.18)] hover:bg-brand-navy-deep'
              }`}
            >
              Book a Repair
            </a>
          </div>

          {/* Animated Mobile Menu Button */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((o) => !o)}
            className={`flex h-11 w-11 shrink-0 flex-col items-center justify-center gap-1.5 rounded-xl border transition-all duration-200 active:scale-95 lg:hidden ${
              isDark
                ? 'border-white/15 bg-white/5 text-white hover:bg-white/10'
                : 'border-slate-200 bg-white text-text-primary shadow-sm hover:border-slate-300 hover:bg-slate-50'
            }`}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileMenuOpen}
          >
            <span
              className={`block h-0.5 w-5 origin-center rounded-full bg-current transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                mobileMenuOpen ? 'translate-y-[8px] rotate-45' : ''
              }`}
            />
            <span
              className={`block h-0.5 w-5 origin-center rounded-full bg-current transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                mobileMenuOpen ? 'scale-x-0 opacity-0' : 'scale-x-100 opacity-100'
              }`}
            />
            <span
              className={`block h-0.5 w-5 origin-center rounded-full bg-current transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                mobileMenuOpen ? '-translate-y-[8px] -rotate-45' : ''
              }`}
            />
          </button>
        </nav>
      </header>

      {typeof document !== 'undefined' ? createPortal(drawer, document.body) : null}
    </>
  );
}
