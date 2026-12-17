import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Plane, Receipt } from "lucide-react";
import { Button } from "@/components/ui/button";
import Expenses from "@/pages/Expenses";

/**
 * The Expenses page, closed for launch.
 *
 * Card linking still runs on Plaid's sandbox, so the page shows a plain
 * "Coming soon" notice. The real page stays mounted but hidden and `inert`.
 * Nothing on the page itself changes; to open it, route /expenses back to
 * <Expenses /> in App.tsx.
 */
export default function ExpensesComingSoon() {
  const navigate = useNavigate();
  const pageRef = useRef<HTMLDivElement>(null);

  // React 18 doesn't know the `inert` attribute, so set it on the element.
  useEffect(() => {
    pageRef.current?.setAttribute("inert", "");
  }, []);

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Still mounted (it keeps its background card sync and the
          ?report= link working), just not shown. */}
      <div ref={pageRef} aria-hidden="true" className="hidden">
        <Expenses />
      </div>

      <div className="border-b border-border pb-5">
        <h1 className="text-2xl font-semibold text-foreground">Expenses</h1>
        <p className="text-sm text-muted-foreground mt-0.5">Receipts, card spend and expense reports.</p>
      </div>

      <div role="status" className="rounded-lg border border-border bg-card p-6 sm:p-8">
        <div className="flex items-start gap-4">
          <Receipt className="h-5 w-5 text-muted-foreground mt-0.5 shrink-0" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-foreground">Expenses are almost here</h2>
              <span className="rounded border border-border bg-secondary px-1.5 text-xs font-medium leading-5 text-muted-foreground">
                Coming soon
              </span>
            </div>
            <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-muted-foreground">
              Automatic expense capture from your cards, receipts and monthly expense reports are on the way.
              Flights and hotels you book in Flyby are already saved to your trips.
            </p>
            <Button className="mt-4 gap-2" onClick={() => navigate("/trips")}>
              <Plane className="h-4 w-4" />
              Go to my trips
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
