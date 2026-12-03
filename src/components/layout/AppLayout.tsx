import { ReactNode, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import IntroAnimation, { hasIntroPlayed, prefersReducedMotion } from "@/components/home/IntroAnimation";
import flybyLogo from "@/assets/flybyLogo";
import { GlobalSearchDropdown } from "./GlobalSearchDropdown";
import { useSessionTimeout } from "@/hooks/useSessionTimeout";
import { useUserRole } from "@/hooks/useUserRole";
import { useDemoMode } from "@/contexts/DemoModeContext";
import { Switch } from "@/components/ui/switch";
import { ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { openConsole } from "@/services/consoleHandoff";

const baseNavItems = [
  // The app's home. "/" is the public landing page, not part of the app.
  { label: "Home", path: "/dashboard" },
  { label: "Trips", path: "/trips" },
  { label: "Team", path: "/team" },
  { label: "Expenses", path: "/expenses" },
  { label: "Settings", path: "/settings" },
];

export default function AppLayout({ children, persistent }: {
  children: ReactNode;
  /**
   * Kept mounted across pages, unlike `children` (which is redrawn for each
   * route). The trip planner lives here so it isn't reset by navigating.
   */
  persistent?: ReactNode;
}) {
  const location = useLocation();
  const { isAdmin } = useUserRole();
  // The company dashboard is the Company tab of the Team page, not its own item.
  const navItems = baseNavItems;
  const { demoMode, toggleDemoMode } = useDemoMode();
  useSessionTimeout({ isAdmin });

  const [showIntro, setShowIntro] = useState(() => {
    if (typeof window === "undefined") return false;
    return !hasIntroPlayed() && !prefersReducedMotion();
  });
  const [contentReady, setContentReady] = useState(() => {
    if (typeof window === "undefined") return true;
    return hasIntroPlayed() || prefersReducedMotion();
  });

  const handleIntroComplete = () => {
    setShowIntro(false);
    setContentReady(true);
  };

  return (
    <>
      {showIntro && <IntroAnimation onComplete={handleIntroComplete} />}

      <div className="min-h-screen bg-background flex flex-col">
        {/* Top Navigation */}
        <motion.header
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: contentReady ? 1 : 0, y: contentReady ? 0 : -20 }}
          transition={{ duration: 0.5, ease: [0.25, 0.1, 0.25, 1] }}
          className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border/50"
        >
          <div className="max-w-[90rem] mx-auto px-6 lg:px-10">
            <div className="flex items-center justify-between h-16">
              {/* Left: Logo */}
              <Link to="/dashboard" className="flex items-center shrink-0">
                <motion.img
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.5, ease: [0.25, 0.1, 0.25, 1] }}
                  alt="Flyby AI"
                  className="h-10 w-auto shrink-0"
                  src={flybyLogo.url}
                />
              </Link>

              {/* Center: Pill-style navigation */}
              <nav className="hidden md:flex items-center absolute left-1/2 -translate-x-1/2">
                <div className="flex items-center gap-1 bg-secondary/60 rounded-full px-1.5 py-1.5 border border-border/40">
                  {navItems.map((item) => {
                    const isActive = location.pathname === item.path;
                    return (
                      <Link
                        key={item.path}
                        to={item.path}
                        className={cn(
                          "relative px-5 py-2 text-sm font-medium rounded-full transition-all duration-200 whitespace-nowrap",
                          isActive
                            ? "text-primary-foreground"
                            : "text-muted-foreground hover:text-foreground hover:bg-secondary/80",
                        )}
                      >
                        {isActive && (
                          <motion.div
                            layoutId="activeNavPill"
                            className="absolute inset-0 bg-primary rounded-full shadow-sm"
                            initial={false}
                            transition={{
                              type: "spring",
                              stiffness: 400,
                              damping: 30,
                            }}
                          />
                        )}
                        <span className="relative z-10">{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </nav>

              {/* Right: Console (Flyby admins) + Demo toggle + Search */}
              <div className="flex items-center gap-3 shrink-0">
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => openConsole().catch((error: Error) => toast.error(error.message))}
                    title="Open the Flyby console (sign in with your portal ID) to approve company portals"
                    className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-border/60 px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground hover:bg-secondary/80 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    Console
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </button>
                )}
                <label
                  className="hidden md:flex items-center gap-2 text-xs font-medium text-muted-foreground cursor-pointer select-none"
                  title="Toggle demo data on or off"
                >
                  <span className="uppercase tracking-wider">
                    Demo data: {demoMode ? "ON" : "OFF"}
                  </span>
                  <Switch checked={demoMode} onCheckedChange={toggleDemoMode} aria-label="Toggle demo data" />
                </label>
                <div className="hidden lg:block">
                  <GlobalSearchDropdown />
                </div>
              </div>
            </div>
          </div>
        </motion.header>

        {/* Main content — keyed by pathname so each route gets a fresh fade-in.
            No AnimatePresence/exit so the new page renders immediately instead
            of waiting for the old page to animate out (no blank flash). */}
        <motion.main
          animate={{ opacity: contentReady ? 1 : 0, y: contentReady ? 0 : 8 }}
          transition={{ duration: 0.15, ease: [0.25, 0.1, 0.25, 1] }}
          className="flex-1 w-full max-w-[90rem] mx-auto px-6 lg:px-10 py-8"
        >
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.15, ease: [0.25, 0.1, 0.25, 1] }}
          >
            {children}
          </motion.div>
          {persistent}
        </motion.main>

        {/* Mobile bottom navigation */}
        <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-background/80 backdrop-blur-xl border-t border-border/50 flex justify-around py-2 px-4 z-50">
          {navItems.map((item) => {
            const isActive = location.pathname === item.path;
            return (
              <Link
                key={item.path}
                to={item.path}
                className={cn(
                  "relative flex flex-col items-center gap-1 py-2 px-4 rounded-lg transition-colors",
                  isActive ? "text-foreground" : "text-muted-foreground",
                )}
              >
                {isActive && (
                  <motion.div
                    layoutId="activeMobileNav"
                    className="absolute inset-0 bg-secondary/50 rounded-lg"
                    initial={false}
                    transition={{ type: "spring", stiffness: 500, damping: 35 }}
                  />
                )}
                <span className="text-xs font-medium relative z-10">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </>
  );
}
