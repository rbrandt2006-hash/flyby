import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import { format } from "date-fns";
import { motion, AnimatePresence } from "framer-motion";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import ConnectCardModal, { cardLastUpdated } from "@/components/expenses/ConnectCardModal";
import { AddExpenseModal } from "@/components/expenses/AddExpenseModal";
import { SendToSupervisorModal } from "@/components/expenses/SendToSupervisorModal";
import { DisputeModal } from "@/components/expenses/DisputeModal";
import { ExpenseTripGroup, UnassignedExpenseGroup } from "@/components/expenses/ExpenseTripGroup";
import { ExpenseDrawer } from "@/components/expenses/ExpenseDrawer";
import { ExpenseAnalyticsModal } from "@/components/expenses/ExpenseAnalyticsModal";
import { AIExpenseInsights } from "@/components/expenses/AIExpenseInsights";
import { ExpenseDetailModal } from "@/components/expenses/ExpenseDetailModal";
import { ExpenseHistoryTable } from "@/components/expenses/ExpenseHistoryTable";
import { EditExpenseDrawer } from "@/components/expenses/EditExpenseDrawer";
import { ExpenseViewDrawer } from "@/components/expenses/ExpenseViewDrawer";
import { type DemoExpense } from "@/components/expenses/demoExpenseData";
import { useExpenses, type Expense } from "@/hooks/useExpenses";
import { useChats } from "@/hooks/useChats";
import { CompanyError, unsendExpense, type SentExpense } from "@/services/companyPortal";
import { useDemoMode } from "@/contexts/DemoModeContext";
import { useUserProfileContext } from "@/contexts/UserProfileContext";
import {
  syncCardExpenses, ackCardExpenses, getCardStatus, describeCardError, type LinkedCard,
} from "@/services/plaidCards";
import { useTrips } from "@/hooks/useTrips";
import { toast } from "sonner";
import { 
  Plane, Building2, Utensils, Car, CreditCard, Receipt, AlertCircle,
  Send, Flag, CheckCircle, ArrowRight, Plus, Check, Gamepad2, Briefcase,
  ChevronDown, ChevronUp, Filter, BarChart3, FileText
} from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { ExpenseReportDialog } from "@/components/expenses/ExpenseReportDialog";

const categoryIcons: Record<string, typeof Plane> = {
  flight: Plane,
  hotel: Building2,
  meals: Utensils,
  transportation: Car,
  entertainment: Gamepad2,
  office: Briefcase,
};

const statusConfig: Record<string, { label: string; variant: "default" | "success" | "warning" | "info" | "destructive" }> = {
  approved: { label: "Approved", variant: "success" },
  submitted: { label: "Submitted", variant: "info" },
  pending: { label: "Pending", variant: "warning" },
  flagged: { label: "Flagged", variant: "destructive" },
  disputed: { label: "Disputed", variant: "destructive" },
};

const containerVariants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { staggerChildren: 0.05 } },
};

const itemVariants = {
  hidden: { opacity: 0, y: 12 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.3, ease: [0.25, 0.1, 0.25, 1] as const } },
};

