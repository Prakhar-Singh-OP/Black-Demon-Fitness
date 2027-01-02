import React, { useState, useEffect } from "react";
import { startAuthentication } from "@simplewebauthn/browser";
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Fingerprint,
  KeyRound,
  Upload,
  UserPlus,
  ShieldCheck,
} from "lucide-react";
import { BrandLogo } from "@/src/components/brand/Logo";
import { Button, Card, FieldLabel, Input } from "@/src/components/ui/Primitives";
import { apiRequest, setAuthTokens } from "@/src/lib/api";
import type { AuthStatus, GymState, PublicRoute } from "@/src/types";

type AuthMode = "login" | "setup" | "invite";

function PasswordStrengthMeter({ password }: { password: string }) {
  if (!password) return null;
  const hasLen = password.length >= 12;
  const hasMix = /[a-z]/.test(password) && /[A-Z]/.test(password);
  const hasNumSym = /\d/.test(password) || /[^A-Za-z0-9]/.test(password);
  const score = (hasLen ? 1 : 0) + (hasMix ? 1 : 0) + (hasNumSym ? 1 : 0);
  const label = score === 3 ? "Strong password" : score === 2 ? "Good — add one more check" : "Needs stronger mix";
  const barColor = score === 3 ? "bg-[#22C55E]" : score === 2 ? "bg-[#F59E0B]" : "bg-[#E32636]";
  const widthCls = score === 3 ? "w-full" : score === 2 ? "w-2/3" : "w-1/3";
  return (
    <div className="mt-2 space-y-1.5" aria-live="polite">
      <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden">
        <div className={`h-full ${widthCls} ${barColor} transition-all duration-200`} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#A1A1AA]">
        <span>{label}</span>
        <span>
          {hasLen ? "✓" : "○"} 12+ chars · {hasMix ? "✓" : "○"} upper/lower · {hasNumSym ? "✓" : "○"} number/symbol
        </span>
      </div>
    </div>
  );
}

