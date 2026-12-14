import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Plane, Check, Loader2, ShieldAlert, ArrowRight, User, ExternalLink } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Flight } from "@/components/flights/FlightResults";
import {
  bookRealFlight, getDuffelStatus, authedOffer, getComponentKey, serviceFee,
  isCheckoutFlight, startFlightCheckout, checkFlightBooking, normalizePhone,
  type Passenger, type BookingResult, type DuffelStatus, type DuffelOffer, type PendingFlightCheckout,
} from "@/services/duffelFlights";
import { useUserProfileContext } from "@/contexts/UserProfileContext";
import { DuffelCardForm, useDuffelCardFormActions, createThreeDSecureSession } from "@duffel/components";
import { toast } from "sonner";

/**
 * The customer booking interface for a real Duffel flight.
 *
 * Flow: confirm the live fare → enter passenger details (and passport details
 * when the airline requires them) → review → pay by card → book. Card entry and
 * 3-D Secure are Duffel's; Flyby never sees card data. Every state is explicit
 * — including when booking is turned off, when a fare has expired, and when the
 * airline declines — so the traveler always knows exactly what happened. No
 * charge occurs until the final "Pay & book", and only when booking is enabled
 * on the backend.
 *
 * United and Emirates fares come from RouteStack (ids "rsf1."). For those the
 * traveler gives their name here, then enters the rest and pays on RouteStack's
 * secure checkout in a new tab; the flight counts as booked once RouteStack
 * confirms it. `onBooked` then reports it exactly as a Duffel booking.
 */

interface FlightBookingModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  flight: Flight | null;
  onBooked?: (result: BookingResult) => void;
  /** A RouteStack checkout just opened: payment started, not confirmed yet. */
  onCheckoutStarted?: (pending: PendingFlightCheckout) => void;
  /** A checkout already started for this flight: reopen at "confirm my booking". */
  resumeCheckout?: PendingFlightCheckout | null;
}

type Step = "loading" | "passengers" | "review" | "payment" | "opening" | "checkout" | "booking" | "done" | "unavailable";

function blankPassenger(): Passenger {
  return {
    title: "mr",
    given_name: "",
    family_name: "",
    born_on: "",
    gender: "m",
    email: "",
    phone_number: "",
  };
}

const isRealOffer = (flight: Flight | null) => Boolean(flight?.id?.startsWith("off_"));

interface PassportForm {
  number: string;
  country: string; // ISO 3166-1 alpha-2
  expires: string; // YYYY-MM-DD
}
const blankPassport = (): PassportForm => ({ number: "", country: "", expires: "" });
const passportComplete = (p: PassportForm) =>
  p.number.trim().length >= 5 && /^[A-Za-z]{2}$/.test(p.country.trim()) && Boolean(p.expires);

