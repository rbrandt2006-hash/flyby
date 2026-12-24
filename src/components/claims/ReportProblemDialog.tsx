import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useTrips, type LocalTrip } from "@/hooks/useTrips";
import {
  checkDisruption,
  createClaim,
  formatMoneyList,
  KIND_LABELS,
  type Claim,
  type ClaimKind,
  type ClaimResult,
  type DisruptionReport,
} from "@/services/claims";
import { cn } from "@/lib/utils";

const KIND_HINTS: Record<ClaimKind, string> = {
  delay: "Landed late at your final destination",
  cancellation: "The airline cancelled the flight",
  schedule_change: "The airline moved your flight's times or route",
  denied_boarding: "Overbooked — you weren't let on the plane",
  bag_delayed: "Your checked bag arrived late",
  bag_lost: "Your checked bag never arrived",
  bag_damaged: "Your checked bag was damaged",
};

const CAUSES: Array<{ value: string; label: string }> = [
  { value: "unknown", label: "Not given / don't know" },
  { value: "airline", label: "Technical problem, crew or staffing, overbooking" },
  { value: "weather", label: "Weather" },
  { value: "atc", label: "Air traffic control" },
  { value: "security", label: "Security" },
  { value: "airport", label: "Airport closure or airport staff strike" },
  { value: "safety", label: "Safety issue" },
];

const OTHER = "__other__";

function bookedLegs(trips: LocalTrip[]) {
  const legs: Array<{ value: string; tripId: string; leg: "outbound" | "return"; label: string }> = [];
  for (const trip of trips) {
    const flight = trip.flight;
    if (!flight?.flightNumber || !flight.bookingReference) continue;
    // A bare "2026-12-20" is read as UTC midnight, which is the day before in the US.
    const when = (value?: string) =>
      value ? new Date(value.length === 10 ? `${value}T12:00:00` : value).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "";
    legs.push({
      value: `${trip.id}|outbound`, tripId: trip.id, leg: "outbound",
      label: `${flight.flightNumber} · ${flight.departureAirport || ""}→${flight.arrivalAirport || ""} · ${when(trip.startDate)} (${trip.destination})`,
    });
    if (flight.returnFlightNumber) {
      legs.push({
        value: `${trip.id}|return`, tripId: trip.id, leg: "return",
        label: `${flight.returnFlightNumber} · ${flight.arrivalAirport || ""}→${flight.departureAirport || ""} · ${when(trip.endDate)} (return)`,
      });
    }
  }
  return legs;
}

