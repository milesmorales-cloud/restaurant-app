---
name: pro-ui-design
description: Design system, layout, typography, Liquid Glass (glisse), and unslop UX standards for the restaurant Next.js + Tailwind frontend. Use when creating or editing UI pages, components, menus, or reservation flows.
paths:
  - "frontend/**"
---

# Pro Restaurant UI & UX Standards

## Visual Direction & Restraint
- **Aesthetic:** Warm editorial hospitality—clean whitespace, crisp food photography, zero generic SaaS clutter (no purple gradients, decorative glows, emoji bullet labels, or shouty copy).
- **Color Tokens (Tailwind):**
  - Surface: warm stone/cream (`#FAF8F5` primary, `#FFFFFF` elevated cards)
  - Ink: deep espresso/charcoal (`#1C1917` primary text, `#57534E` muted text; keep contrast >= 4.5:1)
  - Accent: warm terracotta/amber (`#B45309` / `#9A3412` for primary CTAs and active states)
  - Status: emerald for available/confirmed, rose for unavailable/cancelled.
- **Typography:**
  - Load via `next/font/google`: editorial serif (`Cormorant_Garamond` or `Playfair_Display`) for headings + clean sans (`Plus_Jakarta_Sans` or `Inter`) for body/UI.
  - Apply `tabular-nums` to all prices, table capacities, and reservation times.

## Liquid Glass (`glisse`) Usage
- Install via `npm install glisse` (see https://glisse.kelvinzhang.ca).
- Use `glisse` primitives (`Button`, `Switch`, etc.) **selectively** for tactile, iOS-style floating controls—sticky category bar, dietary toggle switches, and primary reservation CTAs—where glass refraction sits over rich imagery or warm surfaces.
- Do **not** wrap dense text blocks or full menu cards in heavy glass blur if it hurts contrast or readability.

## Page & Component Patterns
- **Menu Page:**
  - Sticky category navigation bar (Starters, Mains, Drinks, Desserts) + dietary filter toggles (`vegan`, `gluten-free`, `spicy`).
  - Dish cards with fixed aspect-ratio image containers (no layout shift), concise description, dietary badges, and clear price.
  - Loading skeletons and clean empty-filter state with a "Reset filters" action.
- **Reservation Flow:**
  - Step-by-step mobile-first booking flow: Party size -> Date -> Available time slots -> Guest details -> Confirmation summary.
  - Disable unavailable slots clearly; show instant inline validation and friendly conflict messages if a slot is taken.
- **Next.js Discipline & Final Polish:**
  - Use Server Components by default; add `'use client'` only on interactive leaf components (including `glisse` client components, filters, and booking forms).
  - Keep shared API types in `frontend/src/types/` aligned with backend Pydantic schemas.
  - Verify responsiveness at mobile (375px) and desktop (1280px+) and ensure keyboard/screen-reader accessibility on all form controls.
  - After building key screens, run `/unslop` on an isolated branch to audit spacing, typography, and visual character.