export function FlightBookingModal({ open, onOpenChange, flight, onBooked, onCheckoutStarted, resumeCheckout }: FlightBookingModalProps) {
  const { profile } = useUserProfileContext();
  const [step, setStep] = useState<Step>("loading");
  const [status, setStatus] = useState<DuffelStatus | null>(null);
  const [offer, setOffer] = useState<DuffelOffer | null>(null);
  const [passengers, setPassengers] = useState<Passenger[]>([blankPassenger()]);
  // Passport details, collected only when this airline requires them.
  const [passports, setPassports] = useState<PassportForm[]>([blankPassport()]);
  const [result, setResult] = useState<BookingResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Duffel Payments card flow: the component client key, the card form actions,
  // and whether the entered card is currently valid.
  const [clientKey, setClientKey] = useState<string | null>(null);
  const [keyError, setKeyError] = useState<string | null>(null);
  const [cardValid, setCardValid] = useState(false);
  const [paying, setPaying] = useState(false);
  const cardForm = useDuffelCardFormActions();

  // RouteStack's hosted checkout (United, Emirates).
  const viaCheckout = isCheckoutFlight(flight?.id);
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [checkNote, setCheckNote] = useState<string | null>(null);
  const resumeRef = useRef(resumeCheckout);
  resumeRef.current = resumeCheckout;

  // Read through refs so a profile refresh or a parent re-render can't restart
  // this flow — and wipe what the traveler typed — while they're mid-payment.
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const flightRef = useRef(flight);
  flightRef.current = flight;
  const flightId = flight?.id ?? null;

  // On open: confirm the live fare and how many travelers it's for, and check
  // whether booking is switched on. This is read-only — nothing is charged.
  useEffect(() => {
    const flight = flightRef.current;
    const profile = profileRef.current;
    if (!open || !flight) return;
    let active = true;
    setStep("loading");
    setError(null);
    setResult(null);
    setCheckNote(null);
    setCheckoutUrl(null);

    if (isCheckoutFlight(flight.id)) {
      // A checkout already open for this flight: go straight to confirming it.
      const resume = resumeRef.current;
      if (resume && resume.flightId === flight.id && resume.checkoutUrl) {
        const forms = [blankPassenger()];
        forms[0].family_name = resume.travelerFamilyName || "";
        setPassengers(forms);
        setCheckoutUrl(resume.checkoutUrl);
        setStep("checkout");
        return () => { active = false; };
      }
      // RouteStack's checkout confirms the price, so this only reads back the
      // fare as searched (and how many travelers it covers). Nothing is held.
      (async () => {
        const offerRes = await authedOffer(flight.id);
        if (!active) return;
        if (!offerRes) {
          setError("This fare is no longer available. Search again for current fares.");
          setStep("unavailable");
          return;
        }
        setOffer(offerRes);
        const forms = [blankPassenger()];
        if (profile?.full_name) {
          const [given, ...rest] = profile.full_name.split(" ");
          forms[0].given_name = given || "";
          forms[0].family_name = rest.join(" ") || "";
        }
        setPassengers(forms);
        setStep("passengers");
      })();
      return () => { active = false; };
    }

    (async () => {
      const [statusRes, offerRes] = await Promise.all([
        getDuffelStatus(),
        isRealOffer(flight) ? authedOffer(flight.id) : Promise.resolve(null),
      ]);
      if (!active) return;

      setStatus(statusRes);

      if (!isRealOffer(flight) || !statusRes?.configured) {
        setStep("unavailable");
        return;
      }
      if (!offerRes) {
        setError("This fare is no longer available — please search again.");
        setStep("unavailable");
        return;
      }

      setOffer(offerRes);
      // One passenger form per traveler the fare covers, prefilled for the first.
      const count = Math.max(1, offerRes.passengerIds?.length || 1);
      const forms = Array.from({ length: count }, () => blankPassenger());
      if (profile?.full_name) {
        const [given, ...rest] = profile.full_name.split(" ");
        forms[0].given_name = given || "";
        forms[0].family_name = rest.join(" ") || "";
      }
      if (profile?.email) forms[0].email = profile.email;
      setPassengers(forms);
      setPassports(forms.map(() => blankPassport()));
      setStep("passengers");
    })();

    return () => { active = false; };
  }, [open, flightId]);

  const updatePassenger = (i: number, patch: Partial<Passenger>) => {
    setPassengers((prev) => prev.map((p, idx) => (idx === i ? { ...p, ...patch } : p)));
  };

  const updatePassport = (i: number, patch: Partial<PassportForm>) => {
    setPassports((prev) => prev.map((p, idx) => (idx === i ? { ...p, ...patch } : p)));
  };

  // The airline, not Flyby, decides whether a passport is needed for this fare.
  const needsPassport = Boolean(offer?.identityDocumentsRequired);

  const passengersValid = viaCheckout
    // RouteStack's checkout collects everything else; Flyby needs the name to
    // find the booking afterwards.
    ? Boolean(passengers[0]?.given_name.trim() && passengers[0]?.family_name.trim())
    : passengers.every(
      (p, i) => p.given_name.trim() && p.family_name.trim() && p.born_on && p.email.trim() && normalizePhone(p.phone_number)
        && (!needsPassport || passportComplete(passports[i] ?? blankPassport())),
    );

  // What is sent to the airline: each traveler, with passport details attached
  // only when this fare requires them.
  const passengersForOrder = (): Passenger[] =>
    passengers.map((p, i) => {
      // Airlines only take "+<country code><number>".
      const phone = normalizePhone(p.phone_number) ?? p.phone_number.trim();
      if (!needsPassport) return { ...p, phone_number: phone };
      const passport = passports[i] ?? blankPassport();
      return {
        ...p,
        phone_number: phone,
        identity_documents: [{
          type: "passport" as const,
          unique_identifier: passport.number.trim(),
          issuing_country_code: passport.country.trim().toUpperCase(),
          expires_on: passport.expires,
        }],
      };
    });

  // No card step when the traveler's company is billed by invoice (Flyby's
  // Duffel balance pays, the company gets a monthly invoice), or in Duffel test
  // mode with balance payments (Duffel's fake test balance). Never otherwise.
  const plan = status?.payment;
  const billedTo = plan?.method === "company_billing" ? (plan.company || "your company") : null;
  const testBalance = !billedTo && (plan
    ? plan.method === "test_balance"
    : !!status && !status.live && status.paymentType === "balance");

  // Review → payment: fetch the card-form client key.
  const goToPayment = async () => {
    setStep("payment");
    setKeyError(null);
    setCardValid(false);
    if (billedTo || testBalance) return;
    const { clientKey: key, error: err } = await getComponentKey();
    if (!key) {
      setKeyError(err || "unavailable");
      return;
    }
    setClientKey(key);
  };

  // "Pay & book": tell the card form to tokenize the card. Success runs the 3DS
  // + order chain in `onCardCreated`.
  const handlePayAndBook = () => {
    setPaying(true);
    cardForm.createCardForTemporaryUse();
  };

  // Card tokenized → run 3-D Secure, then create the order with that session.
  const onCardCreated = async (card: { id: string }) => {
    if (!flight || !clientKey || !offer) return;
    try {
      const session = await createThreeDSecureSession(clientKey, card.id, flight.id, [], true);
      if (session.status !== "ready_for_payment") {
        setPaying(false);
        setResult({ ok: false, error: "Card authentication didn't complete. Please try again or use a different card." });
        setStep("done");
        return;
      }
      setStep("booking");
      const res = await bookRealFlight(flight.id, passengersForOrder(), session.id);
      setResult(res);
      setStep("done");
      onBooked?.(res);
      if (res.ok) {
        toast.success("Flight booked", { description: `Confirmation ${res.order?.bookingReference}` });
      } else {
        toast.error("Booking not completed", { description: res.error });
      }
    } catch {
      setPaying(false);
      setResult({ ok: false, error: "Payment couldn't be processed. Please try again." });
      setStep("done");
    }
  };

  // No card: billed to the company, or (test mode) Duffel's test balance.
  const bookWithoutCard = async () => {
    if (!flight) return;
    setPaying(true);
    setStep("booking");
    const res = await bookRealFlight(flight.id, passengersForOrder());
    setPaying(false);
    setResult(res);
    setStep("done");
    onBooked?.(res);
    if (res.ok) {
      toast.success(billedTo ? `Flight booked, billed to ${billedTo}` : "Test flight booked",
        { description: `Confirmation ${res.order?.bookingReference}` });
    } else {
      toast.error("Booking not completed", { description: res.error });
    }
  };

  // Open RouteStack's checkout. The tab is opened during the click (so it isn't
  // blocked as a pop-up) and pointed at the checkout once the link is ready.
  const goToCheckout = async () => {
    if (!flight) return;
    const tab = window.open("", "_blank");
    setStep("opening");
    setCheckNote(null);
    const res = await startFlightCheckout(flight.id);
    if (!res.checkoutUrl) {
      tab?.close();
      if (res.error === "flight_unavailable") {
        setError("That fare is no longer available. Search again for current fares.");
        setStep("unavailable");
      } else {
        toast.error("Checkout couldn't be opened right now.", { description: "Nothing was booked or charged. Try again in a moment." });
        setStep("review");
      }
      return;
    }
    setCheckoutUrl(res.checkoutUrl);
    onCheckoutStarted?.({
      flightId: flight.id,
      checkoutUrl: res.checkoutUrl,
      travelerFamilyName: passengers[0]?.family_name.trim() || "",
      totalPrice: res.totalPrice ?? fare,
      currency: res.currency ?? currency,
      startedAt: new Date().toISOString(),
    });
    if (tab) {
      tab.opener = null;
      tab.location.href = res.checkoutUrl;
    }
    setStep("checkout");
  };

  // Booked only once RouteStack lists the booking with a confirmation number.
  const confirmCheckout = async () => {
    if (!flight) return;
    setChecking(true);
    setCheckNote(null);
    const res = await checkFlightBooking(flight.id, passengers[0]?.family_name.trim());
    setChecking(false);
    if (res.order) {
      const booked: BookingResult = { ok: true, order: res.order, provider: "routestack" };
      setResult(booked);
      setStep("done");
      onBooked?.(booked);
      toast.success("Flight booked", { description: `Confirmation ${res.order.bookingReference}` });
      return;
    }
    setCheckNote(res.pending
      ? "RouteStack hasn't confirmed a booking yet. It can take a minute after paying, so try again shortly."
      : "Couldn't reach RouteStack to check. Try again in a moment.");
  };

  const fare = offer?.price ?? flight?.price ?? 0;
  // Billed to the company: Flyby's service fee goes on the same invoice.
  const feePercent = billedTo ? (offer?.companyBilling?.feePercent ?? plan?.feePercent ?? 0) : 0;
  const fee = billedTo ? (offer?.companyBilling?.fee ?? serviceFee(fare, feePercent)) : 0;
  const billedTotal = billedTo ? (offer?.companyBilling?.total ?? Math.round((fare + fee) * 100) / 100) : fare;
  const feeLabel = `${feePercent.toLocaleString()}%`;
  const cents = (n: number) => n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  // Billed to the company: would this booking (fee included) go past what's left of its monthly limit?
  const overCompanyLimit = !!billedTo && !viaCheckout && plan?.remainingUsd != null && billedTotal > plan.remainingUsd;
  const currency = offer?.currency ?? "USD";
  const travelerCount = viaCheckout ? Math.max(1, offer?.passengerCount || 1) : passengers.length;
  const travelerName = `${passengers[0]?.given_name ?? ""} ${passengers[0]?.family_name ?? ""}`.trim();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Plane className="w-5 h-5 text-primary" />
            Book flight
          </DialogTitle>
          <DialogDescription>
            {flight ? `${flight.airline} ${flight.flightNumber} · ${flight.origin} → ${flight.destination}` : "Review and confirm your flight."}
          </DialogDescription>
        </DialogHeader>

        <AnimatePresence mode="wait">
          {(step === "loading" || step === "opening") && (
            <motion.div key="loading" className="py-12 flex flex-col items-center gap-3 text-muted-foreground">
              <Loader2 className="w-6 h-6 animate-spin" />
              <p className="text-sm">{step === "opening" ? "Opening RouteStack's secure checkout…" : viaCheckout ? "Getting the fare…" : "Confirming the latest fare…"}</p>
            </motion.div>
          )}

          {step === "unavailable" && (
            <motion.div key="unavailable" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="py-8 text-center space-y-3">
              <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center mx-auto">
                <ShieldAlert className="w-6 h-6 text-muted-foreground" />
              </div>
              <p className="text-sm font-medium">Booking isn't available for this flight</p>
              <p className="text-sm text-muted-foreground">
                {error || "Booking isn't available for this flight right now. Search again to get a current fare."}
              </p>
              <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
            </motion.div>
          )}

          {step === "passengers" && viaCheckout && (
            <motion.div key="traveler" initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} className="space-y-5">
              <div className="space-y-3 rounded-xl border border-border/60 p-4">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <User className="w-4 h-4 text-primary" />
                  {travelerCount > 1 ? "Lead traveler" : "Traveler"}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>First name</Label>
                    <Input value={passengers[0]?.given_name ?? ""} onChange={(e) => updatePassenger(0, { given_name: e.target.value })} placeholder="As on ID" />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Last name</Label>
                    <Input value={passengers[0]?.family_name ?? ""} onChange={(e) => updatePassenger(0, { family_name: e.target.value })} placeholder="As on ID" />
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  {flight?.airline} is booked through RouteStack. Its checkout asks for the rest
                  {travelerCount > 1 ? `, for all ${travelerCount} travelers,` : ""} (date of birth, contact details,
                  and passport details when the airline needs them). Use this same name there so Flyby can find your booking.
                </p>
              </div>
              <Button className="w-full gap-2" disabled={!passengersValid} onClick={() => setStep("review")}>
                Review booking <ArrowRight className="w-4 h-4" />
              </Button>
            </motion.div>
          )}

          {step === "passengers" && !viaCheckout && (
            <motion.div key="passengers" initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} className="space-y-5">
              {passengers.map((p, i) => (
                <div key={i} className="space-y-3 rounded-xl border border-border/60 p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <User className="w-4 h-4 text-primary" />
                    Traveler {i + 1}
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label>Title</Label>
                      <select
                        value={p.title}
                        onChange={(e) => updatePassenger(i, { title: e.target.value as Passenger["title"] })}
                        className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
                      >
                        <option value="mr">Mr</option><option value="ms">Ms</option>
                        <option value="mrs">Mrs</option><option value="miss">Miss</option><option value="dr">Dr</option>
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Gender</Label>
                      <select
                        value={p.gender}
                        onChange={(e) => updatePassenger(i, { gender: e.target.value as Passenger["gender"] })}
                        className="w-full h-10 rounded-md border border-input bg-background px-3 text-sm"
                      >
                        <option value="m">Male</option><option value="f">Female</option>
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <Label>First name</Label>
                      <Input value={p.given_name} onChange={(e) => updatePassenger(i, { given_name: e.target.value })} placeholder="As on ID" />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Last name</Label>
                      <Input value={p.family_name} onChange={(e) => updatePassenger(i, { family_name: e.target.value })} placeholder="As on ID" />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Date of birth</Label>
                      <Input type="date" value={p.born_on} onChange={(e) => updatePassenger(i, { born_on: e.target.value })} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Phone</Label>
                      <Input
                        type="tel"
                        value={p.phone_number}
                        onChange={(e) => updatePassenger(i, { phone_number: e.target.value })}
                        onBlur={() => {
                          const phone = normalizePhone(p.phone_number);
                          if (phone && phone !== p.phone_number) updatePassenger(i, { phone_number: phone });
                        }}
                        placeholder="+1 858 555 0123"
                        aria-invalid={p.phone_number.trim() !== "" && !normalizePhone(p.phone_number)}
                      />
                      {p.phone_number.trim() !== "" && !normalizePhone(p.phone_number) && (
                        <p className="text-xs text-warning">Add the country code, like +1 for the US.</p>
                      )}
                    </div>
                    <div className="space-y-1.5 col-span-2">
                      <Label>Email</Label>
                      <Input type="email" value={p.email} onChange={(e) => updatePassenger(i, { email: e.target.value })} placeholder="traveler@company.com" />
                    </div>
                    {needsPassport && (
                      <>
                        <p className="col-span-2 text-xs text-muted-foreground pt-1">
                          This airline requires passport details to issue the ticket. Enter them exactly as printed.
                        </p>
                        <div className="space-y-1.5">
                          <Label>Passport number</Label>
                          <Input
                            value={passports[i]?.number ?? ""}
                            onChange={(e) => updatePassport(i, { number: e.target.value })}
                            placeholder="As on passport"
                            autoComplete="off"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label>Issuing country</Label>
                          <Input
                            value={passports[i]?.country ?? ""}
                            onChange={(e) => updatePassport(i, { country: e.target.value.toUpperCase().slice(0, 2) })}
                            placeholder="2-letter code, e.g. US"
                            maxLength={2}
                          />
                        </div>
                        <div className="space-y-1.5 col-span-2">
                          <Label>Passport expiry date</Label>
                          <Input
                            type="date"
                            value={passports[i]?.expires ?? ""}
                            onChange={(e) => updatePassport(i, { expires: e.target.value })}
                          />
                        </div>
                      </>
                    )}
                  </div>
                </div>
              ))}
              <Button className="w-full gap-2" disabled={!passengersValid} onClick={() => setStep("review")}>
                Review booking <ArrowRight className="w-4 h-4" />
              </Button>
            </motion.div>
          )}

          {step === "review" && (
            <motion.div key="review" initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} className="space-y-4">
              <div className="rounded-xl border border-border/60 divide-y divide-border/40">
                <Row label="Flight" value={`${flight?.airline} ${flight?.flightNumber}`} />
                <Row label="Outbound" value={`${flight?.origin} → ${flight?.destination} · ${flight?.departureTime} → ${flight?.arrivalTime}${flight?.arriveDayOffset ? ` (+${flight.arriveDayOffset})` : ""}`} />
                {flight?.tripType === "round_trip" ? (
                  <Row label="Return" value={`${flight.returnOrigin} → ${flight.returnDestination} · ${flight.returnDepartureTime} → ${flight.returnArrivalTime}${flight.returnArriveDayOffset ? ` (+${flight.returnArriveDayOffset})` : ""}`} />
                ) : (
                  <Row label="Return" value="Not included — one-way fare" />
                )}
                <Row label="Travelers" value={`${travelerCount}`} />
                {needsPassport && <Row label="Passport" value="Provided" />}
                {!viaCheckout && offer?.loyalty?.length ? (
                  <Row
                    label="Frequent flyer"
                    value={offer.loyalty.map((l) => `${l.airlineCode} ···${l.accountEnding}`).join(", ") + " · added to traveler 1"}
                  />
                ) : null}
                <Row label={flight?.tripType === "round_trip" ? "Total fare (round trip)" : "Total fare (one way)"} value={`$${fare.toLocaleString()} ${currency}`} emphasize={!fee} />
                {fee > 0 && (
                  <>
                    <Row label={`Flyby service fee (${feeLabel})`} value={`$${cents(fee)} ${currency}`} />
                    {viaCheckout ? (
                      <Row label={`Billed to ${billedTo}`} value={`The $${cents(fee)} fee, on the monthly invoice`} />
                    ) : (
                      <Row label={`Total billed to ${billedTo}`} value={`$${cents(billedTotal)} ${currency}`} emphasize />
                    )}
                  </>
                )}
              </div>

              {viaCheckout ? (
                <div className="rounded-xl bg-primary/5 border border-primary/20 p-3 text-xs text-muted-foreground">
                  You'll pay on RouteStack's secure checkout in a new tab. It confirms the final price before
                  you pay, and Flyby never sees your card. The flight is booked once RouteStack confirms it.
                  {fee > 0 && <> Flyby's {feeLabel} service fee goes on {billedTo}'s monthly invoice once it's booked.</>}
                </div>
              ) : status && !status.bookingEnabled ? (
                <div className="rounded-xl bg-warning/10 border border-warning/30 p-3 text-sm">
                  <p className="font-medium text-warning">Booking isn't turned on yet</p>
                  <p className="text-muted-foreground mt-1">
                    This flight is real and ready to book. To take payments and issue tickets, set{" "}
                    <code>DUFFEL_BOOKING_ENABLED=true</code> in the backend. Until then, this reviews the
                    booking without charging.
                  </p>
                </div>
              ) : (
                <div className="rounded-xl bg-primary/5 border border-primary/20 p-3 text-xs text-muted-foreground">
                  Next you'll enter your card. Booking charges ${fare.toLocaleString()} {currency} and
                  issues a real ticket — this can't be undone without a cancellation.
                </div>
              )}

              <div className="flex gap-2">
                <Button variant="ghost" onClick={() => setStep("passengers")}>Back</Button>
                {viaCheckout ? (
                  <Button className="flex-1 gap-2" onClick={goToCheckout}>
                    Continue to secure checkout <ExternalLink className="w-4 h-4" />
                  </Button>
                ) : (
                  <Button className="flex-1 gap-2" disabled={!status?.bookingEnabled} onClick={goToPayment}>
                    Continue to payment <ArrowRight className="w-4 h-4" />
                  </Button>
                )}
              </div>
            </motion.div>
          )}

          {step === "payment" && (
            <motion.div key="payment" initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} className="space-y-4">
              {billedTo ? (
                <>
                  <div className="rounded-xl bg-primary/10 border border-primary/30 p-3 text-sm space-y-1">
                    <p className="font-medium">Billed to {billedTo}. No card needed</p>
                    <p className="text-muted-foreground">
                      {fee > 0
                        ? <>This ${fare.toLocaleString()} flight plus Flyby's {feeLabel} service fee (${cents(fee)}),
                            ${cents(billedTotal)} in all, goes on {billedTo}'s monthly Flyby invoice.</>
                        : <>This ${fare.toLocaleString()} flight goes on {billedTo}'s monthly Flyby invoice.</>}
                      {" "}You won't be charged.
                    </p>
                    {plan?.remainingUsd != null && (
                      <p className="text-muted-foreground">
                        ${plan.remainingUsd.toLocaleString()} left of {billedTo}'s monthly travel limit.
                      </p>
                    )}
                  </div>
                  {overCompanyLimit && (
                    <div className="rounded-xl bg-warning/10 border border-warning/30 p-3 text-sm">
                      <p className="font-medium text-warning">Over the monthly limit</p>
                      <p className="text-muted-foreground">
                        This flight{fee > 0 ? " and its service fee come to" : " costs"} more than what's left of {billedTo}'s limit this month. Ask your company admin, or pick a cheaper flight.
                      </p>
                    </div>
                  )}
                  <div className="flex gap-2">
                    <Button variant="ghost" disabled={paying} onClick={() => setStep("review")}>Back</Button>
                    <Button className="flex-1 gap-2" disabled={paying || overCompanyLimit} onClick={bookWithoutCard}>
                      {paying ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                      Book flight
                    </Button>
                  </div>
                </>
              ) : testBalance ? (
                <>
                  <div className="rounded-xl bg-primary/10 border border-primary/30 p-3 text-sm space-y-1">
                    <p className="font-medium">Test mode: no card needed</p>
                    <p className="text-muted-foreground">
                      Duffel's test balance pays for this booking. It creates a test order with a test
                      confirmation code. Nothing real is booked or charged.
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="ghost" disabled={paying} onClick={() => setStep("review")}>Back</Button>
                    <Button className="flex-1 gap-2" disabled={paying} onClick={bookWithoutCard}>
                      {paying ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                      Book test flight
                    </Button>
                  </div>
                </>
              ) : keyError ? (
                <div className="rounded-xl bg-warning/10 border border-warning/30 p-3 text-sm space-y-1">
                  <p className="font-medium text-warning">Card payment isn't available</p>
                  <p className="text-muted-foreground">
                    Duffel Payments needs to be active on the account before cards can be charged.
                  </p>
                </div>
              ) : !clientKey ? (
                <div className="py-10 flex flex-col items-center gap-3 text-muted-foreground">
                  <Loader2 className="w-6 h-6 animate-spin" />
                  <p className="text-sm">Preparing secure card entry…</p>
                </div>
              ) : (
                <>
                  {/* Duffel's card form renders dark text for a light surface,
                      so give it a light background of its own — otherwise the
                      inputs are black-on-dark and unreadable in our dark modal. */}
                  <div className="rounded-xl border border-border/60 bg-white text-neutral-900 p-4 [color-scheme:light]">
                    <DuffelCardForm
                      ref={cardForm.ref}
                      clientKey={clientKey}
                      intent="to-create-card-for-temporary-use"
                      onValidateSuccess={() => setCardValid(true)}
                      onValidateFailure={() => setCardValid(false)}
                      onCreateCardForTemporaryUseSuccess={onCardCreated}
                      onCreateCardForTemporaryUseFailure={() => {
                        setPaying(false);
                        toast.error("Card details couldn't be verified. Please check and try again.");
                      }}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground text-center">
                    Card details are handled securely by Duffel — Flyby never sees or stores them.
                  </p>
                  <div className="flex gap-2">
                    <Button variant="ghost" disabled={paying} onClick={() => setStep("review")}>Back</Button>
                    <Button className="flex-1 gap-2" disabled={!cardValid || paying} onClick={handlePayAndBook}>
                      {paying ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                      Pay ${fare.toLocaleString()} &amp; book
                    </Button>
                  </div>
                </>
              )}
            </motion.div>
          )}

          {step === "checkout" && (
            <motion.div key="checkout" initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} className="py-4 text-center space-y-4">
              <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mx-auto">
                <ExternalLink className="w-6 h-6 text-primary" />
              </div>
              <div className="space-y-1">
                <p className="font-semibold">Finish paying on RouteStack</p>
                <p className="text-sm text-muted-foreground">
                  Checkout is open in a new tab. Enter {travelerName || "the traveler"} as the traveler,
                  pay there, then come back here.
                </p>
              </div>
              <div className="flex flex-col gap-2">
                <Button className="gap-2" disabled={checking} onClick={confirmCheckout}>
                  {checking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  I've paid. Confirm my booking
                </Button>
                {checkoutUrl && (
                  <Button asChild variant="outline" className="gap-2">
                    <a href={checkoutUrl} target="_blank" rel="noopener noreferrer">
                      Open checkout again <ExternalLink className="w-4 h-4" />
                    </a>
                  </Button>
                )}
              </div>
              {checkNote && <p className="text-sm text-muted-foreground">{checkNote}</p>}
              <p className="text-xs text-muted-foreground">Nothing is booked until RouteStack confirms it.</p>
            </motion.div>
          )}

          {step === "booking" && (
            <motion.div key="booking" className="py-12 flex flex-col items-center gap-3 text-muted-foreground">
              <Loader2 className="w-6 h-6 animate-spin" />
              <p className="text-sm">Booking your flight with the airline…</p>
            </motion.div>
          )}

          {step === "done" && result && (
            <motion.div key="done" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="py-6 text-center space-y-3">
              {result.ok ? (
                <>
                  <div className="w-14 h-14 rounded-full bg-success/10 flex items-center justify-center mx-auto">
                    <Check className="w-7 h-7 text-success" />
                  </div>
                  <p className="text-lg font-bold">Flight booked</p>
                  <p className="text-sm text-muted-foreground">
                    Confirmation <span className="font-mono font-semibold text-foreground">{result.order?.bookingReference}</span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    ${Number(result.order?.totalAmount || fare).toLocaleString()} {result.order?.totalCurrency || currency} · {travelerCount} traveler(s)
                  </p>
                </>
              ) : (
                <>
                  <div className="w-14 h-14 rounded-full bg-destructive/10 flex items-center justify-center mx-auto">
                    <ShieldAlert className="w-7 h-7 text-destructive" />
                  </div>
                  <p className="text-lg font-bold">Not booked</p>
                  <p className="text-sm text-muted-foreground">{result.error}</p>
                </>
              )}
              <Button variant={result.ok ? "default" : "outline"} onClick={() => onOpenChange(false)}>Done</Button>
            </motion.div>
          )}
        </AnimatePresence>
      </DialogContent>
    </Dialog>
  );
}

function Row({ label, value, emphasize }: { label: string; value: string; emphasize?: boolean }) {
  return (
    <div className="flex items-center justify-between px-4 py-2.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className={emphasize ? "text-sm font-bold" : "text-sm font-medium"}>{value}</span>
    </div>
  );
}
