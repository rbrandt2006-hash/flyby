import { ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";
import flybyLogo from "@/assets/flybyLogo";
import { GlobalSearchDropdown } from "./GlobalSearchDropdown";
import { useSessionTimeout } from "@/hooks/useSessionTimeout";
import { useUserRole } from "@/hooks/useUserRole";
import { ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { openConsole } from "@/services/consoleHandoff";

const baseNavItems = [
  // The app's home. "/" is the public landing page, not part of the app.
  { label: "Home", path: "/dashboard" },
  { label: "Trips", path: "/trips" },
  { label: "Claims", path: "/claims" },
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
  useSessionTimeout({ isAdmin });

  // A section stays marked on its sub-pages too (a trip under Trips).
  const isActivePath = (path: string) =>
    location.pathname === path || location.pathname.startsWith(`${path}/`);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Top bar: logo, sections, then tools on the right. */}
      <header className="sticky top-0 z-50 bg-card border-b border-border">
        <div className="max-w-[90rem] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center h-14 gap-8">
            <Link to="/dashboard" className="flex items-center shrink-0" aria-label="Flyby home">
              <img alt="Flyby" className="h-7 w-auto shrink-0" src={flybyLogo.url} />
            </Link>

            <nav className="hidden md:flex items-stretch self-stretch gap-1" aria-label="Main">
              {navItems.map((item) => {
                const isActive = isActivePath(item.path);
                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "flex items-center px-3 text-sm font-medium border-b-2 -mb-px transition-colors whitespace-nowrap",
                      isActive
                        ? "border-primary text-foreground"
                        : "border-transparent text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            <div className="ml-auto flex items-center gap-2 shrink-0">
              <div className="hidden lg:block">
                <GlobalSearchDropdown />
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => openConsole().catch((error: Error) => toast.error(error.message))}
                  title="Open the Flyby console (sign in with your portal ID) to approve company portals"
                  className="hidden md:inline-flex h-8 items-center gap-1.5 rounded-md border border-input px-2.5 text-[13px] font-medium text-foreground transition-colors hover:bg-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Console
                  <ExternalLink className="w-3.5 h-3.5 text-muted-foreground" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Keyed by pathname so each route starts fresh, as before. */}
      <main className="flex-1 w-full max-w-[90rem] mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-28 md:pb-10">
        <div key={location.pathname} className="animate-fade-in">
          {children}
        </div>
        {persistent}
      </main>

      {/* Mobile bottom navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-card border-t border-border flex justify-around z-50" aria-label="Main">
        {navItems.map((item) => {
          const isActive = isActivePath(item.path);
          return (
            <Link
              key={item.path}
              to={item.path}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex-1 flex items-center justify-center py-3.5 text-xs font-medium border-t-2 -mt-px transition-colors",
                isActive ? "border-primary text-foreground" : "border-transparent text-muted-foreground",
              )}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
