"use client";

import { Button } from "glisse";
import { useState } from "react";

interface GuestDetailsStepProps {
  formData: {
    name: string;
    phone: string;
    email: string;
    requests: string;
  };
  onChange: (field: keyof GuestDetailsStepProps["formData"], value: string) => void;
  onNext: () => void;
  onBack: () => void;
}

export function GuestDetailsStep({ formData, onChange, onNext, onBack }: GuestDetailsStepProps) {
  const [errors, setErrors] = useState<Partial<Record<keyof GuestDetailsStepProps["formData"], string>>>({});

  const validate = () => {
    const newErrors: typeof errors = {};
    if (!formData.name.trim()) newErrors.name = "Name is required";
    if (!formData.phone.trim()) newErrors.phone = "Phone number is required";
    else if (!/^[\d\s+\-()]{10,}$/.test(formData.phone)) newErrors.phone = "Enter a valid phone number";
    if (formData.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) newErrors.email = "Enter a valid email";
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleNext = () => {
    if (validate()) onNext();
  };

  return (
    <div className="space-y-6">
      <div className="text-center">
        <p className="text-sm text-accent font-medium tracking-wider mb-2">Step 4 of 4</p>
        <h2 className="font-display text-3xl md:text-4xl font-medium text-ink">Your details</h2>
        <p className="mt-2 text-ink-muted">We&apos;ll confirm your reservation via SMS</p>
      </div>

      <div className="space-y-4">
        <div>
          <label htmlFor="name" className="block text-sm font-medium text-ink mb-1">
            Full Name <span className="text-unavailable">*</span>
          </label>
          <input
            id="name"
            type="text"
            value={formData.name}
            onChange={e => onChange("name", e.target.value)}
            className={`w-full px-4 py-3 border rounded-xl focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent ${
              errors.name ? "border-unavailable" : "border-border"
            }`}
            aria-invalid={errors.name ? "true" : "false"}
            aria-describedby={errors.name ? "name-error" : undefined}
            autoComplete="name"
          />
          {errors.name && (
            <p id="name-error" className="mt-1 text-sm text-unavailable" role="alert">{errors.name}</p>
          )}
        </div>

        <div>
          <label htmlFor="phone" className="block text-sm font-medium text-ink mb-1">
            Phone Number <span className="text-unavailable">*</span>
          </label>
          <input
            id="phone"
            type="tel"
            value={formData.phone}
            onChange={e => onChange("phone", e.target.value)}
            className={`w-full px-4 py-3 border rounded-xl focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent ${
              errors.phone ? "border-unavailable" : "border-border"
            }`}
            aria-invalid={errors.phone ? "true" : "false"}
            aria-describedby={errors.phone ? "phone-error" : undefined}
            autoComplete="tel"
            placeholder="+255 7XX XXX XXX"
          />
          {errors.phone && (
            <p id="phone-error" className="mt-1 text-sm text-unavailable" role="alert">{errors.phone}</p>
          )}
        </div>

        <div>
          <label htmlFor="email" className="block text-sm font-medium text-ink mb-1">
            Email (optional)
          </label>
          <input
            id="email"
            type="email"
            value={formData.email}
            onChange={e => onChange("email", e.target.value)}
            className={`w-full px-4 py-3 border rounded-xl focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent ${
              errors.email ? "border-unavailable" : "border-border"
            }`}
            aria-invalid={errors.email ? "true" : "false"}
            aria-describedby={errors.email ? "email-error" : undefined}
            autoComplete="email"
            placeholder="you@example.com"
          />
          {errors.email && (
            <p id="email-error" className="mt-1 text-sm text-unavailable" role="alert">{errors.email}</p>
          )}
        </div>

        <div>
          <label htmlFor="requests" className="block text-sm font-medium text-ink mb-1">
            Special Requests (optional)
          </label>
          <textarea
            id="requests"
            value={formData.requests}
            onChange={e => onChange("requests", e.target.value)}
            rows={3}
            className="w-full px-4 py-3 border border-border rounded-xl focus:outline-none focus:ring-2 focus:ring-accent focus:border-transparent resize-none"
            placeholder="Allergies, seating preference, occasion, etc."
          />
        </div>
      </div>

      <div className="flex gap-4 pt-4">
        <Button variant="glass" className="flex-1 py-4" onClick={onBack}>
          Back
        </Button>
        <Button variant="filled" className="flex-1 py-4" onClick={handleNext}>
          Confirm Reservation
        </Button>
      </div>
    </div>
  );
}