"use client";

import { useEffect, useCallback, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useCart } from "@/context/CartContext";
import { useCurrency } from "@/context/CurrencyContext";
import { resolveImageUrl } from "@/lib/api";
import Link from "next/link";
import { X, Minus, Plus, ShoppingCart } from "lucide-react";

interface CartDrawerProps {
  onClose?: () => void;
}

const emptySubscribe = () => () => {};

export function CartDrawer({ onClose }: CartDrawerProps = {}) {
  const { items, removeItem, updateQuantity, getSubtotal, isCartOpen, closeCart } = useCart();
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const { formatPrice } = useCurrency();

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
        className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm cart-drawer-backdrop animate-[cart-backdrop-in_var(--duration-drawer)_var(--ease-drawer)]"
        onClick={handleClose}
        aria-hidden="true"
      />

      {/* Floating panel */}
      <aside
        className="fixed top-4 right-4 z-50 w-[calc(100vw-2rem)] sm:w-[400px] max-h-[85vh] flex flex-col rounded-3xl border border-[#E7DDD0] bg-[#FFFDF9]/95 backdrop-blur-xl shadow-2xl overflow-hidden cart-drawer-panel animate-[cart-panel-in_var(--duration-drawer)_var(--ease-drawer)] overscroll-contain"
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
            <X className="w-6 h-6" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4 no-scrollbar">
          {items.map((item) => (
            <div key={item.menu_item_id} className="flex gap-4">
              <div className="w-20 h-20 bg-stone-100 rounded-lg flex-shrink-0 overflow-hidden">
                <img
                  src={resolveImageUrl(item.image_url) ?? "https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?w=400&h=300&fit=crop&crop=center"}
                  alt={item.name}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-medium text-ink truncate">{item.name}</h3>
                <p className="text-sm text-ink-muted font-display tabular-nums">
                  {formatPrice(item.price_cents)} each
                </p>
                <div className="flex items-center gap-3 mt-2">
                  <button
                    onClick={() => updateQuantity(item.menu_item_id, item.quantity - 1)}
                    className="w-8 h-8 rounded-lg border border-border flex items-center justify-center hover:bg-stone-100 transition-colors text-ink"
                    aria-label="Decrease quantity"
                  >
                    <Minus className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <span className="font-display tabular-nums font-medium text-ink w-8 text-center">{item.quantity}</span>
                  <button
                    onClick={() => updateQuantity(item.menu_item_id, item.quantity + 1)}
                    className="w-8 h-8 rounded-lg border border-border flex items-center justify-center hover:bg-stone-100 transition-colors text-ink"
                    aria-label="Increase quantity"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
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
                  {formatPrice(item.price_cents * item.quantity)}
                </p>
              </div>
            </div>
          ))}
        </div>

        <div className="border-t border-border p-4 space-y-3 bg-surface-elevated">
          <div className="flex justify-between text-sm">
            <span className="text-ink-muted">Subtotal</span>
            <span className="font-display tabular-nums font-medium text-ink">
              {formatPrice(getSubtotal())}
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
  const isHydrated = useSyncExternalStore(() => () => {}, () => true, () => false);
  const totalItems = isHydrated ? getTotalItems() : 0;

  return (
    <button
      onClick={openCart}
      className={`relative p-2 rounded-lg transition-colors focus:outline-none ${className || "hover:bg-stone-100 text-ink"}`}
      aria-label={`Cart${totalItems > 0 ? `, ${totalItems} items` : ", empty"}`}
    >
      <ShoppingCart className="w-6 h-6" aria-hidden="true" />
      {isHydrated && totalItems > 0 && (
        <span className="absolute -top-1 -right-1 w-5 h-5 bg-accent text-white text-xs font-medium rounded-full flex items-center justify-center">
          {totalItems > 99 ? "99+" : totalItems}
        </span>
      )}
    </button>
  );
}
