"use client";

import { Switch } from "glisse";
import { useState, useCallback } from "react";

const DIETARY_TAGS = [
  { key: "vegan", label: "Vegan" },
  { key: "vegetarian", label: "Vegetarian" },
  { key: "gluten-free", label: "Gluten-Free" },
  { key: "dairy-free", label: "Dairy-Free" },
  { key: "seafood", label: "Seafood" },
] as const;

type DietaryKey = typeof DIETARY_TAGS[number]["key"];

interface DietaryFiltersProps {
  onChange: (active: DietaryKey[]) => void;
}

export function DietaryFilters({ onChange }: DietaryFiltersProps) {
  const [active, setActive] = useState<DietaryKey[]>([]);

  const toggle = useCallback((key: DietaryKey) => {
    setActive(prev => {
      const next = prev.includes(key)
        ? prev.filter(k => k !== key)
        : [...prev, key];
      queueMicrotask(() => onChange(next));
      return next;
    });
  }, [onChange]);

  const reset = useCallback(() => {
    setActive([]);
    onChange([]);
  }, [onChange]);

  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Dietary filters">
      {DIETARY_TAGS.map(({ key, label }) => (
        <label key={key} className="flex items-center gap-2 cursor-pointer">
          <Switch
            checked={active.includes(key)}
            onCheckedChange={() => toggle(key)}
            aria-label={label}
            className="data-[state=checked]:bg-accent data-[state=checked]:border-accent"
          />
          <span className="text-sm font-medium text-ink">{label}</span>
        </label>
      ))}
      {active.length > 0 && (
        <button
          onClick={reset}
          className="ml-2 text-sm font-medium text-accent hover:text-accent-hover transition-colors"
        >
          Clear all
        </button>
      )}
    </div>
  );
}