"use client";

import { useEffect, useCallback, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useCart } from "@/context/CartContext";
import { formatPrice } from "@/lib/api";
import Link from "next/link";

interface CartDrawerProps {
  onClose?: () => void;
}

const emptySubscribe = () => () => {};

export function CartDrawer({ onClose }: CartDrawerProps = {}) {
  const { items, removeItem, updateQuantity, getSubtotal, isCartOpen, closeCart } = useCart();
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);

  const handleClose = useCallback(() => {
    closeCart();
    onClose?.();
  }, [closeCart, onClose]);

  useEffect(() => {
    if (isCartOpen && items.length > 0) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isCartOpen, items.length]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isCartOpen) {
        handleClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isCartOpen, handleClose]);

  if (!isCartOpen || items.length === 0) return null;

  const content = (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm transition-opacity"
        onClick={handleClose}
        aria-hidden="true"
      />

      {/* Drawer panel: full viewport height, unaffected by navbar stacking context */}
      <aside
        className="fixed inset-y-0 right-0 z-50 h-dvh w-full max-w-md bg-surface-elevated border-l border-border shadow-2xl flex flex-col"
        role="dialog"
        aria-label="Shopping Cart"
        aria-modal="true"
      >
        <div className="flex items-center justify-between p-4 border-b border-border">
          <h2 className="font-display text-xl font-medium text-ink">Your Order</h2>
          <button
            onClick={handleClose}
            className="p-2 rounded-lg hover:bg-stone-100 transition-colors text-ink-muted"
            aria-label="Close cart"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {items.map((item) => (
            <div key={item.menu_item_id} className="flex gap-4">
              <div className="w-20 h-20 bg-stone-100 rounded-lg flex-shrink-0 overflow-hidden">
                <div className="w-full h-full bg-stone-200" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-medium text-ink truncate">{item.name}</h3>
                <p className="text-sm text-ink-muted font-display tabular-nums">
                  {formatPrice(item.price_cents, item.currency)} each
                </p>
                <div className="flex items-center gap-3 mt-2">
                  <button
                    onClick={() => updateQuantity(item.menu_item_id, item.quantity - 1)}
                    className="w-8 h-8 rounded-lg border border-border flex items-center justify-center hover:bg-stone-100 transition-colors text-ink"
                    aria-label="Decrease quantity"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M20 12H4" />
                    </svg>
                  </button>
                  <span className="font-display tabular-nums font-medium text-ink w-8 text-center">{item.quantity}</span>
                  <button
                    onClick={() => updateQuantity(item.menu_item_id, item.quantity + 1)}
                    className="w-8 h-8 rounded-lg border border-border flex items-center justify-center hover:bg-stone-100 transition-colors text-ink"
                    aria-label="Increase quantity"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                    </svg>
                  </button>
                  <button
                    onClick={() => removeItem(item.menu_item_id)}
                    className="ml-auto text-sm text-ink-muted hover:text-accent transition-colors"
                  >
                    Remove
                  </button>
                </div>
              </div>
              <div className="text-right">
                <p className="font-display tabular-nums font-medium text-accent">
                  {formatPrice(item.price_cents * item.quantity, item.currency)}
                </p>
              </div>
            </div>
          ))}
        </div>

        <div className="border-t border-border p-4 space-y-3 bg-surface-elevated">
          <div className="flex justify-between text-sm">
            <span className="text-ink-muted">Subtotal</span>
            <span className="font-display tabular-nums font-medium text-ink">
              {formatPrice(getSubtotal(), items[0]?.currency || "TZS")}
            </span>
          </div>
          <p className="text-xs text-ink-muted text-center">
            Taxes and fees will be calculated at checkout
          </p>
          <Link
            href="/checkout"
            onClick={handleClose}
            className="flex items-center justify-center w-full py-4 text-base sm:text-lg font-medium text-white bg-[#C2410C] hover:bg-[#9A3412] active:bg-[#9A3412] rounded-xl shadow-md shadow-[#C2410C]/25 transition-all duration-200"
          >
            Proceed to Checkout
          </Link>
        </div>
      </aside>
    </>
  );

  if (mounted && typeof document !== "undefined") {
    return createPortal(content, document.body);
  }

  return content;
}

export function CartButton({ className = "" }: { className?: string }) {
  const { getTotalItems, openCart } = useCart();
  const totalItems = getTotalItems();

  return (
    <button
      onClick={openCart}
      className={`relative p-2 rounded-lg transition-colors focus:outline-none ${className || "hover:bg-stone-100 text-ink"}`}
      aria-label={`Cart${totalItems > 0 ? `, ${totalItems} items` : ", empty"}`}
    >
      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
      </svg>
      {totalItems > 0 && (
        <span className="absolute -top-1 -right-1 w-5 h-5 bg-accent text-white text-xs font-medium rounded-full flex items-center justify-center">
          {totalItems > 99 ? "99+" : totalItems}
        </span>
      )}
    </button>
  );
}
