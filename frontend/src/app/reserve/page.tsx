"use client";
import { useState } from "react";
import { fetchAvailability, createReservation } from "@/lib/api";
import type { AvailableSlot, Reservation } from "@/types/api";

export default function ReservePage() {
  const [date, setDate] = useState("");
  const [partySize, setPartySize] = useState(2);
  const [slots, setSlots] = useState<AvailableSlot[]>([]);
  const [reservation, setReservation] = useState<Reservation | null>(null);
  const [error, setError] = useState("");

  const checkAvailability = async () => {
    const data = await fetchAvailability(date, partySize);
    setSlots(data.slots);
  };

  const handleBook = async (slot: AvailableSlot) => {
    try {
      const res = await createReservation({
        table_id: slot.table_id,
        customer_name: "John Doe",
        customer_phone: "0700000000",
        party_size: partySize,
        reservation_start: slot.start,
        reservation_end: slot.end,
      });
      setReservation(res);
    } catch (e: unknown) {
      const err = e as { detail?: string };
      setError(err.detail || "Booking failed");
    }
  };

  if (reservation) return <div className="p-6">Booking Confirmed! ID: {reservation.id}</div>;

  return (
    <div className="max-w-md mx-auto p-6">
      <h1 className="font-display text-3xl mb-6">Reserve a Table</h1>
      <div className="flex flex-col gap-4 mb-6">
        <input type="date" value={date} onChange={e => setDate(e.target.value)} className="p-2 border" />
        <input type="number" value={partySize} onChange={e => setPartySize(Number(e.target.value))} className="p-2 border" />
        <button onClick={checkAvailability} className="p-2 bg-black text-white">Find Slots</button>
      </div>
      {error && <p className="text-red-600 mb-4">{error}</p>}
      <div className="grid gap-2">
        {slots.map(slot => (
          <button key={slot.start} onClick={() => handleBook(slot)} className="p-4 border hover:bg-stone-100">
            {new Date(slot.start).toLocaleTimeString()} - Table {slot.table_number}
          </button>
        ))}
      </div>
    </div>
  );
}