export default function Expenses() {
  const { demoMode } = useDemoMode();
  const { profile } = useUserProfileContext();
  const { 
    expenses, 
    loaded: expensesLoaded,
    expensesByTrip,
    addExpense,
    updateExpense,
    deleteExpense,
    toggleReimbursable,
    fileDispute,
    totalPending,
    totalApproved,
    totalDisputed,
  } = useExpenses();
  const { postExpenseUpdate, findChatByExpenseId } = useChats();
  
  // Connected cards. The server pulls each card's charges, keeps the travel
  // spend made during a trip, and offers those here; they're filed as expenses
  // and then confirmed back, so a charge is never lost or filed twice.
  const { trips: allTrips } = useTrips();
  const [linkedCards, setLinkedCards] = useState<LinkedCard[]>([]);
  const [syncingCards, setSyncingCards] = useState(false);
  const expensesRef = useRef(expenses);
  expensesRef.current = expenses;
  const tripsRef = useRef(allTrips);
  tripsRef.current = allTrips;
  const syncInFlight = useRef(false);
  const lastSyncAt = useRef(0);
  const pageMounted = useRef(true);
  useEffect(() => {
    pageMounted.current = true;
    return () => { pageMounted.current = false; };
  }, []);

  const importCardExpenses = useCallback(async ({ announceEmpty = false } = {}) => {
    // Comparing against the saved expenses is what stops a duplicate, so wait
    // until they've loaded. One sync at a time, for the same reason.
    if (!expensesLoaded || syncInFlight.current) return;
    syncInFlight.current = true;
    setSyncingCards(true);
    try {
      const result = await syncCardExpenses();
      lastSyncAt.current = Date.now();
      // Left the page while this was in flight: nothing can be filed now, so
      // nothing is confirmed — the server offers the same charges next time.
      if (!pageMounted.current) return;
      if (!result) {
        if (announceEmpty) toast.error("Couldn't reach Flyby to check your cards.");
        return;
      }
      setLinkedCards(result.cards);
      const current = expensesRef.current;
      const known = new Set(current.map((e) => e.externalId).filter(Boolean));
      const filed: string[] = [];
      let added = 0;
      for (const charge of result.expenses) {
        filed.push(charge.externalId);
        if (known.has(charge.externalId)) continue; // filed before; the confirmation was lost
        // Paid for while booking in Flyby: already filed from the booking itself.
        const fromBooking = (charge.category === "flight" || charge.category === "hotel") && current.some((e) =>
          // ...or on the airline's own site and added to the trip afterwards.
          e.paymentMethod?.startsWith("Booked ") && e.tripId === charge.tripId &&
          e.category === charge.category && Math.abs(e.amount - charge.amount) <= 1);
        if (fromBooking) continue;
        const trip = tripsRef.current.find((t) => t.id === charge.tripId);
        let tripDates: string | undefined;
        if (trip) {
          const start = new Date(trip.startDate), end = new Date(trip.endDate);
          if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime())) {
            tripDates = `${format(start, "MMM d")} – ${format(end, "MMM d, yyyy")}`;
          }
        }
        addExpense({
          merchant: charge.merchant,
          description: charge.description,
          date: charge.date,
          amount: charge.amount,
          category: charge.category,
          status: "pending",
          location: charge.location,
          paymentMethod: charge.paymentMethod,
          reimbursable: charge.reimbursable,
          tripId: charge.tripId ?? undefined,
          tripName: charge.tripName ?? undefined,
          tripDates,
          currency: charge.currency,
          source: "plaid",
          externalId: charge.externalId,
        });
        known.add(charge.externalId);
        added += 1;
      }
      // Charges the bank has since withdrawn (reversed, or re-issued). Not yet
      // submitted: removed. Already submitted: kept, with a note to say why
      // it may need correcting.
      for (const id of result.removed) {
        const match = current.find((e) => e.externalId === id);
        if (!match) continue;
        if (match.status === "pending") deleteExpense(match.id);
        else updateExpense(match.id, { notes: [match.notes, "Your bank has since reversed this card charge."].filter(Boolean).join("\n") });
      }
      await ackCardExpenses(filed, result.removed);
      if (added > 0) {
        toast.success(`Imported ${added} card charge${added > 1 ? "s" : ""}`, {
          description: "Filed on the trips they happened on.",
        });
      } else if (announceEmpty) {
        toast.success("Your cards are up to date", { description: "No new travel charges from your trips." });
      }
    } finally {
      syncInFlight.current = false;
      setSyncingCards(false);
    }
  }, [expensesLoaded, addExpense, deleteExpense, updateExpense]);

  // Which cards are linked — known before the first sync finishes.
  useEffect(() => {
    let active = true;
    getCardStatus().then((status) => { if (active && status) setLinkedCards(status.cards); });
    return () => { active = false; };
  }, []);

  // Catch up once the saved expenses are in, whenever the traveler comes back
  // to the tab, and every couple of minutes while it's open.
  useEffect(() => {
    if (!expensesLoaded) return;
    void importCardExpenses();
    const onFocus = () => {
      if (document.visibilityState === "visible" && Date.now() - lastSyncAt.current > 30_000) void importCardExpenses();
    };
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void importCardExpenses();
    }, 120_000);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [expensesLoaded, importCardExpenses]);

  // Right after linking, the bank takes a few seconds to send the card's
  // history — check a few times so it shows up without a refresh.
  const followUpTimers = useRef<number[]>([]);
  useEffect(() => () => followUpTimers.current.forEach((t) => window.clearTimeout(t)), []);
  const handleCardLinked = useCallback(() => {
    void importCardExpenses();
    followUpTimers.current.forEach((t) => window.clearTimeout(t));
    followUpTimers.current = [6_000, 15_000, 30_000].map((ms) => window.setTimeout(() => void importCardExpenses(), ms));
  }, [importCardExpenses]);

  const [selectedExpense, setSelectedExpense] = useState<Expense | null>(null);
  const [isCardModalOpen, setIsCardModalOpen] = useState(false);
  const [isAddExpenseOpen, setIsAddExpenseOpen] = useState(false);
  const [isSendSupervisorOpen, setIsSendSupervisorOpen] = useState(false);

  // The expense report Flyby drafts for a trip. /expenses?report=<trip> (e.g.
  // "Review report" on Trips) opens it on that trip.
  const [reportOpen, setReportOpen] = useState(false);
  const [reportTrip, setReportTrip] = useState<string | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  useEffect(() => {
    const wanted = searchParams.get("report");
    if (wanted === null) return;
    setReportTrip(wanted || null);
    setReportOpen(true);
    const next = new URLSearchParams(searchParams);
    next.delete("report");
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);
  const [isDisputeOpen, setIsDisputeOpen] = useState(false);

  // Demo drawer + analytics state
  const [demoDrawerStatus, setDemoDrawerStatus] = useState<DemoExpense["status"] | null>(null);
  // Every expense on this page is REAL: created when a trip is booked through
  // Flyby, imported from a connected card, or added by hand. There is no sample
  // data here — an empty list means you genuinely have no expenses yet.
  const realAsDemo = useMemo<DemoExpense[]>(() => {
    const name = profile?.full_name?.trim() || "You";
    const initials =
      name.split(/\s+/).map(p => p[0]).join("").slice(0, 2).toUpperCase() || "YO";
    // The demo rows carry a couple of categories/statuses the stored expense
    // doesn't, so collapse to the nearest equivalent for display.
    const toCategory = (c: Expense["category"]): DemoExpense["category"] =>
      c === "entertainment" || c === "office" ? "other" : c;
    const toStatus = (s: Expense["status"]): DemoExpense["status"] =>
      s === "approved" ? "approved"
        : s === "disputed" || s === "flagged" ? "disputed"
        : "pending";
    return expenses.map((e) => ({
      id: e.id,
      employee: name,
      employeeInitials: initials,
      tripName: e.tripName || "Unassigned",
      vendor: e.merchant || e.description || "Expense",
      amount: e.amount,
      date: e.date,
      category: toCategory(e.category),
      status: toStatus(e.status),
      hasReceipt: !!e.receiptUrl,
      receiptUrl: e.receiptUrl,
      receiptName: e.receiptName,
      notes: e.notes,
    }));
  }, [expenses, profile]);

  // What the page displays — real expenses only.
  const allExpenses = realAsDemo;
  const [analyticsOpen, setAnalyticsOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<DemoExpense | null>(null);
  const [viewingExpense, setViewingExpense] = useState<DemoExpense | null>(null);
  const drawerTitle = useMemo(() => {
    if (demoDrawerStatus === "pending") return "Pending Approvals";
    if (demoDrawerStatus === "approved") return "Approved Expenses";
    if (demoDrawerStatus === "disputed") return "Disputed Expenses";
    return "All Expenses";
  }, [demoDrawerStatus]);

  const drawerExpenses = useMemo(() =>
    demoDrawerStatus ? allExpenses.filter(e => e.status === demoDrawerStatus) : allExpenses,
    [allExpenses, demoDrawerStatus]
  );

  // Approving / disputing — persisted to the backend, so it survives a refresh.
  const handleUpdateDemoExpense = (id: string, status: DemoExpense["status"]) => {
    updateExpense(id, { status });
  };

  const handleEditDemoExpense = (id: string, updates: Partial<DemoExpense>) => {
    // Map the display shape back onto the stored expense.
    const toExpenseCategory = (c: DemoExpense["category"]): Expense["category"] =>
      c === "other" || c === "conference" ? "office" : c;
    updateExpense(id, {
      ...(updates.vendor !== undefined ? { merchant: updates.vendor } : {}),
      ...(updates.amount !== undefined ? { amount: updates.amount } : {}),
      ...(updates.date !== undefined ? { date: updates.date } : {}),
      ...(updates.notes !== undefined ? { notes: updates.notes } : {}),
      ...(updates.receiptUrl !== undefined
        ? { receiptUrl: updates.receiptUrl || undefined, receiptName: updates.receiptName || undefined }
        : {}),
      ...(updates.status !== undefined ? { status: updates.status } : {}),
      ...(updates.category !== undefined
        ? { category: toExpenseCategory(updates.category) }
        : {}),
    });
    toast.success("Expense updated successfully");
  };

  const uniqueTripNames = useMemo(() => {
    const trips = new Set<string>();
    allExpenses.forEach(e => { if (e.tripName) trips.add(e.tripName); });
    return Array.from(trips);
  }, [allExpenses]);

  // Live totals across real + demo expenses
  const livePending = useMemo(() => allExpenses.filter(e => e.status === "pending").reduce((s, e) => s + e.amount, 0), [allExpenses]);
  const liveApproved = useMemo(() => allExpenses.filter(e => e.status === "approved").reduce((s, e) => s + e.amount, 0), [allExpenses]);
  const liveDisputed = useMemo(() => allExpenses.filter(e => e.status === "disputed").reduce((s, e) => s + e.amount, 0), [allExpenses]);
  const liveTotal = useMemo(() => allExpenses.reduce((s, e) => s + e.amount, 0), [allExpenses]);

  // What the summary cards' hover cards list: the real expenses behind each total.
  const pendingBreakdown = useMemo(() => {
    const pending = allExpenses.filter(e => e.status === "pending");
    const counts = new Map<string, number>();
    pending.forEach(e => counts.set(e.category, (counts.get(e.category) || 0) + 1));
    const label: Record<string, [string, string]> = {
      flight: ["flight", "flights"], hotel: ["hotel stay", "hotel stays"], meals: ["meal", "meals"],
      transportation: ["ride or transit", "rides and transit"], conference: ["conference fee", "conference fees"],
      other: ["other expense", "other expenses"],
    };
    const lines = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([category, n]) => `${n} ${(label[category] || [category, category])[n === 1 ? 0 : 1]}`);
    return { lines, missingReceipts: pending.filter(e => !e.hasReceipt).length };
  }, [allExpenses]);
  const recentByStatus = (status: DemoExpense["status"]) =>
    allExpenses
      .filter(e => e.status === status)
      .sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0))
      .slice(0, 3);

  // Expand/Collapse state
  const [expandedTrips, setExpandedTrips] = useState<Set<string>>(() => {
    const { groups } = expensesByTrip;
    if (groups.length <= 3 && groups.length > 0) {
      return new Set([groups[0].tripId]);
    }
    return new Set();
  });
  const [unassignedExpanded, setUnassignedExpanded] = useState(false);

  // Filters
  const [showDisputedOnly, setShowDisputedOnly] = useState(false);
  const [showReimbursableOnly, setShowReimbursableOnly] = useState(false);

  // Filter expenses based on current filters
  const filterExpenses = useCallback((expenseList: Expense[]) => {
    return expenseList.filter((expense) => {
      if (showDisputedOnly && expense.status !== "disputed") return false;
      if (showReimbursableOnly && !expense.reimbursable) return false;
      return true;
    });
  }, [showDisputedOnly, showReimbursableOnly]);

  // Filtered groups
  const filteredGroups = useMemo(() => {
    return expensesByTrip.groups.map((group) => ({
      ...group,
      filteredExpenses: filterExpenses(group.expenses),
    })).filter((group) => group.filteredExpenses.length > 0);
  }, [expensesByTrip.groups, filterExpenses]);

  const filteredUnassigned = useMemo(() => {
    return filterExpenses(expensesByTrip.unassigned);
  }, [expensesByTrip.unassigned, filterExpenses]);

  // Expand/Collapse all
  const handleExpandAll = () => {
    const allIds = new Set(filteredGroups.map((g) => g.tripId));
    setExpandedTrips(allIds);
    setUnassignedExpanded(true);
  };

  const handleCollapseAll = () => {
    setExpandedTrips(new Set());
    setUnassignedExpanded(false);
  };

  const toggleTripExpanded = (tripId: string) => {
    setExpandedTrips((prev) => {
      const next = new Set(prev);
      if (next.has(tripId)) {
        next.delete(tripId);
      } else {
        next.add(tripId);
      }
      return next;
    });
  };

  const handleAddExpense = (expenseData: Omit<Expense, "id">, submitNow: boolean) => {
    // Saved to the backend; the list re-renders from that single source.
    // "Submit now" means sending it to a manager, so it's saved as pending and
    // the Send to supervisor step opens for it: it only counts as submitted
    // once it's really with someone.
    const created = addExpense(submitNow ? { ...expenseData, status: "pending" } : expenseData);
    setIsAddExpenseOpen(false);
    if (submitNow) {
      setSelectedExpense(created);
      setIsSendSupervisorOpen(true);
    } else {
      toast.success("Expense added successfully");
    }
  };

  /** Apply what the backend recorded when the expense was sent or taken back. */
  const applyApprovalState = (expense: Expense, saved: SentExpense) => {
    const fields: Partial<Expense> = {
      status: saved.status as Expense["status"],
      supervisorSentAt: saved.supervisorSentAt,
      supervisorName: saved.supervisorName,
      supervisorId: saved.supervisorId,
      approval: saved.approval,
    };
    updateExpense(expense.id, fields);
    setSelectedExpense({ ...expense, ...fields });
  };

  // Sent to an admin of the traveler's company through the backend, which
  // records it where only that company's admins can approve it or send it back.
  const handleExpenseSent = (saved: SentExpense) => {
    if (!selectedExpense) return;
    applyApprovalState(selectedExpense, saved);
  };

  // A whole report went to a manager: every expense on it is now with them.
  const handleReportSent = (saved: SentExpense[]) => {
    for (const item of saved) {
      updateExpense(item.id, {
        status: item.status as Expense["status"],
        supervisorSentAt: item.supervisorSentAt,
        supervisorName: item.supervisorName,
        supervisorId: item.supervisorId,
        approval: item.approval,
      });
    }
  };

  const handleUndoSubmission = async () => {
    if (!selectedExpense) return;
    const expense = selectedExpense;
    try {
      const { expense: saved } = await unsendExpense(expense.id);
      applyApprovalState(expense, saved);
      toast.success("Taken back — the expense is pending again");
    } catch (err) {
      if (err instanceof CompanyError && (err.code === "expense_not_found" || err.code === "401")) {
        // Never reached the server (signed out, or saved on this device only):
        // undo it here, as before.
        updateExpense(expense.id, { status: "pending", supervisorSentAt: undefined, supervisorName: undefined });
        setSelectedExpense({ ...expense, status: "pending", supervisorSentAt: undefined, supervisorName: undefined });
        toast.success("Submission undone — expense is back to pending");
        return;
      }
      toast.error(err instanceof CompanyError ? err.message : "Couldn't take the expense back. Please try again.");
    }
  };

  const handleToggleReimbursable = () => {
    if (!selectedExpense) return;
    toggleReimbursable(selectedExpense.id);
    const newValue = !selectedExpense.reimbursable;
    setSelectedExpense({ ...selectedExpense, reimbursable: newValue });
    toast.success(newValue ? "Marked reimbursable" : "Removed reimbursable");
  };

  const handleFileDispute = (reason: string, description: string) => {
    if (!selectedExpense) return;
    fileDispute(selectedExpense.id, reason, description);
    
    const existingChat = findChatByExpenseId(selectedExpense.id);
    if (existingChat) {
      postExpenseUpdate(existingChat.id, selectedExpense.id, "disputed", "Julia");
    }
    
    setSelectedExpense({ ...selectedExpense, status: "disputed", disputeReason: reason, disputeDescription: description, disputeFiledAt: new Date().toISOString() });
    toast.success("Dispute submitted");
  };

  const hasActiveFilters = showDisputedOnly || showReimbursableOnly;

  return (
    <motion.div initial="hidden" animate="visible" variants={containerVariants} className="max-w-5xl mx-auto space-y-8 pb-20 md:pb-0">
      {/* Header */}
      <motion.div variants={itemVariants} className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Expenses</h1>
          <p className="text-muted-foreground mt-1">Track and manage your business expenses by trip</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" className="rounded-xl" onClick={() => { setReportTrip(null); setReportOpen(true); }}>
            <FileText className="w-4 h-4 mr-2" />
            Expense report
          </Button>
          <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
            <Button className="rounded-xl" onClick={() => setIsAddExpenseOpen(true)}>
              <Plus className="w-4 h-4 mr-2" />
              Add expense
            </Button>
          </motion.div>
        </div>
      </motion.div>

      {/* AI Insights */}
      <motion.div variants={itemVariants}>
        <AIExpenseInsights expenses={allExpenses} />
      </motion.div>

      {/* Stats Cards — interactive */}
      <motion.div variants={itemVariants}>
        <TooltipProvider delayDuration={300}>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {/* Pending */}
            <Tooltip>
              <TooltipTrigger asChild>
                <motion.div whileHover={{ y: -2, scale: 1.01 }} whileTap={{ scale: 0.99 }} className="cursor-pointer" onClick={() => setDemoDrawerStatus("pending")}>
                  <Card className="bg-gradient-to-br from-warning/5 to-warning/10 border-warning/20 hover:border-warning/40 hover:shadow-md transition-all">
                    <CardContent className="p-5">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-warning/10 flex items-center justify-center">
                          <Receipt className="w-5 h-5 text-warning" />
                        </div>
                        <div>
                          <p className="text-sm text-muted-foreground">Pending</p>
                          <p className="text-2xl font-bold">${livePending.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                        </div>
                      </div>
                      <p className="text-xs text-muted-foreground mt-2">{allExpenses.filter(e => e.status === "pending").length} awaiting review · Click to review</p>
                    </CardContent>
                  </Card>
                </motion.div>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="max-w-[220px] p-3">
                <p className="font-semibold text-xs mb-1.5">Pending breakdown</p>
                {pendingBreakdown.lines.length === 0 && (
                  <p className="text-xs text-muted-foreground">Nothing pending.</p>
                )}
                {pendingBreakdown.lines.map((line) => (
                  <p key={line} className="text-xs text-muted-foreground">{line}</p>
                ))}
                {pendingBreakdown.missingReceipts > 0 && (
                  <p className="text-xs text-muted-foreground">
                    {pendingBreakdown.missingReceipts} without a receipt
                  </p>
                )}
                <p className="text-xs font-bold mt-1">Total: ${livePending.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
              </TooltipContent>
            </Tooltip>

            {/* Approved */}
            <Tooltip>
              <TooltipTrigger asChild>
                <motion.div whileHover={{ y: -2, scale: 1.01 }} whileTap={{ scale: 0.99 }} className="cursor-pointer" onClick={() => setDemoDrawerStatus("approved")}>
                  <Card className="bg-gradient-to-br from-success/5 to-success/10 border-success/20 hover:border-success/40 hover:shadow-md transition-all">
                    <CardContent className="p-5">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-success/10 flex items-center justify-center">
                          <CheckCircle className="w-5 h-5 text-success" />
                        </div>
                        <div>
                          <p className="text-sm text-muted-foreground">Approved</p>
                          <p className="text-2xl font-bold">${liveApproved.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                        </div>
                      </div>
                      <p className="text-xs text-muted-foreground mt-2">{allExpenses.filter(e => e.status === "approved").length} expenses approved · Click to view</p>
                    </CardContent>
                  </Card>
                </motion.div>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="max-w-[220px] p-3">
                <p className="font-semibold text-xs mb-1.5">Recently approved</p>
                {recentByStatus("approved").length === 0 && (
                  <p className="text-xs text-muted-foreground">Nothing approved yet.</p>
                )}
                {recentByStatus("approved").map((e) => (
                  <p key={e.id} className="text-xs text-muted-foreground">{e.vendor} – ${e.amount.toLocaleString(undefined, { maximumFractionDigits: 2 })}</p>
                ))}
                <p className="text-xs font-bold mt-1">Total: ${liveApproved.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
              </TooltipContent>
            </Tooltip>

            {/* Disputed */}
            <Tooltip>
              <TooltipTrigger asChild>
                <motion.div whileHover={{ y: -2, scale: 1.01 }} whileTap={{ scale: 0.99 }} className="cursor-pointer" onClick={() => setDemoDrawerStatus("disputed")}>
                  <Card className="bg-gradient-to-br from-destructive/5 to-destructive/10 border-destructive/20 hover:border-destructive/40 hover:shadow-md transition-all">
                    <CardContent className="p-5">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-destructive/10 flex items-center justify-center">
                          <Flag className="w-5 h-5 text-destructive" />
                        </div>
                        <div>
                          <p className="text-sm text-muted-foreground">Disputed</p>
                          <p className="text-2xl font-bold">${liveDisputed.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                        </div>
                      </div>
                      <p className="text-xs text-muted-foreground mt-2">{allExpenses.filter(e => e.status === "disputed").length} under review · Click to manage</p>
                    </CardContent>
                  </Card>
                </motion.div>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="max-w-[240px] p-3">
                <p className="font-semibold text-xs mb-1.5">Active disputes</p>
                {recentByStatus("disputed").length === 0 && (
                  <p className="text-xs text-muted-foreground">No disputes.</p>
                )}
                {recentByStatus("disputed").map((e) => (
                  <p key={e.id} className="text-xs text-muted-foreground">{e.vendor} – ${e.amount.toLocaleString(undefined, { maximumFractionDigits: 2 })}</p>
                ))}
                <p className="text-xs font-bold mt-1">Total: ${liveDisputed.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
              </TooltipContent>
            </Tooltip>

            {/* Total / Analytics */}
            <Tooltip>
              <TooltipTrigger asChild>
                <motion.div whileHover={{ y: -2, scale: 1.01 }} whileTap={{ scale: 0.99 }} className="cursor-pointer" onClick={() => setAnalyticsOpen(true)}>
                  <Card className="bg-gradient-to-br from-primary/5 to-primary/10 border-primary/20 hover:border-primary/40 hover:shadow-md transition-all">
                    <CardContent className="p-5">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                          <BarChart3 className="w-5 h-5 text-primary" />
                        </div>
                        <div>
                          <p className="text-sm text-muted-foreground">Total Expenses</p>
                          <p className="text-2xl font-bold">${liveTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                        </div>
                      </div>
                      <p className="text-xs text-primary/70 font-medium mt-2">Click for analytics dashboard →</p>
                    </CardContent>
                  </Card>
                </motion.div>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="max-w-[220px] p-3">
                <p className="font-semibold text-xs mb-1">Click to open</p>
                <p className="text-xs text-muted-foreground">Spend by category, employee, and month-over-month trends</p>
              </TooltipContent>
            </Tooltip>
          </div>
        </TooltipProvider>
      </motion.div>

      {/* Corporate Card CTA */}
      <motion.div variants={itemVariants}>
        {linkedCards.length > 0 ? (
          (() => {
            const problem = linkedCards.map((c) => describeCardError(c.lastError)).find(Boolean);
            const newest = [...linkedCards].sort((x, y) => (y.lastSyncedAt || "").localeCompare(x.lastSyncedAt || ""))[0];
            return (
              <Card className={problem ? "border-warning/30 bg-warning/5" : "border-success/30 bg-success/5"}>
                <CardContent className="p-6 flex flex-col md:flex-row items-center justify-between gap-4">
                  <div className="flex items-center gap-4 min-w-0">
                    <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${problem ? "bg-warning/10" : "bg-success/10"}`}>
                      {problem ? <AlertCircle className="w-6 h-6 text-warning" /> : <Check className="w-6 h-6 text-success" />}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-semibold">
                        {linkedCards.length > 1 ? `${linkedCards.length} cards connected` : "Card connected"}
                      </h3>
                      <p className="text-sm text-muted-foreground truncate">
                        {linkedCards.map((c) => c.institution).join(", ")} · {problem || cardLastUpdated(newest)}
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <Button variant="outline" className="rounded-xl" disabled={syncingCards} onClick={() => importCardExpenses({ announceEmpty: true })}>
                      {syncingCards ? "Checking…" : "Check now"}
                    </Button>
                    <Button variant="outline" className="rounded-xl" onClick={() => setIsCardModalOpen(true)}>
                      Manage
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })()
        ) : (
          <Card className="border-dashed border-2 border-muted-foreground/20 bg-secondary/30">
            <CardContent className="p-6 flex flex-col md:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-muted flex items-center justify-center">
                  <CreditCard className="w-6 h-6 text-muted-foreground" />
                </div>
                <div>
                  <h3 className="font-semibold">Connect your corporate credit card</h3>
                  <p className="text-sm text-muted-foreground">Auto-import transactions and streamline expense tracking</p>
                </div>
              </div>
              <Button variant="outline" className="rounded-xl shrink-0" onClick={() => setIsCardModalOpen(true)}>
                Connect card
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </CardContent>
          </Card>
        )}
      </motion.div>

      {/* Filters & Controls */}
      <motion.div variants={itemVariants}>
        <Card>
          <CardContent className="p-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-6">
                <div className="flex items-center gap-2">
                  <Filter className="w-4 h-4 text-muted-foreground" />
                  <span className="text-sm font-medium text-muted-foreground">Filters:</span>
                </div>
                <div className="flex items-center gap-2">
                  <Switch id="disputed-filter" checked={showDisputedOnly} onCheckedChange={setShowDisputedOnly} />
                  <Label htmlFor="disputed-filter" className="text-sm cursor-pointer">Disputed only</Label>
                </div>
                <div className="flex items-center gap-2">
                  <Switch id="reimbursable-filter" checked={showReimbursableOnly} onCheckedChange={setShowReimbursableOnly} />
                  <Label htmlFor="reimbursable-filter" className="text-sm cursor-pointer">Reimbursable only</Label>
                </div>
                {hasActiveFilters && (
                  <Button variant="ghost" size="sm" className="text-xs text-muted-foreground" onClick={() => { setShowDisputedOnly(false); setShowReimbursableOnly(false); }}>
                    Clear filters
                  </Button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" className="text-xs" onClick={handleExpandAll}>
                  <ChevronDown className="w-3.5 h-3.5 mr-1" />Expand all
                </Button>
                <Button variant="outline" size="sm" className="text-xs" onClick={handleCollapseAll}>
                  <ChevronUp className="w-3.5 h-3.5 mr-1" />Collapse all
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Grouped Expenses by Trip */}
      <motion.div variants={itemVariants} className="space-y-4">
        <h2 className="text-lg font-semibold">Expenses by Trip</h2>
        
        {filteredGroups.length === 0 && filteredUnassigned.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="p-8 text-center">
              <Receipt className="w-12 h-12 mx-auto mb-4 text-muted-foreground/50" />
              <h3 className="text-lg font-medium mb-1">No matching expenses</h3>
              <p className="text-sm text-muted-foreground">
                {hasActiveFilters ? "Try adjusting your filters to see more expenses." : "Add your first expense to get started."}
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {filteredGroups.map((group) => (
              <ExpenseTripGroup
                key={group.tripId}
                group={group}
                isExpanded={expandedTrips.has(group.tripId)}
                onToggle={() => toggleTripExpanded(group.tripId)}
                onExpenseClick={setSelectedExpense}
                filteredExpenses={group.filteredExpenses}
              />
            ))}
            {filteredUnassigned.length > 0 && (
              <UnassignedExpenseGroup
                expenses={filteredUnassigned}
                isExpanded={unassignedExpanded}
                onToggle={() => setUnassignedExpanded(!unassignedExpanded)}
                onExpenseClick={setSelectedExpense}
              />
            )}
          </div>
        )}
      </motion.div>

      {/* Recent Expenses History Table */}
      <motion.div variants={itemVariants} className="space-y-4">
        <h2 className="text-lg font-semibold">Recent Expenses</h2>
        <ExpenseHistoryTable
          expenses={allExpenses}
          onViewReceipt={(expense) => setViewingExpense(expense)}
          onEdit={(expense) => setEditingExpense(expense)}
          onDelete={(expense) => {
            deleteExpense(expense.id);
            toast.success(`${expense.vendor} expense deleted`);
          }}
          onTripClick={(tripName) => toast.info(`Viewing expenses for ${tripName}`)}
          onRowClick={(expense) => setViewingExpense(expense)}
        />
      </motion.div>

      {/* Expense Detail Modal (centered) */}
      <ExpenseDetailModal
        expense={selectedExpense}
        open={!!selectedExpense}
        onOpenChange={(open) => { if (!open) setSelectedExpense(null); }}
        onSendToSupervisor={() => setIsSendSupervisorOpen(true)}
        onToggleReimbursable={handleToggleReimbursable}
        onDispute={() => setIsDisputeOpen(true)}
        onUndoSubmission={handleUndoSubmission}
      />

      {/* Modals */}
      <ConnectCardModal open={isCardModalOpen} onOpenChange={setIsCardModalOpen} onSuccess={handleCardLinked} onCardsChange={setLinkedCards} />
      <AddExpenseModal open={isAddExpenseOpen} onOpenChange={setIsAddExpenseOpen} onSave={handleAddExpense} />
      <ExpenseReportDialog
        open={reportOpen}
        onOpenChange={setReportOpen}
        expenses={expenses}
        initialTrip={reportTrip}
        onUpdateExpense={updateExpense}
        onSent={handleReportSent}
      />
      {selectedExpense && (
        <>
          <SendToSupervisorModal open={isSendSupervisorOpen} onOpenChange={setIsSendSupervisorOpen} expenseId={selectedExpense.id} expenseMerchant={selectedExpense.merchant} expenseAmount={selectedExpense.amount} onSent={handleExpenseSent} />
          <DisputeModal open={isDisputeOpen} onOpenChange={setIsDisputeOpen} expenseMerchant={selectedExpense.merchant} expenseAmount={selectedExpense.amount} onSubmit={handleFileDispute} />
        </>
      )}

      {/* Demo interactive drawers */}
      <ExpenseDrawer
        open={demoDrawerStatus !== null}
        onOpenChange={open => { if (!open) setDemoDrawerStatus(null); }}
        title={drawerTitle}
        expenses={drawerExpenses}
        onUpdateExpense={handleUpdateDemoExpense}
        filterStatus={demoDrawerStatus ?? undefined}
      />

      {/* Analytics modal */}
      <ExpenseAnalyticsModal open={analyticsOpen} onOpenChange={setAnalyticsOpen} expenses={allExpenses} />

      {/* View Expense Drawer */}
      <ExpenseViewDrawer
        expense={viewingExpense}
        open={!!viewingExpense}
        onOpenChange={(open) => { if (!open) setViewingExpense(null); }}
        onEdit={(expense) => { setViewingExpense(null); setEditingExpense(expense); }}
        onAttachReceipt={(expense, receipt) => {
          updateExpense(expense.id, { receiptUrl: receipt.url, receiptName: receipt.name });
          setViewingExpense({ ...expense, hasReceipt: true, receiptUrl: receipt.url, receiptName: receipt.name });
          toast.success("Receipt attached");
        }}
        onDelete={(expense) => {
          setViewingExpense(null);
          deleteExpense(expense.id);
          toast.success(`${expense.vendor} expense deleted`);
        }}
      />

      {/* Edit Expense Drawer */}
      <EditExpenseDrawer
        expense={editingExpense}
        open={!!editingExpense}
        onOpenChange={(open) => { if (!open) setEditingExpense(null); }}
        onSave={handleEditDemoExpense}
        trips={uniqueTripNames}
      />
    </motion.div>
  );
}
