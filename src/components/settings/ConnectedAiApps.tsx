import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { authedFetch, backend } from "@/integrations/backend/client";
import { toast } from "sonner";

/**
 * AI apps allowed to read this account's trips (Claude, ChatGPT, Gemini), each
 * with a Disconnect button. Shows nothing until one is connected.
 */

interface Connection {
  id: string;
  app: string;
  host: string;
  connected_at: string | null;
  last_used_at: string | null;
}

function day(value: string | null): string | null {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export function ConnectedAiApps() {
  const [connections, setConnections] = useState<Connection[]>([]);
  const [removing, setRemoving] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!backend.getCurrentSession()) return;
    try {
      const response = await authedFetch("/api/mcp/connections");
      if (!response.ok) return;
      const body = await response.json();
      if (Array.isArray(body?.connections)) setConnections(body.connections);
    } catch { /* offline, or an older server: leave the list out */ }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const disconnect = async (connection: Connection) => {
    setRemoving(connection.id);
    try {
      const response = await authedFetch(`/api/mcp/connections/${encodeURIComponent(connection.id)}`, { method: "DELETE" });
      if (!response.ok && response.status !== 404) throw new Error();
      setConnections((list) => list.filter((c) => c.id !== connection.id));
      toast.success(`${connection.app} can't read your trips any more.`);
    } catch {
      toast.error(`Couldn't disconnect ${connection.app}. Try again.`);
    } finally {
      setRemoving(null);
    }
  };

  if (connections.length === 0) return null;

  return (
    <>
      <div>
        <p className="font-medium">Connected AI apps</p>
        <p className="text-sm text-muted-foreground">These can read your trips and travel preferences. They can't change anything.</p>
        <ul className="mt-3 divide-y divide-border border-t border-border">
          {connections.map((connection) => (
            <li key={connection.id} className="flex items-center justify-between gap-4 py-2.5">
              <div>
                <p className="text-sm font-medium">{connection.app}</p>
                <p className="text-xs text-muted-foreground">
                  {[
                    day(connection.connected_at) && `Connected ${day(connection.connected_at)}`,
                    day(connection.last_used_at) && `last used ${day(connection.last_used_at)}`,
                  ].filter(Boolean).join(", ")}
                </p>
              </div>
              <Button variant="outline" size="sm" disabled={removing !== null} onClick={() => void disconnect(connection)}>
                {removing === connection.id && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                Disconnect
              </Button>
            </li>
          ))}
        </ul>
      </div>
      <Separator />
    </>
  );
}
