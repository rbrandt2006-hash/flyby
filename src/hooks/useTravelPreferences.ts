import { useState, useEffect, useCallback } from "react";
import { authedFetch, backend, isUnauthenticated } from "@/integrations/backend/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";

export type CostSensitivity = "low" | "medium" | "high";

export interface TravelPreferencesData {
  preferredSeat: "window" | "aisle" | "middle" | "no_preference";
  mealPreference: "standard" | "vegetarian" | "vegan" | "kosher" | "halal";
  preferredAirlines: string[];
  preferredHotelBrands: string[];
  preferredClass: "economy" | "business" | "first";
  budgetPerDay: number;
  customPreferences: string[];
  dietaryRestrictions: string | null;
  avoidLayovers: boolean;
  costSensitivity: CostSensitivity;
  /**
   * IATA code trips start from when the request doesn't name an origin, e.g.
   * "SAN". Null until the traveler picks one.
   */
  homeAirport: string | null;
}

const defaultPreferences: TravelPreferencesData = {
  preferredSeat: "window",
  mealPreference: "standard",
  preferredAirlines: [],
  preferredHotelBrands: [],
  preferredClass: "economy",
  budgetPerDay: 300,
  customPreferences: [],
  dietaryRestrictions: null,
  avoidLayovers: false,
  costSensitivity: "medium",
  homeAirport: null,
};

const GUEST_PREFS_KEY = "guest_travel_preferences";

const SEATS = ["window", "aisle", "middle", "no_preference"] as const;
const MEALS = ["standard", "vegetarian", "vegan", "kosher", "halal"] as const;

/** Saved values as Settings shows them. Older rows used "any", "balanced" and "cost_sensitive". */
function seatFrom(value: unknown): TravelPreferencesData["preferredSeat"] {
  return (SEATS as readonly string[]).includes(String(value)) ? (value as TravelPreferencesData["preferredSeat"]) : "no_preference";
}
function mealFrom(value: unknown): TravelPreferencesData["mealPreference"] {
  const v = String(value || "").toLowerCase();
  return (MEALS as readonly string[]).includes(v) ? (v as TravelPreferencesData["mealPreference"]) : "standard";
}
function costFrom(value: unknown): CostSensitivity {
  const v = String(value || "").toLowerCase();
  if (v === "low" || v === "medium" || v === "high") return v;
  return v === "cost_sensitive" ? "high" : "medium";
}
const isValidUuid = (v: string | undefined | null) =>
  !!v && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