function num(value: string): number | undefined {
  if (value.trim() === "") return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function minutes(hours: string, mins: string): number | undefined {
  const h = num(hours);
  const m = num(mins);
  if (h === undefined && m === undefined) return undefined;
  return Math.round((h || 0) * 60 + (m || 0));
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Start with this trip's flight chosen. */
  tripId?: string;
  onCreated?: (claim: Claim) => void;
}

/**
 * Tell Flyby what went wrong with a flight. It shows what the airline owes
 * under the rules that cover the flight before anything is saved.
 */
export function ReportProblemDialog({ open, onOpenChange, tripId, onCreated }: Props) {
  const { trips } = useTrips();
  const legs = useMemo(() => bookedLegs(trips), [trips]);
  const [flightChoice, setFlightChoice] = useState<string>("");
  const [kind, setKind] = useState<ClaimKind | "">("");
  const [other, setOther] = useState({ airline: "", flightNumber: "", origin: "", destination: "", date: "", price: "" });
  const [lateH, setLateH] = useState("");
  const [lateM, setLateM] = useState("");
  const [traveled, setTraveled] = useState<"yes" | "no">("yes");
  const [notice, setNotice] = useState("");
  const [rerouted, setRerouted] = useState<"yes" | "no">("yes");
  const [cause, setCause] = useState("unknown");
  const [fare, setFare] = useState("");
  const [bagFee, setBagFee] = useState("");
  const [bagHours, setBagHours] = useState("");
  const [bagMoney, setBagMoney] = useState("");
  const [expenses, setExpenses] = useState("");
  const [result, setResult] = useState<ClaimResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const preferred = tripId ? legs.find((l) => l.tripId === tripId) : undefined;
    setFlightChoice(preferred?.value || legs[0]?.value || OTHER);
    setKind("");
    setResult(null);
    setError(null);
    // Reset only when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const chosenLeg = legs.find((l) => l.value === flightChoice);
  const chosenTrip = chosenLeg ? trips.find((t) => t.id === chosenLeg.tripId) : undefined;
  const isBag = kind === "bag_delayed" || kind === "bag_lost" || kind === "bag_damaged";

  const report = (): DisruptionReport | null => {
    if (!kind) return null;
    const base: DisruptionReport = { kind, cause: isBag ? undefined : cause };
    if (chosenLeg) {
      base.tripId = chosenLeg.tripId;
      base.leg = chosenLeg.leg;
    } else {
      const code = other.flightNumber.replace(/\s+/g, "").toUpperCase();
      Object.assign(base, {
        airline: other.airline.trim() || undefined,
        flightNumber: code || undefined,
        carrier: code.slice(0, 2) || undefined,
        origin: other.origin.trim().toUpperCase() || undefined,
        destination: other.destination.trim().toUpperCase() || undefined,
        flightDate: other.date || undefined,
        ticketTotal: num(other.price),
      });
    }
    const late = minutes(lateH, lateM);
    if (kind === "delay") {
      Object.assign(base, { arrivalDelayMinutes: late, traveled: traveled === "yes", expenses: num(expenses) });
      if (traveled === "no") base.departureDelayMinutes = late;
    } else if (kind === "cancellation" || kind === "schedule_change") {
      Object.assign(base, {
        noticeDays: num(notice),
        rerouted: kind === "schedule_change" ? true : rerouted === "yes",
        traveled: kind === "schedule_change" ? traveled === "yes" : rerouted === "yes",
        arrivalDelayMinutes: (kind === "schedule_change" || rerouted === "yes") ? late : undefined,
        expenses: num(expenses),
      });
    } else if (kind === "denied_boarding") {
      Object.assign(base, {
        volunteered: false, rerouted: true, arrivalDelayMinutes: late, oneWayFare: num(fare), expenses: num(expenses),
      });
    } else if (kind === "bag_delayed") {
      Object.assign(base, { bagFee: num(bagFee), bagDelayHours: num(bagHours), bagExpenses: num(bagMoney) });
    } else if (kind === "bag_lost") {
      Object.assign(base, { bagFee: num(bagFee), bagValue: num(bagMoney) });
    } else if (kind === "bag_damaged") {
      Object.assign(base, { bagValue: num(bagMoney) });
    }
    return base;
  };

  const check = async () => {
    const body = report();
    if (!body) return;
    if (!chosenLeg && (!body.origin || !body.destination)) {
      setError("Enter the airports the flight was between (like SFO and JFK).");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      setResult(await checkDisruption(body));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    const body = report();
    if (!body) return;
    setBusy(true);
    setError(null);
    try {
      const claim = await createClaim(body);
      onCreated?.(claim);
      onOpenChange(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const lateFields = (label: string) => (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <div className="flex items-center gap-2">
        <Input inputMode="numeric" className="w-20" value={lateH} onChange={(e) => setLateH(e.target.value)} aria-label="Hours" />
        <span className="text-sm text-muted-foreground">h</span>
        <Input inputMode="numeric" className="w-20" value={lateM} onChange={(e) => setLateM(e.target.value)} aria-label="Minutes" />
        <span className="text-sm text-muted-foreground">min</span>
      </div>
    </div>
  );

  const choice = (value: "yes" | "no", set: (v: "yes" | "no") => void, yes: string, no: string) => (
    <div className="flex gap-2">
      {(["yes", "no"] as const).map((option) => (
        <button
          key={option}
          type="button"
          onClick={() => set(option)}
          className={cn(
            "h-9 px-3 rounded-md border text-sm",
            value === option ? "border-primary bg-primary/10 text-foreground" : "border-input text-muted-foreground hover:text-foreground",
          )}
        >
          {option === "yes" ? yes : no}
        </button>
      ))}
    </div>
  );

  const money = (label: string, value: string, set: (v: string) => void, hint?: string) => (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <Input inputMode="decimal" placeholder="0.00" value={value} onChange={(e) => set(e.target.value)} />
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Report a flight problem</DialogTitle>
          <DialogDescription>
            Flyby checks what the airline owes you under US, EU, UK and Canadian rules before anything is saved.
          </DialogDescription>
        </DialogHeader>

        {!result ? (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Flight</Label>
              <Select value={flightChoice} onValueChange={setFlightChoice}>
                <SelectTrigger><SelectValue placeholder="Choose a flight" /></SelectTrigger>
                <SelectContent>
                  {legs.map((leg) => <SelectItem key={leg.value} value={leg.value}>{leg.label}</SelectItem>)}
                  <SelectItem value={OTHER}>A flight not booked in Flyby</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {flightChoice === OTHER && (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label>Airline</Label>
                  <Input value={other.airline} placeholder="Lufthansa" onChange={(e) => setOther({ ...other, airline: e.target.value })} /></div>
                <div className="space-y-1.5"><Label>Flight number</Label>
                  <Input value={other.flightNumber} placeholder="LH 400" onChange={(e) => setOther({ ...other, flightNumber: e.target.value })} /></div>
                <div className="space-y-1.5"><Label>From (airport code)</Label>
                  <Input value={other.origin} placeholder="FRA" maxLength={3} onChange={(e) => setOther({ ...other, origin: e.target.value })} /></div>
                <div className="space-y-1.5"><Label>To (final destination)</Label>
                  <Input value={other.destination} placeholder="JFK" maxLength={3} onChange={(e) => setOther({ ...other, destination: e.target.value })} /></div>
                <div className="space-y-1.5"><Label>Date</Label>
                  <Input type="date" value={other.date} onChange={(e) => setOther({ ...other, date: e.target.value })} /></div>
                <div className="space-y-1.5"><Label>Ticket price</Label>
                  <Input inputMode="decimal" value={other.price} placeholder="0.00" onChange={(e) => setOther({ ...other, price: e.target.value })} /></div>
              </div>
            )}

            <div className="space-y-1.5">
              <Label>What happened</Label>
              <div className="grid gap-1.5">
                {(Object.keys(KIND_LABELS) as ClaimKind[]).map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setKind(option)}
                    className={cn(
                      "text-left rounded-md border px-3 py-2",
                      kind === option ? "border-primary bg-primary/5" : "border-input hover:bg-muted/50",
                    )}
                  >
                    <span className="block text-sm font-medium text-foreground">{KIND_LABELS[option]}</span>
                    <span className="block text-xs text-muted-foreground">{KIND_HINTS[option]}</span>
                  </button>
                ))}
              </div>
            </div>

            {kind === "delay" && (
              <>
                {lateFields("How late did you reach your final destination?")}
                <div className="space-y-1.5"><Label>Did you take the flight?</Label>
                  {choice(traveled, setTraveled, "Yes", "No, I didn't travel")}</div>
              </>
            )}
            {(kind === "cancellation" || kind === "schedule_change") && (
              <>
                <div className="space-y-1.5">
                  <Label>How many days before departure did the airline tell you?</Label>
                  <Input inputMode="numeric" className="w-28" value={notice} onChange={(e) => setNotice(e.target.value)} />
                  <p className="text-xs text-muted-foreground">Leave empty if you don't know. 0 means on the day.</p>
                </div>
                {kind === "cancellation" && (
                  <div className="space-y-1.5"><Label>Did you take another flight instead?</Label>
                    {choice(rerouted, setRerouted, "Yes", "No")}</div>
                )}
                {kind === "schedule_change" && (
                  <div className="space-y-1.5"><Label>Did you take the changed flight?</Label>
                    {choice(traveled, setTraveled, "Yes", "No")}</div>
                )}
                {(kind === "schedule_change" || rerouted === "yes") &&
                  lateFields(kind === "schedule_change" ? "How much later does it get you there?" : "How late did the new flight get you there?")}
              </>
            )}
            {kind === "denied_boarding" && (
              <>
                {lateFields("How late did the flight you were moved to land?")}
                {money("One-way fare", fare, setFare,
                  chosenTrip?.flight?.price ? `Leave empty to use the ticket price from the trip.` : undefined)}
                <p className="text-xs text-muted-foreground">This is for being bumped against your will. If you volunteered, you get what you agreed with the airline.</p>
              </>
            )}
            {!isBag && kind && (
              <>
                <div className="space-y-1.5">
                  <Label>What did the airline say caused it?</Label>
                  <Select value={cause} onValueChange={setCause}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{CAUSES.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                {money("Meals, hotel or transport you paid for (optional)", expenses, setExpenses, "Keep the receipts.")}
              </>
            )}
            {kind === "bag_delayed" && (
              <>
                <div className="space-y-1.5"><Label>How many hours after you landed did the bag arrive?</Label>
                  <Input inputMode="numeric" className="w-28" value={bagHours} onChange={(e) => setBagHours(e.target.value)} /></div>
                {money("Checked-bag fee you paid", bagFee, setBagFee)}
                {money("What you had to buy while it was missing", bagMoney, setBagMoney, "Toiletries, clothes. Keep the receipts.")}
              </>
            )}
            {kind === "bag_lost" && (
              <>
                {money("Checked-bag fee you paid", bagFee, setBagFee)}
                {money("Value of the bag and what was in it", bagMoney, setBagMoney)}
              </>
            )}
            {kind === "bag_damaged" && money("Repair or replacement cost", bagMoney, setBagMoney, "Keep photos and the repair quote.")}
            {isBag && (
              <p className="text-xs text-muted-foreground">
                Report a bag problem at the airline's desk before leaving the airport if you can. The report number helps the claim.
              </p>
            )}
          </div>
        ) : (
          <ResultView result={result} />
        )}

        {error && <p className="text-sm text-destructive">{error}</p>}

        <DialogFooter className="gap-2">
          {result ? (
            <>
              <Button variant="outline" onClick={() => setResult(null)} disabled={busy}>Change details</Button>
              {result.entitlements.length > 0 ? (
                <Button onClick={save} disabled={busy}>
                  {busy && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}Save claim
                </Button>
              ) : (
                <Button onClick={() => onOpenChange(false)}>Done</Button>
              )}
            </>
          ) : (
            <>
              <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button onClick={check} disabled={!kind || busy}>
                {busy && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}Check what I'm owed
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ResultView({ result }: { result: ClaimResult }) {
  const total = formatMoneyList(result.owed);
  return (
    <div className="space-y-4">
      <div className="rounded-md border border-border p-4">
        <p className="text-sm text-muted-foreground">{total ? "You're owed" : "Result"}</p>
        <p className="text-xl font-semibold text-foreground tabular-nums">{total || result.summary}</p>
        {total && <p className="text-sm text-muted-foreground mt-1">{result.summary}</p>}
      </div>
      {result.entitlements.map((item) => (
        <div key={item.id} className="space-y-1">
          <p className="text-sm font-medium text-foreground">{item.title}</p>
          <p className="text-xs text-muted-foreground">{item.lawName} · {item.citation}</p>
          <p className="text-sm text-foreground">{item.why}</p>
          {item.conditions.length > 0 && (
            <ul className="text-xs text-muted-foreground list-disc pl-4 space-y-0.5">
              {item.conditions.map((c) => <li key={c}>{c}</li>)}
            </ul>
          )}
        </div>
      ))}
      {result.notOwed.length > 0 && (
        <div className="space-y-1">
          <p className="text-xs font-medium text-muted-foreground">Rules that don't pay here</p>
          <ul className="text-xs text-muted-foreground list-disc pl-4 space-y-0.5">
            {result.notOwed.map((n) => <li key={n}>{n}</li>)}
          </ul>
        </div>
      )}
      {result.needs.length > 0 && (
        <p className="text-xs text-warning">Flyby still needs: {result.needs.join(", ")}.</p>
      )}
    </div>
  );
}
