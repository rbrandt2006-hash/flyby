import { createContext, useContext, useEffect, ReactNode } from "react";

interface DemoModeContextValue {
  demoMode: boolean;
  setDemoMode: (value: boolean) => void;
  toggleDemoMode: () => void;
}

const DemoModeContext = createContext<DemoModeContextValue | undefined>(undefined);

const STORAGE_KEY = "flyby_demo_mode";

/**
 * The old "Demo data" switch is gone from the app: Flyby shows real data only,
 * plus the one sample trip a new account starts with (which can be deleted).
 * `demoMode` stays true so that sample trip keeps showing where it always has.
 */
export function DemoModeProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
  }, []);
  const value: DemoModeContextValue = { demoMode: true, setDemoMode: () => {}, toggleDemoMode: () => {} };
  return <DemoModeContext.Provider value={value}>{children}</DemoModeContext.Provider>;
}

export function useDemoMode() {
  const ctx = useContext(DemoModeContext);
  if (!ctx) throw new Error("useDemoMode must be used within DemoModeProvider");
  return ctx;
}
