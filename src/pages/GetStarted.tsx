import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { motion } from "framer-motion";
import { ArrowRight, Loader2, Briefcase, User } from "lucide-react";
import { toast } from "sonner";
import flybyLogo from "@/assets/flybyLogo";
import { backend } from "@/integrations/backend/client";
import type { SignInChallenge } from "@/integrations/backend/types";

type Mode = "signup" | "signin";
type EmailMode = "work" | "personal";

export default function GetStarted() {
  const { signUp, signIn, verifySignInCode, signInAsGuest } = useAuth();
  const navigate = useNavigate();

  // Preserve ?next= (e.g. from the OAuth consent route) through sign-in / sign-up / guest.
  const nextParam = new URLSearchParams(window.location.search).get("next");
  const safeNext =
    nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : null;
  const postAuthTarget = safeNext ?? "/dashboard";

  const [mode, setMode] = useState<Mode>("signup");
  const [emailMode, setEmailMode] = useState<EmailMode>("work");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  // Google / Microsoft buttons appear only for providers the backend has set up.
  const [providers, setProviders] = useState<Array<"google" | "microsoft">>([]);
  // Two-step verification: set after a correct password, until the code is in.
  const [challenge, setChallenge] = useState<SignInChallenge | null>(null);
  const [code, setCode] = useState("");
  const [resending, setResending] = useState(false);
  const [redirecting, setRedirecting] = useState<"google" | "microsoft" | "staff" | null>(null);
  // The Flyby team's Google Workspace domain, when team sign-in is available.
  const [staffDomain, setStaffDomain] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    backend.auth.oauthSignInOptions().then(({ providers: list, staffDomain: domain }) => {
      if (!active) return;
      setProviders(list);
      setStaffDomain(domain);
    });
    return () => { active = false; };
  }, []);

  const handleProvider = (provider: "google" | "microsoft", staff = false) => {
    setRedirecting(staff ? "staff" : provider);
    // Remember where they were heading; the provider round-trip loses it.
    try {
      if (safeNext) sessionStorage.setItem("flyby_oauth_next", safeNext);
      else sessionStorage.removeItem("flyby_oauth_next");
    } catch { /* ignore */ }
    window.location.href = backend.auth.oauthSignInUrl(provider, { staff });
  };

  // @flybyai.net addresses are set up by a Flyby admin and only use team
  // sign-in; the email form isn't for them (the backend refuses them too).
  const isStaffEmail = !!staffDomain && email.trim().toLowerCase().endsWith(`@${staffDomain}`);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    if (isStaffEmail) {
      toast.error(`@${staffDomain} accounts sign in with “Flyby team? Sign in with your @${staffDomain} account”.`);
      return;
    }
    setLoading(true);
    try {
      if (mode === "signup") {
        if (!name.trim()) { toast.error("Please enter your name"); return; }
        const { error } = await signUp(email.trim(), password, name.trim());
        if (error) { toast.error(error.message); return; }
        try {
          localStorage.setItem("flyby_pending_onboarding", "true");
          localStorage.setItem("flyby_account_mode", emailMode);
          if (safeNext) localStorage.setItem("flyby_post_onboarding_next", safeNext);
        } catch { /* ignore */ }
        toast.success("Account created — let's set things up.");
        navigate("/onboarding", { replace: true });
      } else {
        const { error, mfa } = await signIn(email.trim(), password);
        if (mfa) { setChallenge(mfa); setCode(""); return; }
        if (error) { toast.error(error.message); return; }
        navigate(postAuthTarget, { replace: true });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challenge || loading) return;
    setLoading(true);
    try {
      const { error, expired } = await verifySignInCode(challenge.challenge, code.trim());
      if (error) {
        toast.error(error.message);
        if (expired) { setChallenge(null); setCode(""); }
        return;
      }
      navigate(postAuthTarget, { replace: true });
    } finally {
      setLoading(false);
    }
  };

  const handleResendCode = async () => {
    if (!challenge || resending) return;
    setResending(true);
    const { mfa, error } = await backend.auth.resendSignInCode(challenge.challenge);
    setResending(false);
    if (error || !mfa) { toast.error(error?.message ?? "Couldn't send a new code."); return; }
    setChallenge(mfa);
    setCode("");
    toast.success("New code sent");
  };

  const handleGuest = () => {
    signInAsGuest();
    navigate(postAuthTarget, { replace: true });
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background px-6 py-10">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="w-full max-w-sm"
      >
        <div className="flex flex-col items-center mb-8">
          <img src={flybyLogo.url} alt="Flyby AI" className="h-16 w-auto mb-6" />
          <h1 className="text-2xl font-bold tracking-tight text-center">
            {mode === "signup" ? "Create your Flyby AI account" : "Welcome back"}
          </h1>
          <p className="text-sm text-muted-foreground mt-1.5 text-center">
            {mode === "signup" ? "Corporate travel, without the chaos." : "Sign in to continue."}
          </p>
        </div>

        {providers.length > 0 && (
          <>
            <div className="space-y-2.5">
              {providers.map((provider) => (
                <Button
                  key={provider}
                  type="button"
                  variant="outline"
                  size="lg"
                  className="w-full gap-2.5"
                  disabled={redirecting !== null}
                  onClick={() => handleProvider(provider)}
                >
                  {redirecting === provider
                    ? <Loader2 className="w-4 h-4 animate-spin" />
                    : provider === "google" ? <GoogleMark /> : <MicrosoftMark />}
                  Continue with {provider === "google" ? "Google" : "Microsoft"}
                </Button>
              ))}
              {staffDomain && providers.includes("google") && (
                <button
                  type="button"
                  className="flex w-full items-center justify-center gap-2 pt-1 text-sm text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
                  disabled={redirecting !== null}
                  onClick={() => handleProvider("google", true)}
                >
                  {redirecting === "staff" && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    Flyby team?{" "}
                    <span className="font-medium text-foreground underline-offset-4 hover:underline">
                      Sign in with your @{staffDomain} account
                    </span>
                  </span>
                </button>
              )}
            </div>
            <div className="relative my-5">
              <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-border" /></div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-background px-2 text-muted-foreground">or use email</span>
              </div>
            </div>
          </>
        )}

        {challenge ? (
          <form onSubmit={handleVerifyCode} className="space-y-4">
            <div className="rounded-lg border border-border bg-muted/30 p-4 text-sm">
              <p className="font-medium text-foreground">Enter your verification code</p>
              <p className="text-muted-foreground mt-1">
                {challenge.channel === "sms"
                  ? `We texted a 6-digit code to ${challenge.sentTo ?? "your phone"}.`
                  : challenge.channel === "email"
                    ? `We emailed a 6-digit code to ${challenge.sentTo ?? "you"}.`
                    : "Your 6-digit code is in the backend console (development server)."}
                {" "}It works for 10 minutes.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="code">Code</Label>
              <Input
                id="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="123456"
                required
                autoFocus
                className="tracking-[0.4em] text-lg font-semibold"
              />
            </div>
            <Button type="submit" className="w-full gap-2" size="lg" disabled={loading || code.length !== 6}>
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <>Verify and sign in <ArrowRight className="w-4 h-4" /></>}
            </Button>
            <div className="flex items-center justify-between text-sm">
              <button type="button" onClick={handleResendCode} disabled={resending}
                className="text-muted-foreground hover:text-foreground hover:underline disabled:opacity-50">
                {resending ? "Sending…" : "Send a new code"}
              </button>
              <button type="button" onClick={() => { setChallenge(null); setCode(""); }}
                className="text-muted-foreground hover:text-foreground hover:underline">
                Use a different account
              </button>
            </div>
          </form>
        ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "signup" && (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="name">Full name</Label>
                <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Alex Rivera" required autoFocus />
              </div>

              <div className="space-y-1.5">
                <Label>Account type</Label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setEmailMode("work")}
                    className={`flex items-center gap-2 rounded-lg border-2 px-3 py-2.5 text-sm transition-all ${emailMode === "work" ? "border-primary bg-primary/5" : "border-border hover:border-primary/40"}`}
                  >
                    <Briefcase className="w-4 h-4" />
                    <span>Work email</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEmailMode("personal")}
                    className={`flex items-center gap-2 rounded-lg border-2 px-3 py-2.5 text-sm transition-all ${emailMode === "personal" ? "border-primary bg-primary/5" : "border-border hover:border-primary/40"}`}
                  >
                    <User className="w-4 h-4" />
                    <span>Personal</span>
                  </button>
                </div>
                <p className="text-xs text-muted-foreground">
                  {emailMode === "work" ? "Business mode. Join your company with its code in Settings once you're in." : "Solo traveler mode — perfect for personal trips."}
                </p>
              </div>
            </>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="email">{mode === "signup" && emailMode === "work" ? "Work email" : "Email"}</Label>
            <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" required />
            {isStaffEmail && (
              <div role="status" className="rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
                @{staffDomain} accounts are set up by a Flyby admin and don't use this form.{" "}
                <button
                  type="button"
                  onClick={() => handleProvider("google", true)}
                  disabled={redirecting !== null}
                  className="font-medium text-foreground underline-offset-4 hover:underline"
                >
                  Sign in with your @{staffDomain} account
                </button>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
            <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" required minLength={6} />
            {mode === "signin" && (
              <button
                type="button"
                onClick={() => navigate("/forgot-password")}
                className="text-xs text-muted-foreground hover:text-foreground hover:underline"
              >
                Forgot password?
              </button>
            )}
          </div>

          <Button type="submit" className="w-full gap-2" size="lg" disabled={loading || isStaffEmail}>
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <>
              {mode === "signup" ? "Create account" : "Sign in"}
              <ArrowRight className="w-4 h-4" />
            </>}
          </Button>
        </form>
        )}

        <div className="text-center mt-5">
          <button
            type="button"
            onClick={() => setMode(mode === "signup" ? "signin" : "signup")}
            className="text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            {mode === "signup" ? "Already have an account? Sign in" : "New here? Create an account"}
          </button>
        </div>

        <div className="relative my-6">
          <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-border" /></div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-background px-2 text-muted-foreground">or</span>
          </div>
        </div>

        <Button variant="outline" className="w-full" onClick={handleGuest}>
          Continue as guest
        </Button>
      </motion.div>
    </div>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
    </svg>
  );
}

function MicrosoftMark() {
  return (
    <svg viewBox="0 0 21 21" className="w-4 h-4" aria-hidden="true">
      <rect x="1" y="1" width="9" height="9" fill="#F25022" />
      <rect x="11" y="1" width="9" height="9" fill="#7FBA00" />
      <rect x="1" y="11" width="9" height="9" fill="#00A4EF" />
      <rect x="11" y="11" width="9" height="9" fill="#FFB900" />
    </svg>
  );
}
