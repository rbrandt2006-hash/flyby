import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { authedFetch, backend } from "@/integrations/backend/client";

/**
 * How much of a trip Flyby handles on its own.
 *
 *  - "manual"      the traveler picks a flight, then a hotel (the original flow)
 *  - "autonomous"  Flyby picks the flight and hotel from their preferences and
 *                  company policy and takes them straight to payment
 *
 * "approval" was a third mode that assembled an itinerary and waited for a
 * separate OK. It was removed as redundant — the payment step is already the
 * confirmation. Anyone who had it selected is migrated to "autonomous", which
 * is the mode that keeps the automation they opted into.
 *
 * Saved on the account (travel_preferences.booking_mode), so it's the same on
 * every browser and every address the app is served from — a choice made on
 * one computer, or on the old address, used to be missing on another, which
 * looked like "Book it for me" had stopped working. This browser keeps a copy
 * for an instant first paint and for guests, who have no account.
 */
export type BookingMode = "manual" | "autonomous";

const STORAGE_KEY = "flyby.bookingMode.v1";
/** The original on/off setting, migrated on first read so nobody loses it. */
const LEGACY_KEY = "flyby.autoPlan.v1";
const CHANGE_EVENT = "flyby:bookingmode-changed";

const isUuid = (v: string | undefined | null) =>
  !!v && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

/** Save the choice to the account. Creates the preferences row first if there isn't one. */
async function saveToAccount(userId: string, mode: BookingMode): Promise<void> {
  const write = () => backend
    .from("travel_preferences")
    .update({ booking_mode: mode, updated_at: new Date().toISOString() } as never)
    .eq("user_id", userId)
    .select("booking_mode");
  try {
    let { data } = await write();
    if (!data || (Array.isArray(data) && data.length === 0)) {
      await authedFetch("/api/preferences").catch(() => null); // creates the row
      ({ data } = await write());
    }
  } catch {
    /* offline — this browser still has it, and the next change saves again */
  }
}

// The account's saved choice is read once per signed-in user per page load.
let loadedFor: string | null = null;

function read(): BookingMode {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "manual" || stored === "autonomous") return stored;
    // The retired "approval" mode, and the boolean before it, both meant
    // "Flyby assembles it for me" — carry that intent over.
    if (stored === "approval") return "autonomous";
    if (localStorage.getItem(LEGACY_KEY) === "true") return "autonomous";
    return "manual";
  } catch {
    return "manual";
  }
}

export function useBookingMode() {
  const { user, isGuest } = useAuth();
  const userId = !isGuest && isUuid(user?.id) ? user!.id : null;
  const [mode, setModeState] = useState<BookingMode>(read);

  // The account's choice wins over this browser's. An account that has never
  // saved one takes the one this browser already had.
  useEffect(() => {
    if (!userId || loadedFor === userId) return;
    loadedFor = userId;
    (async () => {
      try {
        const { data } = await backend
          .from("travel_preferences")
          .select("booking_mode")
          .eq("user_id", userId)
          .single();
        const saved = (data as { booking_mode?: string } | null)?.booking_mode;
        if (saved === "manual" || saved === "autonomous") {
          if (saved !== read()) {
            try { localStorage.setItem(STORAGE_KEY, saved); } catch { /* storage unavailable */ }
            window.dispatchEvent(new Event(CHANGE_EVENT));
          }
        } else if (localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_KEY)) {
          await saveToAccount(userId, read());
        }
      } catch {
        loadedFor = null; // try again next time
      }
    })();
  }, [userId]);

  // Keep every mounted copy in sync — Settings and the Dashboard read this at
  // the same time and the change must take effect immediately.
  useEffect(() => {
    const sync = () => setModeState(read());
    window.addEventListener(CHANGE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(CHANGE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const setMode = useCallback((next: BookingMode) => {
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* storage unavailable — the setting still applies for this session */
    }
    setModeState(next);
    window.dispatchEvent(new Event(CHANGE_EVENT));
    if (userId) void saveToAccount(userId, next);
  }, [userId]);

  return {
    mode,
    setMode,
    /** True when Flyby should assemble the itinerary itself. */
    autoPlan: mode === "autonomous",
    /** True when it should also book it without waiting to be told. */
    autoBook: mode === "autonomous",
  };
}

/**
 * Backwards-compatible shim for call sites that only care whether Flyby
 * assembles the itinerary.
 */
export function useAutoPlan() {
  const { autoPlan, autoBook, mode, setMode } = useBookingMode();
  return { autoPlan, autoBook, mode, setMode };
}
