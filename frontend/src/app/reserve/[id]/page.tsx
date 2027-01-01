"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Button } from "glisse";
import { Clock, CheckCircle, XCircle, AlertCircle, MapPin, Users, Calendar, Loader2, ArrowRight } from "lucide-react";
import { fetchReservation, formatEatTime } from "@/lib/api";
import type { Reservation, AvailableSlot } from "@/types/api";

function ReservationStatus() {
  const params = useParams();
  const id = params.id as string;
  const token = useSearchParams().get("token");
  const router = useRouter();
  const [reservation, setReservation] = useState<Reservation | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const invalidLink = !token || notFound;

  const formatDate = (iso: string) => {
    return new Date(iso + "T00:00:00").toLocaleDateString("en-TZ", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  };

  const formatDateTime = (iso: string) => {
    return new Date(iso).toLocaleString("en-TZ", {
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Africa/Dar_es_Salaam",
      hour12: true,
    });
  };

  useEffect(() => {
    if (!token) return;

    let active = true;
    let interval: NodeJS.Timeout | null = null;

    const fetchData = async () => {
      if (!active) return;
      try {
        const data = await fetchReservation(parseInt(id, 10), token);
        if (!active) return;
        if (data) {
          setReservation(data);
        } else {
          setNotFound(true);
          if (interval) clearInterval(interval);
        }
      } catch {
        if (active) setError("Failed to load reservation");
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchData();

    interval = setInterval(() => {
      if (active) {
        fetchData();
      }
    }, 5000);

    return () => {
      active = false;
      if (interval) clearInterval(interval);
    };
  }, [id, token]);

  if (invalidLink) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center px-4 py-12">
        <div className="text-center max-w-md">
          <AlertCircle className="w-16 h-16 text-rose-500 mx-auto mb-4" />
          <h2 className="font-display text-2xl font-medium text-ink mb-2">Invalid or missing tracking link</h2>
          <p className="text-ink-muted mb-6">
            Please use the link you received when you booked your table.
          </p>
          <Button variant="glass" onClick={() => router.push("/reserve")}>
            Book a Table
          </Button>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center px-4 py-12">
        <div className="text-center">
          <Loader2 className="w-10 h-10 text-accent animate-spin mx-auto mb-4" />
          <p className="text-ink-muted">Loading reservation...</p>
        </div>
      </div>
    );
  }

  if (error || !reservation) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center px-4 py-12">
        <div className="text-center max-w-md">
          <AlertCircle className="w-16 h-16 text-rose-500 mx-auto mb-4" />
          <h2 className="font-display text-2xl font-medium text-ink mb-2">Unable to Load Reservation</h2>
          <p className="text-ink-muted mb-6">{error || "Reservation not found"}</p>
          <Button variant="glass" onClick={() => window.history.back()}>
            Go Back
          </Button>
        </div>
      </div>
    );
  }

  const isPending = reservation.status === "pending";
  const isConfirmed = reservation.status === "confirmed";
  const isDeclined = reservation.status === "cancelled" || reservation.status === "declined";

  const StatusIcon = isPending
    ? <Clock className="w-10 h-10 text-amber-500 animate-pulse" />
    : isConfirmed
    ? <CheckCircle className="w-10 h-10 text-emerald-500" />
    : <XCircle className="w-10 h-10 text-rose-500" />;

  const statusLabel = isPending
    ? "Awaiting Counter Confirmation"
    : isConfirmed
    ? "Reservation Confirmed"
    : "Reservation Declined";

  const statusDescription = isPending
    ? "Your reservation request has been received and is pending approval from our counter team."
    : isConfirmed
    ? "Your table has been confirmed. We look forward to serving you!"
    : "Unfortunately, we could not accommodate your request.";

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-2xl">
        <header className="text-center mb-10">
          <p className="text-sm text-accent font-medium tracking-wider uppercase mb-2">Saffron & Stone</p>
          <h1 className="font-display text-3xl md:text-4xl font-medium text-ink">Reservation Status</h1>
        </header>

        <div className="bg-surface-elevated border border-border rounded-2xl p-6 md:p-8 shadow-sm space-y-6">
          {/* Status Header */}
          <div className="text-center space-y-3">
            <div className="mx-auto w-20 h-20 rounded-full bg-accent/10 flex items-center justify-center">
              {StatusIcon}
            </div>
            <h2 className="font-display text-2xl md:text-3xl font-medium text-ink">{statusLabel}</h2>
            <p className="text-ink-muted max-w-md mx-auto">{statusDescription}</p>

            {isPending && (
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-sm font-medium">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Checking for updates every 5 seconds...</span>
              </div>
            )}
          </div>

          {/* Booking Summary Card */}
          <div className="bg-surface border border-border rounded-xl p-6 space-y-4">
            <h3 className="font-display font-semibold text-lg text-ink flex items-center gap-2">
              <span className="w-8 h-8 rounded-full bg-accent/10 flex items-center justify-center">
                <Calendar className="w-4 h-4 text-accent" />
              </span>
              Booking Details
            </h3>

            <div className="space-y-3">
              <div className="flex items-center justify-between py-2 border-b border-border/50">
                <span className="text-ink-muted flex items-center gap-2">
                  <Calendar className="w-4 h-4" />
                  Date
                </span>
                <span className="font-medium text-ink">{formatDate(reservation.reservation_start)}</span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-border/50">
                <span className="text-ink-muted flex items-center gap-2">
                  <Clock className="w-4 h-4" />
                  Time
                </span>
                <span className="font-display font-medium tabular-nums text-ink">
                  {formatEatTime(reservation.reservation_start)} – {formatEatTime(reservation.reservation_end)}
                </span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-border/50">
                <span className="text-ink-muted flex items-center gap-2">
                  <MapPin className="w-4 h-4" />
                  Table
                </span>
                <span className="font-medium text-ink">Table {reservation.table_number}</span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-border/50">
                <span className="text-ink-muted flex items-center gap-2">
                  <Users className="w-4 h-4" />
                  Party Size
                </span>
                <span className="font-medium text-ink">{reservation.party_size} guest{reservation.party_size > 1 ? "s" : ""}</span>
              </div>
              <div className="flex items-center justify-between py-2">
                <span className="text-ink-muted flex items-center gap-2">
                  <span className="w-4 h-4" />
                  Name
                </span>
                <span className="font-medium text-ink">{reservation.customer_name}</span>
              </div>
              {reservation.special_requests && (
                <div className="pt-2">
                  <span className="text-ink-muted flex items-center gap-2">
                    <span className="w-4 h-4" />
                    Special Requests
                  </span>
                  <p className="text-ink italic mt-1">{reservation.special_requests}</p>
                </div>
              )}
            </div>
          </div>

          {/* Confirmation ID */}
          <div className="flex items-center justify-between p-4 bg-surface border border-border rounded-xl">
            <div>
              <span className="text-sm text-ink-muted">Confirmation ID</span>
              <div className="font-display font-bold tabular-nums text-xl text-accent mt-1">#{reservation.id}</div>
            </div>
            {isConfirmed && (
              <Button
                variant="filled"
                className="px-6 py-3"
                onClick={() => window.open(`/menu?reservation_id=${reservation.id}`, "_blank")}
              >
                Pre-order Food for This Table
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            )}
          </div>

          {/* Declined State - Show Reason and Suggested Slots */}
          {isDeclined && reservation.decline_reason && (
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-rose-500 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="font-medium text-rose-700">Reason for Decline</p>
                  <p className="text-rose-600 text-sm mt-1">{reservation.decline_reason}</p>
                </div>
              </div>
            </div>
          )}

          {isDeclined && reservation.suggested_slots && reservation.suggested_slots.length > 0 && (
            <div className="space-y-4">
              <h3 className="font-display font-semibold text-lg text-ink flex items-center gap-2">
                <span className="w-8 h-8 rounded-full bg-emerald-50/50 flex items-center justify-center">
                  <Clock className="w-4 h-4 text-emerald-600" />
                </span>
                Available Alternative Slots
              </h3>
              <p className="text-ink-muted text-sm">
                Click a slot below to start a new reservation for that time
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {reservation.suggested_slots.map((slot: AvailableSlot) => (
                  <Button
                    key={`${slot.table_id}-${slot.start}`}
                    variant="glass"
                    className="w-full py-4 text-left p-4 hover:bg-emerald-50 border-emerald-200"
                    onClick={() => {
                      const params = new URLSearchParams({
                        date: new Date(slot.start).toISOString().split("T")[0],
                        party_size: reservation.party_size.toString(),
                      });
                      router.push(`/reserve?${params.toString()}`);
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium text-ink">
                          Table {slot.table_number}
                        </p>
                        <p className="text-sm text-ink-muted">
                          {formatDateTime(slot.start)}
                        </p>
                      </div>
                      <ArrowRight className="w-5 h-5 text-emerald-500" />
                    </div>
                  </Button>
                ))}
              </div>
            </div>
          )}

          {/* Pending State - Additional Info */}
          {isPending && (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-amber-500 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="font-medium text-amber-700">What happens next</p>
                  <ul className="text-amber-600 text-sm mt-2 space-y-1 list-disc list-inside">
                    <li>Our counter team will review your request shortly</li>
                    <li>You will receive an SMS confirmation once approved</li>
                    <li>This page will update automatically when the status changes</li>
                    <li>If declined, alternative time slots will be shown here</li>
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* Confirmed State - Additional Info */}
          {isConfirmed && (
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl">
              <div className="flex items-start gap-3">
                <CheckCircle className="w-5 h-5 text-emerald-500 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="font-medium text-emerald-700">Your reservation is confirmed!</p>
                  <ul className="text-emerald-600 text-sm mt-2 space-y-1 list-disc list-inside">
                    <li>A confirmation SMS has been sent to {reservation.customer_phone}</li>
                    <li>Please arrive 10 minutes before your reservation time</li>
                    <li>Call us at +255 22 260 0000 if you need to make changes</li>
                    <li>Cancellations require 2 hours notice</li>
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="mt-6 text-center">
          <Button variant="glass" onClick={() => router.push("/reserve")}>
            Make Another Reservation
          </Button>
        </div>

        <p className="mt-6 text-center text-sm text-ink-muted">
          Questions? Call us at <a href="tel:+255222600000" className="text-accent hover:text-accent-hover font-medium">+255 22 260 0000</a>
        </p>
      </div>
    </div>
  );
}

export default function ReservationStatusPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[60vh] flex items-center justify-center px-4 py-12">
          <Loader2 className="w-10 h-10 text-accent animate-spin" />
        </div>
      }
    >
      <ReservationStatus />
    </Suspense>
  );
}
