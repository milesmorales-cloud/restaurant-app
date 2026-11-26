"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { fetchOrder, cancelOrder } from "@/lib/api";
import { formatPrice } from "@/lib/api";
import { Button } from "glisse";
import Link from "next/link";

type OrderType = "pickup" | "delivery" | "reservation_preorder";

const ORDER_TYPE_LABELS: Record<OrderType, string> = {
  pickup: "Pickup / Takeaway",
  delivery: "Delivery",
  reservation_preorder: "Reservation Pre-order",
};

const STATUS_LABELS: Record<string, string> = {
  pending: "Pending",
  confirmed: "Confirmed",
  preparing: "Preparing",
  ready: "Ready for Pickup",
  out_for_delivery: "Out for Delivery",
  completed: "Completed",
  cancelled: "Cancelled",
};

const STATUS_COLORS: Record<string, string> = {
  pending: "bg-amber-100 text-amber-800",
  confirmed: "bg-blue-100 text-blue-800",
  preparing: "bg-sky-100 text-sky-800",
  ready: "bg-emerald-100 text-emerald-800",
  out_for_delivery: "bg-purple-100 text-purple-800",
  completed: "bg-emerald-100 text-emerald-800",
  cancelled: "bg-rose-100 text-rose-800",
};

export default function OrderDetailPage() {
  const params = useParams();
  const orderId = params.id ? Number(params.id) : null;
  const [order, setOrder] = useState<{
    id: number;
    order_type: OrderType;
    status: string;
    customer_name: string;
    customer_phone: string;
    customer_email?: string;
    delivery_address?: string;
    reservation_id?: number;
    total_cents: number;
    currency: string;
    notes?: string;
    created_at: string;
    items: { id: number; menu_item_id: number; quantity: number; unit_price_cents: number; line_total_cents: number }[];
  } | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isCancelling, setIsCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!orderId) return;

    const loadOrder = async () => {
      try {
        const data = await fetchOrder(orderId);
        if (!data) {
          setError("Order not found");
          return;
        }
        setOrder(data);
      } catch {
        setError("Failed to load order");
      } finally {
        setIsLoading(false);
      }
    };

    loadOrder();
  }, [orderId]);

  const handleCancel = async () => {
    if (!orderId || !confirm("Are you sure you want to cancel this order?")) return;

    setIsCancelling(true);
    try {
      const updatedOrder = await cancelOrder(orderId);
      setOrder(updatedOrder);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to cancel order");
    } finally {
      setIsCancelling(false);
    }
  };

  if (isLoading) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-accent border-t-transparent mx-auto mb-4" />
        <p className="text-ink-muted">Loading order...</p>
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
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  };

  const canCancel = ["pending", "confirmed", "preparing"].includes(order.status);

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      <header className="mb-8">
        <Link
          href="/menu"
          className="inline-flex items-center gap-2 text-sm text-ink-muted hover:text-accent transition-colors mb-6"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
          Back to Menu
        </Link>
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-medium text-ink">Order #{order.id}</h1>
            <p className="text-ink-muted mt-1">Placed on {formatDate(order.created_at)}</p>
          </div>
          <span className={`px-3 py-1 rounded-full text-sm font-medium ${STATUS_COLORS[order.status] || "bg-stone-100 text-stone-800"}`}>
            {STATUS_LABELS[order.status] || order.status}
          </span>
        </div>
      </header>

      <div className="space-y-6">
        {/* Order Type & Details */}
        <section className="bg-surface-elevated border border-border rounded-2xl p-6">
          <div className="grid md:grid-cols-2 gap-6">
            <div>
              <h2 className="font-display text-lg font-medium text-ink mb-3">Order Type</h2>
              <p className="text-ink">{ORDER_TYPE_LABELS[order.order_type]}</p>
            </div>
            <div>
              <h2 className="font-display text-lg font-medium text-ink mb-3">Customer</h2>
              <div className="space-y-1 text-ink">
                <p className="font-medium">{order.customer_name}</p>
                <p>{order.customer_phone}</p>
                {order.customer_email && <p>{order.customer_email}</p>}
              </div>
            </div>
            {order.order_type === "delivery" && order.delivery_address && (
              <div className="md:col-span-2">
                <h2 className="font-display text-lg font-medium text-ink mb-3">Delivery Address</h2>
                <p className="text-ink">{order.delivery_address}</p>
              </div>
            )}
            {order.order_type === "reservation_preorder" && order.reservation_id && (
              <div className="md:col-span-2">
                <h2 className="font-display text-lg font-medium text-ink mb-3">Reservation ID</h2>
                <p className="font-display tabular-nums font-medium text-accent text-xl">#{order.reservation_id}</p>
              </div>
            )}
            {order.notes && (
              <div className="md:col-span-2">
                <h2 className="font-display text-lg font-medium text-ink mb-3">Notes</h2>
                <p className="text-ink-muted">{order.notes}</p>
              </div>
            )}
          </div>
        </section>

        {/* Items */}
        <section className="bg-surface-elevated border border-border rounded-2xl p-6">
          <h2 className="font-display text-lg font-medium text-ink mb-4">Items</h2>
          <div className="space-y-3">
            {order.items.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-4 py-3 border-b border-border last:border-0">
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
        </section>

        {/* Total */}
        <section className="bg-surface-elevated border border-border rounded-2xl p-6">
          <div className="flex items-center justify-between">
            <span className="font-display text-xl font-medium text-ink">Total</span>
            <span className="font-display tabular-nums text-2xl font-bold text-accent">
              {formatPrice(order.total_cents, order.currency)}
            </span>
          </div>
        </section>

        {/* Cancel Button */}
        {canCancel && (
          <div className="text-center">
            <Button
              variant="glass"
              className="px-8 py-3"
              onClick={handleCancel}
              disabled={isCancelling}
            >
              {isCancelling ? "Cancelling..." : "Cancel Order"}
            </Button>
            <p className="mt-2 text-sm text-ink-muted">
              Cancellation may not be possible once preparation has started
            </p>
          </div>
        )}

        {!canCancel && order.status !== "cancelled" && (
          <div className="p-4 bg-stone-50 border border-stone-200 rounded-xl text-center">
            <p className="text-sm text-ink-muted">
              This order can no longer be cancelled (status: {STATUS_LABELS[order.status] || order.status})
            </p>
          </div>
        )}

        {order.status === "cancelled" && (
          <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-center">
            <p className="text-sm text-rose-800 font-medium">This order has been cancelled</p>
          </div>
        )}
      </div>
    </div>
  );
}