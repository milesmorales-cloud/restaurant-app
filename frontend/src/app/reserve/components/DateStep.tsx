"use client";

import { Button } from "glisse";
import { useEffect } from "react";

interface DateStepProps {
  date: string;
  onChange: (date: string) => void;
  onNext: () => void;
  onBack: () => void;
}

export function DateStep({ date, onChange, onNext, onBack }: DateStepProps) {
  const today = new Date();
  const max = new Date();
  max.setDate(today.getDate() + 60);

  // Use local date (YYYY-MM-DD) for date input, not UTC
  const minDate = today.toLocaleDateString("en-CA");
  const maxDate = max.toLocaleDateString("en-CA");

  // Initialize date to today if not provided
  useEffect(() => {
    if (!date) {
      onChange(minDate);
    }
  }, [date, onChange, minDate]);

  const formatDate = (iso: string) => {
    const d = new Date(iso + "T00:00:00");
    return d.toLocaleDateString("en-TZ", {
      weekday: "short",
      month: "short",
      day: "numeric",
    });
  };

  return (
    <div className="space-y-6">
      <div className="text-center">
        <p className="text-sm text-accent font-medium tracking-wider mb-2">Step 2 of 4</p>
        <h2 className="font-display text-3xl md:text-4xl font-medium text-ink">When would you like to dine?</h2>
        <p className="mt-2 text-ink-muted">We accept reservations up to 60 days in advance</p>
      </div>

      <div className="flex flex-col items-center gap-4">
        <input
          type="date"
          value={date}
          onChange={e => onChange(e.target.value)}
          min={minDate}
          max={maxDate}
          className="w-full sm:w-64 px-4 py-3 text-center text-lg font-display tabular-nums border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent min-h-[44px]"
          aria-label="Reservation date"
        />
        {date && (
          <p className="text-ink-muted">
            Selected: <span className="font-medium text-ink">{formatDate(date)}</span>
          </p>
        )}
      </div>

      <div className="flex gap-4 pt-4">
        <Button variant="glass" className="flex-1 py-4" onClick={onBack}>
          Back
        </Button>
        <Button variant="filled" className="flex-1 py-4" onClick={onNext} disabled={!date}>
          Continue
        </Button>
      </div>
    </div>
  );
}