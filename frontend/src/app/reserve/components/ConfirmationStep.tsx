"use client";

import { Button } from "glisse";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createReservation } from "@/lib/api";
import type { AvailableSlot } from "@/types/api";

interface ConfirmationStepProps {
  partySize: number;
  date: string;
  slot: AvailableSlot;
  formData: {
    name: string;
    phone: string;
    email: string;
    requests: string;
  };
  onBack: () => void;
}

export function ConfirmationStep({ partySize, date, slot, formData, onBack }: ConfirmationStepProps) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const formatDate = (iso: string) => {
    return new Date(iso + "T00:00:00").toLocaleDateString("en-TZ", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  };

  const formatTime = (iso: string) => {
    return new Date(iso).toLocaleTimeString("en-TZ", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Africa/Dar_es_Salaam",
      hour12: true,
    });
  };

  const formatDuration = (start: string, end: string) => {
    const diff = (new Date(end).getTime() - new Date(start).getTime()) / (1000 * 60);
    return `${diff} minutes`;
  };

  const handleConfirm = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await createReservation({
        table_id: slot.table_id,
        customer_name: formData.name,
        customer_phone: formData.phone,
        party_size: partySize,
        reservation_start: slot.start,
        reservation_end: slot.end,
      });
      router.push(`/reserve/${res.id}?token=${encodeURIComponent(res.access_token)}`);
    } catch (e: unknown) {
      const err = e as { detail?: string };
      setError(err.detail || "Booking failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="text-center">
        <p className="text-sm text-accent font-medium tracking-wider mb-2">Review & Confirm</p>
        <h2 className="font-display text-3xl md:text-4xl font-medium text-ink">Confirm your reservation</h2>
        <p className="mt-2 text-ink-muted">Please review the details below</p>
      </div>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-sm" role="alert">
          {error}
        </div>
      )}

      <div className="bg-surface-elevated border border-border rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between py-3 border-b border-border">
          <span className="text-ink-muted">Date</span>
          <span className="font-medium text-ink">{formatDate(date)}</span>
        </div>
        <div className="flex items-center justify-between py-3 border-b border-border">
          <span className="text-ink-muted">Time</span>
          <span className="font-display font-medium tabular-nums text-ink">{formatTime(slot.start)}</span>
        </div>
        <div className="flex items-center justify-between py-3 border-b border-border">
          <span className="text-ink-muted">Duration</span>
          <span className="font-medium text-ink">{formatDuration(slot.start, slot.end)}</span>
        </div>
        <div className="flex items-center justify-between py-3 border-b border-border">
          <span className="text-ink-muted">Table</span>
          <span className="font-medium text-ink">{slot.table_number}</span>
        </div>
        <div className="flex items-center justify-between py-3 border-b border-border">
          <span className="text-ink-muted">Party Size</span>
          <span className="font-display font-medium tabular-nums text-ink">{partySize} guest{partySize > 1 ? "s" : ""}</span>
        </div>
        <div className="flex items-start justify-between py-3">
          <span className="text-ink-muted">Name</span>
          <span className="font-medium text-ink text-right">{formData.name}</span>
        </div>
        <div className="flex items-start justify-between py-3">
          <span className="text-ink-muted">Phone</span>
          <span className="font-medium text-ink text-right">{formData.phone}</span>
        </div>
        {formData.email && (
          <div className="flex items-start justify-between py-3 border-b border-border">
            <span className="text-ink-muted">Email</span>
            <span className="font-medium text-ink text-right">{formData.email}</span>
          </div>
        )}
        {formData.requests && (
          <div className="flex items-start justify-between py-3">
            <span className="text-ink-muted">Requests</span>
            <span className="font-medium text-ink text-right">{formData.requests}</span>
          </div>
        )}
      </div>

      <div className="flex gap-4">
        <Button variant="glass" className="flex-1 py-4" onClick={onBack} disabled={submitting}>
          Back
        </Button>
        <Button className="flex-1 py-4" onClick={handleConfirm} disabled={submitting}>
          {submitting ? "Confirming..." : "Confirm Reservation"}
        </Button>
      </div>
    </div>
  );
}