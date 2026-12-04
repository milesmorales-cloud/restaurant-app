"use client";

import { useState, useMemo } from "react";
import type { AvailableSlot, Reservation } from "@/types/api";
import { PartySizeStep } from "./components/PartySizeStep";
import { DateStep } from "./components/DateStep";
import { TimeSlotsStep } from "./components/TimeSlotsStep";
import { GuestDetailsStep } from "./components/GuestDetailsStep";
import { ConfirmationStep } from "./components/ConfirmationStep";
import { SuccessStep } from "./components/SuccessStep";
import { Stepper } from "./components/Stepper";

type Step = "party" | "date" | "time" | "details" | "confirm" | "success";

const STEP_CONFIG: Record<Step, { label: string; order: number }> = {
  party: { label: "Party size", order: 1 },
  date: { label: "Date", order: 2 },
  time: { label: "Time", order: 3 },
  details: { label: "Details", order: 4 },
  confirm: { label: "Confirm", order: 5 },
  success: { label: "Done", order: 6 },
};

export default function ReservePage() {
  const [step, setStep] = useState<Step>("party");
  const [partySize, setPartySize] = useState<number>(0);
  const [date, setDate] = useState<string>("");
  const [selectedSlot, setSelectedSlot] = useState<AvailableSlot | null>(null);
  const [formData, setFormData] = useState({
    name: "",
    phone: "",
    email: "",
    requests: "",
  });
  const [reservation, setReservation] = useState<Reservation | null>(null);

  const handleFormChange = (field: keyof typeof formData, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const goTo = (nextStep: Step) => setStep(nextStep);

  const handleConfirm = (res: Reservation) => {
    setReservation(res);
    setStep("success");
  };

  const handleNewReservation = () => {
    setStep("party");
    setPartySize(0);
    setDate("");
    setSelectedSlot(null);
    setFormData({ name: "", phone: "", email: "", requests: "" });
    setReservation(null);
  };

  const steps = useMemo(() => {
    const stepOrder: Step[] = ["party", "date", "time", "details", "confirm", "success"];
    const currentIndex = stepOrder.indexOf(step);

    return stepOrder.map((s, index) => ({
      id: s,
      label: STEP_CONFIG[s].label,
      isActive: s === step,
      isComplete: index < currentIndex,
    }));
  }, [step]);

  const renderStep = () => {
    switch (step) {
      case "party":
        return (
          <PartySizeStep
            partySize={partySize}
            onChange={setPartySize}
            onNext={() => goTo("date")}
          />
        );
      case "date":
        return (
          <DateStep
            date={date}
            onChange={setDate}
            onNext={() => goTo("time")}
            onBack={() => goTo("party")}
          />
        );
      case "time":
        return (
          <TimeSlotsStep
            date={date}
            partySize={partySize}
            selectedSlot={selectedSlot}
            onSelectSlot={setSelectedSlot}
            onNext={() => goTo("details")}
            onBack={() => goTo("date")}
          />
        );
      case "details":
        return (
          <GuestDetailsStep
            formData={formData}
            onChange={handleFormChange}
            onNext={() => goTo("confirm")}
            onBack={() => goTo("time")}
          />
        );
      case "confirm":
        return (
          <ConfirmationStep
            partySize={partySize}
            date={date}
            slot={selectedSlot!}
            formData={formData}
            onConfirm={handleConfirm}
            onBack={() => goTo("details")}
          />
        );
      case "success":
        return (
          <SuccessStep
            reservation={reservation!}
            partySize={partySize}
            date={date}
            slot={selectedSlot!}
            formData={formData}
            onNewReservation={handleNewReservation}
          />
        );
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-2xl">
        <header className="text-center mb-10">
          <p className="text-sm text-accent font-medium tracking-wider uppercase mb-2">Saffron & Stone</p>
          <h1 className="font-display text-3xl md:text-4xl font-medium text-ink">Reserve a Table</h1>
        </header>

        <Stepper steps={steps} className="mb-8" />

        <div className="bg-surface-elevated border border-border rounded-2xl p-6 md:p-8 shadow-sm">
          {renderStep()}
        </div>

        <p className="mt-6 text-center text-sm text-ink-muted">
          Questions? Call us at <a href="tel:+255222600000" className="text-accent hover:text-accent-hover font-medium">+255 22 260 0000</a>
        </p>
      </div>
    </div>
  );
}
