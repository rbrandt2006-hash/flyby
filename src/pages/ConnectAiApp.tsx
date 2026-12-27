import { useCallback, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { authedFetch } from "@/integrations/backend/client";
import flybyLogo from "@/assets/flybyLogo";

/**
 * "Let Claude read your Flyby trips?" — where an AI app's sign-in lands.
 *
 * The backend (api/mcp_auth.py) checked the app and sent the browser here with a
 * signed request after the '#'. Someone who isn't signed in goes through the
 * normal sign-in (or sign-up) first and comes back, so the request is kept for
 * this tab meanwhile. Nothing is shared until Allow is pressed.
 */

const STORAGE_KEY = "flyby_connect_request";

interface ConnectRequest {
  app: string;
  host: string;
  /** An app on the traveler's own computer, such as Claude Code. */
  local: boolean;
  /** What that app calls itself; nothing proves it. */
  says_it_is: string | null;
  account: string;
}

function takeRequest(): string | null {
  const fromLink = new URLSearchParams(window.location.hash.slice(1)).get("request");
  try {
    if (fromLink) sessionStorage.setItem(STORAGE_KEY, fromLink);
    return fromLink ?? sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return fromLink;
  }
}

function forgetRequest() {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
    // A new account may do its setup later; that shouldn't end on this page again.
    if (localStorage.getItem("flyby_post_onboarding_next") === "/connect-ai") {
      localStorage.removeItem("flyby_post_onboarding_next");
    }
  } catch { /* storage unavailable */ }
}

// Another site could show this page inside its own and trick someone into
// pressing Allow, so it only works as a page of its own.
const insideAnotherPage = window.top !== window.self;

export default function ConnectAiApp() {
  const { user, isGuest, signOut } = useAuth();
  const [request] = useState(takeRequest);
  const [details, setDetails] = useState<ConnectRequest | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [answering, setAnswering] = useState<"approve" | "deny" | null>(null);

  const signedIn = Boolean(user) && !isGuest;

  // Keep the request out of the address bar and the browser's history.
  useEffect(() => {
    if (window.location.hash) window.history.replaceState(window.history.state, "", window.location.pathname);
  }, []);

  const post = useCallback(async (action: "request" | "approve" | "deny") => {
    const response = await authedFetch(`/api/mcp/${action}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ request }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body?.message || "Flyby couldn't open this request. Start again from your AI app.");
    return body;
  }, [request]);

  useEffect(() => {
    if (!signedIn || !request || insideAnotherPage) return;
    let current = true;
    post("request").then(
      (body) => { if (current) { setDetails(body); setProblem(null); } },
      (error: Error) => { if (current) { forgetRequest(); setProblem(error.message); } },
    );
    return () => { current = false; };
  }, [signedIn, request, post]);

  const answer = async (action: "approve" | "deny") => {
    setAnswering(action);
    try {
      const { redirect_to: target } = await post(action);
      if (typeof target !== "string" || !/^https?:\/\//.test(target)) throw new Error("Flyby couldn't return to the app.");
      forgetRequest();
      window.location.assign(target);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : "Something went wrong. Start again from your AI app.");
      setAnswering(null);
    }
  };

  if (insideAnotherPage) {
    return <Shell><p className="text-sm">Open this page in its own tab to continue.</p></Shell>;
  }

  if (!request) {
    return (
      <Shell title="Connect an AI app">
        <p className="text-sm text-muted-foreground">
          There's nothing to allow yet. Start from your AI app: add Flyby there, and it opens this page for you.
        </p>
      </Shell>
    );
  }

  if (!user) return <Navigate to="/get-started?next=%2Fconnect-ai" replace />;

  if (isGuest) {
    return (
      <Shell title="Sign in to connect an AI app">
        <p className="text-sm text-muted-foreground">You're looking around as a guest, so there are no trips to share yet.</p>
        <Button className="w-full" onClick={() => void signOut()}>Sign in or create an account</Button>
      </Shell>
    );
  }

  if (problem) {
    return (
      <Shell title="Couldn't connect">
        <p className="text-sm text-muted-foreground" role="alert">{problem}</p>
      </Shell>
    );
  }

  if (!details) {
    return (
      <Shell>
        <div className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading…
        </div>
      </Shell>
    );
  }

  const name = details.local ? "this app" : details.app;

  return (
    <Shell title={details.local ? "Let an app on your computer read your Flyby trips?" : `Let ${details.app} read your Flyby trips?`}>
      <dl className="text-sm border-y border-border divide-y divide-border">
        <Row label="Flyby account">
          {details.account}
          <button
            type="button"
            className="ml-2 text-primary hover:underline disabled:opacity-50"
            disabled={answering !== null}
            onClick={() => void signOut()}
          >
            Switch
          </button>
        </Row>
        {details.says_it_is && <Row label="App says it is">{details.says_it_is}</Row>}
        <Row label="Sends you back to">{details.local ? "This computer" : details.host}</Row>
      </dl>

      <div className="text-sm space-y-1.5">
        <p className="font-medium">It can read</p>
        <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
          <li>Your trips: where, when, why, status and cost</li>
          <li>The flight and hotel on each trip</li>
          <li>Your travel preferences: home airport, airlines, hotels, seat, cabin and budget</li>
        </ul>
      </div>
      <p className="text-sm text-muted-foreground">
        It can't book, change or cancel anything, and it doesn't see confirmation codes, payment details,
        expenses or claims.
      </p>
      {details.local && (
        <p className="text-sm border border-warning/40 bg-warning/10 rounded-md p-3">
          Only allow this if you just started connecting Flyby from an app on this computer.
        </p>
      )}

      <div className="flex gap-2">
        <Button className="flex-1" disabled={answering !== null} onClick={() => void answer("approve")}>
          {answering === "approve" && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
          Allow
        </Button>
        <Button variant="outline" className="flex-1" disabled={answering !== null} onClick={() => void answer("deny")}>
          Cancel
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        What {name} reads is then handled under its own privacy terms. You can disconnect it any time in Flyby under
        Settings, Security &amp; Privacy.
      </p>
    </Shell>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-2">
      <dt className="text-muted-foreground shrink-0">{label}</dt>
      <dd className="text-right break-all">{children}</dd>
    </div>
  );
}

function Shell({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <main className="min-h-screen bg-background flex justify-center px-4 py-10 sm:py-20">
      <div className="w-full max-w-md space-y-5">
        <img src={flybyLogo.url} alt="Flyby" className="h-9" />
        {title && <h1 className="text-xl font-semibold">{title}</h1>}
        {children}
      </div>
    </main>
  );
}
