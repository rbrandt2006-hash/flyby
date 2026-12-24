import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatMoneyList, KIND_LABELS, listClaims, STATUS_LABELS, STATUS_VARIANTS, type Claim } from "@/services/claims";
import { ReportProblemDialog } from "./ReportProblemDialog";

interface TripLike {
  id: string;
  flight?: { bookingReference?: string | null; flightNumber?: string | null } | null;
}

/**
 * Under a booked flight: any claims Flyby found for it, and a way to report a
 * delay, bumping or a bag problem. Shows nothing for a trip with no ticket.
 */
export function TripClaimsCard({ trip }: { trip: TripLike }) {
  const booked = Boolean(trip.flight?.bookingReference && trip.flight?.flightNumber);
  const [claims, setClaims] = useState<Claim[]>([]);
  const [reportOpen, setReportOpen] = useState(false);

  useEffect(() => {
    if (!booked) return;
    let live = true;
    listClaims()
      .then((data) => { if (live) setClaims(data.claims.filter((c) => c.tripId === trip.id)); })
      .catch(() => undefined);
    return () => { live = false; };
  }, [booked, trip.id]);

  if (!booked) return null;

  return (
    <Card>
      <CardContent className="p-5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-medium text-foreground">Flight problems</p>
            <p className="text-sm text-muted-foreground">
              {claims.length
                ? "What the airline owes you for this trip."
                : "Delayed, cancelled, bumped, or a bag went missing? See what the airline owes you."}
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={() => setReportOpen(true)}>Report a problem</Button>
        </div>
        {claims.length > 0 && (
          <div className="divide-y divide-border rounded-md border border-border">
            {claims.map((claim) => (
              <Link
                key={claim.id}
                to={`/claims?id=${encodeURIComponent(claim.id)}`}
                className="flex items-center justify-between gap-3 px-3 py-2 hover:bg-muted/50"
              >
                <div className="min-w-0">
                  <p className="text-sm text-foreground">{KIND_LABELS[claim.kind] || claim.title}</p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {formatMoneyList(claim.status === "paid" ? claim.recovered : claim.owed) || "Full refund"}
                    {claim.flightNumber ? ` · ${claim.flightNumber}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge variant={STATUS_VARIANTS[claim.status]}>{STATUS_LABELS[claim.status]}</Badge>
                  <ChevronRight className="w-4 h-4 text-muted-foreground" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </CardContent>
      <ReportProblemDialog
        open={reportOpen}
        onOpenChange={setReportOpen}
        tripId={trip.id}
        onCreated={(claim) => setClaims((list) => [claim, ...list])}
      />
    </Card>
  );
}
