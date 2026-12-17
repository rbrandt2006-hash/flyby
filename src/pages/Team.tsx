import { useState, useMemo, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { Search, Users, UserPlus, ShieldAlert, Clock, MapPinned, Heart } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import CompanyDashboard from "@/pages/CompanyDashboard";
import { useCompanyPortal } from "@/hooks/useCompanyPortal";
import { listApprovals } from "@/services/companyPortal";
import { Button } from "@/components/ui/button";
import { type TeamMember } from "@/components/team/TeamMemberCard";
import { TeamMemberRow } from "@/components/team/TeamMemberRow";
import { TeamMemberDetailPanel } from "@/components/team/TeamMemberDetailPanel";
import { GlassPanel } from "@/components/team/GlassPanel";
import { cn } from "@/lib/utils";
import { useTeam } from "@/hooks/useTeam";
import { toast } from "sonner";

// Build a date range relative to today and format as "Mon D". Also
// returns the raw Date objects so status logic can compare against today.
function relRange(startOffsetDays: number, durationDays: number) {
  const fmt = (d: Date) =>
    d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() + startOffsetDays);
  const end = new Date(start);
  end.setDate(end.getDate() + durationDays);
  return {
    destination: "", // filled by spread below
    startDate: fmt(start),
    endDate: fmt(end),
    startAt: start,
    endAt: end,
  };
}


// Determine a member's current travel status based on today's date.
// "traveling" = today is within the trip range (inclusive),
// "upcoming"  = trip hasn't started yet,
// "returned"  = trip has ended,
// "office"    = no trip scheduled.
function getMemberStatus(member: TeamMember): "traveling" | "upcoming" | "returned" | "office" {
  if (!member.upcomingTrip) return "office";
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (today < member.upcomingTrip.startAt) return "upcoming";
  if (today > member.upcomingTrip.endAt) return "returned";
  return "traveling";
}

type Filter = "all" | "traveling" | "office";

/**
 * Team and Company in one page, as two tabs:
 *   Travel   where everyone in your company is traveling (everyone sees it)
 *   Company  the company dashboard for its admins — join code, expense
 *            approvals, members — or your own membership card otherwise
 *
 * The tab is in the address (/team?tab=company), and /company still works: it
 * opens this page on the Company tab, so emails and older links land right.
 */
export default function TeamPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "company" ? "company" : "travel";
  const { isCompanyAdmin } = useCompanyPortal();

  // Admins see on the tab itself when expenses are waiting for them.
  const [waiting, setWaiting] = useState(0);
  useEffect(() => {
    if (!isCompanyAdmin) { setWaiting(0); return; }
    let active = true;
    listApprovals()
      .then((r) => { if (active) setWaiting(r.waiting.filter((a) => a.sentToYou).length); })
      .catch(() => { /* the Company tab shows its own error */ });
    return () => { active = false; };
  }, [isCompanyAdmin, tab]);

  const changeTab = (value: string) => {
    const next = new URLSearchParams(params);
    if (value === "company") next.set("tab", "company");
    else next.delete("tab");
    setParams(next, { replace: true });
  };

  return (
    <div className="max-w-5xl mx-auto">
      <Tabs value={tab} onValueChange={changeTab} className="space-y-6">
        <TabsList>
          <TabsTrigger value="travel">Travel</TabsTrigger>
          <TabsTrigger value="company" className="gap-2">
            Company
            {waiting > 0 && (
              <span className="rounded bg-warning/15 text-warning px-1.5 text-[11px] font-semibold tabular-nums">
                {waiting}
              </span>
            )}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="travel" className="mt-0">
          <TeamTravel />
        </TabsContent>
        <TabsContent value="company" className="mt-0">
          <CompanyDashboard />
        </TabsContent>
      </Tabs>
    </div>
  );
}

