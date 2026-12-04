/** Formatting shared by the Team row and the teammate panel. */

/** "2026-12-07T17:40:00" (airport local time) as "Mon, Dec 7 · 5:40 PM", without shifting time zones. */
export function formatFlightTime(iso: string | null | undefined): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(iso || "");
  if (!match) return "";
  const [, y, mo, d, h, mi] = match;
  const day = new Date(Number(y), Number(mo) - 1, Number(d));
  const date = day.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  if (h === undefined) return date;
  const hour = Number(h);
  return `${date} · ${hour % 12 || 12}:${mi} ${hour < 12 ? "AM" : "PM"}`;
}

/** How a reported flight status should read: good, a problem, or neither. */
export function flightStatusTone(status: string | null | undefined): "good" | "bad" | "neutral" {
  const text = (status || "").toLowerCase();
  if (!text) return "neutral";
  if (/on time|landed|arrived/.test(text)) return "good";
  if (/delay|cancel|chang|divert/.test(text)) return "bad";
  return "neutral";
}

export function formatMoney(amount: number, currency = "USD", cents = false): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency", currency, minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0,
    }).format(amount);
  } catch {
    return `$${Math.round(amount).toLocaleString("en-US")}`;
  }
}
