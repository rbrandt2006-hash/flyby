/**
 * Money airlines owe travelers — the app side of the backend's /api/claims.
 *
 * The backend decides what's owed (US DOT, EU261, UK261, Canada's APPR, the
 * Montreal Convention) and keeps each claim until it's paid. Nothing here
 * estimates an amount on its own: every figure shown comes from the backend.
 */
import { authedFetch } from "@/integrations/backend/client";

export type ClaimKind =
  | "delay"
  | "cancellation"
  | "schedule_change"
  | "denied_boarding"
  | "bag_delayed"
  | "bag_lost"
  | "bag_damaged";

export type ClaimStatus = "found" | "filed" | "paid" | "denied" | "closed";

export interface Money {
  amount: number;
  currency: string;
}

export interface Entitlement {
  id: string;
  law: string;
  lawName: string;
  kind: "compensation" | "refund" | "reimbursement" | "fee_refund" | "bag_liability";
  title: string;
  amount: number | null;
  currency: string;
  amountType: "fixed" | "up_to" | "fare_refund" | "receipts" | "estimate";
  why: string;
  citation: string;
  conditions: string[];
  deadline?: string;
  payTo: "traveler" | "payer";
  cash: boolean;
}

export interface ClaimResult {
  facts: Record<string, unknown>;
  regimes: string[];
  entitlements: Entitlement[];
  alternatives: Entitlement[];
  notOwed: string[];
  owed: Money[];
  needs: string[];
  summary: string;
  checked?: string;
  channel?: FilingChannel | null;
}

export interface FilingChannel {
  purpose: "compensation" | "refund" | "baggage";
  url: string;
  checked: boolean;
  label: string;
  note?: string;
}

export interface ClaimEvent {
  at: string;
  type: string;
  text: string;
}

export interface Claim {
  id: string;
  tripId: string | null;
  kind: ClaimKind;
  source: "duffel_change" | "flight_status" | "traveler";
  status: ClaimStatus;
  title: string;
  summary: string | null;
  airline: string | null;
  flightNumber: string | null;
  flightDate: string | null;
  route: string | null;
  facts: Record<string, unknown>;
  result: ClaimResult;
  owed: Money[];
  recovered: Money[];
  refund: {
    id?: string;
    amount?: string;
    currency?: string;
    to?: string;
    expiresAt?: string;
    confirmedAt?: string;
  } | null;
  events: ClaimEvent[];
  airlineReference: string | null;
  filedAt: string | null;
  paidAt: string | null;
  createdAt: string;
  traveler?: string | null;
  // Detail only
  letter?: { subject: string; body: string };
  channel?: FilingChannel;
  trip?: { destination?: string; bookingReference?: string; duffelOrder?: boolean } | null;
  canRefund?: boolean;
  followUps?: Array<{ id: FollowUpKind; label: string }>;
}

export interface ClaimTotals {
  open: Money[];
  recovered: Money[];
  count: number;
  openCount: number;
}

export type FollowUpKind = "extraordinary" | "voucher" | "partial" | "denied" | "no_reply";

export interface FollowUp {
  subject: string;
  body: string;
  label: string;
  regulator: { name: string; url: string | null; note: string } | null;
}

export interface RefundQuote {
  id: string;
  amount: string | null;
  currency: string | null;
  to: string | null;
  toLabel: string | null;
  expiresAt: string | null;
}

/** What the traveler tells Flyby about a disruption. Unset fields are left out. */
export interface DisruptionReport {
  tripId?: string;
  leg?: "outbound" | "return";
  kind: ClaimKind;
  origin?: string;
  destination?: string;
  carrier?: string;
  airline?: string;
  flightNumber?: string;
  flightDate?: string;
  ticketTotal?: number;
  oneWayFare?: number;
  arrivalDelayMinutes?: number;
  departureDelayMinutes?: number;
  noticeDays?: number;
  rerouted?: boolean;
  traveled?: boolean;
  volunteered?: boolean;
  cause?: string;
  bagFee?: number;
  bagDelayHours?: number;
  bagExpenses?: number;
  bagValue?: number;
  expenses?: number;
}

