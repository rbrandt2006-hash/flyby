import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { X, Share2, Check, Mail, AlertTriangle, Copy } from "lucide-react";
import { format, parseISO } from "date-fns";
import type { LocalTrip } from "@/hooks/useTrips";
import { useTeam } from "@/hooks/useTeam";
import { messageTeammate } from "@/services/teamMessages";
import { toast } from "sonner";

interface TripConflict {
  tripA: LocalTrip;
  tripB: LocalTrip;
  overlapStart: Date;
  overlapEnd: Date;
}

interface CalendarShareModalProps {
  open: boolean;
  onClose: () => void;
  trips: LocalTrip[];
  conflicts: TripConflict[];
  dateRange: string;
}

function day(iso: string) {
  try { return format(parseISO(iso), "EEE, MMM d"); } catch { return iso; }
}

/** The schedule as plain text: one line per trip, with the flight and hotel if asked. */
function scheduleText(trips: LocalTrip[], details: boolean) {
  if (!trips.length) return "No trips in this period.";
  return trips
    .slice()
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .map((t) => {
      const lines = [`• ${t.destination}: ${day(t.startDate)} – ${day(t.endDate)}${t.status === "confirmed" ? "" : ` (${t.status})`}`];
      if (details && t.flight?.airline) {
        lines.push(`   Flight: ${t.flight.airline}${t.flight.flightNumber ? ` ${t.flight.flightNumber}` : ""}`);
      }
      if (details && t.hotel?.name) lines.push(`   Hotel: ${t.hotel.name}`);
      return lines.join("\n");
    })
    .join("\n");
}

/**
 * Share your travel schedule: emailed to a teammate through Flyby (they reply
 * to your email), or copied to paste anywhere.
 */
export function CalendarShareModal({ 
  open, 
  onClose, 
  trips,
  conflicts,
  dateRange 
}: CalendarShareModalProps) {
  const { members } = useTeam();
  const teammates = useMemo(() => members.filter((m) => !m.isSelf), [members]);
  const [recipient, setRecipient] = useState<string>("");
  const [message, setMessage] = useState(() => {
    const conflictText = conflicts.length > 0
      ? `Conflicts: ${conflicts.length} overlapping trip(s) need attention.`
      : "Conflicts: none";
    return `Hi — here's my work travel schedule for ${dateRange}. Let me know if you want changes.\n\n${conflictText}`;
  });
  const [includeDetails, setIncludeDetails] = useState(true);
  const [includePending, setIncludePending] = useState(false);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  const fullText = (shared: LocalTrip[]) => `${message.trim()}\n\n${scheduleText(shared, includeDetails)}`;

  const handleSend = async (shared: LocalTrip[]) => {
    if (!recipient) {
      toast.error("Choose who to send it to");
      return;
    }
    setSending(true);
    try {
      await messageTeammate(recipient, fullText(shared));
      setSent(true);
      toast.success(`Schedule sent to ${teammates.find((m) => m.id === recipient)?.name ?? "your teammate"}`);
      setTimeout(() => { setSent(false); onClose(); }, 1200);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The schedule couldn't be sent.");
    } finally {
      setSending(false);
    }
  };

  const handleCopy = async (shared: LocalTrip[]) => {
    try {
      await navigator.clipboard.writeText(fullText(shared));
      toast.success("Schedule copied");
    } catch {
      toast.error("Couldn't copy. Select the message and copy it by hand.");
    }
  };

  const filteredTrips = includePending 
    ? trips 
    : trips.filter(t => t.approvalStatus !== "pending");

  if (!open) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 z-[60] bg-black/30 backdrop-blur-sm flex items-center justify-center p-4"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          onClick={e => e.stopPropagation()}
          className="bg-card rounded-xl border border-border shadow-xl w-full max-w-lg overflow-hidden"
        >
          {/* Header */}
          <div className="px-6 py-4 border-b border-border/40 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                <Share2 className="w-5 h-5 text-primary" />
              </div>
              <div>
                <h2 className="text-lg font-semibold text-foreground">Share your schedule</h2>
                <p className="text-sm text-muted-foreground">{dateRange}</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-lg hover:bg-muted transition-colors"
            >
              <X className="w-5 h-5 text-muted-foreground" />
            </button>
          </div>

          {/* Content */}
          <div className="p-6 space-y-5">
            {/* Who it goes to */}
            <div className="space-y-2">
              <Label htmlFor="share-recipient">Send to</Label>
              {teammates.length > 0 ? (
                <Select value={recipient} onValueChange={setRecipient}>
                  <SelectTrigger id="share-recipient">
                    <SelectValue placeholder="Choose a teammate…" />
                  </SelectTrigger>
                  <SelectContent className="z-[70]">
                    {teammates.map((m) => (
                      <SelectItem key={m.id} value={m.id}>
                        {m.name} <span className="text-muted-foreground">· {m.role}</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <p className="text-sm text-muted-foreground">
                  No teammates to send to yet. Join your company in Flyby (Team → Company) to share with them, or copy the
                  schedule below.
                </p>
              )}
              <p className="text-xs text-muted-foreground">It's emailed to them, and their reply comes to your email.</p>
            </div>

            {/* Message */}
            <div className="space-y-2">
              <Label>Message</Label>
              <Textarea
                value={message}
                onChange={e => setMessage(e.target.value)}
                rows={4}
                placeholder="Add a note…"
                className="resize-none"
              />
            </div>

            {/* Options */}
            <div className="space-y-3">
              <Label className="text-sm">Include</Label>
              
              <div className="flex items-center gap-2">
                <Checkbox
                  id="include-details"
                  checked={includeDetails}
                  onCheckedChange={(checked) => setIncludeDetails(!!checked)}
                />
                <label htmlFor="include-details" className="text-sm cursor-pointer">
                  Trip itinerary details (flight/hotel)
                </label>
              </div>

              <div className="flex items-center gap-2">
                <Checkbox
                  id="include-pending"
                  checked={includePending}
                  onCheckedChange={(checked) => setIncludePending(!!checked)}
                />
                <label htmlFor="include-pending" className="text-sm cursor-pointer">
                  Include pending approval trips
                </label>
              </div>
            </div>

            {/* Summary */}
            <div className="p-4 rounded-lg bg-muted/50 space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Trips to share:</span>
                <span className="font-medium">{filteredTrips.length}</span>
              </div>
              {conflicts.length > 0 && (
                <div className="flex items-center gap-2 text-sm text-destructive">
                  <AlertTriangle className="w-4 h-4" />
                  <span>{conflicts.length} conflict{conflicts.length !== 1 ? 's' : ''} mentioned in the note</span>
                </div>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="px-6 py-4 border-t border-border/40 bg-muted/30 flex items-center justify-end gap-3">
            <Button variant="ghost" onClick={() => void handleCopy(filteredTrips)} className="mr-auto gap-2">
              <Copy className="w-4 h-4" />
              Copy schedule
            </Button>
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={() => void handleSend(filteredTrips)} disabled={sending || !recipient}>
              {sending ? (
                <>
                  <div className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin mr-2" />
                  Sending...
                </>
              ) : sent ? (
                <>
                  <Check className="w-4 h-4 mr-2" />
                  Sent
                </>
              ) : (
                <>
                  <Mail className="w-4 h-4 mr-2" />
                  Send
                </>
              )}
            </Button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
