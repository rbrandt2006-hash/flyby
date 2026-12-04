import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Calendar, MapPin, Plane } from "lucide-react";
import { cn } from "@/lib/utils";
import type { TeamMember } from "./TeamMemberCard";
import { flightStatusTone, formatMoney } from "./teamTripFormat";

interface TeamMemberRowProps {
  member: TeamMember;
  onClick: () => void;
}

function getMemberStatus(member: TeamMember): "traveling" | "upcoming" | "returned" | "office" {
  if (!member.upcomingTrip) return "office";
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (today < member.upcomingTrip.startAt) return "upcoming";
  if (today > member.upcomingTrip.endAt) return "returned";
  return "traveling";
}

export function TeamMemberRow({ member, onClick }: TeamMemberRowProps) {
  const initials = member.name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase();

  const status = getMemberStatus(member);
  const trip = member.upcomingTrip;
  const flight = trip?.flight;
  const tone = flightStatusTone(flight?.status);

  const statusConfig = {
    traveling: { label: "Traveling", className: "bg-success/15 text-success border-success/20" },
    upcoming: { label: "Upcoming", className: "bg-primary/15 text-primary border-primary/20" },
    returned: { label: "Returned", className: "bg-muted/40 text-muted-foreground border-border/30" },
    office: { label: "At Office", className: "bg-muted/40 text-muted-foreground border-border/30" },
  };

  return (
    <button
      onClick={onClick}
      className="w-full glass-row rounded-2xl p-4 flex items-center gap-4 text-left cursor-pointer group"
    >
      {/* Avatar */}
      <Avatar className="h-11 w-11 ring-2 ring-border/30 group-hover:ring-primary/20 transition-all duration-400">
        <AvatarImage src={member.avatar} alt={member.name} />
        <AvatarFallback className="bg-muted/60 text-foreground/70 font-medium text-sm">
          {initials}
        </AvatarFallback>
      </Avatar>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-foreground text-sm leading-tight">
          {member.name}
        </p>
        <p className="text-xs text-muted-foreground mt-0.5">
          {member.role} · {member.team}
        </p>
        {/* On a phone the trip goes here, under the name, so the row isn't squeezed. */}
        {trip && (
          <p className="sm:hidden text-xs text-foreground/80 mt-1">
            {trip.destination} · {trip.startDate} – {trip.endDate}
          </p>
        )}
        {flight?.number && (
          <p className="sm:hidden text-xs mt-0.5">
            <span className="text-muted-foreground">{flight.number}</span>
            {flight.status && (
              <span
                className={cn(
                  "font-medium",
                  tone === "good" && "text-success",
                  tone === "bad" && "text-warning",
                  tone === "neutral" && "text-muted-foreground",
                )}
              >
                {" "}· {flight.status}
              </span>
            )}
          </p>
        )}
      </div>

      {/* Trip Info / Location */}
      <div className="hidden sm:block text-right shrink-0">
        {member.upcomingTrip ? (
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 justify-end">
              <MapPin className="w-3 h-3 text-muted-foreground" />
              <span className="text-sm font-medium text-foreground">
                {member.upcomingTrip.destination}
              </span>
            </div>
            <div className="flex items-center gap-1 justify-end">
              <Calendar className="w-3 h-3 text-muted-foreground/60" />
              <span className="text-xs text-muted-foreground">
                {member.upcomingTrip.startDate} – {member.upcomingTrip.endDate}
              </span>
            </div>
            {flight?.number && (
              <div className="hidden sm:flex items-center gap-1 justify-end text-xs">
                <Plane className="w-3 h-3 text-muted-foreground/60" />
                <span className="text-muted-foreground">{flight.number}</span>
                {flight.status && (
                  <span
                    className={cn(
                      "font-medium",
                      tone === "good" && "text-success",
                      tone === "bad" && "text-warning",
                      tone === "neutral" && "text-muted-foreground",
                    )}
                  >
                    · {flight.status}
                  </span>
                )}
              </div>
            )}
          </div>
        ) : (
          <span className="text-xs text-muted-foreground/50">No trips</span>
        )}
      </div>

      {/* Spend and policy (company admins only, so only when the server sent them) */}
      {(trip?.spend || trip?.policy) && (
        <div className="hidden md:block text-right shrink-0 w-28">
          {trip?.spend && (
            <p className="text-sm font-semibold text-foreground tabular-nums leading-tight">
              {formatMoney(trip.spend.total, trip.spend.currency)}
              <span className="text-[11px] font-normal text-muted-foreground"> spent</span>
            </p>
          )}
          {trip?.policy && (
            <p className={cn("text-[11px] font-medium mt-1", trip.policy.within ? "text-success" : "text-warning")}>
              {trip.policy.within ? "In policy" : "Out of policy"}
            </p>
          )}
        </div>
      )}

      {/* Status Capsule */}
      <div
        className={cn(
          "glass-capsule rounded-full px-3 py-1 text-[11px] font-medium shrink-0",
          statusConfig[status].className
        )}
      >
        {statusConfig[status].label}
      </div>
    </button>
  );
}
