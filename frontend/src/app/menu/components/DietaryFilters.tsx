"use client";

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
      {DIETARY_TAGS.map(({ key, label }) => {
        const isActive = active.includes(key);
        return (
          <button
            key={key}
            type="button"
            role="switch"
            aria-checked={isActive}
            aria-label={label}
            onClick={() => toggle(key)}
            className={`flex items-center px-3 py-1.5 rounded-full text-xs font-medium transition-all duration-150 ease-out ${
              isActive
                ? "bg-[#3F6212] text-white shadow-sm"
                : "bg-[#FFFDF9] text-[#1C1917] border border-[#E7DDD0] hover:border-[#C2410C] hover:text-[#C2410C] hover:bg-[#FBF7F0]"
            } focus-visible:ring-2 focus-visible:ring-[#C2410C] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FBF7F0]}`}
          >
            {label}
          </button>
        );
      })}
      {active.length > 0 && (
        <button
          onClick={reset}
          className="ml-2 px-3 py-1.5 text-xs font-medium text-[#C2410C] hover:text-[#3F6212] transition-colors focus-visible:ring-2 focus-visible:ring-[#C2410C] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FBF7F0]"
        >
          Clear all
        </button>
      )}
    </div>
  );
}