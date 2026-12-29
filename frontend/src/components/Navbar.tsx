"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Globe, ChevronDown, Check } from "lucide-react";
import { useCurrency } from "@/context/CurrencyContext";
import { CartButton } from "@/components/CartDrawer";

function CurrencySwitcher({ isTransparent }: { isTransparent: boolean }) {
  const { currency, setCurrency, supportedCurrencies } = useCurrency();
  const [open, setOpen] = useState(false);

  return (
    <div className="relative" role="region" aria-label="Currency">
      <button
        onClick={() => setOpen((o) => !o)}
        className={`flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
          isTransparent
            ? "text-white hover:bg-white/10"
            : "text-ink hover:bg-stone-200/60"
        }`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Current currency ${currency}`}
      >
        <Globe className="w-4 h-4" aria-hidden="true" />
        <span>{currency}</span>
        <ChevronDown className="w-3 h-3" aria-hidden="true" />
      </button>
      {open && (
        <div className="absolute right-0 mt-1.5 w-20 rounded-xl border border-border bg-[#FFFDF9]/95 backdrop-blur-xl shadow-lg py-1 z-50">
          {supportedCurrencies.map((code) => (
            <button
              key={code}
              onClick={() => {
                setCurrency(code);
                setOpen(false);
              }}
              className={`flex items-center gap-2 w-full px-3 py-1.5 text-xs transition-colors ${
                code === currency
                  ? "bg-accent text-white"
                  : "text-ink hover:bg-stone-100"
              }`}
            >
              {code === currency && (
                <Check className="w-3 h-3 shrink-0" aria-hidden="true" />
              )}
              <span className="font-display tabular-nums">{code}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Navbar() {
  const pathname = usePathname();
  const isHome = pathname === "/";
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY >= 40);
    };

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const isTransparent = isHome && !isScrolled;

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-40 flex justify-between items-center px-6 py-4 transition-all duration-300 ${
        isTransparent
          ? "bg-gradient-to-b from-black/50 to-transparent border-b border-transparent text-white"
          : "bg-[#FBF7F0]/90 backdrop-blur-md text-[#1C1917] border-b border-[#E7DDD0] shadow-xs"
      }`}
    >
      <Link
        href="/"
        className={`font-display text-lg sm:text-xl font-medium tracking-tight whitespace-nowrap transition-colors ${
          isTransparent ? "text-white hover:text-amber-200" : "text-ink hover:text-accent"
        }`}
        aria-label="Saffron & Stone - Home"
      >
        Saffron & Stone
      </Link>
      <nav
        className="flex gap-3.5 sm:gap-6 font-medium text-sm tracking-wide items-center"
        aria-label="Main navigation"
      >
        <Link
          href="/"
          className={`transition-colors ${
            isTransparent ? "text-white hover:text-amber-200" : "hover:text-accent"
          }`}
        >
          Home
        </Link>
        <Link
          href="/menu"
          className={`transition-colors ${
            isTransparent ? "text-white hover:text-amber-200" : "hover:text-accent"
          }`}
        >
          Menu
        </Link>
        <Link
          href="/reserve"
          className={`transition-colors ${
            isTransparent ? "text-white hover:text-amber-200" : "hover:text-accent"
          }`}
        >
          Reserve
        </Link>
        <CurrencySwitcher isTransparent={isTransparent} />
        <CartButton
          className={
            isTransparent
              ? "text-white hover:bg-white/10"
              : "text-ink hover:bg-stone-200/60"
          }
        />
      </nav>
    </header>
  );
}

export function MainContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isHome = pathname === "/";

  return (
    <main className={`flex-grow ${isHome ? "pt-0" : "pt-20 sm:pt-24"}`}>
      {children}
    </main>
  );
}