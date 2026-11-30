"use client";

import { createContext, useContext, useState, useEffect, ReactNode, useCallback } from "react";
import type { CartItem, CartState } from "@/types/api";

interface CartContextType extends CartState {
  addItem: (item: Omit<CartItem, "quantity">) => void;
  removeItem: (menuItemId: number) => void;
  updateQuantity: (menuItemId: number, quantity: number) => void;
  clearCart: () => void;
  setReservationId: (id?: number) => void;
  getTotalItems: () => number;
  getSubtotal: () => number;
  isCartOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  setIsCartOpen: (open: boolean) => void;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

function loadInitialCart(): CartState {
  if (typeof window === "undefined") return { items: [], reservationId: undefined };
  try {
    const stored = localStorage.getItem("cart");
    if (stored) {
      return JSON.parse(stored) as CartState;
    }
  } catch (error) {
    console.error("Failed to load cart from localStorage:", error);
  }
  return { items: [], reservationId: undefined };
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [cartState, setCartState] = useState<CartState>(loadInitialCart);
  const [isCartOpen, setIsCartOpen] = useState(false);

  const openCart = useCallback(() => setIsCartOpen(true), []);
  const closeCart = useCallback(() => setIsCartOpen(false), []);

  useEffect(() => {
    localStorage.setItem("cart", JSON.stringify(cartState));
  }, [cartState]);

  const addItem = useCallback((item: Omit<CartItem, "quantity">) => {
    setCartState((prev) => {
      const existingIndex = prev.items.findIndex((i) => i.menu_item_id === item.menu_item_id);
      if (existingIndex >= 0) {
        const updated = [...prev.items];
        updated[existingIndex] = { ...updated[existingIndex], quantity: updated[existingIndex].quantity + 1 };
        return { ...prev, items: updated };
      }
      return { ...prev, items: [...prev.items, { ...item, quantity: 1 }] };
    });
  }, []);

  const removeItem = useCallback((menuItemId: number) => {
    setCartState((prev) => ({
      ...prev,
      items: prev.items.filter((i) => i.menu_item_id !== menuItemId),
    }));
  }, []);

  const updateQuantity = useCallback((menuItemId: number, quantity: number) => {
    if (quantity <= 0) {
      removeItem(menuItemId);
      return;
    }
    setCartState((prev) => ({
      ...prev,
      items: prev.items.map((i) => (i.menu_item_id === menuItemId ? { ...i, quantity } : i)),
    }));
  }, [removeItem]);

  const clearCart = useCallback(() => {
    setCartState({ items: [], reservationId: undefined });
  }, []);

  const setReservationId = useCallback((id?: number) => {
    setCartState((prev) => ({ ...prev, reservationId: id }));
  }, []);

  const getTotalItems = useCallback(() => {
    return cartState.items.reduce((sum, item) => sum + item.quantity, 0);
  }, [cartState.items]);

  const getSubtotal = useCallback(() => {
    return cartState.items.reduce((sum, item) => sum + item.price_cents * item.quantity, 0);
  }, [cartState.items]);

  return (
    <CartContext.Provider
      value={{
        ...cartState,
        addItem,
        removeItem,
        updateQuantity,
        clearCart,
        setReservationId,
        getTotalItems,
        getSubtotal,
        isCartOpen,
        openCart,
        closeCart,
        setIsCartOpen,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return context;
}