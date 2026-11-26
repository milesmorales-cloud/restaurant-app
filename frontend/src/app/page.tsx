import Link from "next/link";
import { Button } from "glisse";

const LocationIcon = () => (
  <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.5} aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M17.657 18.657A8 8 0 016.343 7.343S7 9 9 10c0-2 .5-5 2.986-7C14 5 16.09 5.777 17.656 7.343A7.975 7.975 0 0120 13a7.975 7.975 0 01-2.343 5.657z" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
  </svg>
);

const ClockIcon = () => (
  <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.5} aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
  </svg>
);

const PhoneIcon = () => (
  <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={1.5} aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
  </svg>
);

export default function Home() {
  return (
    <section className="flex flex-col items-center justify-center min-h-[80vh] gap-10 px-6 text-center">
      <div className="max-w-2xl">
        <p className="font-sans text-sm tracking-widest uppercase text-accent mb-4">Contemporary Mediterranean</p>
        <h1 className="font-display text-5xl md:text-7xl lg:text-8xl font-medium leading-tight tracking-tight">
          Saffron <span className="text-accent">&</span> Stone
        </h1>
        <p className="mt-6 text-lg md:text-xl text-ink-muted max-w-prose leading-relaxed">
          Seasonal ingredients, wood-fired flavors, and warm hospitality in the heart of Dar es Salaam.
        </p>
      </div>
      <div className="flex flex-col sm:flex-row gap-4 mt-4">
        <Button variant="filled" className="w-full sm:w-auto px-8 py-4 text-sm tracking-wider">
          <Link href="/menu" className="flex items-center justify-center">Explore the Menu</Link>
        </Button>
        <Button variant="glass" className="w-full sm:w-auto px-8 py-4 text-sm tracking-wider">
          <Link href="/reserve" className="flex items-center justify-center">Reserve a Table</Link>
        </Button>
      </div>
      <div className="mt-16 flex flex-wrap justify-center gap-x-10 gap-y-6 text-sm text-ink-muted">
        <div className="flex items-center gap-2">
          <span className="font-medium text-ink"><LocationIcon /> Msasani Peninsula, Dar es Salaam</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-medium text-ink"><ClockIcon /> Tue–Sat 12:00–22:00 · Sun 12:00–20:00</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-medium text-ink"><PhoneIcon /> +255 22 260 0000</span>
        </div>
      </div>
    </section>
  );
}
