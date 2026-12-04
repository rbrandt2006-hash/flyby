import { useState, useRef, useEffect, useMemo } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Plane,
  Calendar,
  MapPin,
  MessageCircle,
  Route,
  User,
  X,
  ArrowLeft,
  Send,
  Building2,
  Clock,
  Users,
  Mail,
  Phone,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  Receipt,
} from "lucide-react";
import { GlassPanel } from "./GlassPanel";
import { cn } from "@/lib/utils";
import type { TeamMember } from "./TeamMemberCard";
import { motion, AnimatePresence } from "framer-motion";
import { TeamChatView } from "./TeamChatView";
import { flightStatusTone, formatFlightTime, formatMoney } from "./teamTripFormat";
import type { TeamTripFlight } from "./TeamMemberCard";
import { expenseDay } from "@/services/expenseReport";

const CATEGORY_NAMES: Record<string, string> = {
  flight: "Flights", hotel: "Hotel", meals: "Meals", transportation: "Transportation",
  entertainment: "Entertainment", office: "Office", other: "Other",
};

function shortDay(date: string) {
  const day = expenseDay(date);
  if (!day) return date;
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** What they've spent on their current or next trip, against its budget. Company admins (and they themselves) only. */
function MemberExpensesView({ member }: { member: TeamMember }) {
  const trip = member.upcomingTrip;
  const spend = trip?.spend;
  if (!trip) {
    return (
      <GlassPanel className="p-8 rounded-2xl text-center">
        <Receipt className="w-8 h-8 text-muted-foreground/30 mx-auto mb-3" />
        <p className="text-sm text-muted-foreground">No trip right now. Spending shows here while they travel.</p>
      </GlassPanel>
    );
  }
  if (!spend) {
    return (
      <GlassPanel className="p-8 rounded-2xl text-center">
        <Receipt className="w-8 h-8 text-muted-foreground/30 mx-auto mb-3" />
        <p className="text-sm text-muted-foreground">Only your company's admins can see a teammate's spending.</p>
      </GlassPanel>
    );
  }
  const budget = spend.budget ?? null;
  const over = budget !== null && spend.total > budget;
  const share = budget ? Math.min(100, (spend.total / budget) * 100) : 0;
  const largest = spend.byCategory?.[0]?.amount || 1;
  return (
    <div className="space-y-4">
      <GlassPanel className="p-4 rounded-2xl space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs text-muted-foreground">Spent on {trip.destination}</p>
            <p className="text-2xl font-bold tabular-nums text-foreground">{formatMoney(spend.total, spend.currency, true)}</p>
            <p className="text-xs text-muted-foreground">
              {spend.count} expense{spend.count === 1 ? "" : "s"}
              {budget !== null && <> · {formatMoney(budget, spend.currency)} budget</>}
            </p>
          </div>
          {budget !== null && (
            <Badge
              variant="secondary"
              className={cn(
                "text-[10px] shrink-0",
                over ? "bg-amber-500/10 text-amber-600 dark:text-amber-400" : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
              )}
            >
              {over ? "Over budget" : "Under budget"}
            </Badge>
          )}
        </div>
        {budget !== null ? (
          <>
            <div className="h-2 rounded-full bg-muted overflow-hidden" role="progressbar" aria-valuenow={Math.round(share)} aria-valuemin={0} aria-valuemax={100} aria-label="Budget used">
              <div className={cn("h-full rounded-full", over ? "bg-amber-500" : "bg-emerald-500")} style={{ width: `${Math.max(3, share)}%` }} />
            </div>
            <p className={cn("text-xs", over ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground")}>
              {over
                ? `${formatMoney(spend.total - budget, spend.currency, true)} over budget`
                : `${formatMoney(budget - spend.total, spend.currency, true)} left`}
              <span className="text-muted-foreground">
                {" "}· {spend.budgetSource === "trip" ? "budget set for this trip" : "your company's per-trip limit"}
              </span>
            </p>
          </>
        ) : (
          <p className="text-xs text-muted-foreground">No budget set for this trip.</p>
        )}
      </GlassPanel>

      {trip.policy && (
        <GlassPanel className="p-4 rounded-2xl space-y-1.5">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium text-foreground">Travel policy</span>
            <Badge
              variant="secondary"
              className={cn(
                "text-[10px]",
                trip.policy.within ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" : "bg-amber-500/10 text-amber-600 dark:text-amber-400",
              )}
            >
              {trip.policy.within ? "In policy" : "Out of policy"}
            </Badge>
          </div>
          {trip.policy.reasons.map((reason) => (
            <p key={reason} className="text-xs text-amber-600 dark:text-amber-400">{reason}</p>
          ))}
        </GlassPanel>
      )}

      {(spend.byCategory?.length ?? 0) > 0 && (
        <GlassPanel className="p-4 rounded-2xl space-y-2">
          <p className="text-sm font-medium text-foreground">By category</p>
          {spend.byCategory!.map((c) => (
            <div key={c.category} className="grid grid-cols-[6.5rem_1fr_auto] items-center gap-2 text-xs">
              <span className="text-muted-foreground truncate">{CATEGORY_NAMES[c.category] || c.category}</span>
              <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                <div className="h-full rounded-full bg-primary/70" style={{ width: `${Math.max(4, (c.amount / largest) * 100)}%` }} />
              </div>
              <span className="tabular-nums font-medium text-foreground">{formatMoney(c.amount, spend.currency, true)}</span>
            </div>
          ))}
        </GlassPanel>
      )}

      {(spend.items?.length ?? 0) > 0 && (
        <GlassPanel className="rounded-2xl divide-y divide-border/20">
          {spend.items!.map((item, i) => (
            <div key={`${item.merchant}-${i}`} className="flex items-center gap-3 px-4 py-2.5 text-sm">
              <span className="w-12 shrink-0 text-xs text-muted-foreground tabular-nums">{shortDay(item.date)}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-foreground">{item.merchant}</p>
                <p className="text-[11px] text-muted-foreground">
                  {CATEGORY_NAMES[item.category] || item.category}{item.hasReceipt ? " · receipt" : ""}
                </p>
              </div>
              <span className="tabular-nums font-medium text-foreground">{formatMoney(item.amount, spend.currency, true)}</span>
            </div>
          ))}
        </GlassPanel>
      )}
    </div>
  );
}

function FlightStatusBadge({ status }: { status: string | null }) {
  if (!status) return null;
  const tone = flightStatusTone(status);
  return (
    <Badge
      variant="secondary"
      className={cn(
        "ml-auto text-[10px]",
        tone === "good" && "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
        tone === "bad" && "bg-amber-500/10 text-amber-600 dark:text-amber-400",
      )}
    >
      {status}
    </Badge>
  );
}

function flightHeading(flight: TeamTripFlight) {
  return flight.leg === "return" ? "Flight home" : "Flight";
}

type DetailView = "main" | "expenses" | "message" | "itinerary" | "profile" | "calendar";

interface TeamMemberDetailPanelProps {
  member: TeamMember | null;
  open: boolean;
  onClose: () => void;
  /** The company's name, for the profile. */
  company?: string | null;
}

// ── Calendar mock data per member ──
interface CalendarEvent {
  id: string;
  title: string;
  startDate: Date;
  endDate: Date;
  type: "travel" | "meeting" | "call" | "client" | "focus" | "office";
  location?: string;
  notes?: string;
  time?: string;
  participants?: string[];
}

/** Their real trips as calendar entries: where and when, nothing invented. */
function tripsAsEvents(trips: TeamMember["trips"]): CalendarEvent[] {
  return (trips ?? []).map((trip, i) => ({
    id: `trip-${i}`,
    title: `Trip to ${trip.destination}`,
    startDate: trip.startAt,
    endDate: trip.endAt,
    type: "travel" as const,
    location: trip.destination,
  }));
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function thisMonth() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), 1);
}

function MemberCalendarView({ trips, memberName }: { trips: TeamMember["trips"]; memberName: string }) {
  const [currentMonth, setCurrentMonth] = useState(thisMonth);
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const events = useMemo(() => tripsAsEvents(trips), [trips]);

  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const calendarDays: (number | null)[] = [];
  for (let i = 0; i < firstDay; i++) calendarDays.push(null);
  for (let d = 1; d <= daysInMonth; d++) calendarDays.push(d);

  const getEventsForDay = (day: number) => {
    const date = new Date(year, month, day);
    return events.filter(e => date >= new Date(e.startDate.getFullYear(), e.startDate.getMonth(), e.startDate.getDate()) && date <= new Date(e.endDate.getFullYear(), e.endDate.getMonth(), e.endDate.getDate()));
  };

  const [selectedDay, setSelectedDay] = useState<number | null>(null);

  const eventColor = (type: CalendarEvent["type"]) => {
    switch (type) {
      case "travel": return "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border-emerald-500/30";
      case "meeting": return "bg-primary/15 text-primary border-primary/30";
      case "call": return "bg-violet-500/15 text-violet-600 dark:text-violet-400 border-violet-500/30";
      case "client": return "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30";
      case "focus": return "bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30";
      case "office": return "bg-muted text-muted-foreground border-border/50";
    }
  };

  const eventIcon = (type: CalendarEvent["type"]) => {
    switch (type) {
      case "travel": return <Plane className="w-3 h-3 shrink-0" />;
      case "meeting": return <Users className="w-3 h-3 shrink-0" />;
      case "call": return <Phone className="w-3 h-3 shrink-0" />;
      case "client": return <Briefcase className="w-3 h-3 shrink-0" />;
      case "focus": return <Clock className="w-3 h-3 shrink-0" />;
      case "office": return <Building2 className="w-3 h-3 shrink-0" />;
    }
  };

  const eventEmoji = (type: CalendarEvent["type"]) => {
    switch (type) {
      case "travel": return "✈️";
      case "meeting": return "👥";
      case "call": return "📞";
      case "client": return "🤝";
      case "focus": return "🧠";
      case "office": return "🏢";
    }
  };

  const prev = () => setCurrentMonth(new Date(year, month - 1, 1));
  const next = () => setCurrentMonth(new Date(year, month + 1, 1));
  const today = () => setCurrentMonth(thisMonth());

  return (
    <div className="flex flex-col h-full">
      {/* Calendar header */}
      <div className="px-6 pb-3 border-b border-border/20">
        <h3 className="text-sm font-semibold text-foreground">{memberName}'s Calendar</h3>
        <p className="text-xs text-muted-foreground">
          {events.length ? "Trips over the next three months" : "No trips in the next three months"}
        </p>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
        {/* Month nav */}
        <div className="flex items-center justify-between">
          <button onClick={prev} className="p-1.5 rounded-lg hover:bg-muted/50 transition-colors">
            <ChevronLeft className="w-4 h-4 text-muted-foreground" />
          </button>
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-foreground">{MONTHS[month]} {year}</span>
            <button onClick={today} className="text-[10px] px-2 py-0.5 rounded-full bg-muted/60 text-muted-foreground hover:bg-muted transition-colors">Today</button>
          </div>
          <button onClick={next} className="p-1.5 rounded-lg hover:bg-muted/50 transition-colors">
            <ChevronRight className="w-4 h-4 text-muted-foreground" />
          </button>
        </div>

        {/* Day headers */}
        <div className="grid grid-cols-7 gap-px">
          {DAYS.map(d => (
            <div key={d} className="text-center text-[10px] font-medium text-muted-foreground py-1">{d}</div>
          ))}
        </div>

        {/* Calendar grid */}
        <div className="grid grid-cols-7 gap-px">
          {calendarDays.map((day, i) => {
            if (day === null) return <div key={`empty-${i}`} className="h-9" />;
            const dayEvents = getEventsForDay(day);
            const hasEvents = dayEvents.length > 0;
            const isSelected = selectedDay === day;
            return (
              <button
                key={day}
                onClick={() => {
                  if (hasEvents) {
                    setSelectedDay(isSelected ? null : day);
                    setSelectedEvent(null);
                  }
                }}
                className={cn(
                  "h-9 rounded-lg text-xs font-medium relative transition-all",
                  hasEvents ? "hover:bg-muted/60 cursor-pointer" : "text-muted-foreground/60",
                  isSelected && "ring-2 ring-primary/40 bg-primary/10",
                  !isSelected && dayEvents.some(e => e.type === "travel") && "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
                  !isSelected && dayEvents.some(e => e.type === "meeting" || e.type === "call" || e.type === "client") && !dayEvents.some(e => e.type === "travel") && "bg-primary/10 text-primary",
                )}
              >
                {day}
                {hasEvents && (
                  <div className="absolute bottom-0.5 left-1/2 -translate-x-1/2 flex gap-0.5">
                    {dayEvents.slice(0, 4).map((e, j) => (
                      <div key={j} className={cn("w-1 h-1 rounded-full",
                        e.type === "travel" ? "bg-emerald-500" :
                        e.type === "call" ? "bg-violet-500" :
                        e.type === "client" ? "bg-amber-500" :
                        e.type === "focus" ? "bg-sky-500" :
                        e.type === "meeting" ? "bg-primary" : "bg-muted-foreground/40"
                      )} />
                    ))}
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* Day schedule view */}
        <AnimatePresence mode="wait">
          {selectedDay !== null && (
            <motion.div
              key={`day-${selectedDay}`}
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
            >
              <GlassPanel className="p-4 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-foreground">
                    {MONTHS[month]} {selectedDay}
                  </h4>
                  <button onClick={() => setSelectedDay(null)} className="p-1 rounded-md hover:bg-muted/50 text-muted-foreground">
                    <X className="w-3 h-3" />
                  </button>
                </div>
                <div className="space-y-2">
                  {getEventsForDay(selectedDay)
                    .sort((a, b) => (a.time || "ZZZ").localeCompare(b.time || "ZZZ"))
                    .map(ev => (
                    <button
                      key={ev.id}
                      onClick={() => setSelectedEvent(selectedEvent?.id === ev.id ? null : ev)}
                      className={cn(
                        "w-full text-left p-3 rounded-xl border transition-all hover:shadow-sm",
                        selectedEvent?.id === ev.id ? "ring-2 ring-primary/30" : "",
                        eventColor(ev.type)
                      )}
                    >
                      <div className="flex items-start gap-2.5">
                        <span className="text-sm mt-0.5">{eventEmoji(ev.type)}</span>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold truncate">{ev.title}</p>
                          {ev.time && <p className="text-[10px] opacity-70 mt-0.5">{ev.time}</p>}
                          {ev.location && <p className="text-[10px] opacity-60 mt-0.5">{ev.location}</p>}
                        </div>
                      </div>
                      {/* Expanded detail */}
                      <AnimatePresence>
                        {selectedEvent?.id === ev.id && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: "auto" }}
                            exit={{ opacity: 0, height: 0 }}
                            className="mt-2 pt-2 border-t border-current/10 space-y-1.5"
                          >
                            {ev.notes && (
                              <p className="text-[11px] opacity-70">{ev.notes}</p>
                            )}
                            {ev.participants && ev.participants.length > 0 && (
                              <div className="flex items-center gap-1.5 text-[10px] opacity-60">
                                <Users className="w-3 h-3" />
                                <span>{ev.participants.join(", ")}</span>
                              </div>
                            )}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </button>
                  ))}
                </div>
              </GlassPanel>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Upcoming events list */}
        <div className="space-y-2">
          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Upcoming Events</h4>
          {events
            .filter(e => e.startDate >= new Date(year, month, 1) && e.startDate <= new Date(year, month + 1, 0))
            .sort((a, b) => a.startDate.getTime() - b.startDate.getTime())
            .map(e => (
              <button
                key={e.id}
                onClick={() => {
                  setSelectedDay(e.startDate.getDate());
                  setSelectedEvent(e);
                }}
                className={cn("w-full flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-all hover:bg-muted/30", eventColor(e.type))}
              >
                <span className="text-sm">{eventEmoji(e.type)}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium truncate">{e.title}</p>
                  <p className="text-[10px] opacity-70">
                    {e.time ? `${e.time} · ` : ""}
                    {e.startDate.toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                    {e.startDate.getTime() !== e.endDate.getTime() && ` – ${e.endDate.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`}
                  </p>
                </div>
              </button>
            ))}
          {events.filter(e => e.startDate >= new Date(year, month, 1) && e.startDate <= new Date(year, month + 1, 0)).length === 0 && (
            <p className="text-xs text-muted-foreground/50 text-center py-3">No events this month</p>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Shared tab bar component ──
function TabBar({ view, onChangeView }: { view: DetailView; onChangeView: (v: DetailView) => void }) {
  const tabs: { key: DetailView; label: string; icon: React.ReactNode }[] = [
    { key: "main", label: "Overview", icon: <User className="w-3.5 h-3.5" /> },
    { key: "expenses", label: "Expenses", icon: <Receipt className="w-3.5 h-3.5" /> },
    { key: "message", label: "Message", icon: <MessageCircle className="w-3.5 h-3.5" /> },
    { key: "itinerary", label: "Itinerary", icon: <Route className="w-3.5 h-3.5" /> },
    { key: "calendar", label: "Calendar", icon: <Calendar className="w-3.5 h-3.5" /> },
    { key: "profile", label: "Profile", icon: <Briefcase className="w-3.5 h-3.5" /> },
  ];
  return (
    <div className="flex gap-0.5 px-3 py-3 border-t border-border/20 bg-background/40">
      {tabs.map(t => (
        <button
          key={t.key}
          onClick={() => onChangeView(t.key)}
          className={cn(
            "flex-1 flex flex-col items-center gap-1 py-1.5 rounded-xl text-[10px] font-medium transition-all",
            view === t.key ? "bg-muted/60 text-foreground" : "text-muted-foreground hover:text-foreground hover:bg-muted/30"
          )}
        >
          {t.icon}
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function TeamMemberDetailPanel({ member, open, onClose, company }: TeamMemberDetailPanelProps) {
  const [view, setView] = useState<DetailView>("main");
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      document.body.style.overflow = "hidden";
      setView("main");
    } else {
      document.body.style.overflow = "";
    }
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  if (!member) return null;

  const initials = member.name.split(" ").map((n) => n[0]).join("").toUpperCase();
  const trip = member.upcomingTrip;
  const flight = trip?.flight ?? null;
  const hotel = trip?.hotel ?? null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const travelingNow = !!trip && today >= trip.startAt && today <= trip.endAt;
  let localTime: string | null = null;
  if (member.timezone) {
    try {
      localTime = new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: member.timezone, timeZoneName: "short" });
    } catch { /* an unknown zone name: leave it out */ }
  }

  const viewTitle = view === "main" ? "Overview" : view === "expenses" ? "Expenses" : view === "message" ? "Message" : view === "itinerary" ? "Itinerary" : view === "calendar" ? "Calendar" : "Profile";

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={overlayRef}
          className="fixed inset-0 z-50 flex items-center justify-center p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          onClick={(e) => { if (e.target === overlayRef.current) onClose(); }}
        >
          <div className="absolute inset-0 bg-background/40 backdrop-blur-sm" />

          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-md"
          >
            {/* FIXED SIZE SHELL */}
            <GlassPanel variant="strong" className="rounded-3xl relative overflow-hidden flex flex-col" style={{ height: "min(580px, 82vh)" }}>
              {/* ── Fixed header ── */}
              <div className="flex items-center justify-between px-6 pt-5 pb-3 shrink-0">
                <div className="flex items-center gap-2">
                  {view !== "main" && (
                    <button onClick={() => setView("main")} className="p-2 -ml-2 rounded-full hover:bg-muted/40 transition-all">
                      <ArrowLeft className="w-4 h-4 text-muted-foreground" />
                    </button>
                  )}
                  <span className="text-sm font-medium text-muted-foreground">{viewTitle}</span>
                </div>
                <button onClick={onClose} className="p-2 -mr-2 rounded-full hover:bg-muted/40 transition-all">
                  <X className="w-4 h-4 text-muted-foreground" />
                </button>
              </div>

              {/* ── Scrollable content area ── */}
              <div className="flex-1 min-h-0 overflow-y-auto">
                <AnimatePresence mode="wait">
                  {view === "main" && (
                    <motion.div key="main" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} className="px-8 pb-6">
                      <div className="flex flex-col items-center text-center space-y-5">
                        <Avatar className="h-20 w-20 ring-4 ring-border/20 shadow-lg">
                          <AvatarImage src={member.avatar} alt={member.name} />
                          <AvatarFallback className="bg-muted/60 text-foreground font-semibold text-xl">{initials}</AvatarFallback>
                        </Avatar>
                        <div className="space-y-1">
                          <h2 className="text-xl font-bold text-foreground">{member.name}</h2>
                          <p className="text-sm text-muted-foreground">{member.role} · {member.team}</p>
                        </div>
                        {trip && (
                          <GlassPanel className="w-full p-4 rounded-2xl space-y-3 text-left">
                            <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                              <Plane className="w-4 h-4 text-emerald-500" />
                              <span>{travelingNow ? "Traveling now" : "Upcoming trip"}</span>
                            </div>
                            <div className="space-y-1.5">
                              <div className="flex items-center gap-2">
                                <MapPin className="w-4 h-4 text-muted-foreground" />
                                <span className="font-medium text-foreground">{trip.destination}</span>
                              </div>
                              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                <Calendar className="w-4 h-4" />
                                <span>{trip.startDate} – {trip.endDate}</span>
                              </div>
                            </div>
                            {flight && (
                              <div className="flex items-start gap-2 text-sm border-t border-border/20 pt-3">
                                <Plane className="w-4 h-4 text-muted-foreground mt-0.5" />
                                <div className="min-w-0 flex-1">
                                  <p className="font-medium text-foreground">
                                    {flight.airline} {flight.number}
                                    {flight.from && flight.to && <span className="text-muted-foreground font-normal"> · {flight.from} → {flight.to}</span>}
                                  </p>
                                  {flight.departs && (
                                    <p className="text-xs text-muted-foreground">
                                      {flightHeading(flight)} departs {formatFlightTime(flight.departs)}
                                    </p>
                                  )}
                                </div>
                                <FlightStatusBadge status={flight.status} />
                              </div>
                            )}
                            {hotel && (
                              <div className="flex items-start gap-2 text-sm">
                                <Building2 className="w-4 h-4 text-muted-foreground mt-0.5" />
                                <div className="min-w-0">
                                  <p className="font-medium text-foreground">{hotel.name}</p>
                                  {hotel.pricePerNight ? (
                                    <p className="text-xs text-muted-foreground">
                                      {formatMoney(hotel.pricePerNight)}/night
                                      {hotel.nights ? ` · ${hotel.nights} night${hotel.nights === 1 ? "" : "s"}` : ""}
                                    </p>
                                  ) : null}
                                </div>
                              </div>
                            )}
                            {(trip.spend || trip.policy) && (
                              <div className="border-t border-border/20 pt-3 space-y-2">
                                {trip.spend && (
                                  <button
                                    type="button"
                                    onClick={() => setView("expenses")}
                                    className="w-full flex items-baseline justify-between text-sm rounded-md -mx-1 px-1 hover:bg-muted/40 transition-colors"
                                    aria-label="See their expenses"
                                  >
                                    <span className="text-muted-foreground">Spent so far</span>
                                    <span className="font-semibold text-foreground tabular-nums">
                                      {formatMoney(trip.spend.total, trip.spend.currency, true)}
                                      <span className="text-xs font-normal text-muted-foreground">
                                        {" "}· {trip.spend.count} expense{trip.spend.count === 1 ? "" : "s"}
                                      </span>
                                      <ChevronRight className="inline w-3.5 h-3.5 ml-0.5 text-muted-foreground" />
                                    </span>
                                  </button>
                                )}
                                {trip.policy && (
                                  <div className="text-sm">
                                    <div className="flex items-center justify-between">
                                      <span className="text-muted-foreground">Travel policy</span>
                                      <Badge
                                        variant="secondary"
                                        className={cn(
                                          "text-[10px]",
                                          trip.policy.within
                                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                            : "bg-amber-500/10 text-amber-600 dark:text-amber-400",
                                        )}
                                      >
                                        {trip.policy.within ? "In policy" : "Out of policy"}
                                      </Badge>
                                    </div>
                                    {trip.policy.reasons.length > 0 && (
                                      <ul className="mt-1.5 space-y-0.5 text-xs text-amber-600 dark:text-amber-400">
                                        {trip.policy.reasons.map((reason) => (
                                          <li key={reason}>{reason}</li>
                                        ))}
                                      </ul>
                                    )}
                                  </div>
                                )}
                              </div>
                            )}
                          </GlassPanel>
                        )}
                      </div>
                    </motion.div>
                  )}

                  {view === "expenses" && (
                    <motion.div key="expenses" initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.15 }} className="px-6 pb-6">
                      <MemberExpensesView member={member} />
                    </motion.div>
                  )}

                  {view === "message" && (
                    <motion.div key="message" initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.15 }} className="flex flex-col h-full">
                      <TeamChatView member={member} />
                    </motion.div>
                  )}

                  {view === "itinerary" && (
                    <motion.div key="itinerary" initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.15 }} className="px-6 pb-6">
                      <h3 className="text-sm font-semibold text-foreground mb-4">
                        {member.upcomingTrip ? `${member.upcomingTrip.destination} Trip` : "No Trip Scheduled"}
                      </h3>
                      {flight || hotel ? (
                        <div className="space-y-4">
                          {flight && (
                            <GlassPanel className="p-4 rounded-2xl space-y-3">
                              <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                                <Plane className="w-4 h-4 text-primary" />
                                <span>{flightHeading(flight)}</span>
                                <FlightStatusBadge status={flight.status} />
                              </div>
                              <div className="grid grid-cols-2 gap-2 text-sm">
                                <div><span className="text-muted-foreground text-xs">Airline</span><p className="font-medium">{flight.airline || "—"}</p></div>
                                <div><span className="text-muted-foreground text-xs">Flight</span><p className="font-medium">{flight.number || "—"}</p></div>
                                <div><span className="text-muted-foreground text-xs">Departs</span><p className="font-medium">{flight.from}{flight.departs ? ` · ${formatFlightTime(flight.departs)}` : ""}</p></div>
                                <div><span className="text-muted-foreground text-xs">Arrives</span><p className="font-medium">{flight.to}{flight.arrives ? ` · ${formatFlightTime(flight.arrives)}` : ""}</p></div>
                                {flight.cabin && (
                                  <div><span className="text-muted-foreground text-xs">Cabin</span><p className="font-medium capitalize">{flight.cabin.replace("_", " ")}</p></div>
                                )}
                              </div>
                            </GlassPanel>
                          )}
                          {hotel && (
                            <GlassPanel className="p-4 rounded-2xl space-y-3">
                              <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                                <Building2 className="w-4 h-4 text-primary" />
                                <span>Hotel</span>
                                {hotel.reserved && (
                                  <Badge variant="secondary" className="ml-auto text-[10px]">Reserved</Badge>
                                )}
                              </div>
                              <div className="space-y-2 text-sm">
                                <div><span className="text-muted-foreground text-xs">Hotel</span><p className="font-medium">{hotel.name}</p></div>
                                {hotel.location && (
                                  <div><span className="text-muted-foreground text-xs">Address</span><p className="font-medium">{hotel.location}</p></div>
                                )}
                                {(hotel.pricePerNight || hotel.nights) && (
                                  <div className="grid grid-cols-2 gap-2">
                                    {hotel.pricePerNight ? <div><span className="text-muted-foreground text-xs">Rate</span><p className="font-medium">{formatMoney(hotel.pricePerNight)}/night</p></div> : null}
                                    {hotel.nights ? <div><span className="text-muted-foreground text-xs">Nights</span><p className="font-medium">{hotel.nights}</p></div> : null}
                                  </div>
                                )}
                              </div>
                            </GlassPanel>
                          )}
                        </div>
                      ) : (
                        <GlassPanel className="p-8 rounded-2xl text-center">
                          <Calendar className="w-8 h-8 text-muted-foreground/30 mx-auto mb-3" />
                          <p className="text-sm text-muted-foreground">
                            {member.upcomingTrip ? "No flight or hotel on this trip yet" : "No upcoming trip scheduled"}
                          </p>
                        </GlassPanel>
                      )}
                    </motion.div>
                  )}

                  {view === "calendar" && (
                    <motion.div key="calendar" initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.15 }} className="flex flex-col h-full">
                      <MemberCalendarView trips={member.trips} memberName={member.name} />
                    </motion.div>
                  )}

                  {view === "profile" && (
                    <motion.div key="profile" initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.15 }} className="px-6 pb-6">
                      <div className="flex flex-col items-center text-center mb-5">
                        <Avatar className="h-16 w-16 ring-4 ring-border/20 shadow-lg mb-3">
                          <AvatarImage src={member.avatar} alt={member.name} />
                          <AvatarFallback className="bg-muted/60 text-foreground font-semibold text-lg">{initials}</AvatarFallback>
                        </Avatar>
                        <h3 className="text-lg font-bold text-foreground">{member.name}</h3>
                        <p className="text-sm text-muted-foreground">{member.role}</p>
                      </div>
                      <div className="space-y-4">
                        <GlassPanel className="p-4 rounded-2xl space-y-3">
                          <div className="flex items-center gap-3 py-1">
                            <Briefcase className="w-4 h-4 text-muted-foreground" />
                            <div><span className="text-xs text-muted-foreground">Role</span><p className="text-sm font-medium">{member.role}</p></div>
                          </div>
                          <div className="flex items-center gap-3 py-1">
                            <Users className="w-4 h-4 text-muted-foreground" />
                            <div><span className="text-xs text-muted-foreground">Department</span><p className="text-sm font-medium">{member.team}</p></div>
                          </div>
                          {company && (
                            <div className="flex items-center gap-3 py-1">
                              <Building2 className="w-4 h-4 text-muted-foreground" />
                              <div><span className="text-xs text-muted-foreground">Company</span><p className="text-sm font-medium">{company}</p></div>
                            </div>
                          )}
                          {localTime && (
                            <div className="flex items-center gap-3 py-1">
                              <Clock className="w-4 h-4 text-muted-foreground" />
                              <div><span className="text-xs text-muted-foreground">Local time</span><p className="text-sm font-medium">{localTime}</p></div>
                            </div>
                          )}
                          {!member.isSelf && (
                            <button onClick={() => setView("message")} className="flex items-center gap-3 py-1 text-left w-full group">
                              <Mail className="w-4 h-4 text-muted-foreground" />
                              <div><span className="text-xs text-muted-foreground">Contact</span><p className="text-sm font-medium text-primary group-hover:underline">Send a message</p></div>
                            </button>
                          )}
                        </GlassPanel>
                        {member.upcomingTrip && (
                          <GlassPanel className="p-4 rounded-2xl">
                            <div className="flex items-center gap-2 text-sm font-medium text-foreground mb-2">
                              <Plane className="w-4 h-4 text-emerald-500" />
                              <span>Current Status</span>
                            </div>
                            <Badge variant="secondary" className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs">
                              {travelingNow ? "Traveling to" : "Heading to"} {member.upcomingTrip.destination}
                            </Badge>
                          </GlassPanel>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* ── Fixed footer tab bar ── */}
              <div className="shrink-0">
                <TabBar view={view} onChangeView={setView} />
              </div>
            </GlassPanel>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
