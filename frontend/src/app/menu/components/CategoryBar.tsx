"use client";

import { useState, useEffect } from "react";

interface Category {
  id: number;
  name: string;
  slug: string;
  display_order: number;
  is_active: boolean;
}

interface CategoryBarProps {
  categories: Category[];
  activeSlug: string;
  onChange: (slug: string) => void;
}

export function CategoryBar({ categories, activeSlug, onChange }: CategoryBarProps) {
  const [isSticky, setIsSticky] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setIsSticky(window.scrollY > 120);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <nav
      className={`sticky top-0 z-40 flex flex-wrap gap-2 px-4 py-3 bg-[#FBF7F0]/80 backdrop-blur-md border-b border-[#E7DDD0] transition-shadow ${isSticky ? "shadow-md" : ""}`}
      role="tablist"
      aria-label="Menu categories"
    >
      {categories
        .filter(c => c.is_active)
        .sort((a, b) => a.display_order - b.display_order)
        .map(category => {
          const isActive = activeSlug === category.slug;
          return (
            <button
              key={category.slug}
              role="tab"
              aria-selected={isActive}
              aria-controls={`panel-${category.slug}`}
              id={`tab-${category.slug}`}
              className={`whitespace-nowrap px-4 py-2 text-sm font-medium transition-colors rounded-full ${
                isActive
                  ? "bg-[#C2410C] text-white"
                  : "bg-[#FFFDF9] text-[#1C1917] border border-[#E7DDD0] hover:border-[#C2410C] hover:text-[#C2410C]"
              }`}
              onClick={() => onChange(category.slug)}
            >
              {category.name}
            </button>
          );
        })}
    </nav>
  );
}