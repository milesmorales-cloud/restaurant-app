"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CartButton } from "@/components/CartDrawer";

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