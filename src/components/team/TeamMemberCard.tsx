import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { MapPin, Calendar, Plane } from "lucide-react";
import { cn } from "@/lib/utils";

/** The flight that matters now on a teammate's trip: the one out, or once they're there, the one home. */
export interface TeamTripFlight {
  airline: string;
  number: string;
  from: string;
  to: string;
  departs: string | null;
  arrives: string | null;
  leg: "outbound" | "return";
  cabin: string | null;
  /** Only when something reported it ("On time", "Delayed 40 min"); never assumed. */
  status: string | null;
}

export interface TeamTripSpend {
  total: number;
  currency: string;
  count: number;
  byCategory?: { category: string; amount: number }[];
  items?: { merchant: string; amount: number; category: string; date: string; status: string; hasReceipt: boolean }[];
  /** The trip's own budget, or else the company's per-trip limit. */
  budget?: number | null;
  budgetSource?: "trip" | "policy" | null;
}

export interface TeamTripHotel {
  name: string;
  location: string;
  pricePerNight?: number | null;
  nights?: number | null;
  reserved: boolean;
}

export interface TeamMember {
  id: string;
  name: string;
  avatar?: string;
  role: string;
  team: string;
  /** Their own time zone setting (IANA name), for "local time". */
  timezone?: string | null;
  /** Their trips over the next three months (where and when only). */
  trips?: { destination: string; startAt: Date; endAt: Date }[];
  isSelf?: boolean;
  upcomingTrip?: {
    destination: string;
    startDate: string;
    endDate: string;
    startAt: Date;
    endAt: Date;
    flight?: TeamTripFlight | null;
    hotel?: TeamTripHotel | null;
    /** Company admins (and the traveler) only: spent on this trip so far, against its budget. */
    spend?: TeamTripSpend | null;
    /** Company admins (and the traveler) only: the trip against the travel policy. */
    policy?: { within: boolean; reasons: string[] } | null;
  };
}

interface TeamMemberCardProps {
  member: TeamMember;
  onClick: () => void;
}

export function TeamMemberCard({ member, onClick }: TeamMemberCardProps) {
  const initials = member.name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase();

  return (
    <Card 
      className={cn(
        "group cursor-pointer border border-border/50 bg-card",
        "hover:border-primary/20 hover:shadow-lg hover:shadow-primary/5",
        "transition-all duration-300 ease-out"
      )}
      onClick={onClick}
    >
      <CardContent className="p-5">
        <div className="flex items-start gap-4">
          {/* Avatar */}
          <Avatar className="h-12 w-12 ring-2 ring-border group-hover:ring-primary/30 transition-all">
            <AvatarImage src={member.avatar} alt={member.name} />
            <AvatarFallback className="bg-primary/10 text-primary font-medium">
              {initials}
            </AvatarFallback>
          </Avatar>

          {/* Info */}
          <div className="flex-1 min-w-0 space-y-2">
            <div>
              <h3 className="font-semibold text-foreground group-hover:text-primary transition-colors">
                {member.name}
              </h3>
              <p className="text-sm text-muted-foreground">
                {member.role} · {member.team}
              </p>
            </div>

            {/* Upcoming trip */}
            {member.upcomingTrip ? (
              <div className="bg-muted/50 rounded-lg p-3 space-y-1.5">
                <div className="flex items-center gap-2">
                  <Plane className="w-3.5 h-3.5 text-primary" />
                  <span className="text-sm font-medium text-foreground">
                    {member.upcomingTrip.destination}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Calendar className="w-3 h-3" />
                  <span>
                    {member.upcomingTrip.startDate} – {member.upcomingTrip.endDate}
                  </span>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-xs text-muted-foreground/60">
                <MapPin className="w-3.5 h-3.5" />
                <span>No upcoming trips</span>
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
