"use client";

import { Button } from "glisse";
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
      className={`sticky top-0 z-40 flex flex-wrap gap-2 px-4 py-3 bg-surface/80 backdrop-blur-md border-b border-border transition-shadow ${isSticky ? "shadow-md" : ""}`}
      role="tablist"
      aria-label="Menu categories"
    >
      {categories
        .filter(c => c.is_active)
        .sort((a, b) => a.display_order - b.display_order)
        .map(category => (
          <Button
            key={category.slug}
            role="tab"
            aria-selected={activeSlug === category.slug}
            aria-controls={`panel-${category.slug}`}
            id={`tab-${category.slug}`}
            variant={activeSlug === category.slug ? "filled" : "glass"}
            className="whitespace-nowrap px-4 py-2 text-sm font-medium transition-colors"
            onClick={() => onChange(category.slug)}
          >
            {category.name}
          </Button>
        ))}
    </nav>
  );
}