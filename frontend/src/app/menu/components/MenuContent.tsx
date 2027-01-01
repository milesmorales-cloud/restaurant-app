"use client";

import { useState, useMemo } from "react";
import type { Category } from "@/types/api";
import { CategoryBar } from "./CategoryBar";
import { DietaryFilters } from "./DietaryFilters";
import { DishCard } from "./DishCard";

interface MenuContentProps {
  categories: Category[];
}

export function MenuContent({ categories }: MenuContentProps) {
  const firstActive = categories.find(c => c.is_active);
  const defaultSlug = firstActive?.slug || "starters";
  const [activeSlug, setActiveSlug] = useState<string>(defaultSlug);
  const [dietaryFilters, setDietaryFilters] = useState<string[]>([]);

  const activeCategory = useMemo(
    () => categories.find(c => c.slug === activeSlug),
    [categories, activeSlug]
  );

  const filteredItems = useMemo(() => {
    if (!activeCategory) return [];
    return activeCategory.items.filter(item => {
      if (!item.is_available) return false;
      if (dietaryFilters.length === 0) return true;
      return dietaryFilters.every(tag => item.dietary_tags.includes(tag));
    });
  }, [activeCategory, dietaryFilters]);

  if (!activeCategory) {
    return (
      <div className="py-12 text-center text-ink-muted">
        <p>No categories available.</p>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <header className="mb-8">
        <h1 className="font-display text-3xl md:text-4xl font-medium text-ink mb-2">
          Our Menu
        </h1>
        <p className="text-ink-muted">
          Seasonal dishes crafted with locally-sourced ingredients
        </p>
      </header>

      <div className="sticky top-16 z-20 bg-[#FBF7F0]/95 backdrop-blur-sm border-b border-[#E7DDD0]/70 py-2.5">
        <div className="flex flex-col gap-1.5">
          <CategoryBar
            categories={categories}
            activeSlug={activeSlug}
            onChange={setActiveSlug}
          />
          <DietaryFilters onChange={setDietaryFilters} />
        </div>
      </div>

      <section
        id={`panel-${activeSlug}`}
        role="tabpanel"
        aria-labelledby={`tab-${activeSlug}`}
        className="mt-8"
      >
        {filteredItems.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-ink-muted mb-4">
              {dietaryFilters.length > 0
                ? `No dishes match your filters: ${dietaryFilters.join(", ")}`
                : `No dishes available in ${activeCategory.name}`}
            </p>
            {dietaryFilters.length > 0 && (
              <button
                onClick={() => setDietaryFilters([])}
                className="text-accent hover:text-accent-hover font-medium text-sm"
              >
                Clear all filters
              </button>
            )}
          </div>
        ) : (
          <div
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6"
            role="list"
            aria-label={`${activeCategory.name} dishes`}
          >
            {filteredItems.map(item => (
              <DishCard key={item.id} item={item} categorySlug={activeCategory.slug} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}