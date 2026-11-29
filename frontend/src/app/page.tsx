import Link from "next/link";
import Image from "next/image";
import { fetchMenu } from "@/lib/api";
import type { MenuItem } from "@/types/api";
import { WelcomeSplash } from "@/components/WelcomeSplash";
import { ServicesShowcase } from "@/components/ServicesShowcase";
import { SignatureDishes } from "@/components/SignatureDishes";
import { VisitUsBand } from "@/components/VisitUsBand";
import { ScrollReveal } from "@/components/ScrollReveal";

export default async function Home() {
  let initialDishes: MenuItem[] = [];
  try {
    const data = await fetchMenu();
    if (data && data.menu) {
      const items: MenuItem[] = [];
      for (const cat of data.menu) {
        if (cat.items) items.push(...cat.items);
      }
      initialDishes = items.filter((i) => i.is_available).slice(0, 4);
    }
  } catch {
    initialDishes = [];
  }

  return (
    <div className="relative min-h-screen bg-surface">
      {/* Welcome Splash Overlay on initial visit */}
      <WelcomeSplash />

      {/* Hero Section: Full-bleed dining photography with warm gradient scrim */}
      <section className="relative min-h-[90vh] flex items-center justify-center overflow-hidden">
        {/* Full-bleed background photo */}
        <div className="absolute inset-0 z-0">
          <Image
            src="/images/hero-dining.jpg"
            alt="Warm atmospheric dining room at Saffron & Stone"
            fill
            priority
            sizes="100vw"
            className="object-cover object-center scale-[1.02] transform will-change-transform"
          />
          {/* Warm espresso & amber gradient scrim ensuring high contrast >= 4.5:1 */}
          <div className="absolute inset-0 bg-gradient-to-t from-[#1C1917] via-[#1C1917]/75 to-[#1C1917]/50" />
          <div
            className="absolute inset-0 pointer-events-none opacity-40"
            style={{
              background:
                "radial-gradient(circle at 50% 40%, rgba(194, 65, 12, 0.25) 0%, transparent 70%)",
            }}
          />
        </div>

        {/* Hero Content */}
        <div className="relative z-10 max-w-5xl mx-auto px-6 pt-28 pb-20 sm:pt-36 sm:pb-28 text-center flex flex-col items-center">
          {/* Tagline / Subtitle */}
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-stone-600/60 bg-stone-900/60 backdrop-blur-md mb-6">
            <span className="w-2 h-2 rounded-full bg-accent animate-pulse" />
            <span className="font-sans text-xs tracking-[0.25em] uppercase text-stone-300 font-semibold">
              Msasani Peninsula · Dar es Salaam
            </span>
          </div>

          {/* Headline */}
          <h1 className="font-display text-4xl sm:text-6xl md:text-7xl lg:text-8xl font-medium tracking-tight text-stone-50 leading-[1.08] max-w-4xl drop-shadow-sm">
            Contemporary Coastal Flavors, Grounded in Heritage
          </h1>

          {/* Hospitality Copy */}
          <p className="mt-6 text-base sm:text-lg md:text-xl text-stone-200/90 max-w-2xl font-light leading-relaxed font-sans">
            Wood-fired Swahili-Mediterranean dishes, ocean-fresh seafood, and unhurried coastal hospitality overlooking the bay.
          </p>

          {/* Distinct Action CTAs */}
          <div className="flex flex-col sm:flex-row gap-4 mt-10 w-full sm:w-auto items-center justify-center">
            {/* Primary Terracotta CTA */}
            <Link
              href="/reserve"
              className="w-full sm:w-auto px-8 py-4 rounded-xl bg-accent hover:bg-accent-hover text-white text-sm font-medium tracking-wide shadow-lg shadow-accent/30 transition-all duration-300 transform hover:-translate-y-0.5 text-center"
            >
              Reserve a Table
            </Link>

            {/* Secondary Glass / Outline CTA */}
            <Link
              href="/menu"
              className="w-full sm:w-auto px-8 py-4 rounded-xl backdrop-blur-md bg-white/10 hover:bg-white/20 text-white border border-white/30 hover:border-white/50 text-sm font-medium tracking-wide transition-all duration-300 transform hover:-translate-y-0.5 text-center"
            >
              Explore the Menu
            </Link>
          </div>

          {/* Quick Info bar */}
          <div className="mt-16 pt-8 border-t border-stone-700/60 grid grid-cols-1 sm:grid-cols-3 gap-6 text-xs text-stone-300 font-light tracking-wide w-full max-w-3xl">
            <div className="flex items-center justify-center gap-2">
              <svg className="w-4 h-4 text-accent flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 18.657A8 8 0 016.343 7.343S7 9 9 10c0-2 .5-5 2.986-7C14 5 16.09 5.777 17.656 7.343A7.975 7.975 0 0120 13a7.975 7.975 0 01-2.343 5.657z" />
              </svg>
              <span>Kimweri Ave, Msasani Peninsula</span>
            </div>
            <div className="flex items-center justify-center gap-2">
              <svg className="w-4 h-4 text-accent flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span className="tabular-nums">Tue–Sat 12:00–22:00 · Sun 12:00–20:00</span>
            </div>
            <div className="flex items-center justify-center gap-2">
              <svg className="w-4 h-4 text-accent flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
              <span>Dine-In, Delivery & Stays</span>
            </div>
          </div>
        </div>
      </section>

      {/* Services Showcase */}
      <ScrollReveal delayMs={100}>
        <ServicesShowcase />
      </ScrollReveal>

      {/* Signature Dishes Preview */}
      <ScrollReveal delayMs={150}>
        <SignatureDishes initialDishes={initialDishes} />
      </ScrollReveal>

      {/* Visit Us / Opening Hours Band */}
      <ScrollReveal delayMs={100}>
        <VisitUsBand />
      </ScrollReveal>
    </div>
  );
}
