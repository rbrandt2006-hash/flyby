import { useEffect } from "react";
import { MotionConfig } from "framer-motion";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { UserProfileProvider } from "@/contexts/UserProfileContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { DemoModeProvider } from "@/contexts/DemoModeContext";
import AppLayout from "@/components/layout/AppLayout";
import GetStarted from "./pages/GetStarted";
import Onboarding from "./pages/Onboarding";
import Dashboard from "./pages/Dashboard";
import Trips from "./pages/Trips";
import TripDetail from "./pages/TripDetail";
import Claims from "./pages/Claims";
import Team from "./pages/Team";
// Expenses is behind "Coming soon" for launch (card linking is still Plaid sandbox).
import ExpensesComingSoon from "./components/expenses/ExpensesComingSoon";
import Settings from "./pages/Settings";
import Help from "./pages/Help";
import NotFound from "./pages/NotFound";
import Privacy from "./pages/Privacy";
import Terms from "./pages/Terms";
import AuthCallback from "./pages/AuthCallback";
import OAuthConsent from "./pages/OAuthConsent";
import ConnectAiApp from "./pages/ConnectAiApp";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";

function needsOnboarding(): boolean {
  try {
    return localStorage.getItem("flyby_pending_onboarding") === "true" &&
      localStorage.getItem("flyby_onboarding_complete") !== "true";
  } catch { return false; }
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  },
});

function FullScreenSpinner() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="w-8 h-8 border-2 border-primary/30 border-t-primary rounded-full animate-spin" />
    </div>
  );
}

// The site root (flybyai.net/, github.io/flyby/) is the marketing landing page
// from landing/ in this repo, not the app. The app answers every other address,
// and its home is /dashboard.
const LANDING_URL = import.meta.env.BASE_URL;

function trimPath(p: string): string {
  return p.replace(/\/index\.html$/, "/").replace(/\/+$/, "");
}

// True when the server handed out the app itself for the root address (a build
// or dev setup without the landing page). Sending someone to the root again
// would only reload the app, so in that case "/" means the sign-in page.
const appLoadedAtRoot = trimPath(window.location.pathname) === trimPath(LANDING_URL);

/** "/" inside the app: the dashboard when signed in, otherwise the landing page. */
function RootRoute() {
  const { user } = useAuth();
  const leaveForLanding = !user && !appLoadedAtRoot;

  useEffect(() => {
    if (leaveForLanding) window.location.replace(LANDING_URL);
  }, [leaveForLanding]);

  if (user) return <Navigate to="/dashboard" replace />;
  if (appLoadedAtRoot) return <Navigate to="/get-started" replace />;
  return <FullScreenSpinner />;
}

/**
 * Single parent layout route: mounted ONCE and kept across child navigations
 * (Trips ↔ Team ↔ Settings ↔ etc.). The child `<Outlet/>` swaps without
 * remounting `UserProfileProvider` or `AppLayout`, so the profile fetch and
 * intro logic don't re-run on every nav click.
 */
function ProtectedLayout() {
  const { user, loading } = useAuth();

  if (loading) return <FullScreenSpinner />;
  if (!user) return <Navigate to="/get-started" replace />;
  if (needsOnboarding()) return <Navigate to="/onboarding" replace />;

  return (
    <UserProfileProvider>
      <AppLayout persistent={<PlannerHost />}>
        <Outlet />
      </AppLayout>
    </UserProfileProvider>
  );
}

/**
 * Home and the trip planner, mounted once for every page of the app.
 *
 * The planner's chat window used to exist only on Home, so "Plan trip"
 * anywhere else had to send the traveler there. Kept here, it opens on the page
 * they're on, and a search or booking in progress survives moving between
 * pages. On /dashboard it also shows the home page itself (that route renders
 * nothing of its own).
 */
function PlannerHost() {
  const { pathname } = useLocation();
  return <Dashboard showHome={pathname === "/dashboard"} />;
}


