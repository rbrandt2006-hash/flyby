import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Copy, ExternalLink, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  confirmRefund,
  formatMoney,
  formatMoneyList,
  getClaim,
  KIND_LABELS,
  quoteRefund,
  SOURCE_LABELS,
  STATUS_LABELS,
  STATUS_VARIANTS,
  updateClaim,
  writeFollowUp,
  type Claim,
  type FollowUp,
  type FollowUpKind,
  type RefundQuote,
} from "@/services/claims";

function day(value?: string | null) {
  if (!value) return "";
  const date = new Date(value.length === 10 ? `${value}T12:00:00` : value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function moment(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

async function copy(text: string, what: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(`${what} copied`);
  } catch {
    toast.error("Couldn't copy. Select the text and copy it yourself.");
  }
}

function LetterBox({ subject, body, label }: { subject: string; body: string; label: string }) {
  return (
    <div className="rounded-md border border-border">
      <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
        <p className="text-sm font-medium text-foreground truncate">{subject}</p>
        <Button size="sm" variant="outline" className="h-8 gap-1.5 shrink-0"
          onClick={() => copy(`Subject: ${subject}\n\n${body}`, label)}>
          <Copy className="w-3.5 h-3.5" /> Copy
        </Button>
      </div>
      <pre className="px-3 py-2 text-xs leading-relaxed text-foreground whitespace-pre-wrap font-sans max-h-72 overflow-y-auto">{body}</pre>
    </div>
  );
}

interface Props {
  claimId: string;
  /** Told whenever the claim changes, so a list can show the new status. */
  onChanged?: (claim: Claim) => void;
}

/** One claim: what's owed and why, the letter to send, and what happened next. */
export function ClaimDetail({ claimId, onChanged }: Props) {
  const [claim, setClaim] = useState<Claim | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [reference, setReference] = useState("");
  const [paidAmount, setPaidAmount] = useState("");
  const [offerAmount, setOfferAmount] = useState("");
  const [reply, setReply] = useState<FollowUpKind | "">("");
  const [followUp, setFollowUp] = useState<FollowUp | null>(null);
  const [quote, setQuote] = useState<RefundQuote | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [showNotOwed, setShowNotOwed] = useState(false);

  useEffect(() => {
    let live = true;
    setClaim(null);
    setError(null);
    setFollowUp(null);
    setQuote(null);
    setReply("");
    setReference("");
    setPaidAmount("");
    setOfferAmount("");
    getClaim(claimId)
      .then((c) => { if (live) setClaim(c); })
      .catch((e: Error) => { if (live) setError(e.message); });
    return () => { live = false; };
  }, [claimId]);

  const changed = useCallback((next: Claim) => {
    setClaim(next);
    onChanged?.(next);
  }, [onChanged]);

  const run = async (key: string, work: () => Promise<void>) => {
    setBusy(key);
    try {
      await work();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  if (error) return <p className="text-sm text-destructive p-5">{error}</p>;
  if (!claim) {
    return (
      <div className="flex items-center gap-2 p-5 text-sm text-muted-foreground">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading claim
      </div>
    );
  }

  const owed = formatMoneyList(claim.owed);
  const recovered = formatMoneyList(claim.recovered);
  const currency = claim.owed[0]?.currency || claim.result.entitlements[0]?.currency || "USD";
  const open = claim.status === "found" || claim.status === "filed";
  const flightLine = [claim.airline, claim.flightNumber, claim.route, day(claim.flightDate)].filter(Boolean).join(" · ");
  const refunded = Boolean(claim.refund?.confirmedAt);

  return (
    <div className="space-y-6 p-5">
      {/* What this is */}
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-semibold text-foreground">{KIND_LABELS[claim.kind] || claim.title}</h2>
          <Badge variant={STATUS_VARIANTS[claim.status]}>{STATUS_LABELS[claim.status]}</Badge>
        </div>
        {flightLine && <p className="text-sm text-muted-foreground">{flightLine}</p>}
        <p className="text-xs text-muted-foreground">
          {SOURCE_LABELS[claim.source]} on {day(claim.createdAt)}
          {claim.tripId && (
            <> · <Link to={`/trips/${claim.tripId}`} className="text-primary hover:underline">
              {claim.trip?.destination ? `Trip to ${claim.trip.destination}` : "View trip"}
            </Link></>
          )}
        </p>
      </div>

      {/* The money */}
      <div className="rounded-md border border-border p-4">
        {claim.status === "paid" ? (
          <>
            <p className="text-sm text-muted-foreground">Recovered</p>
            <p className="text-2xl font-semibold text-foreground tabular-nums">{recovered || "—"}</p>
            {owed && <p className="text-xs text-muted-foreground mt-1">Flyby worked out {owed} was owed.</p>}
          </>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">{owed ? "The airline owes you" : "What you can get"}</p>
            <p className="text-2xl font-semibold text-foreground tabular-nums">{owed || "A full refund"}</p>
          </>
        )}
        {claim.summary && claim.status !== "paid" && <p className="text-sm text-muted-foreground mt-1">{claim.summary}</p>}
      </div>

      {/* Why */}
      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-foreground">What the rules say</h3>
        {claim.result.entitlements.map((item) => (
          <div key={item.id} className="space-y-1 border-l-2 border-border pl-3">
            <p className="text-sm font-medium text-foreground">{item.title}</p>
            <p className="text-xs text-muted-foreground">{item.lawName} · {item.citation}</p>
            <p className="text-sm text-foreground">{item.why}</p>
            {item.conditions.length > 0 && (
              <ul className="text-xs text-muted-foreground list-disc pl-4 space-y-0.5">
                {item.conditions.map((c) => <li key={c}>{c}</li>)}
              </ul>
            )}
            {item.deadline && <p className="text-xs text-warning">{item.deadline}</p>}
          </div>
        ))}
        {claim.result.notOwed.length > 0 && (
          <div>
            <button type="button" className="text-xs text-primary hover:underline" onClick={() => setShowNotOwed((v) => !v)}>
              {showNotOwed ? "Hide" : "Show"} rules that don't pay here ({claim.result.notOwed.length})
            </button>
            {showNotOwed && (
              <ul className="mt-2 text-xs text-muted-foreground list-disc pl-4 space-y-0.5">
                {claim.result.notOwed.map((n) => <li key={n}>{n}</li>)}
              </ul>
            )}
          </div>
        )}
        {claim.result.needs.length > 0 && (
          <p className="text-xs text-warning">Missing details that could change this: {claim.result.needs.join(", ")}.</p>
        )}
      </section>

      {/* A refund Flyby can take back itself (airline-cancelled or changed Duffel order). */}
      {claim.canRefund && !refunded && (
        <section className="space-y-3 rounded-md border border-border p-4">
          <div>
            <h3 className="text-sm font-semibold text-foreground">Get the refund from Flyby</h3>
            <p className="text-sm text-muted-foreground">
              Flyby booked this ticket, so it can ask the airline for the refund directly. This cancels the booking.
              Only do this if you won't take the changed flight.
            </p>
          </div>
          {quote ? (
            <div className="space-y-2">
              <p className="text-sm text-foreground">
                The airline will refund <span className="font-semibold tabular-nums">{formatMoney(quote.amount, quote.currency) || "the fare"}</span>
                {quote.toLabel ? <> to {quote.toLabel}</> : null}.
              </p>
              {quote.expiresAt && <p className="text-xs text-muted-foreground">This offer is good until {moment(quote.expiresAt)}.</p>}
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="destructive" onClick={() => setConfirmOpen(true)} disabled={busy !== null}>
                  Cancel flight and take refund
                </Button>
                <Button size="sm" variant="outline" onClick={() => setQuote(null)} disabled={busy !== null}>Not now</Button>
              </div>
            </div>
          ) : (
            <Button size="sm" variant="outline" disabled={busy !== null}
              onClick={() => run("quote", async () => {
                const { quote: next, claim: updated } = await quoteRefund(claim.id);
                setQuote(next);
                changed(updated);
              })}>
              {busy === "quote" && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
              See the refund amount
            </Button>
          )}
        </section>
      )}
      {refunded && (
        <p className="text-sm text-success">
          Refunded through Flyby on {day(claim.refund?.confirmedAt)}: {formatMoney(claim.refund?.amount, claim.refund?.currency)}.
        </p>
      )}

      {/* Sending the claim */}
      {claim.letter && open && (
        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-foreground">
            {claim.status === "found" ? "Send the claim to the airline" : "Your claim"}
          </h3>
          {claim.status === "found" && (
            <p className="text-sm text-muted-foreground">
              Airlines only take claims from the passenger, so Flyby wrote it for you. Copy it, paste it into the
              airline's form, and attach your boarding pass and receipts.
            </p>
          )}
          <LetterBox subject={claim.letter.subject} body={claim.letter.body} label="Claim" />
          {claim.channel && (
            <div className="space-y-1">
              <Button asChild size="sm" variant="outline" className="gap-1.5">
                <a href={claim.channel.url} target="_blank" rel="noopener noreferrer">
                  {claim.channel.label} <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </Button>
              {claim.channel.note && <p className="text-xs text-muted-foreground">{claim.channel.note}</p>}
            </div>
          )}
          {claim.status === "found" && (
            <div className="flex flex-wrap items-end gap-2">
              <div className="space-y-1.5">
                <Label htmlFor="claim-reference" className="text-xs">Airline's case number (optional)</Label>
                <Input id="claim-reference" className="h-9 w-56" value={reference} onChange={(e) => setReference(e.target.value)} />
              </div>
              <Button size="sm" className="h-9" disabled={busy !== null}
                onClick={() => run("filed", async () => {
                  changed(await updateClaim(claim.id, { action: "filed", reference: reference.trim() || undefined }));
                  toast.success("Marked as sent. Flyby will keep it here until it's paid.");
                })}>
                {busy === "filed" && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
                I sent it
              </Button>
            </div>
          )}
          {claim.airlineReference && (
            <p className="text-xs text-muted-foreground">Airline case number: <span className="font-mono">{claim.airlineReference}</span></p>
          )}
        </section>
      )}

      {/* The airline answered */}
      {open && (
        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-foreground">The airline answered</h3>
          <div className="flex flex-wrap items-end gap-2">
            <div className="space-y-1.5">
              <Label className="text-xs">What did they say?</Label>
              <Select value={reply} onValueChange={(v) => { setReply(v as FollowUpKind); setFollowUp(null); }}>
                <SelectTrigger className="h-9 w-72"><SelectValue placeholder="Choose their answer" /></SelectTrigger>
                <SelectContent>
                  {(claim.followUps || []).map((f) => <SelectItem key={f.id} value={f.id}>{f.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <Button size="sm" variant="outline" className="h-9" disabled={!reply || busy !== null}
              onClick={() => run("followup", async () => {
                const paid = reply === "partial" && Number(offerAmount) > 0 ? { amount: Number(offerAmount), currency } : undefined;
                const { followUp: letter, claim: updated } = await writeFollowUp(claim.id, reply as FollowUpKind, paid);
                setFollowUp(letter);
                changed(updated);
              })}>
              {busy === "followup" && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
              Write my reply
            </Button>
          </div>
          {reply === "partial" && (
            <div className="space-y-1.5">
              <Label htmlFor="partial-amount" className="text-xs">How much did they offer? ({currency})</Label>
              <Input id="partial-amount" inputMode="decimal" className="h-9 w-40" value={offerAmount} onChange={(e) => setOfferAmount(e.target.value)} />
            </div>
          )}
          {followUp && (
            <div className="space-y-2">
              <LetterBox subject={followUp.subject} body={followUp.body} label="Reply" />
              {followUp.regulator && (
                <div className="text-xs text-muted-foreground space-y-1">
                  <p>{followUp.regulator.note}</p>
                  {followUp.regulator.url && (
                    <a href={followUp.regulator.url} target="_blank" rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-primary hover:underline">
                      {followUp.regulator.name} <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Closing it out */}
      <section className="space-y-3">
        {open && (
          <div className="flex flex-wrap items-end gap-2">
            <div className="space-y-1.5">
              <Label htmlFor="paid-amount" className="text-xs">The airline paid ({currency})</Label>
              <Input id="paid-amount" inputMode="decimal" placeholder="0.00" className="h-9 w-40"
                value={paidAmount} onChange={(e) => setPaidAmount(e.target.value)} />
            </div>
            <Button size="sm" className="h-9" disabled={!(Number(paidAmount) > 0) || busy !== null}
              onClick={() => run("paid", async () => {
                changed(await updateClaim(claim.id, { action: "paid", amount: Number(paidAmount), currency }));
                toast.success("Recorded as paid");
              })}>
              {busy === "paid" && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
              Mark as paid
            </Button>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {open && (
            <>
              <Button size="sm" variant="outline" disabled={busy !== null}
                onClick={() => run("denied", async () => { changed(await updateClaim(claim.id, { action: "denied" })); })}>
                They refused for good
              </Button>
              <Button size="sm" variant="ghost" disabled={busy !== null}
                onClick={() => run("close", async () => { changed(await updateClaim(claim.id, { action: "close" })); })}>
                Stop tracking
              </Button>
            </>
          )}
          {!open && (
            <Button size="sm" variant="outline" disabled={busy !== null}
              onClick={() => run("reopen", async () => { changed(await updateClaim(claim.id, { action: "reopen" })); })}>
              Reopen
            </Button>
          )}
        </div>
      </section>

      {/* History */}
      {claim.events.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold text-foreground">History</h3>
          <ol className="space-y-1.5">
            {[...claim.events].reverse().map((event, i) => (
              <li key={`${event.at}-${i}`} className="flex gap-3 text-xs">
                <span className="w-28 shrink-0 text-muted-foreground tabular-nums">{moment(event.at)}</span>
                <span className="text-foreground">{event.text}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this flight and take the refund?</AlertDialogTitle>
            <AlertDialogDescription>
              The airline cancels your booking{claim.trip?.bookingReference ? ` ${claim.trip.bookingReference}` : ""} and
              refunds {quote ? formatMoney(quote.amount, quote.currency) || "the fare" : "the fare"}
              {quote?.toLabel ? ` to ${quote.toLabel}` : ""}. This can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy !== null}>Keep my flight</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={busy !== null || !quote}
              onClick={(e) => {
                e.preventDefault();
                if (!quote) return;
                void run("confirm", async () => {
                  changed(await confirmRefund(claim.id, quote.id));
                  setQuote(null);
                  setConfirmOpen(false);
                  toast.success("Booking cancelled. The refund is on its way.");
                });
              }}
            >
              {busy === "confirm" && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
              Cancel flight and take refund
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
