import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { GOOGLE_BOOKING_FORM_URL } from '../../lib/contactConfig.js';

const navLinks = [
  { label: 'Repairs', to: '/', icon: 'fa-wrench' },
  { label: 'Store', to: '/sales', icon: 'fa-car' },
  { label: 'Car Tips', to: '/car-tips', icon: 'fa-lightbulb' },
  { label: 'Inspection', to: '/inspection-app', icon: 'fa-clipboard-check' },
  { label: 'Admin', to: '/admin', icon: 'fa-shield-alt' },
];

export default function SiteHeader({ variant = 'light' }) {
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const isDark = variant === 'dark';

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handle = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handle);
    return () => document.removeEventListener('mousedown', handle);
  }, [mobileMenuOpen]);

  return (
    <header
      className={`sticky top-0 z-[100] w-full backdrop-blur-2xl transition-colors ${
        isDark
          ? 'border-b border-white/10 bg-[#05080f]/75 text-white shadow-[0_12px_36px_rgba(0,0,0,0.45)]'
          : 'border-b border-white/60 bg-white/75 text-text-primary shadow-[0_8px_30px_rgba(15,23,42,0.06)]'
      }`}
      ref={menuRef}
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

        {/* Mobile Menu Button */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen((o) => !o)}
          className={`flex h-11 w-11 shrink-0 flex-col items-center justify-center gap-1.5 rounded-xl border lg:hidden ${
            isDark
              ? 'border-white/15 bg-white/5 text-white'
              : 'border-slate-200 bg-white text-text-primary'
          }`}
          aria-label="Toggle navigation menu"
          aria-expanded={mobileMenuOpen}
        >
          <span className={`block h-0.5 w-4 rounded-full bg-current transition ${mobileMenuOpen ? 'translate-y-2 rotate-45' : ''}`} />
          <span className={`block h-0.5 w-4 rounded-full bg-current transition ${mobileMenuOpen ? 'opacity-0' : ''}`} />
          <span className={`block h-0.5 w-4 rounded-full bg-current transition ${mobileMenuOpen ? '-translate-y-2 -rotate-45' : ''}`} />
        </button>
      </nav>

      {/* Mobile Dropdown */}
      {mobileMenuOpen && (
        <div
          className={`absolute left-4 right-4 top-[calc(100%+8px)] z-[120] overflow-hidden rounded-2xl shadow-glass-xl lg:hidden ${
            isDark ? 'glass-surface-dark bg-[#070d1a]/95' : 'glass-surface-light'
          }`}
          role="menu"
        >
          {navLinks.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              role="menuitem"
              onClick={() => setMobileMenuOpen(false)}
              className={`flex items-center gap-3 px-4 py-3.5 text-sm font-semibold no-underline transition ${
                isDark
                  ? location.pathname === link.to
                    ? 'bg-brand-copper text-slate-950'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                  : location.pathname === link.to
                    ? 'bg-primary text-white'
                    : 'text-slate-700 hover:bg-slate-50 hover:text-primary'
              }`}
            >
              <i className={`fas ${link.icon} w-5 text-center`} aria-hidden="true"></i>
              {link.label}
            </Link>
          ))}
          <div className={`h-px ${isDark ? 'bg-white/10' : 'bg-slate-200'}`} aria-hidden="true" />
          <a
            href={GOOGLE_BOOKING_FORM_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setMobileMenuOpen(false)}
            className={`flex items-center justify-center gap-2 px-4 py-3.5 text-sm font-bold no-underline ${
              isDark ? 'bg-brand-copper text-slate-950' : 'bg-primary text-white'
            }`}
          >
            Book a Repair
          </a>
        </div>
      )}
    </header>
  );
}