function AppRoutes() {
  const { user, loading } = useAuth();
  const { search } = useLocation();

  if (loading) return <FullScreenSpinner />;

  // Resolve a safe same-origin ?next= path for post-auth redirect.
  // From the router, not window.location: right after signing in the address bar
  // is already on the next page while this still renders the old one, and an
  // empty ?next= there would send everyone to the dashboard.
  const nextParam = new URLSearchParams(search).get("next");
  const safeNext = nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : null;

  return (
    <Routes>
      <Route path="/.lovable/oauth/consent" element={<OAuthConsent />} />
      {/* Claude, ChatGPT or Gemini asking to read trips. Public: it sends you to sign in first. */}
      <Route path="/connect-ai" element={<ConnectAiApp />} />
      {/* What the landing page's "Log in to product" button opens. */}
      <Route path="/get-started" element={user ? <Navigate to={safeNext ?? "/dashboard"} replace /> : <GetStarted />} />
      <Route path="/onboarding" element={user ? <Onboarding /> : <Navigate to="/get-started" replace />} />
      <Route path="/auth" element={<Navigate to="/get-started" replace />} />
      {/* Public — a logged-out reviewer must be able to read these */}
      <Route path="/privacy" element={<Privacy />} />
      <Route path="/terms" element={<Terms />} />
      {/* Google / Microsoft sign-in lands here — public, since it's how you get
          signed in. Not under /auth: the dev server forwards /auth/* to the backend. */}
      <Route path="/signed-in" element={<AuthCallback />} />
      {/* Password reset — public, since someone who can't sign in is who needs
          it. The reset email's link lands on /reset-password with its token. */}
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />

      <Route path="/" element={<RootRoute />} />

      <Route element={<ProtectedLayout />}>
        {/* Home is drawn by PlannerHost in the layout, so it stays mounted. */}
        <Route path="/dashboard" element={null} />
        <Route path="/trips" element={<Trips />} />
        <Route path="/trips/:tripId" element={<TripDetail />} />
        <Route path="/claims" element={<Claims />} />
        {/* Team and Company are one page: Travel and Company tabs. */}
        <Route path="/team" element={<Team />} />
        {/* Old address (emails, links): the same page on its Company tab. */}
        <Route path="/company" element={<Navigate to="/team?tab=company" replace />} />
        <Route path="/expenses" element={<ExpensesComingSoon />} />
        <Route path="/settings" element={<Settings />} />
        {/* Integrations are managed in Settings; this older page only pretended to sync. */}
        <Route path="/settings/integrations/:provider" element={<Navigate to="/settings#integrations" replace />} />
        <Route path="/help" element={<Help />} />
      </Route>

      {/* The old admin page had no real data. Flyby admins use the console (the Console
          button in the top bar); company admins use Team → Company. */}
      <Route path="/admin" element={<Navigate to="/team?tab=company" replace />} />

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

// Motion stays to quick fades: no slides, scales, springs or hover lifts
// anywhere in the app (framer-motion skips transform/layout animation).
const App = () => (
  <QueryClientProvider client={queryClient}>
    <MotionConfig reducedMotion="always">
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <AuthProvider>
        <ThemeProvider>
          <DemoModeProvider>
            {/* Opt in to the v7 behaviours now: state updates wrapped in
                startTransition, and splat-relative route resolution. Both match
                how this app already routes, so enabling them early keeps the
                eventual React Router 7 upgrade a no-op. */}
            {/* basename comes from Vite's base ("/flyby/" on GitHub Pages, "/"
                in dev), so routes resolve correctly under a subpath deploy. */}
            <BrowserRouter
              basename={import.meta.env.BASE_URL}
              future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
            >
              <AppRoutes />
            </BrowserRouter>
          </DemoModeProvider>
        </ThemeProvider>
      </AuthProvider>
    </TooltipProvider>
    </MotionConfig>
  </QueryClientProvider>
);

export default App;
