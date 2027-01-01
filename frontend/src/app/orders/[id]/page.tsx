"use client";

import { useState, useEffect } from "react";
import { Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { fetchOrder, cancelOrder, submitOrderFeedback } from "@/lib/api";
import { formatPrice } from "@/lib/api";
import { useCurrency } from "@/context/CurrencyContext";
import { OrderOut, OrderType } from "@/types/api";
import { Button } from "glisse";
import Link from "next/link";
import { ArrowLeft, X, Clock, Loader2, Check, Star } from "lucide-react";

const ORDER_TYPE_LABELS: Record<OrderType, string> = {
  pickup: "Pickup / Takeaway",
  delivery: "Delivery",
  reservation_preorder: "Reservation Pre-order",
};

const STATUS_LABELS: Record<string, string> = {
  pending: "Pending Confirmation",
  confirmed: "Confirmed",
  preparing: "Preparing",
  ready: "Ready for Pickup",
  out_for_delivery: "Out for Delivery",
  completed: "Completed",
  cancelled: "Cancelled",
};

const STATUS_BADGE_STYLES: Record<string, string> = {
  pending: "bg-amber-100/90 text-amber-900 border border-amber-300/60",
  confirmed: "bg-blue-100/90 text-blue-900 border border-blue-300/60",
  preparing: "bg-sky-100/90 text-sky-900 border border-sky-300/60",
  ready: "bg-emerald-100/90 text-emerald-900 border border-emerald-300/60",
  out_for_delivery: "bg-purple-100/90 text-purple-900 border border-purple-300/60",
  completed: "bg-emerald-100/90 text-emerald-900 border border-emerald-300/60",
  cancelled: "bg-rose-100/90 text-rose-900 border border-rose-300/60",
};

interface TrackerStep {
  key: string;
  label: string;
  sublabel: string;
}

const TRACKER_STEPS: TrackerStep[] = [
  { key: "placed", label: "Order Placed", sublabel: "Received by restaurant" },
  { key: "confirmed", label: "Confirmed", sublabel: "Kitchen accepted" },
  { key: "preparing", label: "Preparing", sublabel: "Cooking in progress" },
  { key: "ready", label: "Ready", sublabel: "Ready for pickup / handover" },
  { key: "completed", label: "Completed", sublabel: "Fulfilled" },
];

function getStepIndex(status: string): number {
  switch (status) {
    case "pending":
      return 0;
    case "confirmed":
      return 1;
    case "preparing":
      return 2;
    case "ready":
    case "out_for_delivery":
      return 3;
    case "completed":
      return 4;
    default:
      return -1;
  }
}

function OrderDetail() {
  const params = useParams();
  const token = useSearchParams().get("token");
  const orderId = params.id ? Number(params.id) : null;
  const [order, setOrder] = useState<OrderOut | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isCancelling, setIsCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const invalidLink = !token || notFound;
  const { formatPrice: formatForeign, isForeign } = useCurrency();

  // Initial load
  useEffect(() => {
    if (!orderId || !token) return;

    let isMounted = true;

    fetchOrder(orderId, token)
      .then((data) => {
        if (!isMounted) return;
        if (!data) {
          setNotFound(true);
        } else {
          setOrder(data);
        }
      })
      .catch(() => {
        if (!isMounted) return;
        setError("Failed to load order");
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [orderId, token]);

  // Automatic polling every 5s while in active status
  useEffect(() => {
    if (!orderId || !token || !order) return;

    const activeStatuses = ["pending", "confirmed", "preparing", "ready"];
    if (!activeStatuses.includes(order.status)) {
      return;
    }

    const intervalId = setInterval(async () => {
      try {
        const freshOrder = await fetchOrder(orderId, token);
        if (freshOrder) {
          setOrder(freshOrder);
        }
      } catch {
        // Keep existing order state on transient network errors
      }
    }, 5000);

    return () => clearInterval(intervalId);
  }, [orderId, token, order]);

  const handleCancel = async () => {
    if (!orderId || !token || !confirm("Are you sure you want to cancel this order?")) return;

    setIsCancelling(true);
    try {
      const updatedOrder = await cancelOrder(orderId, token);
      setOrder(updatedOrder);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to cancel order");
    } finally {
      setIsCancelling(false);
    }
  };

  if (invalidLink) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-medium text-ink mb-2">Invalid or missing tracking link</h1>
        <p className="text-ink-muted mb-6">
          Please use the link you received when you placed your order.
        </p>
        <Link href="/menu">
          <Button variant="filled" className="px-6 py-3">
            Browse Menu
          </Button>
        </Link>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-accent border-t-transparent mx-auto mb-4" />
        <p className="text-ink-muted font-medium">Loading your order details...</p>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-medium text-ink mb-2">Unable to Load Order</h1>
        <p className="text-ink-muted mb-6">{error || "Order not found"}</p>
        <Link href="/menu">
          <Button variant="filled" className="px-6 py-3">
            Browse Menu
          </Button>
        </Link>
      </div>
    );
  }

  const formatDate = (iso: string) => {
    return new Date(iso).toLocaleDateString("en-TZ", {
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const currentStep = getStepIndex(order.status);
  const isCancelled = order.status === "cancelled";
  const canCancel = order.status === "pending";
  const isActivelyTracking = ["pending", "confirmed", "preparing", "ready"].includes(order.status);

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      {/* Top Navigation */}
      <header className="mb-8">
        <Link
          href="/menu"
          className="inline-flex items-center gap-2 text-sm text-ink-muted hover:text-accent transition-colors mb-6"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to Menu
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="font-display text-3xl font-medium text-ink">Order #{order.id}</h1>
              {isActivelyTracking && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 transition-colors duration-400">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  Live Status
                </span>
              )}
            </div>
            <p className="text-sm text-ink-muted mt-1">Placed on {formatDate(order.created_at)}</p>
          </div>
          <div>
            <span
              className={`inline-block px-3.5 py-1.5 rounded-full text-sm font-medium tracking-wide transition-all duration-400 ease-out ${
                STATUS_BADGE_STYLES[order.status] || "bg-stone-100 text-stone-800"
              }`}
            >
              {STATUS_LABELS[order.status] || order.status}
            </span>
          </div>
        </div>
      </header>

      {/* Visual Progress Tracker or Cancelled State */}
      {isCancelled ? (
        <section className="bg-rose-50/90 border border-rose-200 rounded-2xl p-6 mb-8">
          <div className="flex items-start gap-4">
            <div className="w-10 h-10 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
              <X className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-lg font-medium text-rose-950">Order Cancelled</h2>
              {order.void_reason ? (
                <p className="text-sm text-rose-800">
                  <span className="font-semibold">Reason:</span> {order.void_reason}
                </p>
              ) : (
                <p className="text-sm text-rose-700">This order has been cancelled.</p>
              )}
              <p className="text-xs text-rose-600/90 pt-1">
                If you believe this was an error, please visit the counter or call us directly.
              </p>
            </div>
          </div>
        </section>
      ) : (
        <section className="bg-surface-elevated border border-border rounded-2xl p-6 sm:p-8 mb-8 shadow-xs">
          {/* Active Status Callout / ETA Highlight */}
          {order.estimated_minutes ? (
            <div className="mb-6 p-4 rounded-xl bg-amber-50/70 border border-amber-200/80 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                  <Clock className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-xs uppercase tracking-wider font-semibold text-amber-800">Estimated Wait Time</p>
                  <p className="text-sm text-amber-950">
                    Kitchen estimate:{" "}
                    <span className="font-display tabular-nums font-bold text-accent">
                      ~{order.estimated_minutes} minutes
                    </span>
                  </p>
                </div>
              </div>
              <span className="hidden sm:inline-flex text-xs text-amber-800/80 font-medium bg-amber-100/60 px-2.5 py-1 rounded-full">
                Auto-refreshing every 5s
              </span>
            </div>
          ) : order.status === "pending" ? (
            <div className="mb-6 p-4 rounded-xl bg-stone-50 border border-stone-200/80 flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              </div>
              <p className="text-sm text-ink-muted">
                <span className="font-medium text-ink">Awaiting Counter Confirmation:</span> The kitchen will review
                your order and assign an estimated wait time momentarily.
              </p>
            </div>
          ) : null}

          {/* Stepper Progression */}
          <div className="relative">
            {/* Desktop / Tablet Stepper */}
            <div className="hidden md:grid grid-cols-5 gap-2 relative">
              {/* Connecting progress bar track */}
              <div
                className="absolute top-4 left-[10%] right-[10%] h-0.5 bg-border -z-0"
                aria-hidden="true"
              >
                <div
                  className="h-full bg-accent transition-all duration-400 ease-out"
                  style={{
                    width: `${Math.min(100, (Math.max(0, currentStep) / (TRACKER_STEPS.length - 1)) * 100)}%`,
                  }}
                />
              </div>

              {TRACKER_STEPS.map((step, idx) => {
                const isPassed = idx < currentStep;
                const isCurrent = idx === currentStep;

                return (
                  <div key={step.key} className="flex flex-col items-center text-center relative z-10 px-1">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold transition-all duration-400 ease-out ${
                        isPassed
                          ? "bg-accent text-white"
                          : isCurrent
                          ? "bg-accent text-white ring-4 ring-accent/20 scale-110 shadow-sm"
                          : "bg-surface-elevated text-ink-muted border border-border"
                      }`}
                    >
                      {isPassed ? (
                          <Check className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <span>{idx + 1}</span>
                      )}
                    </div>
                    <div className="mt-3">
                      <p
                        className={`text-xs font-medium tracking-tight transition-colors duration-400 ${
                          isCurrent ? "text-accent font-semibold" : isPassed ? "text-ink" : "text-ink-muted"
                        }`}
                      >
                        {step.label}
                      </p>
                      {step.key === "confirmed" && order.estimated_minutes && (
                        <span className="inline-block mt-0.5 text-[11px] font-semibold text-accent font-display tabular-nums">
                          ~{order.estimated_minutes}m ETA
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Mobile Vertical Stepper */}
            <div className="md:hidden space-y-4">
              {TRACKER_STEPS.map((step, idx) => {
                const isPassed = idx < currentStep;
                const isCurrent = idx === currentStep;

                return (
                  <div key={step.key} className="flex items-start gap-3.5">
                    <div className="relative flex flex-col items-center">
                      <div
                        className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold transition-all duration-400 ease-out ${
                          isPassed
                            ? "bg-accent text-white"
                            : isCurrent
                            ? "bg-accent text-white ring-4 ring-accent/20"
                            : "bg-surface text-ink-muted border border-border"
                        }`}
                      >
                        {isPassed ? (
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <span>{idx + 1}</span>
                        )}
                      </div>
                      {idx < TRACKER_STEPS.length - 1 && (
                        <div
                          className={`w-0.5 h-6 mt-1 transition-colors duration-400 ${isPassed ? "bg-accent" : "bg-border"}`}
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <div className="pt-0.5">
                      <div className="flex items-center gap-2">
                        <p
                          className={`text-sm transition-colors duration-400 ${
                            isCurrent ? "font-semibold text-accent" : isPassed ? "font-medium text-ink" : "text-ink-muted"
                          }`}
                        >
                          {step.label}
                        </p>
                        {step.key === "confirmed" && order.estimated_minutes && (
                          <span className="text-xs font-semibold text-accent bg-amber-50 border border-amber-200/80 px-2 py-0.5 rounded-full font-display tabular-nums">
                            ETA: ~{order.estimated_minutes} min
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-ink-muted mt-0.5">{step.sublabel}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Order Details & Summary */}
      <div className="space-y-6">
        {/* Order Type & Details */}
        <section className="bg-surface-elevated border border-border rounded-2xl p-6">
          <div className="grid sm:grid-cols-2 gap-6">
            <div>
              <h2 className="font-display text-lg font-medium text-ink mb-2">Order Information</h2>
              <div className="space-y-1 text-sm text-ink">
                <p>
                  <span className="text-ink-muted">Type:</span>{" "}
                  <span className="font-medium">{ORDER_TYPE_LABELS[order.order_type] || order.order_type}</span>
                </p>
                {order.order_type === "delivery" && order.delivery_address && (
                  <p>
                    <span className="text-ink-muted">Delivery Address:</span> {order.delivery_address}
                  </p>
                )}
                {order.order_type === "reservation_preorder" && order.reservation_id && (
                  <p>
                    <span className="text-ink-muted">Reservation Table:</span>{" "}
                    <span className="font-display tabular-nums font-semibold text-accent">#{order.reservation_id}</span>
                  </p>
                )}
                {order.confirmed_at && (
                  <p>
                    <span className="text-ink-muted">Confirmed At:</span> {formatDate(order.confirmed_at)}
                  </p>
                )}
              </div>
            </div>

            <div>
              <h2 className="font-display text-lg font-medium text-ink mb-2">Customer Details</h2>
              <div className="space-y-1 text-sm text-ink">
                <p className="font-medium">{order.customer_name}</p>
                <p className="text-ink-muted">{order.customer_phone}</p>
                {order.customer_email && <p className="text-ink-muted">{order.customer_email}</p>}
              </div>
            </div>

            {order.notes && (
              <div className="sm:col-span-2 pt-2 border-t border-border">
                <h3 className="text-xs uppercase tracking-wider font-semibold text-ink-muted mb-1">Customer Notes</h3>
                <p className="text-sm text-ink bg-surface p-3 rounded-lg border border-border">{order.notes}</p>
              </div>
            )}
          </div>
        </section>

        {/* Items */}
        <section className="bg-surface-elevated border border-border rounded-2xl p-6">
          <h2 className="font-display text-lg font-medium text-ink mb-4">Ordered Items</h2>
          <div className="space-y-3">
            {order.items.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-4 py-3 border-b border-border last:border-0"
              >
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-ink">Menu Item #{item.menu_item_id}</p>
                  <p className="text-sm text-ink-muted font-display tabular-nums">
                    {formatPrice(item.unit_price_cents, order.currency)} × {item.quantity}
                  </p>
                </div>
                <p className="font-display tabular-nums font-medium text-ink whitespace-nowrap">
                  {formatPrice(item.line_total_cents, order.currency)}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-6 pt-4 border-t border-border flex items-center justify-between">
            <span className="font-display text-lg font-medium text-ink">Total</span>
            <div className="flex items-baseline gap-1">
              {isForeign ? (
                <span className="text-accent font-display tabular-nums font-bold text-lg">
                  ~{formatForeign(order.total_cents)}
                </span>
              ) : null}
              <span className="font-display tabular-nums text-2xl font-bold text-accent">
                {formatPrice(order.total_cents, "TZS")}
              </span>
              {isForeign && (
                <span className="text-[10px] text-ink-muted/60 uppercase tracking-wide mt-0.5">
                  Billed in TZS
                </span>
              )}
            </div>
          </div>
        </section>

        {/* Customer Actions */}
        {canCancel && (
          <div className="text-center pt-2">
            <Button
              variant="glass"
              className="px-8 py-3 text-sm text-rose-700 hover:text-rose-800 border-rose-200"
              onClick={handleCancel}
              disabled={isCancelling}
            >
              {isCancelling ? "Cancelling Order..." : "Cancel Order"}
            </Button>
            <p className="mt-2 text-xs text-ink-muted">
              Orders can be cancelled while in pending status prior to kitchen confirmation.
            </p>
          </div>
        )}

        {order.status === "completed" && (
          <div className="mt-6 rounded-2xl border border-stone-200 bg-white p-6">
            {order.feedback ? (
              <div>
                <h3 className="font-display text-lg font-medium text-ink mb-2">Thank you for your feedback</h3>
                <p className="text-sm text-ink-muted">Rating: {order.feedback.rating}/5</p>
                <p className="text-sm text-ink mt-2">{order.feedback.comment}</p>
              </div>
            ) : (
              <div>
                <h3 className="font-display text-lg font-medium text-ink mb-4">Share a Recommendation for the Kitchen</h3>
                <div className="flex gap-2 mb-4" role="radiogroup" aria-label="Rating">
                  {[1,2,3,4,5].map(n => (
                    <button
                      key={n}
                      role="radio"
                      aria-checked={rating === n}
                      onClick={() => setRating(n)}
                      className={`transition-all duration-200 ease-out ${
                        n <= rating ? "text-amber-500" : "text-stone-300 hover:text-amber-300"
                      }`}
                      aria-label={`${n} star${n > 1 ? 's' : ''}`}
                    >
                      <Star className="w-6 h-6" fill={n <= rating ? "currentColor" : "none"} stroke="currentColor" strokeWidth={2} />
                    </button>
                  ))}
                </div>
                <textarea value={comment} onChange={e => setComment(e.target.value)} className="w-full border rounded-lg p-3 text-sm" rows={3} placeholder="Your recommendation..." />
                <Button className="mt-3" onClick={async () => {
                  setSubmitting(true);
                  try {
                    const fb = await submitOrderFeedback(order.id, token ?? "", rating, comment);
                    setOrder({ ...order, feedback: fb });
                  } finally { setSubmitting(false); }
                }} disabled={submitting || !comment.trim()}>
                  {submitting ? "Submitting..." : "Submit"}
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function OrderDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-3xl mx-auto px-4 py-20 text-center">
          <Loader2 className="w-10 h-10 text-accent animate-spin mx-auto" />
        </div>
      }
    >
      <OrderDetail />
    </Suspense>
  );
}
