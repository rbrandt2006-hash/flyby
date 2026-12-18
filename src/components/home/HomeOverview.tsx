import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { addDays, format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { openPlanner } from "@/services/calendarTrips";
import { AIRPORTS } from "@/data/globalAirports";
import type { UnifiedCalendarEvent } from "@/services/calendarSync";
import type { TravelPreferencesData } from "@/hooks/useTravelPreferences";
import type { LoyaltyProgram } from "@/hooks/useLoyaltyPrograms";
import type { BookingMode } from "@/hooks/useAutoPlan";

/** A plain panel with a title row, the same frame every Home section uses. */
export function HomePanel({ title, action, children, className }: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("min-w-0 rounded-lg border border-border bg-card", className)}>
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

const localDay = (ymd: string) => new Date(`${ymd}T00:00:00`);

/** "Today", "Tomorrow", or "Wed, Jan 13". */
function dayLabel(ymd: string, today: string, tomorrow: string) {
  if (ymd === today) return "Today";
  if (ymd === tomorrow) return "Tomorrow";
  return format(localDay(ymd), "EEE, MMM d");
}

function eventTime(event: UnifiedCalendarEvent) {
  if (event.allDay || !event.start) return "All day";
  const start = new Date(event.start);
  return isNaN(start.getTime()) ? "" : format(start, "h:mm a");
}

/** A calendar-page date tile: month over day. */
export function DateTile({ ymd }: { ymd: string }) {
  const day = localDay(ymd);
  if (isNaN(day.getTime())) return null;
  return (
    <div className="w-12 shrink-0 overflow-hidden rounded-md border border-border text-center" aria-hidden="true">
      <div className="border-b border-border bg-muted py-0.5 text-[11px] font-medium text-muted-foreground">{format(day, "MMM")}</div>
      <div className="py-1 text-lg font-semibold leading-6 tabular-nums text-foreground">{format(day, "d")}</div>
    </div>
  );
}

const AGENDA_DAYS = 14;
const AGENDA_ROWS = 10;

/**
 * The next two weeks on the connected calendar, travel or not, with the
 * meetings Flyby thinks need a trip and the ones a trip already covers marked.
 */
export function CalendarAgenda({ events, needsTrip, planned, loading, onViewCalendar }: {
  events: UnifiedCalendarEvent[];
  /** Event ids Flyby lists under "Meetings that need a trip". */
  needsTrip: Set<string>;
  /** Event ids a saved trip was planned around. */
  planned: Set<string>;
  loading: boolean;
  onViewCalendar: () => void;
}) {
  const now = new Date();
  const today = format(now, "yyyy-MM-dd");
  const tomorrow = format(addDays(now, 1), "yyyy-MM-dd");
  const last = format(addDays(now, AGENDA_DAYS - 1), "yyyy-MM-dd");

  const upcoming = useMemo(() => events
    .filter((e) => !e.cancelled && e.startDate && e.endDate >= today && e.startDate <= last)
    .sort((a, b) => (a.start || a.startDate).localeCompare(b.start || b.startDate)),
  [events, today, last]);
  const shown = upcoming.slice(0, AGENDA_ROWS);

  // Group the rows under their day, in order.
  const days: Array<{ ymd: string; events: UnifiedCalendarEvent[] }> = [];
  for (const event of shown) {
    const ymd = event.startDate < today ? today : event.startDate;
    const group = days[days.length - 1];
    if (group && group.ymd === ymd) group.events.push(event);
    else days.push({ ymd, events: [event] });
  }

  return (
    <HomePanel
      title="Next two weeks on your calendar"
      action={
        <button type="button" onClick={onViewCalendar} className="text-[13px] font-medium text-primary hover:underline">
          View calendar
        </button>
      }
    >
      {days.length === 0 ? (
        <p className="px-4 py-6 text-sm text-muted-foreground">
          {loading ? "Reading your calendar…" : "Nothing on your calendar for the next two weeks."}
        </p>
      ) : (
        <div className="divide-y divide-border">
          {days.map(({ ymd, events: dayEvents }) => (
            <div key={ymd} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:gap-4">
              <p className={cn("w-28 shrink-0 pt-px text-[13px] font-medium", ymd === today ? "text-primary" : "text-foreground")}>
                {dayLabel(ymd, today, tomorrow)}
              </p>
              <ul className="min-w-0 flex-1 space-y-1.5">
                {dayEvents.map((event) => {
                  const multiDay = event.endDate > event.startDate;
                  return (
                    <li key={event.id} className="flex items-baseline gap-3 text-[13px]">
                      <span className="w-16 shrink-0 tabular-nums text-muted-foreground">{eventTime(event)}</span>
                      <span className="min-w-0 flex-1">
                        <span className="text-foreground">{event.title || "Busy"}</span>
                        {(event.location || multiDay) && (
                          <span className="text-muted-foreground">
                            {event.location && ` · ${event.location}`}
                            {multiDay && ` · until ${format(localDay(event.endDate), "EEE, MMM d")}`}
                          </span>
                        )}
                      </span>
                      {needsTrip.has(event.id) ? (
                        <span className="shrink-0 text-xs font-medium text-warning">Needs a trip</span>
                      ) : planned.has(event.id) ? (
                        <span className="shrink-0 text-xs font-medium text-success">Trip planned</span>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
          {upcoming.length > shown.length && (
            <div className="px-4 py-2.5">
              <Button variant="link" size="sm" className="h-auto p-0 text-[13px]" onClick={onViewCalendar}>
                {upcoming.length - shown.length} more in the next two weeks
              </Button>
            </div>
          )}
        </div>
      )}
    </HomePanel>
  );
}

/** Plan a trip that isn't on the calendar: hands the request to the planner window. */
export function PlanTripBox({ mode, disabled, title = "Plan a trip" }: { mode: BookingMode; disabled?: boolean; title?: string }) {
  const [text, setText] = useState("");
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const query = text.trim();
    if (!query) return;
    openPlanner(query);
    setText("");
  };
  return (
    <HomePanel title={title}>
      <form onSubmit={submit} className="flex flex-col gap-2 px-4 pt-4 sm:flex-row">
        <label htmlFor="home-plan-trip" className="sr-only">Where and when are you going?</label>
        <Input
          id="home-plan-trip"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Client meeting in Austin next Thursday, back Friday"
          autoComplete="off"
          className="h-10 flex-1"
        />
        <Button type="submit" variant="cta" className="h-10 shrink-0" disabled={disabled || !text.trim()}>
          Plan trip
        </Button>
      </form>
      <p className="px-4 pb-4 pt-2 text-[13px] text-muted-foreground">
        {mode === "autonomous"
          ? "Say where and when. Book it for me is on, so Flyby picks the flight and hotel for you."
          : "Say where and when. Flyby finds the flight and hotel, and nothing is booked until you say yes."}
      </p>
    </HomePanel>
  );
}

const SEATS: Record<TravelPreferencesData["preferredSeat"], string> = {
  window: "Window", aisle: "Aisle", middle: "Middle", no_preference: "No preference",
};
const CABINS: Record<string, string> = {
  economy: "Economy", premium_economy: "Premium economy", business: "Business", first: "First",
};

interface PolicyLimits {
  max_nightly_hotel_rate: number | null;
  max_flight_price: number | null;
  max_flight_class: string | null;
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-3 px-4 py-2 text-[13px]">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-foreground">{children}</dd>
    </div>
  );
}

/**
 * What the planner ranks with: where trips start, cabin and seat, preferred
 * airlines and hotels, loyalty programs, the company's limits, and whether
 * Flyby waits for a yes. All of it is what's saved in Settings.
 */
export function TravelSetupPanel({ prefs, loyalty, policy, mode, loading }: {
  prefs: TravelPreferencesData;
  loyalty: LoyaltyProgram[];
  policy: PolicyLimits | null;
  mode: BookingMode;
  loading: boolean;
}) {
  const home = prefs.homeAirport ? AIRPORTS.find((a) => a.code === prefs.homeAirport?.toUpperCase()) : undefined;
  const limits = [
    policy?.max_flight_price ? `flights up to $${policy.max_flight_price.toLocaleString()}` : null,
    policy?.max_nightly_hotel_rate ? `hotels up to $${policy.max_nightly_hotel_rate.toLocaleString()}/night` : null,
    policy?.max_flight_class ? `${CABINS[policy.max_flight_class] ?? policy.max_flight_class} at most` : null,
  ].filter(Boolean) as string[];
  const limitsText = limits.join(", ");
  const unset = <span className="text-muted-foreground">Any</span>;

  return (
    <HomePanel
      title="How Flyby picks for you"
      action={<Link to="/settings#travel" className="text-[13px] font-medium text-primary hover:underline">Edit</Link>}
    >
      {loading ? (
        <p className="px-4 py-6 text-sm text-muted-foreground">Loading your preferences…</p>
      ) : (
        <>
          <dl className="divide-y divide-border">
            <Row label="Flying from">
              {prefs.homeAirport ? (
                <>{prefs.homeAirport}{home && <span className="text-muted-foreground"> · {home.city}</span>}</>
              ) : (
                <Link to="/settings#travel" className="font-medium text-primary hover:underline">Set your home airport</Link>
              )}
            </Row>
            <Row label="Cabin and seat">
              {CABINS[prefs.preferredClass] ?? prefs.preferredClass}, {SEATS[prefs.preferredSeat]?.toLowerCase() ?? prefs.preferredSeat}
            </Row>
            <Row label="Airlines">{prefs.preferredAirlines.length ? prefs.preferredAirlines.join(", ") : unset}</Row>
            <Row label="Hotels">{prefs.preferredHotelBrands.length ? prefs.preferredHotelBrands.join(", ") : unset}</Row>
            <Row label="Loyalty">
              {loyalty.length ? (
                loyalty.map((p) => p.status ? `${p.program_name} (${p.status})` : p.program_name).join(", ")
              ) : (
                <Link to="/settings#loyalty" className="text-primary hover:underline">Add a program</Link>
              )}
            </Row>
            <Row label="Policy">
              {limitsText ? limitsText.charAt(0).toUpperCase() + limitsText.slice(1) : <span className="text-muted-foreground">No limits set</span>}
            </Row>
            <Row label="Booking">
              {mode === "autonomous" ? "Book it for me" : "You approve each trip"}
            </Row>
          </dl>
          {!prefs.homeAirport && (
            <p className="border-t border-border px-4 py-3 text-[13px] text-muted-foreground">
              Without a home airport, Flyby can't tell a meeting in your own city from one that needs a flight.
            </p>
          )}
        </>
      )}
    </HomePanel>
  );
}