export function useTravelPreferences() {
  const { user, isGuest } = useAuth();
  const [preferences, setPreferences] = useState<TravelPreferencesData>(defaultPreferences);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const useLocalStorage = isGuest || !isValidUuid(user?.id);

  const persistLocal = useCallback((next: TravelPreferencesData) => {
    try {
      localStorage.setItem(GUEST_PREFS_KEY, JSON.stringify(next));
    } catch (e) {
      console.warn("Failed to persist guest preferences", e);
    }
  }, []);

  // Fetch preferences
  useEffect(() => {
    if (useLocalStorage) {
      try {
        const raw = localStorage.getItem(GUEST_PREFS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          setPreferences({ ...defaultPreferences, ...parsed });
        }
      } catch (e) {
        console.warn("Failed to load guest preferences", e);
      }
      setIsLoading(false);
      return;
    }
    if (!user?.id) {
      setIsLoading(false);
      return;
    }

    const fetchPreferences = async () => {
      try {
        const read = () => backend
          .from("travel_preferences")
          .select("*")
          .eq("user_id", user.id)
          .single();
        let { data, error } = await read();
        if (!data && (!error || error.code === "PGRST116")) {
          // No row yet: every change below updates the row, so without one they
          // would all quietly save nothing. Loading /api/preferences creates it.
          await authedFetch("/api/preferences").catch(() => null);
          ({ data, error } = await read());
        }

        if (error && error.code !== "PGRST116") {
          // Signed out or guest: the defaults already in state apply.
          if (!isUnauthenticated(error)) {
            console.error("Error fetching preferences:", error);
          }
          return;
        }

        if (data) {
          setPreferences({
            preferredSeat: seatFrom(data.preferred_seat),
            mealPreference: mealFrom(data.dietary_restrictions),
            preferredAirlines: data.preferred_airlines || [],
            preferredHotelBrands: data.preferred_hotel_brands || [],
            preferredClass: (data.preferred_class as TravelPreferencesData["preferredClass"]) || "economy",
            budgetPerDay: data.budget_threshold_per_day || 300,
            customPreferences: Array.isArray((data as { custom_preferences?: unknown }).custom_preferences)
              ? ((data as { custom_preferences: unknown[] }).custom_preferences.filter((x) => typeof x === "string") as string[])
              : [],
            dietaryRestrictions: data.dietary_restrictions,
            avoidLayovers: (data as { avoid_layovers?: boolean }).avoid_layovers ?? false,
            costSensitivity: costFrom((data as { cost_sensitivity?: string }).cost_sensitivity),
            homeAirport: (data as { home_airport?: string | null }).home_airport || null,
          });
        }
      } catch (error) {
        if (!isUnauthenticated(error)) {
          console.error("Error loading preferences:", error);
        }
      } finally {
        setIsLoading(false);
      }
    };

    fetchPreferences();
  }, [user?.id, useLocalStorage]);

  // Update seat preference
  const updateSeatPreference = useCallback(async (seat: TravelPreferencesData["preferredSeat"]) => {
    if (!user?.id) return;
    
    setIsSaving(true);
    try {
      const { error } = await backend
        .from("travel_preferences")
        .update({ preferred_seat: seat, updated_at: new Date().toISOString() })
        .eq("user_id", user.id);

      if (error) throw error;

      setPreferences(prev => ({ ...prev, preferredSeat: seat }));
      toast.success("Seat preference updated");
    } catch (error) {
      console.error("Error updating seat preference:", error);
      toast.error("Failed to update seat preference");
    } finally {
      setIsSaving(false);
    }
  }, [user?.id]);

  // Update meal preference (stored in dietary_restrictions)
  const updateMealPreference = useCallback(async (meal: TravelPreferencesData["mealPreference"]) => {
    if (!user?.id) return;
    
    setIsSaving(true);
    try {
      const dietaryValue = meal === "standard" ? null : meal;
      const { error } = await backend
        .from("travel_preferences")
        .update({ dietary_restrictions: dietaryValue, updated_at: new Date().toISOString() })
        .eq("user_id", user.id);

      if (error) throw error;

      setPreferences(prev => ({ ...prev, mealPreference: meal, dietaryRestrictions: dietaryValue }));
      toast.success("Meal preference updated");
    } catch (error) {
      console.error("Error updating meal preference:", error);
      toast.error("Failed to update meal preference");
    } finally {
      setIsSaving(false);
    }
  }, [user?.id]);

  // Add airline preference
  const addAirline = useCallback(async (airline: string) => {
    if (!user?.id || !airline.trim()) return;
    
    const newAirlines = [...preferences.preferredAirlines, airline.trim()];
    setIsSaving(true);
    try {
      const { error } = await backend
        .from("travel_preferences")
        .update({ preferred_airlines: newAirlines, updated_at: new Date().toISOString() })
        .eq("user_id", user.id);

      if (error) throw error;

      setPreferences(prev => ({ ...prev, preferredAirlines: newAirlines }));
      toast.success("Airline added");
    } catch (error) {
      console.error("Error adding airline:", error);
      toast.error("Failed to add airline");
    } finally {
      setIsSaving(false);
    }
  }, [user?.id, preferences.preferredAirlines]);

  // Remove airline preference
  const removeAirline = useCallback(async (airline: string) => {
    if (!user?.id) return;
    
    const newAirlines = preferences.preferredAirlines.filter(a => a !== airline);
    setIsSaving(true);
    try {
      const { error } = await backend
        .from("travel_preferences")
        .update({ preferred_airlines: newAirlines, updated_at: new Date().toISOString() })
        .eq("user_id", user.id);

      if (error) throw error;

      setPreferences(prev => ({ ...prev, preferredAirlines: newAirlines }));
      toast.success("Airline removed");
    } catch (error) {
      console.error("Error removing airline:", error);
      toast.error("Failed to remove airline");
    } finally {
      setIsSaving(false);
    }
  }, [user?.id, preferences.preferredAirlines]);

  // Add hotel brand preference
  const addHotelBrand = useCallback(async (brand: string) => {
    if (!user?.id || !brand.trim()) return;
    
    const newBrands = [...preferences.preferredHotelBrands, brand.trim()];
    setIsSaving(true);
    try {
      const { error } = await backend
        .from("travel_preferences")
        .update({ preferred_hotel_brands: newBrands, updated_at: new Date().toISOString() })
        .eq("user_id", user.id);

      if (error) throw error;

      setPreferences(prev => ({ ...prev, preferredHotelBrands: newBrands }));
      toast.success("Hotel brand added");
    } catch (error) {
      console.error("Error adding hotel brand:", error);
      toast.error("Failed to add hotel brand");
    } finally {
      setIsSaving(false);
    }
  }, [user?.id, preferences.preferredHotelBrands]);

  // Remove hotel brand preference
  const removeHotelBrand = useCallback(async (brand: string) => {
    if (!user?.id) return;
    
    const newBrands = preferences.preferredHotelBrands.filter(b => b !== brand);
    setIsSaving(true);
    try {
      const { error } = await backend
        .from("travel_preferences")
        .update({ preferred_hotel_brands: newBrands, updated_at: new Date().toISOString() })
        .eq("user_id", user.id);

      if (error) throw error;

      setPreferences(prev => ({ ...prev, preferredHotelBrands: newBrands }));
      toast.success("Hotel brand removed");
    } catch (error) {
      console.error("Error removing hotel brand:", error);
      toast.error("Failed to remove hotel brand");
    } finally {
      setIsSaving(false);
    }
  }, [user?.id, preferences.preferredHotelBrands]);

  // Custom preferences: the traveler's own notes. Saved to the account; the
  // trip advisor reads them when picking flights, and a few plain ones
  // ("no red-eyes", "avoid basic economy") steer the ranking directly.
  const saveCustomPreferences = useCallback(async (next: string[], message: string) => {
    setIsSaving(true);
    try {
      if (useLocalStorage) {
        const updated = { ...preferences, customPreferences: next };
        persistLocal(updated);
        setPreferences(updated);
      } else {
        if (!user?.id) return;
        const { error } = await backend
          .from("travel_preferences")
          .update({ custom_preferences: next, updated_at: new Date().toISOString() } as never)
          .eq("user_id", user.id);
        if (error) throw error;
        setPreferences(prev => ({ ...prev, customPreferences: next }));
      }
      toast.success(message);
    } catch (error) {
      console.error("Error saving custom preferences:", error);
      toast.error("Failed to save preference");
    } finally {
      setIsSaving(false);
    }
  }, [user?.id, useLocalStorage, preferences, persistLocal]);

  const addCustomPreference = useCallback((pref: string) => {
    const text = pref.trim().slice(0, 120);
    if (!text || preferences.customPreferences.includes(text)) return;
    void saveCustomPreferences([...preferences.customPreferences, text].slice(0, 8), "Custom preference added");
  }, [preferences.customPreferences, saveCustomPreferences]);

  const removeCustomPreference = useCallback((pref: string) => {
    void saveCustomPreferences(preferences.customPreferences.filter(p => p !== pref), "Custom preference removed");
  }, [preferences.customPreferences, saveCustomPreferences]);


  // Toggle avoid-layovers
  const updateAvoidLayovers = useCallback(async (next: boolean) => {
    setIsSaving(true);
    try {
      if (useLocalStorage) {
        const updated = { ...preferences, avoidLayovers: next };
        persistLocal(updated);
        setPreferences(updated);
      } else {
        if (!user?.id) return;
        const { error } = await backend
          .from("travel_preferences")
          .update({ avoid_layovers: next, updated_at: new Date().toISOString() } as never)
          .eq("user_id", user.id);
        if (error) throw error;
        setPreferences(prev => ({ ...prev, avoidLayovers: next }));
      }
      toast.success(next ? "Avoiding layovers" : "Layovers allowed");
    } catch (error) {
      console.error("Error updating avoid_layovers:", error);
      toast.error("Failed to update preference");
    } finally {
      setIsSaving(false);
    }
  }, [user?.id, useLocalStorage, preferences, persistLocal]);

  // Set cost sensitivity (low/medium/high)
  const updateCostSensitivity = useCallback(async (next: CostSensitivity) => {
    setIsSaving(true);
    try {
      if (useLocalStorage) {
        const updated = { ...preferences, costSensitivity: next };
        persistLocal(updated);
        setPreferences(updated);
      } else {
        if (!user?.id) return;
        const { error } = await backend
          .from("travel_preferences")
          .update({ cost_sensitivity: next, updated_at: new Date().toISOString() } as never)
          .eq("user_id", user.id);
        if (error) throw error;
        setPreferences(prev => ({ ...prev, costSensitivity: next }));
      }
      toast.success(`Cost sensitivity: ${next}`);
    } catch (error) {
      console.error("Error updating cost_sensitivity:", error);
      toast.error("Failed to update preference");
    } finally {
      setIsSaving(false);
    }
  }, [user?.id, useLocalStorage, preferences, persistLocal]);

  // Set (or clear, with null) the default departure airport
  const updateHomeAirport = useCallback(async (code: string | null) => {
    const next = code ? code.trim().toUpperCase() : null;
    setIsSaving(true);
    try {
      if (useLocalStorage) {
        const updated = { ...preferences, homeAirport: next };
        persistLocal(updated);
        setPreferences(updated);
      } else {
        if (!user?.id) return;
        const { error } = await backend
          .from("travel_preferences")
          .update({ home_airport: next, updated_at: new Date().toISOString() } as never)
          .eq("user_id", user.id);
        if (error) throw error;
        setPreferences(prev => ({ ...prev, homeAirport: next }));
      }
      toast.success(next ? `Trips will start from ${next} by default` : "Default starting city cleared");
    } catch (error) {
      console.error("Error updating home_airport:", error);
      toast.error("Failed to update starting city");
    } finally {
      setIsSaving(false);
    }
  }, [user?.id, useLocalStorage, preferences, persistLocal]);

  return {
    preferences,
    isLoading,
    isSaving,
    updateSeatPreference,
    updateMealPreference,
    addAirline,
    removeAirline,
    addHotelBrand,
    removeHotelBrand,
    addCustomPreference,
    removeCustomPreference,
    updateAvoidLayovers,
    updateCostSensitivity,
    updateHomeAirport,
  };
}
