import Link from "next/link";
import Image from "next/image";
import { SERVICES } from "@/data/services";

export function ServicesShowcase() {
  return (
    <section className="py-20 px-6 max-w-7xl mx-auto border-t border-border/60">
      <div className="text-center max-w-2xl mx-auto mb-16">
        <p className="text-xs font-semibold tracking-[0.25em] uppercase text-accent mb-2">
          Hospitality Offerings
        </p>
        <h2 className="font-display text-3xl sm:text-4xl md:text-5xl font-medium tracking-tight text-ink">
          Our Services
        </h2>
        <p className="mt-4 text-ink-muted text-base font-light leading-relaxed">
          From unhurried sunset dinners to seamless doorstep delivery, discover all the ways to experience Saffron & Stone.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-6 sm:gap-8">
        {SERVICES.map((service) => {
          const isHotel = service.isComingSoon;

          return (
            <div
              key={service.id}
              className={`group flex flex-col justify-between bg-surface-elevated border border-border rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-all duration-300 hover:-translate-y-1 ${
                service.colSpan || "lg:col-span-2"
              }`}
            >
              {/* Photo Banner with subtle zoom */}
              <div className="relative aspect-[16/10] sm:aspect-[16/9] w-full overflow-hidden bg-stone-100">
                <Image
                  src={service.image}
                  alt={service.title}
                  fill
                  sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                  className="object-cover transition-transform duration-300 group-hover:scale-105"
                  loading="lazy"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-transparent" />

                {/* Tag pill */}
                <div className="absolute top-4 left-4 z-10">
                  <span
                    className={`inline-block text-[11px] font-semibold tracking-wider uppercase px-3 py-1 rounded-full backdrop-blur-md shadow-xs ${
                      isHotel
                        ? "bg-amber-500/90 text-stone-950 font-bold"
                        : "bg-black/50 text-white border border-white/20"
                    }`}
                  >
                    {service.tag}
                  </span>
                </div>

                {isHotel && (
                  <div className="absolute top-4 right-4 z-10">
                    <span className="text-[10px] font-semibold tracking-widest uppercase px-2.5 py-1 rounded-md bg-stone-900/90 text-stone-300 border border-stone-700 backdrop-blur-md">
                      Coming Soon
                    </span>
                  </div>
                )}
              </div>

              {/* Text content & link */}
              <div className="flex flex-col flex-grow p-6 justify-between">
                <div>
                  <h3 className="font-display text-2xl font-medium text-ink group-hover:text-accent transition-colors">
                    {service.title}
                  </h3>
                  <p className="mt-3 text-sm text-ink-muted leading-relaxed font-light">
                    {service.description}
                  </p>
                </div>

                <div className="mt-6 pt-4 border-t border-border/80">
                  {isHotel ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-muted/80 tracking-wide">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                      Reservations Open Late 2026
                    </span>
                  ) : (
                    <Link
                      href={service.href || "/menu"}
                      className="inline-flex items-center gap-2 text-sm font-semibold text-accent hover:text-accent-hover tracking-wide transition-all"
                    >
                      <span>{service.actionText}</span>
                      <span className="transition-transform duration-300 group-hover:translate-x-1">→</span>
                    </Link>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
