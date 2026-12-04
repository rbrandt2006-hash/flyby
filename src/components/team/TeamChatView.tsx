import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Loader2, Mail, Send } from "lucide-react";
import { toast } from "sonner";
import type { TeamMember } from "./TeamMemberCard";
import { messageTeammate } from "@/services/teamMessages";

interface SentMessage {
  id: string;
  text: string;
  time: string;
}

// What you've sent each teammate this session, so the tab still shows it after switching tabs.
const sentStore = new Map<string, SentMessage[]>();

interface TeamChatViewProps {
  member: TeamMember;
}

/**
 * Message a teammate. It's delivered by email (their address stays private),
 * and their reply comes back to your email.
 */
export function TeamChatView({ member }: TeamChatViewProps) {
  const first = member.name.split(" ")[0] || member.name;
  const [sent, setSent] = useState<SentMessage[]>(() => sentStore.get(member.id) ?? []);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const send = async () => {
    const text = input.trim();
    if (!text || sending) return;
    setSending(true);
    try {
      await messageTeammate(member.id, text);
      const entry = {
        id: `${Date.now()}`,
        text,
        time: new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }),
      };
      const next = [...sent, entry];
      sentStore.set(member.id, next);
      setSent(next);
      setInput("");
      toast.success(`Sent to ${first}`);
      requestAnimationFrame(() => scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight }));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The message couldn't be sent.");
    } finally {
      setSending(false);
    }
  };

  if (member.isSelf) {
    return (
      <div className="flex-1 flex items-center justify-center px-8 text-center text-sm text-muted-foreground">
        This is you.
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-6 py-3 space-y-3">
        <div className="flex items-start gap-2.5 rounded-xl bg-muted/40 p-3 text-xs text-muted-foreground">
          <Mail className="w-4 h-4 shrink-0 mt-0.5" />
          <p>
            Your message goes to {first}'s email. Their address stays private, and when they reply it comes
            to your email.
          </p>
        </div>
        {sent.map((m) => (
          <div key={m.id} className="flex flex-col items-end">
            <div className="max-w-[85%] rounded-2xl rounded-br-md bg-primary text-primary-foreground px-3.5 py-2 text-sm whitespace-pre-wrap break-words">
              {m.text}
            </div>
            <span className="text-[10px] text-muted-foreground mt-1">Emailed · {m.time}</span>
          </div>
        ))}
      </div>
      <div className="px-4 pb-3 pt-2 border-t border-border/20">
        <div className="flex items-end gap-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); }
            }}
            rows={2}
            maxLength={4000}
            placeholder={`Message ${first}…`}
            aria-label={`Message ${member.name}`}
            className="flex-1 resize-none rounded-xl border border-border/50 bg-background/60 px-3 py-2 text-sm outline-none focus:border-primary/40"
          />
          <Button size="icon" className="h-10 w-10 rounded-xl" onClick={() => void send()} disabled={!input.trim() || sending} aria-label="Send">
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          </Button>
        </div>
      </div>
    </div>
  );
}