export function AuthPage({
  authStatus,
  inviteCodeFromUrl,
  googleError,
  onAuthenticated,
  onBackPublic,
}: {
  authStatus: AuthStatus;
  inviteCodeFromUrl?: string;
  googleError?: string;
  onAuthenticated: () => Promise<void>;
  onBackPublic: (route: PublicRoute) => void;
}) {
  const initialMode: AuthMode = authStatus.setupRequired
    ? "setup"
    : inviteCodeFromUrl
      ? "invite"
      : "login";

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [gymName, setGymName] = useState("Black Demon Fitness");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [inviteCode, setInviteCode] = useState(inviteCodeFromUrl || "");
  const [setupToken, setSetupToken] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [backupState, setBackupState] = useState<GymState | null>(null);
  const [backupFileName, setBackupFileName] = useState("");
  const [loading, setLoading] = useState(false);
  const [passkeyLoading, setPasskeyLoading] = useState(false);
  const [error, setError] = useState(googleError || "");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (authStatus.setupRequired) setMode("setup");
    else if (inviteCodeFromUrl) {
      setMode("invite");
      setInviteCode(inviteCodeFromUrl);
    }
  }, [authStatus.setupRequired, inviteCodeFromUrl]);

  const googleEnabled = Boolean(authStatus.integrations?.google?.enabled);

  const handleBackupUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const stateCandidate = parsed?.state || parsed;
      if (!stateCandidate || typeof stateCandidate !== "object") {
        throw new Error("Invalid backup file format.");
      }
      setBackupState(stateCandidate as GymState);
      setBackupFileName(file.name);
      setNotice(`Backup loaded: ${file.name}`);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read backup file.");
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");
    setLoading(true);
    try {
      const res = await apiRequest<{ sessionToken?: string; csrf?: string }>("/api/login", {
        method: "POST",
        body: {
          name: name.trim(),
          phone: mobile.trim(),
          email: email.trim(),
          password,
        },
      });
      setAuthTokens({ sessionToken: res.sessionToken, csrfToken: res.csrf });
      await onAuthenticated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");
    setLoading(true);
    try {
      const res = await apiRequest<{ sessionToken?: string; csrf?: string }>("/api/setup", {
        method: "POST",
        body: {
          gymName,
          name: name.trim(),
          phone: mobile.trim(),
          email: email.trim(),
          password,
          ...(authStatus.setupTokenRequired ? { setupToken: setupToken.trim() } : {}),
          ...(backupState ? { state: backupState } : {}),
        },
      });
      setAuthTokens({ sessionToken: res.sessionToken, csrfToken: res.csrf });
      await onAuthenticated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Setup failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleInviteAccept = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");
    setLoading(true);
    try {
      const res = await apiRequest<{ sessionToken?: string; csrf?: string }>("/api/invites/accept", {
        method: "POST",
        body: {
          token: inviteCode.trim(),
          name: name.trim() || undefined,
          phone: mobile.trim(),
          password,
        },
      });
      setAuthTokens({ sessionToken: res.sessionToken, csrfToken: res.csrf });
      await onAuthenticated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not accept invitation.");
    } finally {
      setLoading(false);
    }
  };

  const handlePasskeyLogin = async () => {
    setError("");
    setNotice("");
    setPasskeyLoading(true);
    try {
      const options = await apiRequest<Parameters<typeof startAuthentication>[0]["optionsJSON"]>(
        "/api/auth/webauthn/login/options",
        {
          method: "POST",
          body: email.trim() ? { email: email.trim() } : {},
        },
      );
      const assertion = await startAuthentication({ optionsJSON: options });
      const verifyRes = await apiRequest<{ sessionToken?: string; csrf?: string }>(
        "/api/auth/webauthn/login/verify",
        {
          method: "POST",
          body: { credential: assertion },
        },
      );
      setAuthTokens({ sessionToken: verifyRes.sessionToken, csrfToken: verifyRes.csrf });
      await onAuthenticated();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Passkey sign-in failed.";
      if (!msg.toLowerCase().includes("abort") && !msg.toLowerCase().includes("cancel")) {
        setError(msg);
      }
    } finally {
      setPasskeyLoading(false);
    }
  };

  const handleGoogleSignIn = () => {
    const query = mode === "invite" && inviteCode.trim() ? `?invite=${encodeURIComponent(inviteCode.trim())}` : "";
    window.location.href = `/auth/google${query}`;
  };

  return (
    <div className="min-h-screen bg-[#090909] flex flex-col justify-center px-4 py-8 sm:py-12 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] relative overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_60%_45%_at_50%_0%,rgba(227,38,54,0.16),transparent_70%)] pointer-events-none" />
      <div
        aria-hidden="true"
        className="pointer-events-none hidden sm:block absolute top-16 left-10 lg:left-28 h-24 w-24 rounded-3xl floating-glass-prism -rotate-12 animate-glass-float-slow opacity-70"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none hidden sm:block bottom-20 right-10 lg:right-28 h-20 w-20 rounded-full floating-glass-prism animate-glass-float-reverse opacity-65 absolute"
      />

      <div className="relative z-10 mx-auto w-full max-w-md">
        <div className="mb-5 sm:mb-6 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onBackPublic("/")}
            className="inline-flex items-center gap-2 min-h-[40px] px-1 text-xs font-medium text-[#A1A1AA] hover:text-white cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Website
          </button>
          <span className="inline-flex items-center gap-1.5 text-[11px] text-[#71717A] whitespace-nowrap">
            <ShieldCheck className="h-3.5 w-3.5 text-[#E32636]" />
            Protected Access
          </span>
        </div>

        <Card elevated padding="p-5 sm:p-8" className="liquid-glass-elevated">
          <div className="mb-6">
            <BrandLogo size="md" subtitle={mode === "setup" ? "First-Time Gym Setup" : "Private Workspace"} />
            <h1 className="mt-6 font-display text-3xl font-bold uppercase tracking-wide text-white">
              {mode === "setup"
                ? "Initialize Admin Account"
                : mode === "invite"
                  ? "Accept Invitation"
                  : "Sign In to Dashboard"}
            </h1>
            <p className="mt-1.5 text-sm text-[#A1A1AA]">
              {mode === "setup"
                ? "Create the owner administrator account for your gym."
                : mode === "invite"
                  ? "Enter your 48-hour invitation code to activate your account."
                  : "Use your password, Google account, or a registered device passkey."}
            </p>
          </div>

          {!authStatus.setupRequired ? (
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl neu-inset mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError("");
                }}
                className={`min-h-[40px] py-2 rounded-lg text-xs font-semibold uppercase tracking-wider cursor-pointer transition-colors ${
                  mode === "login" ? "bg-[#242424] text-white" : "text-[#A1A1AA] hover:text-white"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("invite");
                  setError("");
                }}
                className={`min-h-[40px] py-2 rounded-lg text-xs font-semibold uppercase tracking-wider cursor-pointer transition-colors ${
                  mode === "invite" ? "bg-[#242424] text-white" : "text-[#A1A1AA] hover:text-white"
                }`}
              >
                Use Invite
              </button>
            </div>
          ) : null}

          {error ? (
            <div className="mb-4 rounded-xl bg-[#2A1113] border border-[#6E1B24] px-4 py-3 text-xs text-[#FCA5A5] leading-relaxed">
              {error}
            </div>
          ) : null}
          {notice ? (
            <div className="mb-4 rounded-xl bg-[#102617] border border-[#1E5631] px-4 py-3 text-xs text-[#86EFAC]">
              {notice}
            </div>
          ) : null}

          {mode === "setup" ? (
            <form onSubmit={handleSetup} className="space-y-4">
              {authStatus.setupBlockedUnconfigured ? (
                <div className="rounded-xl bg-[#2A1113] border border-[#6E1B24] px-4 py-3 text-xs text-[#FCA5A5] leading-relaxed">
                  First-time setup is locked until <strong className="text-white">SETUP_TOKEN</strong> is set in your server environment variables.
                </div>
              ) : null}
              {authStatus.setupTokenRequired ? (
                <div>
                  <FieldLabel htmlFor="setup-token" hint="From server environment">
                    Setup Token
                  </FieldLabel>
                  <Input
                    id="setup-token"
                    type="password"
                    required
                    autoComplete="one-time-code"
                    value={setupToken}
                    onChange={(e) => setSetupToken(e.target.value)}
                    placeholder="Paste SETUP_TOKEN"
                  />
                </div>
              ) : null}
              <div>
                <FieldLabel htmlFor="setup-gym">Gym Name</FieldLabel>
                <Input
                  id="setup-gym"
                  required
                  value={gymName}
                  onChange={(e) => setGymName(e.target.value)}
                />
              </div>
              <div>
                <FieldLabel htmlFor="setup-name">Owner Name</FieldLabel>
                <Input
                  id="setup-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your full name"
                />
              </div>
              <div>
                <FieldLabel htmlFor="setup-mobile">Mobile Number</FieldLabel>
                <Input
                  id="setup-mobile"
                  type="tel"
                  required
                  autoComplete="tel"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="98765 43210"
                />
              </div>
              <div>
                <FieldLabel htmlFor="setup-email">Admin Email</FieldLabel>
                <Input
                  id="setup-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="owner@yourgym.com"
                />
              </div>
              <div>
                <FieldLabel htmlFor="setup-password" hint="Min 12 characters">
                  Password
                </FieldLabel>
                <div className="relative">
                  <Input
                    id="setup-password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={12}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create a strong password"
                    className="pr-11"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#A1A1AA] hover:text-white cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <PasswordStrengthMeter password={password} />
              </div>

              <div className="neu-inset p-3.5">
                <label className="flex items-center justify-between gap-3 cursor-pointer text-xs text-[#D4D4D8]">
                  <span className="inline-flex items-center gap-2">
                    <Upload className="h-4 w-4 text-[#E32636]" />
                    {backupFileName || "Import JSON backup (optional)"}
                  </span>
                  <span className="text-[#E32636] font-medium">Browse</span>
                  <input type="file" accept=".json,application/json" onChange={handleBackupUpload} className="sr-only" />
                </label>
              </div>

              <Button variant="primary" size="lg" type="submit" disabled={loading} className="w-full">
                {loading ? "Initializing..." : "Create Gym Workspace"}
              </Button>
            </form>
          ) : null}

          {mode === "login" ? (
            <>
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <FieldLabel htmlFor="login-name">Name</FieldLabel>
                  <Input
                    id="login-name"
                    type="text"
                    required
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your full name"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="login-mobile">Mobile</FieldLabel>
                  <Input
                    id="login-mobile"
                    type="tel"
                    required
                    autoComplete="tel"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder="10-digit mobile number"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="login-email">Email</FieldLabel>
                  <Input
                    id="login-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@yourgym.com"
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="login-password">Email-Password</FieldLabel>
                  <div className="relative">
                    <Input
                      id="login-password"
                      type={showPassword ? "text" : "password"}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your email password"
                      className="pr-11"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#A1A1AA] hover:text-white cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                <Button variant="primary" size="lg" type="submit" disabled={loading} className="w-full">
                  <KeyRound className="h-4 w-4" />
                  {loading ? "Signing In..." : "Login"}
                </Button>
              </form>

              <div className="my-5 flex items-center gap-3 text-[11px] uppercase tracking-widest text-[#71717A]">
                <span className="h-px flex-1 bg-[#292929]" />
                <span>Or Continue With</span>
                <span className="h-px flex-1 bg-[#292929]" />
              </div>

              <div className="space-y-2.5">
                <Button
                  variant="secondary"
                  className="w-full"
                  onClick={handlePasskeyLogin}
                  disabled={passkeyLoading}
                >
                  <Fingerprint className="h-4 w-4 text-[#E32636]" />
                  {passkeyLoading ? "Waiting for Device..." : "Sign In with Passkey / Biometrics"}
                </Button>
                {googleEnabled ? (
                  <Button variant="secondary" className="w-full" onClick={handleGoogleSignIn}>
                    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
                      <path
                        fill="#EA4335"
                        d="M12 10.2v3.9h5.4c-.2 1.3-1.6 3.8-5.4 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z"
                      />
                    </svg>
                    Continue with Google
                  </Button>
                ) : (
                  <div className="text-center text-[11px] text-[#71717A] pt-1">
                    Google Sign-In activates automatically when OAuth credentials are configured on the server.
                  </div>
                )}
              </div>
            </>
          ) : null}

          {mode === "invite" ? (
            <form onSubmit={handleInviteAccept} className="space-y-4">
              <div>
                <FieldLabel htmlFor="inv-code">Invitation Code</FieldLabel>
                <Input
                  id="inv-code"
                  required
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value)}
                  placeholder="Paste code from invite link"
                  className="font-mono-num"
                />
              </div>
              <div>
                <FieldLabel htmlFor="inv-name" hint="Optional override">
                  Display Name
                </FieldLabel>
                <Input
                  id="inv-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your full name"
                />
              </div>
              <div>
                <FieldLabel htmlFor="inv-mobile">Mobile Number</FieldLabel>
                <Input
                  id="inv-mobile"
                  type="tel"
                  required
                  autoComplete="tel"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="98765 43210"
                />
              </div>
              <div>
                <FieldLabel htmlFor="inv-password" hint="Min 12 characters">
                  Set Password
                </FieldLabel>
                <div className="relative">
                  <Input
                    id="inv-password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={12}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create a strong password"
                    className="pr-11"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#A1A1AA] hover:text-white cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <PasswordStrengthMeter password={password} />
              </div>
              <Button variant="primary" size="lg" type="submit" disabled={loading} className="w-full">
                <UserPlus className="h-4 w-4" />
                {loading ? "Activating..." : "Activate Account"}
              </Button>
              {googleEnabled ? (
                <Button variant="secondary" className="w-full" onClick={handleGoogleSignIn}>
                  Accept Invite with Google
                </Button>
              ) : null}
            </form>
          ) : null}
        </Card>
      </div>
    </div>
  );
}
