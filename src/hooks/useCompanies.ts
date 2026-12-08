import { useCallback } from "react";
import { useBackendCollection } from "./useBackendCollection";

export interface ClientCompany {
  id: string;
  name: string;
  industry?: string;
  notes?: string;
  createdAt: string;
}

const STORAGE_KEY = "flyby_client_companies";

export function useCompanies() {
  // The client companies a traveler visits, stored per user in the backend.
  const [companies, setCompanies] = useBackendCollection<ClientCompany[]>({
    endpoint: "client-companies",
    payloadKey: "companies",
    cacheKey: STORAGE_KEY,
    // Starts empty: travelers add their own clients. (It used to start with five
    // made-up companies; the backend removes those where they were never used.)
    initial: [],
  });

  const addCompany = useCallback((name: string, extra?: Partial<ClientCompany>): ClientCompany => {
    const trimmed = name.trim();
    const existing = companies.find((c) => c.name.toLowerCase() === trimmed.toLowerCase());
    if (existing) return existing;
    const company: ClientCompany = {
      id: `co_${Date.now()}`,
      name: trimmed,
      industry: extra?.industry,
      notes: extra?.notes,
      createdAt: new Date().toISOString(),
    };
    setCompanies((prev) => [...prev, company]);
    return company;
  }, [companies]);

  const getCompany = useCallback(
    (id?: string | null) => (id ? companies.find((c) => c.id === id) ?? null : null),
    [companies],
  );

  return { companies, addCompany, getCompany };
}
