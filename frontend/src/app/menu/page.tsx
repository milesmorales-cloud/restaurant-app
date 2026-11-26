"use client";

import { useState, useEffect } from "react";
import { fetchMenu } from "@/lib/api";
import type { Menu } from "@/types/api";

export default function MenuPage() {
  const [menu, setMenu] = useState<Menu | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchMenu().then(data => {
      setMenu(data.menu);
      setLoading(false);
    });
  }, []);

  if (loading) return <div className="p-12 text-center">Loading...</div>;

  return (
    <div className="max-w-5xl mx-auto p-6">
      <h1 className="font-display text-4xl mb-8">Our Menu</h1>
      {menu?.categories.map((category) => (
        <section key={category.id} className="mb-12">
          <h2 className="font-display text-2xl mb-4 border-b pb-2">{category.name}</h2>
          <div className="grid md:grid-cols-2 gap-6">
            {category.items.map((item) => (
              <div key={item.id} className="p-4 border border-[#E5E5E5] bg-white">
                <div className="flex justify-between items-baseline mb-2">
                  <h3 className="font-medium">{item.name}</h3>
                  <span className="tabular-nums text-sm">{item.price_cents / 100} {item.currency}</span>
                </div>
                <p className="text-sm text-[#78716C]">{item.description}</p>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
