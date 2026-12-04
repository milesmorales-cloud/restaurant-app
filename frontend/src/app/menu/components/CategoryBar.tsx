"use client";

import { useState, useEffect, useRef, useCallback } from "react";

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
  const navRef = useRef<HTMLElement>(null);
  const buttonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  useEffect(() => {
    const handleScroll = () => {
      setIsSticky(window.scrollY > 120);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLButtonElement>, slug: string) => {
    const activeButtons = Array.from(buttonRefs.current.values()).filter(btn => !btn.disabled);
    const currentIndex = activeButtons.findIndex(btn => btn.dataset.slug === slug);

    if (e.key === "ArrowRight") {
      e.preventDefault();
      const nextIndex = (currentIndex + 1) % activeButtons.length;
      activeButtons[nextIndex]?.focus();
      activeButtons[nextIndex]?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      const prevIndex = (currentIndex - 1 + activeButtons.length) % activeButtons.length;
      activeButtons[prevIndex]?.focus();
      activeButtons[prevIndex]?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    } else if (e.key === "Home") {
      e.preventDefault();
      activeButtons[0]?.focus();
      activeButtons[0]?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    } else if (e.key === "End") {
      e.preventDefault();
      activeButtons[activeButtons.length - 1]?.focus();
      activeButtons[activeButtons.length - 1]?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
  }, []);

  return (
    <nav
      ref={navRef}
      className={`sticky top-0 z-40 flex flex-wrap gap-2 px-4 py-3 bg-[#FBF7F0]/80 backdrop-blur-md border-b border-[#E7DDD0] transition-shadow ${isSticky ? "shadow-md" : ""}`}
      role="tablist"
      aria-label="Menu categories"
      aria-orientation="horizontal"
    >
      {categories
        .filter(c => c.is_active)
        .sort((a, b) => a.display_order - b.display_order)
        .map((category) => {
          const isActive = activeSlug === category.slug;
          return (
            <button
              key={category.slug}
              ref={(el) => {
                if (el) buttonRefs.current.set(category.slug, el);
                else buttonRefs.current.delete(category.slug);
              }}
              data-slug={category.slug}
              role="tab"
              aria-selected={isActive}
              aria-controls={`panel-${category.slug}`}
              id={`tab-${category.slug}`}
              className={`whitespace-nowrap px-4 py-2 text-sm font-medium transition-all duration-150 ease-out rounded-xl ${
                isActive
                  ? "bg-[#C2410C] text-white shadow-sm"
                  : "bg-[#FFFDF9] text-[#1C1917] border border-[#E7DDD0] hover:border-[#C2410C] hover:text-[#C2410C] hover:bg-[#FBF7F0]"
              } focus-visible:ring-2 focus-visible:ring-[#C2410C] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FBF7F0]`}
              onClick={() => onChange(category.slug)}
              onKeyDown={(e) => handleKeyDown(e, category.slug)}
            >
              {category.name}
            </button>
          );
        })}
    </nav>
  );
}