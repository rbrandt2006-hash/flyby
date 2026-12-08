import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Plane, Receipt } from "lucide-react";
import { Button } from "@/components/ui/button";
import Expenses from "@/pages/Expenses";

/**
 * The Expenses page, closed for launch.
 *
 * Card linking still runs on Plaid's sandbox, so the page sits behind a
 * "Coming soon" card: visible but blurred, and impossible to click, tab into
 * or read out (`inert`). Nothing on the page itself changes; to open it, route
 * /expenses back to <Expenses /> in App.tsx.
 */
export default function ExpensesComingSoon() {
  const navigate = useNavigate();
  const pageRef = useRef<HTMLDivElement>(null);

  // React 18 doesn't know the `inert` attribute, so set it on the element.
  useEffect(() => {
    pageRef.current?.setAttribute("inert", "");
  }, []);

  return (
    <div className="relative min-h-[70vh]">
      <div
        ref={pageRef}
        aria-hidden="true"
        className="pointer-events-none select-none max-h-[78vh] overflow-hidden blur-[6px] opacity-40"
      >
        <Expenses />
      </div>

      <div className="absolute inset-0 z-10 flex items-start justify-center px-4 pt-16 sm:pt-24">
        <div
          role="status"
          className="w-full max-w-lg rounded-2xl border border-border bg-card/95 p-8 text-center shadow-2xl backdrop-blur"
        >
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10">
            <Receipt className="h-7 w-7 text-primary" />
          </div>
          <span className="inline-flex items-center rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-primary">
            Coming soon
          </span>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-balance">Expenses are almost here</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            Automatic expense capture from your cards, receipts and monthly expense reports are on the way.
            Flights and hotels you book in Flyby are already saved to your trips.
          </p>
          <Button className="mt-6 gap-2" onClick={() => navigate("/trips")}>
            <Plane className="h-4 w-4" />
            Go to my trips
          </Button>
        </div>
      </div>
    </div>
  );
}
