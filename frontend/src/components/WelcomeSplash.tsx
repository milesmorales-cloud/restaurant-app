"use client";

import { useEffect, useState, useCallback } from "react";

const STORAGE_KEY = "saffron_welcome_splash_seen";

export function WelcomeSplash() {
  const [isVisible, setIsVisible] = useState(false);
  const [isFading, setIsFading] = useState(false);

  const dismiss = useCallback(() => {
    setIsFading(true);
    const timeout = setTimeout(() => {
      setIsVisible(false);
    }, 600);
    return () => clearTimeout(timeout);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    try {
      const alreadySeen = sessionStorage.getItem(STORAGE_KEY);
      if (alreadySeen) return;

      const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (prefersReduced) {
        sessionStorage.setItem(STORAGE_KEY, "true");
        return;
      }

      sessionStorage.setItem(STORAGE_KEY, "true");

      // Asynchronously trigger splash render to avoid synchronous cascading renders
      const showTimer = setTimeout(() => {
        setIsVisible(true);
      }, 0);

      // Auto dismiss after ~2.4 seconds
      const autoDismissTimer = setTimeout(() => {
        dismiss();
      }, 2500);

      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape" || e.key === "Enter" || e.key === " ") {
          dismiss();
        }
      };

      window.addEventListener("keydown", handleKeyDown);

      return () => {
        clearTimeout(showTimer);
        clearTimeout(autoDismissTimer);
        window.removeEventListener("keydown", handleKeyDown);
      };
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }, [dismiss]);

  if (!isVisible) return null;

  return (
    <div
      role="dialog"
      aria-label="Welcome to Saffron & Stone"
      aria-modal="true"
      onClick={dismiss}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#1C1917] text-stone-100 transition-all duration-700 select-none cursor-pointer motion-reduce:hidden ${
        isFading ? "opacity-0 -translate-y-4 pointer-events-none" : "opacity-100 translate-y-0"
      }`}
      style={{
        background:
          "radial-gradient(ellipse at center, #292524 0%, #1C1917 65%, #12100E 100%)",
      }}
    >
      {/* Ambient warm saffron glow */}
      <div
        className="absolute w-96 h-96 rounded-full bg-[#C2410C]/15 blur-3xl pointer-events-none animate-pulse"
        style={{ animationDuration: "3s" }}
        aria-hidden="true"
      />

      <div className="relative z-10 flex flex-col items-center text-center px-6 max-w-lg">
        {/* Subtle decorative crest mark */}
        <div className="mb-5 flex items-center justify-center">
          <span className="inline-block w-8 h-px bg-[#C2410C]/60" />
          <span className="mx-3 text-[10px] tracking-[0.3em] uppercase text-[#C2410C] font-semibold">
            EST. 2026
          </span>
          <span className="inline-block w-8 h-px bg-[#C2410C]/60" />
        </div>

        {/* Wordmark */}
        <h1 className="font-display text-4xl sm:text-5xl md:text-6xl font-normal tracking-tight text-stone-50 drop-shadow-sm">
          Saffron <span className="text-[#C2410C] italic font-serif">&</span> Stone
        </h1>

        {/* Divider */}
        <div className="w-12 h-[2px] bg-[#C2410C] my-4 rounded-full" />

        {/* Tagline */}
        <p className="font-sans text-xs sm:text-sm tracking-[0.25em] uppercase text-stone-400">
          Msasani Peninsula, Dar es Salaam
        </p>

        {/* Subtext */}
        <p className="mt-4 text-xs font-sans text-stone-400/80 tracking-wide">
          Contemporary Coastal Mediterranean
        </p>
      </div>

      {/* Enter / Skip CTA */}
      <div className="absolute bottom-8 sm:bottom-12 z-10 flex flex-col items-center gap-2">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            dismiss();
          }}
          className="group flex items-center gap-2 px-5 py-2 rounded-full border border-stone-700/80 bg-stone-900/60 text-xs font-medium tracking-wider uppercase text-stone-300 hover:text-white hover:border-[#C2410C] hover:bg-stone-800/80 transition-all focus:outline-none focus:ring-2 focus:ring-[#C2410C]"
          aria-label="Enter site immediately"
        >
          <span>Enter</span>
          <svg
            className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 text-[#C2410C]"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M14 5l7 7m0 0l-7 7m7-7H3" />
          </svg>
        </button>
        <span className="text-[10px] text-stone-400 tracking-wider">or tap anywhere to skip</span>
      </div>
    </div>
  );
}
