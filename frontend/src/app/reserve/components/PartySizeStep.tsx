"use client";

import { Button } from "glisse";

interface PartySizeStepProps {
  partySize: number;
  onChange: (size: number) => void;
  onNext: () => void;
}

export function PartySizeStep({ partySize, onChange, onNext }: PartySizeStepProps) {
  const sizes = [1, 2, 3, 4, 5, 6, 7, 8];

  return (
    <div className="space-y-6">
      <div className="text-center">
        <p className="text-sm text-accent font-medium tracking-wider mb-2">Step 1 of 4</p>
        <h2 className="font-display text-3xl md:text-4xl font-medium text-ink">How many guests?</h2>
        <p className="mt-2 text-ink-muted">Select your party size</p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3" role="radiogroup" aria-label="Party size">
        {sizes.map(size => (
          <button
            key={size}
            role="radio"
            aria-checked={partySize === size}
            onClick={() => onChange(size)}
            className={`aspect-square rounded-xl border-2 font-display text-xl font-medium transition-all whitespace-nowrap ${
              partySize === size
                ? "border-accent bg-accent/10 text-accent shadow-lg shadow-accent/20"
                : "border-border text-ink hover:border-accent/50 hover:bg-accent/5"
            }`}
          >
            {size}
            {size >= 7 && <span className="inline-block text-xs font-sans font-normal ml-1">+</span>}
          </button>
        ))}
      </div>

      <div className="pt-4">
        <Button className="w-full py-4 text-lg min-h-[44px]" onClick={onNext} disabled={!partySize}>
          Continue
        </Button>
      </div>
    </div>
  );
}