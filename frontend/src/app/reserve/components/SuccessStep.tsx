"use client";

import { Button } from "glisse";
import { useRouter } from "next/navigation";
import type { Reservation } from "@/types/api";

interface SuccessStepProps {
  reservation: Reservation;
  partySize: number;
  date: string;
  slot: {
    start: string;
    end: string;
    table_number: string;
  };
  formData: {
    name: string;
    phone: string;
    email: string;
    requests: string;
  };
  onNewReservation: () => void;
}

export function SuccessStep({ reservation, partySize, date, slot, formData, onNewReservation }: SuccessStepProps) {
  const router = useRouter();
  const handleMenuClick = () => router.push("/menu");
  const handlePreOrderClick = () => router.push(`/menu?reservation_id=${reservation.id}`);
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

  return (
    <div className="space-y-6 text-center">
      <div className="mx-auto w-20 h-20 rounded-full bg-accent/10 flex items-center justify-center mb-6">
        <svg className="w-10 h-10 text-accent" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
        </svg>
      </div>

      <h2 className="font-display text-3xl md:text-4xl font-medium text-ink">Reservation Confirmed</h2>
      <p className="text-ink-muted">We look forward to serving you</p>

      <div className="bg-surface-elevated border border-border rounded-xl p-6 text-left max-w-md mx-auto">
        <div className="flex items-center justify-between mb-4">
          <span className="text-sm text-ink-muted">Confirmation ID</span>
          <span className="font-display font-bold tabular-nums text-xl text-accent">#{reservation.id}</span>
        </div>
        <div className="space-y-3 text-sm">
          <div className="flex justify-between">
            <span className="text-ink-muted">Date</span>
            <span className="font-medium text-ink">{formatDate(date)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-ink-muted">Time</span>
            <span className="font-display font-medium tabular-nums text-ink">{formatTime(slot.start)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-ink-muted">Table</span>
            <span className="font-medium text-ink">{slot.table_number}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-ink-muted">Party</span>
            <span className="font-medium text-ink">{partySize} guest{partySize > 1 ? "s" : ""}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-ink-muted">Name</span>
            <span className="font-medium text-ink">{formData.name}</span>
          </div>
        </div>
      </div>

      <div className="p-4 bg-surface-elevated border border-border rounded-xl text-sm text-ink-muted">
        <p className="font-medium text-ink mb-2">What happens next</p>
        <ul className="space-y-1 text-left max-w-md mx-auto">
          <li className="flex items-start gap-2">{"•"} A confirmation SMS has been sent to {formData.phone}</li>
          <li className="flex items-start gap-2">{"•"} Please arrive 10 minutes before your reservation time</li>
          <li className="flex items-start gap-2">{"•"} Call us at +255 22 260 0000 if you need to make changes</li>
          <li className="flex items-start gap-2">{"•"} Cancellations require 2 hours notice</li>
        </ul>
      </div>

      <div className="flex flex-col sm:flex-row gap-4 justify-center">
        <Button variant="filled" className="w-full sm:w-auto px-8 py-4" onClick={onNewReservation}>
          Make Another Reservation
        </Button>
        <Button variant="filled" className="w-full sm:w-auto px-8 py-4 bg-accent/10 text-accent hover:bg-accent/20" onClick={handlePreOrderClick}>
          Pre-order Food for This Table
        </Button>
        <Button variant="glass" className="w-full sm:w-auto px-8 py-4" onClick={handleMenuClick}>
          View Menu
        </Button>
      </div>
    </div>
  );
}