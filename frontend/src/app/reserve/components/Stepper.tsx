"use client";

import { useState, useEffect, useRef } from "react";

interface Step {
  id: string;
  label: string;
  isActive: boolean;
  isComplete: boolean;
}

interface StepperProps {
  steps: Step[];
  className?: string;
}

export function Stepper({ steps, className = "" }: StepperProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<HTMLDivElement>(null);
  const [lineWidth, setLineWidth] = useState(0);
  const [lineLeft, setLineLeft] = useState(0);

  useEffect(() => {
    const updateLine = () => {
      if (!containerRef.current || !lineRef.current) return;

      const activeStep = steps.find(s => s.isActive);
      if (!activeStep) return;
      const container = containerRef.current.getBoundingClientRect();

      // Find the active step element
      const activeElement = containerRef.current.querySelector(`[data-step-id="${activeStep.id}"]`) as HTMLElement;
      if (!activeElement) return;

      const activeRect = activeElement.getBoundingClientRect();

      // Calculate line position - from start of first step to center of active step
      const firstElement = containerRef.current.querySelector('[data-step-id]') as HTMLElement;
      if (!firstElement) return;

      const firstRect = firstElement.getBoundingClientRect();

      const left = firstRect.left - container.left + firstRect.width / 2;
      const width = activeRect.left - container.left + activeRect.width / 2 - left;

      setLineLeft(left);
      setLineWidth(Math.max(0, width));
    };

    updateLine();
    window.addEventListener("resize", updateLine);
    return () => window.removeEventListener("resize", updateLine);
  }, [steps]);

  return (
    <div className={`relative flex items-start ${className}`} ref={containerRef}>
      {/* Connecting line */}
      <div
        ref={lineRef}
        className="absolute top-3 left-0 h-0.5 bg-border transition-all duration-300 ease-out"
        style={{ left: lineLeft, width: lineWidth }}
        aria-hidden="true"
      />

      {/* Completed portion of line */}
      <div
        className="absolute top-3 left-0 h-0.5 bg-accent transition-all duration-300 ease-out"
        style={{ left: lineLeft, width: steps.filter(s => s.isComplete).length > 0 ? lineWidth * (steps.filter(s => s.isComplete).length / Math.max(1, steps.findIndex(s => s.isActive))) : 0 }}
        aria-hidden="true"
      />

      <ol className="flex items-start gap-0 flex-1" role="list" aria-label="Reservation steps">
        {steps.map(step => (
          <li key={step.id} className="flex flex-col items-center flex-1 min-w-0">
            <button
              type="button"
              data-step-id={step.id}
              disabled={!step.isComplete && !step.isActive}
              className={`relative flex flex-col items-center gap-2 transition-all duration-300 ease-out ${
                step.isActive
                  ? "text-accent"
                  : step.isComplete
                  ? "text-available"
                  : "text-ink-muted"
              } focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface rounded-full`}
              aria-current={step.isActive ? "step" : undefined}
              aria-disabled={!step.isComplete && !step.isActive}
            >
              <span
                className={`relative z-10 flex items-center justify-center w-6 h-6 rounded-full border-2 text-xs font-display font-medium transition-all duration-300 ease-out ${
                  step.isActive
                    ? "bg-accent border-accent text-white"
                    : step.isComplete
                    ? "bg-available border-available text-white"
                    : "bg-surface border-border text-ink-muted hover:border-accent/50"
                }`}
                aria-hidden="true"
              >
                {step.isComplete ? (
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={3}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                ) : (
                  step.label.charAt(0)
                )}
              </span>
              <span className="text-xs font-medium text-center whitespace-nowrap max-w-[80px] hidden sm:block">
                {step.label}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}