import React, { useEffect, useState } from 'react';

const SESSION_KEY = 'biltronix_intro_seen';

export default function IntroPreloader() {
  const [phase, setPhase] = useState(() => {
    if (typeof window === 'undefined') return 'done';
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return 'done';
    try {
      if (window.sessionStorage.getItem(SESSION_KEY) === '1') return 'done';
    } catch {
      // Ignore storage errors in private browsing contexts
    }
    return 'playing';
  });

  useEffect(() => {
    if (phase === 'done') return undefined;

    try {
      window.sessionStorage.setItem(SESSION_KEY, '1');
    } catch {
      // Ignore storage errors
    }

    const exitTimer = window.setTimeout(() => {
      setPhase('exiting');
    }, 1250);

    const doneTimer = window.setTimeout(() => {
      setPhase('done');
    }, 1780);

    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
  }, [phase]);

  if (phase === 'done') return null;

  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-[500] flex flex-col items-center justify-center bg-[#050b16] px-6 transition-transform duration-500 ease-[cubic-bezier(0.76,0,0.24,1)] ${
        phase === 'exiting' ? 'pointer-events-none -translate-y-full' : 'translate-y-0'
      }`}
    >
      <div
        className={`flex flex-col items-center transition-opacity duration-200 ${
          phase === 'exiting' ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <div className="flex items-center gap-3.5">
          <img
            src="/whitelogo.png"
            alt=""
            className="h-11 w-11 rounded-xl border border-white/15 bg-white/5 object-cover shadow-[0_12px_32px_rgba(0,0,0,0.45)] sm:h-12 sm:w-12"
          />
          <span className="font-heading text-2xl font-bold tracking-[0.24em] text-white sm:text-3xl">
            BILTRONIX
          </span>
        </div>

        <p className="m-0 mt-5 font-mono text-[11px] tracking-[0.16em] text-slate-400 uppercase sm:text-xs">
          Initializing diagnostic bay
          <span className="text-brand-copper">...</span>
        </p>

        <div className="mt-4 h-[2px] w-48 overflow-hidden rounded-full bg-white/10 sm:w-60">
          <span className="intro-progress-fill block h-full w-full bg-gradient-to-r from-brand-copper-dark via-brand-copper to-brand-copper-light" />
        </div>
      </div>
    </div>
  );
}
