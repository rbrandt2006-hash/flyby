import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { AlertTriangle, ArrowLeft, Building2, FileText, Loader2, Send, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { Expense } from "@/hooks/useExpenses";
import { draftReport, expenseDay, expenseMonth, monthLabel, type ReportExpense } from "@/services/expenseReport";
import {
  CompanyError, listApprovers, sendExpenseReport,
  type ApproversResult, type SentExpense,
} from "@/services/companyPortal";

interface ExpenseReportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  expenses: Expense[];
  /** Open on this trip: the month of its latest expense, narrowed to the trip (matched by trip name). */
  initialTrip?: string | null;
  /** Refine changes an expense's category; that's saved on the expense itself. */
  onUpdateExpense: (id: string, updates: Partial<Expense>) => void;
  /** The expenses as the backend saved them, once the report is with a manager. */
  onSent: (saved: SentExpense[]) => void;
}

type Step = "review" | "refine" | "send";

const CATEGORIES: Expense["category"][] = ["flight", "hotel", "meals", "transportation", "entertainment", "office"];
const CATEGORY_LABEL: Record<string, string> = {
  flight: "Flights",
  hotel: "Hotels",
  meals: "Meals",
  transportation: "Transportation",
  entertainment: "Entertainment",
  office: "Office",
};

