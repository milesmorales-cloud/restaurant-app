"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";

import { fetchCurrencyRates } from "@/lib/api";
import { SUPPORTED_CURRENCIES } from "@/types/api";
import type {
  CurrencyContextValue,
  SupportedCurrency,
} from "@/types/api";

const STORAGE_KEY = "saffron_stone_currency";
const DEFAULT_CURRENCY: SupportedCurrency = "TZS";

const CurrencyContext = createContext<CurrencyContextValue | null>(null);

export function CurrencyProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  // Initial state is TZS on both server and first client render (matches SSR),
  // which guarantees zero hydration mismatch. The persisted choice from
  // localStorage is applied only after mount via a mounted-guard effect.
  const [currency, setCurrencyState] = useState<SupportedCurrency>(DEFAULT_CURRENCY);
  const [rates, setRates] = useState<Record<string, number>>({});
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const stored = localStorage.getItem(STORAGE_KEY) as SupportedCurrency | null;
      if (stored && SUPPORTED_CURRENCIES.includes(stored)) {
        setCurrencyState(stored);
      }
    } catch {
      // localStorage unavailable; keep TZS.
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchCurrencyRates()
      .then((data) => {
        if (!cancelled) {
          setRates(data.rates);
          setIsLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const setCurrency = useCallback((next: SupportedCurrency) => {
    setCurrencyState(next);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // localStorage unavailable; ignore.
      }
    }
  }, []);

  const isForeign = currency !== "TZS";

  const formatPrice = useCallback(
    (cents: number): string => {
      const rate = rates[currency] ?? 1;
      const foreignUnits = (cents / 100) * rate;
      const decimals = currency === "TZS" || currency === "KES" ? 0 : 2;
      return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: currency,
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
        useGrouping: true,
      }).format(foreignUnits);
    },
    [currency, rates]
  );

  const value: CurrencyContextValue = {
    currency,
    setCurrency,
    supportedCurrencies: SUPPORTED_CURRENCIES,
    formatPrice,
    isForeign,
    rates,
    isLoading,
  };

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function useCurrency(): CurrencyContextValue {
  const ctx = useContext(CurrencyContext);
  if (!ctx) {
    throw new Error("useCurrency must be used within a CurrencyProvider");
  }
  return ctx;
}
