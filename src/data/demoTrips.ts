// Formerly the sample trips every account started with. Empty since launch:
// Flyby shows only real trips. Kept as a module so older imports still resolve.

import { demoExpenses } from "@/components/expenses/demoExpenseData";

function relDateISO(offsetDays: number): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString();
}

function fmtDateRange(startOffset: number, endOffset: number): string {
  const fmt = (off: number) =>
    new Date(Date.now() + off * 86400000).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
  return `${fmt(startOffset)}–${fmt(endOffset)}`;
}

export interface DemoTripSeed {
  id: string;
  /** Display name — also the `tripName` used in demoExpenseData rows. */
  name: string;
  destination: string;
  /** Origin → destination short route label, e.g. "SFO → SEA". */
  route: string;
  origin: string;
  originAirport: string;
  destinationAirport: string;
  purpose: string;
  /** Traveler name — matches `employee` names in demoExpenseData. */
  traveler: string;
  travelerInitials: string;
  startOffsetDays: number;
  endOffsetDays: number;
  estimatedCost: number;
  airline: string;
  flightNumber: string;
  departTime: string;
  returnTime: string;
  hotelName: string;
  hotelLocation: string;
  expenses: {
    airfare: number;
    hotel: number;
    meals: number;
    transport: number;
    misc: number;
  };
}

// No sample trips. Flyby shows only real trips: ones the traveler planned or
// booked. (A sample "Sample Booked Trip" used to be added to every account; it was
// removed for launch, and leftover copies, with ids starting "demo_", are hidden
// in the app and deleted from accounts.) The helpers below stay so older
// imports keep working; they now return nothing.
export const DEMO_TRIPS: DemoTripSeed[] = [];

/** Lookup a seed trip by id. */
export function getDemoTripSeed(id: string): DemoTripSeed | undefined {
  return DEMO_TRIPS.find((t) => t.id === id);
}

/** Lookup a seed trip by its display name (used to bridge expense rows). */
export function getDemoTripSeedByName(name: string): DemoTripSeed | undefined {
  return DEMO_TRIPS.find((t) => t.name === name);
}

/** Top N most expensive demo trips, sorted desc. */
export function getTopHighCostDemoTrips(n = 2): DemoTripSeed[] {
  return [...DEMO_TRIPS].sort((a, b) => b.estimatedCost - a.estimatedCost).slice(0, n);
}

/** Aggregate demo expenses (from demoExpenseData) by destination city. */
export function getDemoTopDestinations(): { city: string; count: number; spend: number }[] {
  const map = new Map<string, { count: number; spend: number }>();
  for (const t of DEMO_TRIPS) {
    map.set(t.destination, { count: 0, spend: 0 });
  }
  for (const t of DEMO_TRIPS) {
    const entry = map.get(t.destination)!;
    entry.count += 1;
    // Sum any matching expense rows for this trip name.
    const tripSpend = demoExpenses
      .filter((e) => e.tripName === t.name)
      .reduce((s, e) => s + e.amount, 0);
    entry.spend += tripSpend || t.estimatedCost;
  }
  return Array.from(map.entries())
    .map(([city, v]) => ({ city, ...v }))
    .sort((a, b) => b.spend - a.spend);
}

/** Total demo spend by trip name (sum of matching expense rows). */
export function getDemoSpendByTripName(name: string): number {
  return demoExpenses.filter((e) => e.tripName === name).reduce((s, e) => s + e.amount, 0);
}

/** Date helpers re-exported for consumers. */
export const demoDate = {
  iso: relDateISO,
  range: fmtDateRange,
};
