"use client";

import { useState, useEffect } from "react";
import { Button } from "glisse";
import { fetchMenu } from "@/lib/api";
import type { Category } from "@/types/api";
import { MenuContent } from "./components/MenuContent";

export default function MenuPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    fetchMenu()
      .then((data) => {
        if (!mounted) return;
        setCategories(data.menu || []);
        setLoading(false);
      })
      .catch((err) => {
        if (!mounted) return;
        setError(err instanceof Error ? err.message : "Failed to load menu. Please try again.");
        setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleRetry = () => {
    setLoading(true);
    setError(null);
    fetchMenu()
      .then((data) => {
        setCategories(data.menu || []);
        setLoading(false);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Failed to load menu. Please try again.");
        setLoading(false);
      });
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-16 text-center">
        <p className="text-ink-muted font-medium animate-pulse">Loading menu…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-16 text-center">
        <p className="text-ink-muted mb-6">{error}</p>
        <Button variant="filled" onClick={handleRetry}>
          Retry
        </Button>
      </div>
    );
  }

  if (!categories.length) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-16 text-center">
        <p className="text-ink-muted">No dishes available right now. Please check back later.</p>
      </div>
    );
  }

  return <MenuContent categories={categories} />;
}
