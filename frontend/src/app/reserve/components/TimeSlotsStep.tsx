"use client";

import { Button } from "glisse";
import { useState, useEffect, useCallback } from "react";
import { fetchAvailability } from "@/lib/api";
import type { AvailableSlot } from "@/types/api";

interface TimeSlotsStepProps {
  date: string;
  partySize: number;
  selectedSlot: AvailableSlot | null;
  onSelectSlot: (slot: AvailableSlot) => void;
  onNext: () => void;
  onBack: () => void;
}

export function TimeSlotsStep({ date, partySize, selectedSlot, onSelectSlot, onNext, onBack }: TimeSlotsStepProps) {
  const [slots, setSlots] = useState<AvailableSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const isDisabled = !selectedSlot || loading;

  const loadSlots = useCallback(async () => {
    if (!date) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAvailability(date, partySize);
      setSlots(data.slots || []);
    } catch {
      setError("Failed to load availability. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [date, partySize]);

  useEffect(() => {
    // Schedule the async load to run after the current render pass
    const timer = setTimeout(() => {
      loadSlots();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadSlots]);

  const formatTime = (iso: string) => {
    return new Date(iso).toLocaleTimeString("en-TZ", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Africa/Dar_es_Salaam",
      hour12: true,
    });
  };

  const formatDuration = (start: string, end: string) => {
    const startTime = new Date(start);
    const endTime = new Date(end);
    const diff = (endTime.getTime() - startTime.getTime()) / (1000 * 60);
    return `${diff} min`;
  };

  return (
    <div className="space-y-6">
      <div className="text-center">
        <p className="text-sm text-accent font-medium tracking-wider mb-2">Step 3 of 4</p>
        <h2 className="font-display text-3xl md:text-4xl font-medium text-ink">Choose your time</h2>
        <p className="mt-2 text-ink-muted">Available slots for {new Date(date + "T00:00:00").toLocaleDateString("en-TZ", { weekday: "long", month: "long", day: "numeric" })} · Party of {partySize}</p>
      </div>

      {error && (
        <div className="p-4 bg-accent/10 border border-accent/20 rounded-lg text-accent text-sm" role="alert">
          {error}
          <button
            onClick={loadSlots}
            className="mt-2 inline-flex items-center gap-1 text-xs font-medium underline underline-offset-4 hover:text-accent-hover"
          >
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4" aria-busy="true">
          {[1, 2, 3, 4, 5, 6].map(i => (
            <div key={i} className="p-4 border border-border rounded-xl bg-surface-elevated/50">
              <div className="h-6 bg-stone-200 rounded w-3/4 mb-2 animate-pulse"></div>
              <div className="h-4 bg-stone-200 rounded w-1/2 animate-pulse"></div>
            </div>
          ))}
        </div>
      ) : slots.length === 0 ? (
        <div className="py-16 text-center">
          <p className="text-ink-muted mb-4">No tables available for this date and party size</p>
          <p className="text-sm text-ink-muted">Try a different date or call us at +255 22 260 0000</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4" role="listbox" aria-label="Available time slots">
          {slots.map(slot => {
            const isSelected = selectedSlot?.start === slot.start && selectedSlot?.table_id === slot.table_id;
            return (
              <button
                key={`${slot.table_id}-${slot.start}`}
                role="option"
                aria-selected={isSelected}
                onClick={() => onSelectSlot(slot)}
                className={`p-4 border-2 rounded-xl transition-colors text-left ${
                  isSelected
                    ? "border-accent bg-accent/10 shadow-lg shadow-accent/20"
                    : "border-border bg-surface-elevated hover:border-accent/50 hover:bg-accent/5"
                }`}
              >
                <div className="font-display text-lg font-medium tabular-nums text-ink mb-1">
                  {formatTime(slot.start)}
                </div>
                <div className="flex items-center gap-2 text-sm text-ink-muted mb-2">
                  <span className="font-medium text-ink">Table {slot.table_number}</span>
                  <span className="text-accent">·</span>
                  <span>{formatDuration(slot.start, slot.end)}</span>
                </div>
                {isSelected && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-accent">
                    <span className="w-2 h-2 rounded-full bg-accent"></span>
                    Selected
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      <div className="flex gap-4 pt-4">
        <Button variant="glass" className="flex-1 py-4" onClick={onBack}>
          Back
        </Button>
        {/*
          The disabled filled button must render the muted Saffron & Stone
          disabled token instead of glisse's default light-blue fill.
          `!bg-disabled`/`!text-disabled-fg` override glisse's higher-specificity
          `.lg-button[data-variant=filled]:disabled` rule.
        */}
        <Button
          variant="filled"
          className={`flex-1 py-4 ${isDisabled ? "!bg-disabled !text-disabled-fg" : ""}`}
          onClick={onNext}
          disabled={isDisabled}
        >
          {selectedSlot ? "Continue" : "Select a time"}
        </Button>
      </div>
    </div>
  );
}