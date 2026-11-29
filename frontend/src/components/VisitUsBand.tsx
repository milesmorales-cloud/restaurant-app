import Link from "next/link";
import Image from "next/image";

export function VisitUsBand() {
  return (
    <section className="py-20 px-6 max-w-7xl mx-auto border-t border-border/60">
      <div className="bg-surface-elevated border border-border rounded-3xl overflow-hidden shadow-sm">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Details Column */}
          <div className="lg:col-span-7 p-8 sm:p-12 lg:p-16 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 mb-3">
                <span className="w-2 h-2 rounded-full bg-accent" />
                <p className="text-xs font-semibold tracking-[0.25em] uppercase text-accent">
                  Msasani Peninsula · Dar es Salaam
                </p>
              </div>

              <h2 className="font-display text-3xl sm:text-4xl md:text-5xl font-medium tracking-tight text-ink leading-[1.15]">
                Gather around our table by the ocean.
              </h2>

              <p className="mt-5 text-ink-muted text-base sm:text-lg font-light leading-relaxed max-w-xl">
                Nestled along Kimweri Avenue on the Msasani Peninsula, Saffron & Stone offers a tranquil coastal retreat from the city center.
              </p>

              {/* Hours & Details Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 mt-10 pt-8 border-t border-border/80">
                {/* Hours */}
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-ink mb-3 flex items-center gap-2">
                    <svg className="w-4 h-4 text-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    Hours of Service
                  </h3>
                  <ul className="space-y-2 text-sm text-ink-muted">
                    <li className="flex justify-between sm:justify-start sm:gap-4">
                      <span className="font-medium text-ink">Tue – Sat:</span>
                      <span className="tabular-nums">12:00 – 22:00</span>
                    </li>
                    <li className="flex justify-between sm:justify-start sm:gap-4">
                      <span className="font-medium text-ink">Sunday:</span>
                      <span className="tabular-nums">12:00 – 20:00</span>
                    </li>
                    <li className="flex justify-between sm:justify-start sm:gap-4 text-ink-muted/70">
                      <span>Monday:</span>
                      <span>Closed (Private Events)</span>
                    </li>
                  </ul>
                </div>

                {/* Location & Contact */}
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-ink mb-3 flex items-center gap-2">
                    <svg className="w-4 h-4 text-accent" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 18.657A8 8 0 016.343 7.343S7 9 9 10c0-2 .5-5 2.986-7C14 5 16.09 5.777 17.656 7.343A7.975 7.975 0 0120 13a7.975 7.975 0 01-2.343 5.657z" />
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                    </svg>
                    Location & Valet
                  </h3>
                  <address className="not-italic text-sm text-ink-muted space-y-1">
                    <p className="font-medium text-ink">Kimweri Avenue, Msasani Peninsula</p>
                    <p>Dar es Salaam, Tanzania</p>
                    <p className="text-xs text-ink-muted/80 pt-1">Complimentary valet & secure guest parking</p>
                    <p className="text-xs font-medium text-accent pt-1">+255 22 260 0000</p>
                  </address>
                </div>
              </div>
            </div>

            {/* CTAs */}
            <div className="mt-10 pt-8 border-t border-border/80 flex flex-wrap gap-4 items-center">
              <Link
                href="/reserve"
                className="inline-flex items-center justify-center px-7 py-3.5 rounded-xl bg-accent hover:bg-accent-hover text-white text-sm font-medium tracking-wide shadow-md shadow-accent/20 transition-all transform hover:-translate-y-0.5"
              >
                Reserve a Table
              </Link>
              <Link
                href="/menu"
                className="inline-flex items-center justify-center px-7 py-3.5 rounded-xl border border-border bg-surface hover:bg-surface-elevated text-ink text-sm font-medium tracking-wide transition-all transform hover:-translate-y-0.5"
              >
                Explore the Menu
              </Link>
            </div>
          </div>

          {/* Photo Column */}
          <div className="lg:col-span-5 relative min-h-[380px] lg:min-h-full overflow-hidden bg-stone-900">
            <Image
              src="/images/table-setting.jpg"
              alt="Table setting at Saffron & Stone in Dar es Salaam"
              fill
              sizes="(max-width: 1024px) 100vw, 40vw"
              className="object-cover"
              loading="lazy"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />

            <div className="absolute bottom-6 left-6 right-6 p-6 rounded-2xl bg-black/40 backdrop-blur-md border border-white/15 text-white">
              <p className="text-xs font-semibold tracking-widest uppercase text-amber-300">
                Oceanview Dining
              </p>
              <p className="mt-1 text-sm font-light text-stone-200">
                Sunset tables over the bay fill quickly. We recommend reserving at least 48 hours in advance for weekend dinners.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