/** Where everyone in your company is traveling (the Team page as it was). */
function TeamTravel() {
  const [selectedMember, setSelectedMember] = useState<TeamMember | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");

  // The people in your company, from the backend. Nothing invented: a company
  // with only you shows just you, and a personal account shows the invite card.
  const { members: realMembers, company } = useTeam();
  const teamMembers = realMembers;

  const handleMemberClick = (member: TeamMember) => {
    setSelectedMember(member);
    setPanelOpen(true);
  };

  const filtered = useMemo(() => {
    let list = teamMembers;
    if (search) {
      const q = search.toLowerCase();
      list = list.filter(
        (m) =>
          m.name.toLowerCase().includes(q) ||
          m.role.toLowerCase().includes(q) ||
          m.team.toLowerCase().includes(q) ||
          m.upcomingTrip?.destination.toLowerCase().includes(q)
      );
    }
    if (filter === "traveling") return list.filter((m) => getMemberStatus(m) === "traveling");
    if (filter === "office") return list.filter((m) => getMemberStatus(m) === "office" || getMemberStatus(m) === "returned");
    return list;
  }, [filter, search, teamMembers]);

  const travelingMembers = filtered.filter((m) => getMemberStatus(m) === "traveling");
  const upcomingMembers = filtered.filter((m) => getMemberStatus(m) === "upcoming");
  const officeMembers = filtered.filter((m) => getMemberStatus(m) === "office" || getMemberStatus(m) === "returned");

  const filters: { key: Filter; label: string }[] = [
    { key: "all", label: "All" },
    { key: "traveling", label: "Traveling" },
    { key: "office", label: "At the office" },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-foreground">
            Team
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            See where your colleagues are traveling
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search team..."
            className="h-9 w-full rounded-md border border-input bg-card pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground outline-none focus:border-ring focus:ring-1 focus:ring-ring"
          />
        </div>
      </div>

      {/* Segmented Control */}
      <div className="inline-flex rounded-md border border-border bg-card p-0.5" role="group" aria-label="Filter team">
        {filters.map((f) => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key)}
            className={cn(
              "px-3 py-1.5 rounded text-sm font-medium transition-colors",
              filter === f.key
                ? "bg-secondary text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Currently Traveling */}
      {(filter === "all" || filter === "traveling") && travelingMembers.length > 0 && (
        <GlassPanel className="overflow-hidden">
          <div className="flex items-center gap-2 border-b border-border px-4 py-3">
            <div className="w-2 h-2 rounded-full bg-success" aria-hidden />
            <h2 className="text-sm font-semibold text-foreground">
              Traveling now
            </h2>
            <span className="text-xs text-muted-foreground tabular-nums">
              {travelingMembers.length}
            </span>
          </div>
          <div className="divide-y divide-border">
            {travelingMembers.map((member) => (
              <div key={member.id}>
                <TeamMemberRow
                  member={member}
                  onClick={() => handleMemberClick(member)}
                />
              </div>
            ))}
          </div>
        </GlassPanel>
      )}

      {/* Upcoming Travel */}
      {(filter === "all") && upcomingMembers.length > 0 && (
        <GlassPanel className="overflow-hidden">
          <div className="flex items-center gap-2 border-b border-border px-4 py-3">
            <div className="w-2 h-2 rounded-full bg-primary" aria-hidden />
            <h2 className="text-sm font-semibold text-foreground">
              Upcoming travel
            </h2>
            <span className="text-xs text-muted-foreground tabular-nums">
              {upcomingMembers.length}
            </span>
          </div>
          <div className="divide-y divide-border">
            {upcomingMembers.map((member) => (
              <div key={member.id}>
                <TeamMemberRow
                  member={member}
                  onClick={() => handleMemberClick(member)}
                />
              </div>
            ))}
          </div>
        </GlassPanel>
      )}

      {/* At Office */}
      {(filter === "all" || filter === "office") && officeMembers.length > 0 && (
        <GlassPanel className="overflow-hidden">
          <div className="flex items-center gap-2 border-b border-border px-4 py-3">
            <h2 className="text-sm font-semibold text-foreground">
              At the office
            </h2>
            <span className="text-xs text-muted-foreground tabular-nums">
              {officeMembers.length}
            </span>
          </div>
          <div className="divide-y divide-border">
            {officeMembers.map((member) => (
              <div key={member.id}>
                <TeamMemberRow
                  member={member}
                  onClick={() => handleMemberClick(member)}
                />
              </div>
            ))}
          </div>
        </GlassPanel>
      )}

      {/* Risk & Safety — Coming soon */}
      <GlassPanel className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="w-4 h-4 text-muted-foreground shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-foreground">Risk and safety</h2>
              <p className="text-xs text-muted-foreground">Keep travelers safe wherever they go</p>
            </div>
          </div>
          <Badge variant="secondary">Coming soon</Badge>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="p-3 rounded-md border border-border">
            <div className="flex items-center gap-2 mb-1">
              <MapPinned className="w-4 h-4 text-muted-foreground" />
              <p className="text-sm font-medium">High-risk destination alerts</p>
            </div>
            <p className="text-xs text-muted-foreground">Flag trips to regions with active advisories before booking.</p>
          </div>
          <div className="p-3 rounded-md border border-border">
            <div className="flex items-center gap-2 mb-1">
              <ShieldAlert className="w-4 h-4 text-muted-foreground" />
              <p className="text-sm font-medium">Traveler check-in pings</p>
            </div>
            <p className="text-xs text-muted-foreground">Scheduled safety check-ins with escalation to managers.</p>
          </div>
          <div className="p-3 rounded-md border border-border">
            <div className="flex items-center gap-2 mb-1">
              <Heart className="w-4 h-4 text-muted-foreground" />
              <p className="text-sm font-medium">Travel insurance coordination</p>
            </div>
            <p className="text-xs text-muted-foreground">Attach policies per trip and surface claim contacts in-app.</p>
          </div>
        </div>
      </GlassPanel>


      {/* Empty State */}
      {filtered.length === 0 && (
        <GlassPanel className="p-12 flex flex-col items-center justify-center text-center space-y-4">
          <Users className="w-6 h-6 text-muted-foreground" />
          <div className="max-w-sm">
            <p className="font-medium text-foreground">
              {teamMembers.length === 0 ? "Invite teammates to see where everyone's traveling." : "No team members found"}
            </p>
            {teamMembers.length > 0 && (
              <p className="text-sm text-muted-foreground mt-1">
                Try adjusting your search or filter
              </p>
            )}
          </div>
          {teamMembers.length === 0 && (
            <Button onClick={() => toast.success("Invite link copied — share it with your team")}>
              <UserPlus className="w-4 h-4 mr-2" />
              Invite
            </Button>
          )}
        </GlassPanel>
      )}

      {/* Detail Panel */}
      <TeamMemberDetailPanel
        member={selectedMember}
        company={company}
        open={panelOpen}
        onClose={() => setPanelOpen(false)}
      />
    </div>
  );
}
