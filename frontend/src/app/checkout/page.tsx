"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCart } from "@/context/CartContext";
import { createOrder } from "@/lib/api";
import { formatPrice } from "@/lib/api";
import { Button } from "glisse";
import Link from "next/link";

type OrderType = "pickup" | "delivery" | "reservation_preorder";

function getInitialOrderType(searchParams: URLSearchParams, cartReservationId?: number): OrderType {
  const urlReservationId = searchParams.get("reservation_id");
  if (urlReservationId || cartReservationId) return "reservation_preorder";
  return "pickup";
}

function getInitialReservationId(searchParams: URLSearchParams, cartReservationId?: number): string {
  const urlReservationId = searchParams.get("reservation_id");
  if (urlReservationId) return urlReservationId;
  if (cartReservationId) return String(cartReservationId);
  return "";
}

function CheckoutContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { items, clearCart, getSubtotal, reservationId: cartReservationId, setReservationId } = useCart();

  const [orderType, setOrderType] = useState<OrderType>(() => getInitialOrderType(searchParams, cartReservationId));
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [reservationId, setReservationIdState] = useState<string>(() => getInitialReservationId(searchParams, cartReservationId));
  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Sync reservation_id to cart when it changes from URL
  useEffect(() => {
    const urlReservationId = searchParams.get("reservation_id");
    if (urlReservationId) {
      setReservationId(Number(urlReservationId));
    }
  }, [searchParams, setReservationId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (items.length === 0) {
      setError("Your cart is empty");
      return;
    }

    // Validation
    if (!customerName.trim()) {
      setError("Customer name is required");
      return;
    }
    if (!customerPhone.trim()) {
      setError("Customer phone is required");
      return;
    }
    if (orderType === "delivery" && !deliveryAddress.trim()) {
      setError("Delivery address is required for delivery orders");
      return;
    }
    if (orderType === "reservation_preorder" && !reservationId) {
      setError("Reservation ID is required for pre-orders");
      return;
    }

    setIsSubmitting(true);

    try {
      const orderData = {
        order_type: orderType,
        customer_name: customerName.trim(),
        customer_phone: customerPhone.trim(),
        customer_email: customerEmail.trim() || undefined,
        delivery_address: orderType === "delivery" ? deliveryAddress.trim() : undefined,
        reservation_id: orderType === "reservation_preorder" ? Number(reservationId) : undefined,
        items: items.map((item) => ({
          menu_item_id: item.menu_item_id,
          quantity: item.quantity,
        })),
        notes: notes.trim() || undefined,
      };

      const order = await createOrder(orderData);
      clearCart();
      router.push(`/orders/${order.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to place order. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (items.length === 0) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <h1 className="font-display text-3xl font-medium text-ink mb-4">Your Cart is Empty</h1>
        <p className="text-ink-muted mb-8">Add some dishes from the menu to get started.</p>
        <Link href="/menu">
          <Button variant="filled" className="px-8 py-3">
            Browse Menu
          </Button>
        </Link>
      </div>
    );
  }

  const subtotal = getSubtotal();
  const currency = items[0]?.currency || "TZS";

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <header className="mb-8">
        <h1 className="font-display text-3xl md:text-4xl font-medium text-ink mb-2">Checkout</h1>
        <p className="text-ink-muted">Review your order and provide details</p>
      </header>

      <div className="grid lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-6">
          {/* Order Type Selector */}
          <section>
            <h2 className="font-display text-lg font-medium text-ink mb-4">Order Type</h2>
            <div className="grid grid-cols-3 gap-3">
              {[
                {
                  value: "pickup" as OrderType,
                  label: "Pickup / Takeaway",
                  desc: "Collect from restaurant",
                  icon: (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2} aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
                    </svg>
                  )
                },
                {
                  value: "delivery" as OrderType,
                  label: "Delivery",
                  desc: "Delivered to your address",
                  icon: (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2} aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 01-1 1H9m4-1V8m0 0l3-3m-3 3l3 3m6 1a1 1 0 011 1v10a1 1 0 01-1 1H4a1 1 0 01-1-1V6a1 1 0 011-1h8" />
                    </svg>
                  )
                },
                {
                  value: "reservation_preorder" as OrderType,
                  label: "Reservation Pre-order",
                  desc: "Ready at your table",
                  icon: (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2} aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                  )
                },
              ].map((type) => (
                <button
                  key={type.value}
                  onClick={() => setOrderType(type.value)}
                  className={`relative flex flex-col items-center justify-center gap-2 p-4 rounded-xl border-2 min-h-[44px] transition-all text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ${
                    orderType === type.value
                      ? "border-accent bg-accent/5 ring-2 ring-accent/20"
                      : "border-border bg-surface hover:border-stone-300 hover:bg-stone-50"
                  }`}
                  aria-pressed={orderType === type.value}
                >
                  <span className={`text-ink transition-colors ${orderType === type.value ? "text-accent" : "text-ink-muted"}`}>
                    {type.icon}
                  </span>
                  <p className="font-medium text-ink text-sm leading-tight">{type.label}</p>
                  <p className="text-xs text-ink-muted leading-tight">{type.desc}</p>
                </button>
              ))}
            </div>
          </section>

          {/* Conditional Fields */}
          {(orderType === "delivery" || orderType === "reservation_preorder") && (
            <section className="pt-4 border-t border-border">
              {orderType === "delivery" && (
                <div className="space-y-4">
                  <label className="block">
                    <span className="block text-sm font-medium text-ink mb-1">Delivery Address <span className="text-accent">*</span></span>
                    <textarea
                      value={deliveryAddress}
                      onChange={(e) => setDeliveryAddress(e.target.value)}
                      rows={3}
                      className="w-full px-4 py-3 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent"
                      placeholder="Enter full delivery address including landmark"
                      required
                    />
                  </label>
                </div>
              )}
              {orderType === "reservation_preorder" && (
                <div className="space-y-4">
                  <label className="block">
                    <span className="block text-sm font-medium text-ink mb-1">Reservation ID <span className="text-accent">*</span></span>
                    <input
                      type="number"
                      value={reservationId}
                      onChange={(e) => setReservationIdState(e.target.value)}
                      className="w-full px-4 py-3 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent"
                      placeholder="e.g., 123"
                      required
                    />
                  </label>
                  <p className="text-sm text-ink-muted">
                    Found in your reservation confirmation SMS or email
                  </p>
                </div>
              )}
            </section>
          )}

          {/* Guest Details */}
          <section>
            <h2 className="font-display text-lg font-medium text-ink mb-4">Your Details</h2>
            <div className="grid md:grid-cols-2 gap-4">
              <label className="block">
                <span className="block text-sm font-medium text-ink mb-1">Full Name <span className="text-accent">*</span></span>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full px-4 py-3 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent"
                  placeholder="John Doe"
                  required
                />
              </label>
              <label className="block">
                <span className="block text-sm font-medium text-ink mb-1">Phone Number <span className="text-accent">*</span></span>
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="w-full px-4 py-3 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent"
                  placeholder="+255 7XX XXX XXX"
                  required
                />
              </label>
              <label className="block md:col-span-2">
                <span className="block text-sm font-medium text-ink mb-1">Email Address</span>
                <input
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  className="w-full px-4 py-3 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent"
                  placeholder="john@example.com"
                />
              </label>
            </div>
          </section>

          {/* Notes */}
          <section>
            <h2 className="font-display text-lg font-medium text-ink mb-4">Special Instructions (Optional)</h2>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={3}
              className="w-full px-4 py-3 border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent"
              placeholder="Allergies, cooking preferences, delivery instructions..."
            />
          </section>

          {/* Error */}
          {error && (
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 text-sm" role="alert">
              {error}
            </div>
          )}

          {/* Submit */}
          <Button
            variant="filled"
            className="w-full py-4 text-lg"
            onClick={handleSubmit}
            disabled={isSubmitting}
          >
            {isSubmitting ? "Placing Order..." : `Place Order — ${formatPrice(subtotal, currency)}`}
          </Button>
        </div>

        {/* Order Summary */}
        <aside className="lg:col-span-1">
          <div className="bg-surface-elevated border border-border rounded-2xl p-6 sticky top-24">
            <h2 className="font-display text-lg font-medium text-ink mb-4">Order Summary</h2>
            <div className="space-y-3 mb-4">
              {items.map((item) => (
                <div key={item.menu_item_id} className="flex items-center justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-ink truncate">{item.name}</p>
                    <p className="text-sm text-ink-muted font-display tabular-nums">
                      {formatPrice(item.price_cents, item.currency)} × {item.quantity}
                    </p>
                  </div>
                  <p className="font-display tabular-nums font-medium text-ink whitespace-nowrap">
                    {formatPrice(item.price_cents * item.quantity, item.currency)}
                  </p>
                </div>
              ))}
            </div>
            <div className="border-t border-border pt-4 space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-ink-muted">Subtotal</span>
                <span className="font-display tabular-nums font-medium text-ink">
                  {formatPrice(subtotal, currency)}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-ink font-medium">Service Fee (10%)</span>
                <span className="font-display tabular-nums font-medium text-ink">
                  {formatPrice(Math.round(subtotal * 0.1), currency)}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-ink font-medium">Estimated Tax (18%)</span>
                <span className="font-display tabular-nums font-medium text-ink">
                  {formatPrice(Math.round(subtotal * 0.18), currency)}
                </span>
              </div>
              <div className="flex justify-between border-t border-border pt-2">
                <span className="font-medium text-ink">Total</span>
                <span className="font-display tabular-nums font-bold text-accent text-lg">
                  {formatPrice(subtotal + Math.round(subtotal * 0.1) + Math.round(subtotal * 0.18), currency)}
                </span>
              </div>
            </div>
            <p className="mt-4 text-xs text-ink-muted text-center">
              Final total confirmed at checkout
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense fallback={<div className="max-w-2xl mx-auto px-4 py-16 text-center">Loading checkout...</div>}>
      <CheckoutContent />
    </Suspense>
  );
}