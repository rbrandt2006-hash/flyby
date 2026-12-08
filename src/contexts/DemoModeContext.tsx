import { createContext, useContext, useEffect, ReactNode } from "react";

interface DemoModeContextValue {
  demoMode: boolean;
  setDemoMode: (value: boolean) => void;
  toggleDemoMode: () => void;
}

const DemoModeContext = createContext<DemoModeContextValue | undefined>(undefined);

const STORAGE_KEY = "flyby_demo_mode";

/**
 * The old "Demo data" switch is gone: Flyby shows real data only. `demoMode` is
 * false, so any leftover sample trip (ids starting "demo_") stays hidden.
 */
export function DemoModeProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
  }, []);
  const value: DemoModeContextValue = { demoMode: false, setDemoMode: () => {}, toggleDemoMode: () => {} };
  return <DemoModeContext.Provider value={value}>{children}</DemoModeContext.Provider>;
}

export function useDemoMode() {
  const ctx = useContext(DemoModeContext);
  if (!ctx) throw new Error("useDemoMode must be used within DemoModeProvider");
  return ctx;
}
