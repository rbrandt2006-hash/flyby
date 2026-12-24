import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Loader2, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { ClaimDetail } from "@/components/claims/ClaimDetail";
import { ReportProblemDialog } from "@/components/claims/ReportProblemDialog";
import {
  claimsStatus,
  formatMoneyList,
  KIND_LABELS,
  listClaims,
  STATUS_LABELS,
  STATUS_VARIANTS,
  type Claim,
  type ClaimTotals,
} from "@/services/claims";

type Scope = "mine" | "company";

function day(value?: string | null) {
  if (!value) return "";
  const date = new Date(value.length === 10 ? `${value}T12:00:00` : value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card className="p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-xl font-semibold text-foreground tabular-nums mt-0.5">{value}</p>
      {hint && <p className="text-xs text-muted-foreground mt-0.5">{hint}</p>}
    </Card>
  );
}

export default function Claims() {
  const [params, setParams] = useSearchParams();
  const selectedId = params.get("id");
  const [scope, setScope] = useState<Scope>("mine");
  const [claims, setClaims] = useState<Claim[] | null>(null);
  const [totals, setTotals] = useState<ClaimTotals | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [companyName, setCompanyName] = useState<string | null>(null);
  const [status, setStatus] = useState<{ airlineChanges: boolean; flightStatus: boolean; rulesChecked: string } | null>(null);
  const [reportOpen, setReportOpen] = useState(false);

  const load = useCallback(async (which: Scope) => {
    setError(null);
    try {
      const data = await listClaims(which === "company" ? "company" : undefined);
      setClaims(data.claims);
      setTotals(data.totals);
    } catch (e) {
      setError((e as Error).message);
      setClaims([]);
      setTotals(null);
    }
  }, []);

  useEffect(() => { setClaims(null); void load(scope); }, [scope, load]);

  useEffect(() => {
    claimsStatus().then(setStatus).catch(() => setStatus(null));
    // Company admins also get a view of everyone's claims. Anyone else is refused,
    // which just leaves the tab out.
    listClaims("company").then((data) => setCompanyName(data.company || "Company")).catch(() => setCompanyName(null));
  }, []);

  const select = (id: string | null) => {
    const next = new URLSearchParams(params);
    if (id) next.set("id", id); else next.delete("id");
    setParams(next, { replace: true });
  };

  // Open the newest claim on wide screens when nothing is chosen yet.
  const shownId = useMemo(() => {
    if (scope !== "mine" || !claims?.length) return null;
    if (selectedId && claims.some((c) => c.id === selectedId)) return selectedId;
    return selectedId ? null : claims[0].id;
  }, [claims, selectedId, scope]);

  const onChanged = useCallback((next: Claim) => {
    setClaims((list) => list?.map((c) => (c.id === next.id ? { ...c, ...next } : c)) ?? list);
    void listClaims().then((data) => setTotals(data.totals)).catch(() => undefined);
  }, []);

  const watching = status
    ? [
        status.airlineChanges && "when an airline cancels or changes a flight booked through Flyby",
        status.flightStatus && "the day after each booked flight lands",
      ].filter(Boolean) as string[]
    : [];

  return (
    <div className="max-w-6xl mx-auto pb-20 md:pb-0 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-foreground">Claims</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Money airlines owe you for delays, cancellations, bumping and bags.
          </p>
          {watching.length > 0 && (
            <p className="text-xs text-muted-foreground mt-1">
              Flyby checks automatically {watching.join(" and ")}. Report anything else here.
            </p>
          )}
        </div>
        <Button onClick={() => setReportOpen(true)} className="gap-1.5">
          <Plus className="w-4 h-4" /> Report a problem
        </Button>
      </div>

      {companyName && (
        <div className="flex gap-1 border-b border-border">
          {(["mine", "company"] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setScope(option)}
              className={cn(
                "px-3 py-2 text-sm -mb-px border-b-2",
                scope === option ? "border-primary text-foreground font-medium" : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {option === "mine" ? "My claims" : `Everyone at ${companyName}`}
            </button>
          ))}
        </div>
      )}

      {totals && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Stat label="Owed, not paid yet" value={formatMoneyList(totals.open) || "—"} />
          <Stat label="Recovered" value={formatMoneyList(totals.recovered) || "—"} />
          <Stat label="Open claims" value={String(totals.openCount)} hint={`${totals.count} in all`} />
        </div>
      )}

      {error && <p className="text-sm text-destructive">{error}</p>}

      {claims === null ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading claims
        </div>
      ) : claims.length === 0 && !error ? (
        <Card className="p-8 text-center space-y-3">
          <p className="font-medium text-foreground">No claims yet</p>
          <p className="text-sm text-muted-foreground max-w-md mx-auto">
            {scope === "company"
              ? "Nobody at your company has a claim yet."
              : "If a flight is cancelled, badly delayed or overbooked, or your bag is late, lost or damaged, report it. Flyby works out what the airline owes you and writes the claim."}
          </p>
          {scope === "mine" && (
            <Button variant="outline" onClick={() => setReportOpen(true)}>Report a problem</Button>
          )}
        </Card>
      ) : scope === "company" ? (
        <Card className="divide-y divide-border">
          {claims.map((claim) => (
            <div key={claim.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">
                  {claim.traveler || "Traveler"} · {KIND_LABELS[claim.kind] || claim.title}
                </p>
                <p className="text-xs text-muted-foreground">
                  {[claim.flightNumber, claim.route, day(claim.flightDate)].filter(Boolean).join(" · ")}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-sm tabular-nums text-foreground">
                  {formatMoneyList(claim.status === "paid" ? claim.recovered : claim.owed) || "Refund"}
                </span>
                <Badge variant={STATUS_VARIANTS[claim.status]}>{STATUS_LABELS[claim.status]}</Badge>
              </div>
            </div>
          ))}
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[22rem_1fr] items-start">
          <Card className="divide-y divide-border overflow-hidden">
            {claims.map((claim) => (
              <button
                key={claim.id}
                type="button"
                onClick={() => select(claim.id)}
                className={cn(
                  "w-full text-left px-4 py-3 hover:bg-muted/50",
                  shownId === claim.id && "bg-muted",
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-medium text-foreground">{KIND_LABELS[claim.kind] || claim.title}</p>
                  <Badge variant={STATUS_VARIANTS[claim.status]} className="shrink-0">{STATUS_LABELS[claim.status]}</Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {[claim.flightNumber, claim.route, day(claim.flightDate)].filter(Boolean).join(" · ")}
                </p>
                <p className="text-sm text-foreground tabular-nums mt-1">
                  {formatMoneyList(claim.status === "paid" ? claim.recovered : claim.owed) || "Full refund"}
                </p>
              </button>
            ))}
          </Card>
          <Card className="min-h-[12rem]">
            {shownId ? (
              <ClaimDetail key={shownId} claimId={shownId} onChanged={onChanged} />
            ) : (
              <p className="p-5 text-sm text-muted-foreground">Choose a claim to see it.</p>
            )}
          </Card>
        </div>
      )}

      {status?.rulesChecked && (
        <p className="text-xs text-muted-foreground">
          Amounts follow US DOT rules, EU261, UK261, Canada's passenger protection rules and the Montreal Convention,
          as checked in {status.rulesChecked}. Compensation is paid to the traveler; ticket refunds go back to
          whoever paid.
        </p>
      )}

      <ReportProblemDialog
        open={reportOpen}
        onOpenChange={setReportOpen}
        onCreated={(claim) => {
          setScope("mine");
          void load("mine").then(() => select(claim.id));
        }}
      />
    </div>
  );
}