export class ClaimsError extends Error {
  code?: string;
  constructor(message: string, code?: string) {
    super(message);
    this.code = code;
  }
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await authedFetch(`/api/claims${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...(init.headers as Record<string, string> | undefined) },
    });
  } catch {
    throw new ClaimsError("Couldn't reach Flyby. Check your connection and try again.", "network");
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ClaimsError(body?.error || "Something went wrong. Try again.", body?.code);
  }
  return body as T;
}

export const listClaims = (scope?: "company") =>
  call<{ claims: Claim[]; totals: ClaimTotals; company?: string }>(scope ? `?scope=${scope}` : "");

export const claimsStatus = () =>
  call<{ airlineChanges: boolean; flightStatus: boolean; rulesChecked: string }>("/status");

export const checkDisruption = (report: DisruptionReport) =>
  call<ClaimResult>("/check", { method: "POST", body: JSON.stringify(clean(report)) });

export const createClaim = (report: DisruptionReport) =>
  call<{ claim: Claim }>("", { method: "POST", body: JSON.stringify(clean(report)) }).then((r) => r.claim);

export const getClaim = (id: string) => call<{ claim: Claim }>(`/${encodeURIComponent(id)}`).then((r) => r.claim);

export const updateClaim = (id: string, body: Record<string, unknown>) =>
  call<{ claim: Claim }>(`/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(body) })
    .then((r) => r.claim);

export const writeFollowUp = (id: string, response: FollowUpKind, paid?: Money) =>
  call<{ followUp: FollowUp; claim: Claim }>(`/${encodeURIComponent(id)}/follow-up`, {
    method: "POST",
    body: JSON.stringify({ response, ...(paid ? { amount: paid.amount, currency: paid.currency } : {}) }),
  });

export const quoteRefund = (id: string) =>
  call<{ quote: RefundQuote; claim: Claim }>(`/${encodeURIComponent(id)}/refund/quote`, { method: "POST" });

export const confirmRefund = (id: string, quoteId: string) =>
  call<{ claim: Claim }>(`/${encodeURIComponent(id)}/refund/confirm`, {
    method: "POST",
    body: JSON.stringify({ quoteId, confirm: true }),
  }).then((r) => r.claim);

function clean(report: DisruptionReport): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(report).filter(([, value]) => value !== undefined && value !== "" && !Number.isNaN(value)),
  );
}

// ---------------------------------------------------------------------------
// Display helpers
// ---------------------------------------------------------------------------

const SYMBOLS: Record<string, string> = { USD: "$", EUR: "€", GBP: "£", CAD: "CA$" };

export function formatMoney(amount: number | string | null | undefined, currency?: string | null): string {
  const value = typeof amount === "string" ? Number(amount) : amount;
  if (value == null || Number.isNaN(value)) return "";
  const code = (currency || "USD").toUpperCase();
  const text = value.toLocaleString("en-US", {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return SYMBOLS[code] ? `${SYMBOLS[code]}${text}` : `${text} ${code}`;
}

export function formatMoneyList(items: Money[] | undefined): string {
  return (items || []).filter((m) => m.amount).map((m) => formatMoney(m.amount, m.currency)).join(" + ");
}

export const KIND_LABELS: Record<ClaimKind, string> = {
  delay: "Delayed flight",
  cancellation: "Cancelled flight",
  schedule_change: "Schedule change",
  denied_boarding: "Bumped from the flight",
  bag_delayed: "Delayed bag",
  bag_lost: "Lost bag",
  bag_damaged: "Damaged bag",
};

export const STATUS_LABELS: Record<ClaimStatus, string> = {
  found: "Ready to send",
  filed: "Sent to airline",
  paid: "Paid",
  denied: "Refused",
  closed: "Closed",
};

/** Badge colors for each status. */
export const STATUS_VARIANTS: Record<ClaimStatus, "info" | "warning" | "success" | "destructive" | "outline"> = {
  found: "info",
  filed: "warning",
  paid: "success",
  denied: "destructive",
  closed: "outline",
};

export const SOURCE_LABELS: Record<Claim["source"], string> = {
  duffel_change: "Found by Flyby from the airline's change",
  flight_status: "Found by Flyby after the flight landed",
  traveler: "Reported by you",
};