const money = (n: number) =>
  `$${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function shortDate(iso: string): string {
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  return Number.isNaN(d.getTime()) ? iso : format(d, "MMM d");
}

const tripOf = (e: Expense) => e.tripName || "Unassigned";

const ALL_TRIPS = "__all__";

/**
 * The expense report Flyby drafts for one month: what's on it, what would get
 * it sent back, and the line items. It can be narrowed to one trip that month.
 * The traveler can refine it (leave items out, fix a category) and send it to a
 * manager in their company, all at once.
 */
export function ExpenseReportDialog({
  open,
  onOpenChange,
  expenses,
  initialTrip,
  onUpdateExpense,
  onSent,
}: ExpenseReportDialogProps) {
  const navigate = useNavigate();

  // Everything still to report (anything not yet approved), and the months it
  // falls in, newest first. A report covers one month.
  const reportable = useMemo(
    () => expenses.filter((e) => e.status !== "approved" && expenseMonth(e.date)),
    [expenses],
  );
  const months = useMemo(
    () => [...new Set(reportable.map((e) => expenseMonth(e.date)))].sort().reverse(),
    [reportable],
  );

  const [month, setMonth] = useState<string>("");
  const [tripFilter, setTripFilter] = useState<string>(ALL_TRIPS);
  const [step, setStep] = useState<Step>("review");
  const [excluded, setExcluded] = useState<Set<string>>(new Set());

  // Each time it opens: the trip asked for (in the month of its latest
  // expense), or else the most recent month, from the top.
  useEffect(() => {
    if (!open) return;
    const wanted = initialTrip?.toLowerCase();
    const forTrip = wanted ? reportable.filter((e) => tripOf(e).toLowerCase() === wanted) : [];
    if (forTrip.length) {
      const latest = forTrip.map((e) => expenseDay(e.date)).sort().pop() as string;
      setMonth(latest.slice(0, 7));
      setTripFilter(tripOf(forTrip[0]));
    } else {
      setMonth(months[0] ?? "");
      setTripFilter(ALL_TRIPS);
    }
    setStep("review");
    setExcluded(new Set());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialTrip]);

  // The trips with something to report in the chosen month.
  const tripsThisMonth = useMemo(() => {
    const names = new Set(reportable.filter((e) => expenseMonth(e.date) === month).map(tripOf));
    return [...names].sort();
  }, [reportable, month]);
  const trip = tripFilter !== ALL_TRIPS && tripsThisMonth.includes(tripFilter) ? tripFilter : null;
  const title = month ? `${monthLabel(month)}${trip ? ` · ${trip}` : ""}` : "";
  const inScope = useCallback(
    (e: Expense) => expenseMonth(e.date) === month && (!trip || tripOf(e) === trip),
    [month, trip],
  );

  const asReport = useCallback((e: Expense): ReportExpense => ({
    id: e.id,
    merchant: e.merchant || e.description || "Expense",
    amount: e.amount,
    date: e.date,
    category: e.category,
    status: e.status,
    tripName: tripOf(e),
  }), []);

  const byId = useMemo(() => new Map(expenses.map((e) => [e.id, e])), [expenses]);
  const everything = useMemo(
    () => draftReport(title, expenses.filter(inScope).map(asReport)),
    [title, expenses, inScope, asReport],
  );
  const report = useMemo(
    () => draftReport(title, expenses.filter((e) => inScope(e) && !excluded.has(e.id)).map(asReport)),
    [title, expenses, inScope, excluded, asReport],
  );

  // Already with a manager: shown on the report, not sent a second time.
  const alreadySent = report.items.filter((i) => i.status === "submitted");
  const toSend = report.items.filter((i) => i.status !== "submitted");
  const sendTotal = toSend.reduce((sum, i) => sum + i.amount, 0);

  const dates = report.items.map((i) => expenseDay(i.date)).filter(Boolean).sort();
  const span = dates.length
    ? dates[0] === dates[dates.length - 1]
      ? shortDate(dates[0])
      : `${shortDate(dates[0])} – ${shortDate(dates[dates.length - 1])}`
    : "";
  const largest = report.byCategory[0]?.amount || 1;

  // ── Sending ──
  const [company, setCompany] = useState<ApproversResult | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [approver, setApprover] = useState("");
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);

  const loadApprovers = useCallback(async () => {
    setCompany(null);
    setLoadError(null);
    try {
      const result = await listApprovers();
      setCompany(result);
      setApprover(result.approvers.length === 1 ? result.approvers[0].id : "");
    } catch (err) {
      setLoadError(err instanceof CompanyError ? err.message : "Couldn't load your company's managers.");
    }
  }, []);

  useEffect(() => {
    if (open && step === "send" && !company) void loadApprovers();
  }, [open, step, company, loadApprovers]);

  const chosen = company?.approvers.find((a) => a.id === approver);

  const handleSend = async () => {
    if (!chosen || toSend.length === 0) return;
    setSending(true);
    try {
      const result = await sendExpenseReport(
        chosen.id,
        toSend.map((i) => i.id),
        `${title} expense report`,
        note,
      );
      onSent(result.expenses);
      const skipped = result.skipped.missing.length + result.skipped.approved.length;
      toast.success(`Report sent to ${chosen.name}`, {
        description:
          `${result.report.count} expense${result.report.count === 1 ? "" : "s"}, ${money(result.report.total)}. ` +
          (skipped
            ? `${skipped} couldn't be included (already approved, or not saved yet).`
            : "They can approve it or send it back from their company dashboard."),
        duration: 8000,
      });
      setNote("");
      onOpenChange(false);
    } catch (err) {
      toast.error(err instanceof CompanyError ? err.message : "Couldn't send the report. Please try again.");
    } finally {
      setSending(false);
    }
  };

  const toggle = (id: string, include: boolean) =>
    setExcluded((prev) => {
      const next = new Set(prev);
      if (include) next.delete(id);
      else next.add(id);
      return next;
    });

  const goTo = (path: string) => {
    onOpenChange(false);
    navigate(path);
  };

  const listed = step === "refine" ? everything.items : report.items;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] flex flex-col gap-0 p-0 overflow-hidden">
        <DialogHeader className="px-6 pt-6 pb-4 border-b border-border/60 space-y-1.5">
          <DialogTitle className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-primary" />
            {step === "send" ? "Send to supervisor" : step === "refine" ? "Refine report" : "Expense report"}
          </DialogTitle>
          <DialogDescription>
            {months.length === 0
              ? "Nothing to report yet."
              : step === "send"
                ? `${toSend.length} expense${toSend.length === 1 ? "" : "s"} from ${title}, ${money(sendTotal)}.`
                : step === "refine"
                  ? "Leave out anything that doesn't belong, and fix categories. Category changes are saved to the expense."
                  : "One month of expenses, put together by Flyby. Check it, refine it, then send it."}
          </DialogDescription>
        </DialogHeader>

        {months.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-muted-foreground">
            Expenses show up here once they're added by hand, filed from a booking, or imported from a connected card.
            Approved expenses aren't reported again.
          </div>
        ) : step === "send" ? (
          <div className="px-6 py-5 space-y-4 overflow-y-auto">
            {loadError ? (
              <div className="space-y-3">
                <p className="text-sm text-destructive">{loadError}</p>
                <Button variant="outline" size="sm" onClick={() => void loadApprovers()}>Try again</Button>
              </div>
            ) : !company ? (
              <div className="space-y-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : !company.portal ? (
              <div className="rounded-lg border border-border p-4 space-y-3">
                <div className="flex items-start gap-3">
                  <Building2 className="w-5 h-5 text-muted-foreground shrink-0 mt-0.5" />
                  <p className="text-sm text-muted-foreground">
                    Reports go to a manager in your company's Flyby portal. Join your company with its code in
                    Settings, then send this again.
                  </p>
                </div>
                <Button variant="outline" size="sm" onClick={() => goTo("/settings")}>Open Settings</Button>
              </div>
            ) : company.approvers.length === 0 ? (
              <div className="rounded-lg border border-border p-4 space-y-3">
                <p className="text-sm text-muted-foreground">
                  You're the only admin of {company.portal.name}, so there's nobody else to approve your expenses.
                  Make another member an admin from the company dashboard first.
                </p>
                <Button variant="outline" size="sm" onClick={() => goTo("/team?tab=company")}>Open company dashboard</Button>
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <Label htmlFor="report-supervisor">Supervisor</Label>
                  <Select value={approver} onValueChange={setApprover}>
                    <SelectTrigger id="report-supervisor">
                      <SelectValue placeholder="Select supervisor" />
                    </SelectTrigger>
                    <SelectContent className="bg-background border">
                      {company.approvers.map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          {a.name}
                          {(a.jobTitle || a.email) && <span className="opacity-70"> · {a.jobTitle || a.email}</span>}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    They get one email with the whole report, and approve or return each expense from their company
                    dashboard.
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="report-note">Note (optional)</Label>
                  <Textarea
                    id="report-note"
                    placeholder="Add context for your supervisor..."
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    rows={3}
                    maxLength={2000}
                  />
                </div>
              </>
            )}
            {alreadySent.length > 0 && (
              <p className="text-xs text-muted-foreground">
                {alreadySent.length} expense{alreadySent.length === 1 ? " is" : "s are"} already with a manager and
                won't be sent again.
              </p>
            )}
          </div>
        ) : (
          <div className="overflow-y-auto">
            <div className="px-6 py-5 space-y-5">
              <div className="flex flex-wrap gap-2">
                <Select value={month} onValueChange={(m) => { setMonth(m); setTripFilter(ALL_TRIPS); setExcluded(new Set()); }}>
                  <SelectTrigger className="w-full sm:w-52" aria-label="Month">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-background border">
                    {months.map((m) => <SelectItem key={m} value={m}>{monthLabel(m)}</SelectItem>)}
                  </SelectContent>
                </Select>
                {tripsThisMonth.length > 1 && (
                  <Select value={trip ?? ALL_TRIPS} onValueChange={(t) => { setTripFilter(t); setExcluded(new Set()); }}>
                    <SelectTrigger className="w-full sm:w-64" aria-label="Trip">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-background border">
                      <SelectItem value={ALL_TRIPS}>All trips</SelectItem>
                      {tripsThisMonth.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                    </SelectContent>
                  </Select>
                )}
              </div>

              {/* The totals first */}
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">{title}</p>
                  <p className="text-3xl font-bold tabular-nums mt-1">{money(report.total)}</p>
                  <p className="text-sm text-muted-foreground mt-0.5">
                    {report.count} expense{report.count === 1 ? "" : "s"}{span && ` · ${span}`}
                    {excluded.size > 0 && ` · ${excluded.size} left out`}
                  </p>
                </div>
              </div>

              {report.byCategory.length > 0 && (
                <div className="space-y-2">
                  {report.byCategory.map((c) => (
                    <div key={c.category} className="grid grid-cols-[7.5rem_1fr_auto] items-center gap-3 text-sm">
                      <span className="text-muted-foreground truncate">{CATEGORY_LABEL[c.category] || c.category}</span>
                      <div className="h-2 rounded-full bg-secondary overflow-hidden">
                        <div className="h-full rounded-full bg-primary/70" style={{ width: `${Math.max(4, (c.amount / largest) * 100)}%` }} />
                      </div>
                      <span className="tabular-nums font-medium">{money(c.amount)}</span>
                    </div>
                  ))}
                </div>
              )}

              {report.issues.length > 0 && (
                <div className="rounded-lg border border-warning/30 bg-warning/5 p-3 space-y-1">
                  <p className="flex items-center gap-2 text-sm font-medium">
                    <AlertTriangle className="w-4 h-4 text-warning" />
                    Could get it sent back
                  </p>
                  {report.issues.map((issue) => (
                    <p key={issue} className="text-xs text-muted-foreground pl-6">{issue}</p>
                  ))}
                </div>
              )}

              {step === "refine" && (
                <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground -mb-2">
                  <span>Ticked expenses go on the report. Untick one to leave it out.</span>
                  {excluded.size > 0 && (
                    <button
                      type="button"
                      className="shrink-0 font-medium text-primary hover:underline"
                      onClick={() => setExcluded(new Set())}
                    >
                      Include all
                    </button>
                  )}
                </div>
              )}

              {/* Line items */}
              <div className="rounded-lg border border-border/60 divide-y divide-border/60">
                {listed.length === 0 ? (
                  <p className="p-4 text-sm text-muted-foreground">Everything is left out. Use Refine to add items back.</p>
                ) : listed.map((item) => {
                  const source = byId.get(item.id);
                  const out = excluded.has(item.id);
                  return (
                    <div key={item.id} className={cn("flex items-center gap-3 px-3 py-2.5 text-sm", out && "opacity-50")}>
                      {step === "refine" && (
                        <Checkbox
                          checked={!out}
                          onCheckedChange={(checked) => toggle(item.id, checked === true)}
                          aria-label={`Include ${item.merchant}`}
                        />
                      )}
                      <span className="w-14 shrink-0 text-xs text-muted-foreground tabular-nums">{shortDate(item.date)}</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{item.merchant}</p>
                        {step !== "refine" && (
                          <p className="text-xs text-muted-foreground truncate">
                            {CATEGORY_LABEL[item.category] || item.category}
                            {!trip && tripsThisMonth.length > 1 && item.tripName ? ` · ${item.tripName}` : ""}
                          </p>
                        )}
                      </div>
                      {step === "refine" ? (
                        <Select
                          value={item.category}
                          onValueChange={(category) => onUpdateExpense(item.id, { category: category as Expense["category"] })}
                        >
                          <SelectTrigger className="h-8 w-36 text-xs" aria-label={`Category for ${item.merchant}`}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent className="bg-background border">
                            {CATEGORIES.map((c) => <SelectItem key={c} value={c}>{CATEGORY_LABEL[c]}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      ) : item.status === "submitted" ? (
                        <Badge variant="secondary" className="text-[10px] shrink-0">
                          With {source?.supervisorName || source?.approval?.approverName || "manager"}
                        </Badge>
                      ) : item.status === "disputed" || item.status === "flagged" ? (
                        <Badge variant="outline" className="text-[10px] shrink-0 capitalize">{item.status}</Badge>
                      ) : null}
                      <span className="w-20 shrink-0 text-right tabular-nums font-medium">{money(item.amount)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {months.length > 0 && step !== "send" && toSend.length === 0 && (
          <div className="flex items-center justify-between gap-3 px-6 py-3 border-t border-border/60 text-xs text-muted-foreground">
            <span>
              {report.items.length === 0
                ? "Nothing is on the report, so there's nothing to send. Tick at least one expense."
                : "Everything on this report is already with a manager."}
            </span>
            {report.items.length === 0 && excluded.size > 0 && (
              <button
                type="button"
                className="shrink-0 font-medium text-primary hover:underline"
                onClick={() => { setExcluded(new Set()); setStep("refine"); }}
              >
                Include all
              </button>
            )}
          </div>
        )}

        {months.length > 0 && (
          <div className="flex gap-3 px-6 py-4 border-t border-border/60 bg-background">
            {step === "send" ? (
              <>
                <Button variant="outline" className="flex-1 gap-2" onClick={() => setStep("review")} disabled={sending}>
                  <ArrowLeft className="w-4 h-4" />
                  Back
                </Button>
                <Button
                  className="flex-1 gap-2"
                  onClick={() => void handleSend()}
                  disabled={!chosen || sending || toSend.length === 0}
                >
                  {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  {sending ? "Sending…" : "Send report"}
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="outline"
                  className="flex-1 gap-2"
                  onClick={() => setStep(step === "refine" ? "review" : "refine")}
                >
                  <SlidersHorizontal className="w-4 h-4" />
                  {step === "refine" ? "Done refining" : "Refine"}
                </Button>
                <Button
                  className="flex-1 gap-2"
                  onClick={() => setStep("send")}
                  disabled={toSend.length === 0}
                >
                  <Send className="w-4 h-4" />
                  Send to supervisor
                </Button>
              </>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
