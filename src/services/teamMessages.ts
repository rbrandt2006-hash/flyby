import { authedFetch } from "@/integrations/backend/client";

/**
 * Email a message to someone in your company. Flyby sends it to the address on
 * their account (never shown to you) with Reply-To set to you, so they answer
 * by replying and the conversation carries on in email.
 */
export async function messageTeammate(memberId: string, message: string): Promise<void> {
  let response: Response;
  try {
    response = await authedFetch(`/api/team/${encodeURIComponent(memberId)}/message`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message }),
    });
  } catch {
    throw new Error("Couldn't reach Flyby. Check your connection and try again.");
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body?.error || "The message couldn't be sent.");
}
