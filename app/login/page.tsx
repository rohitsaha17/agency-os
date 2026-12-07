"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowRight, Loader2, Users, FolderKanban, FileText,
  Receipt, HardDrive, MessageSquare, ListChecks, BadgeCheck,
  CalendarDays, Camera, Lock,
} from "lucide-react";
import { BrandLogo, BrandLogoFull } from "@/components/ui/BrandLogo";
import { BRAND } from "@/lib/brand";
import { DevelopedBy } from "@/components/ui/DevelopedBy";

/*
  Two audiences. The Vibrnd deployment is a product with agencies signing up;
  the Gloo deployment is one company's internal portal — no sign-up, no trial,
  copy written for the team that works there.
*/
const PORTAL = BRAND.id === "gloo";

const COPY = PORTAL
  ? {
      eyebrow: `${BRAND.company} · Internal team portal`,
      headline: "Collective force",
      accent: "of creativity.",
      lede: `The ${BRAND.company} studio's workspace — briefs, content plans, shoots, approvals, files and team chat for every brand we craft, in one flow.`,
      cardTitle: "Team sign in",
      cardLede: `Use your ${BRAND.company} work email.`,
      placeholder: "name@gloo.ae",
      footer: "Internal use only",
      features: [
        { icon: ListChecks,    label: "My day",           desc: "Your tasks, deadlines and check-in" },
        { icon: BadgeCheck,    label: "Approvals",        desc: "Submit work, review, request changes" },
        { icon: CalendarDays,  label: "Content calendar", desc: "Every client's plan, month by month" },
        { icon: Camera,        label: "Shoot diary",      desc: "Who's on which shoot, and when" },
        { icon: HardDrive,     label: "Files & reviews",  desc: "Brand assets and creative rounds" },
        { icon: MessageSquare, label: "Team chat",        desc: "Per-project and per-client channels" },
      ],
    }
  : {
      eyebrow: "The studio operating system",
      headline: "Run your agency",
      accent: "on one flow.",
      lede: "Clients, projects, tasks, quotes, invoices, receipts, files and team chat — connected end to end, built for creative studios.",
      cardTitle: "Welcome back",
      cardLede: "Sign in with the email your workspace was set up with.",
      placeholder: "you@youragency.com",
      footer: null,
      features: [
        { icon: Users,         label: "Client CRM",          desc: "Contacts, brand assets, tax info" },
        { icon: FolderKanban,  label: "Projects & Tasks",    desc: "Kanban, lists, hierarchies" },
        { icon: FileText,      label: "Quotes → Invoices",   desc: "One flow from proposal to payment" },
        { icon: Receipt,       label: "Expenses & Receipts", desc: "Track every rupee in and out" },
        { icon: HardDrive,     label: "Files & Reviews",     desc: "Frame.io-style asset approval" },
        { icon: MessageSquare, label: "Team Chat",           desc: "Per-project and per-client channels" },
      ],
    };

/*
  "rotate" is the step after signing in with a password an admin reset for
  you. You are genuinely signed in by then — the cookie is set, the password
  you typed was correct — but somebody else has seen that password, so it is
  spent and this is where it gets replaced.
*/
type Phase = "email" | "password" | "setup" | "rotate";

export default function LoginPage() {
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>("email");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  // Held only for the length of the rotate step: change-password wants the
  // current password, and the current password is the temporary one that was
  // just typed.
  const [tempPassword, setTempPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /**
   * Remember the email on this device so a returning user lands on the
   * password step with it already filled — the session cookie is already
   * long-lived, so this is the "don't make me retype who I am" convenience,
   * not a security control. Email only, never the password.
   */
  const REMEMBER_KEY = "vsf:login:email";
  const [remember, setRemember] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(REMEMBER_KEY);
      if (saved) { setEmail(saved); setRemember(true); }
    } catch { /* private window or storage blocked — fine */ }
  }, []);

  const persistRemember = (value: string) => {
    try {
      if (remember && value.trim()) localStorage.setItem(REMEMBER_KEY, value.trim());
      else localStorage.removeItem(REMEMBER_KEY);
    } catch { /* ignore */ }
  };

  const errMsg = (data: unknown) => {
    const e = (data as { error?: unknown })?.error;
    return typeof e === "string" ? e : (e as { message?: string })?.message;
  };

  const goNext = (needsOnboarding: boolean) => {
    router.push(needsOnboarding ? "/onboarding" : "/");
    router.refresh();
  };

  // Phase 1 — identify the account and branch to password / setup.
  const submitEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(errMsg(data) || "Login failed");
      // Email is recognised — honour the Remember-me choice for next time.
      persistRemember(email);
      // First-password setup no longer happens from the login screen (QA-001):
      // it requires the single-use token from an invite link, so every
      // recognised account is prompted for a password here.
      setPhase("password");
      setLoading(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
      setLoading(false);
    }
  };

  // Phase 2a — verify an existing password.
  const submitPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(errMsg(data) || "Login failed");
      // Platform operator (app owner / maintenance) → the platform console.
      if (data.platformOperator) {
        router.push(data.redirect || "/admin");
        return;
      }
      if (data.mustChangePassword) {
        setTempPassword(password);
        setPassword("");
        setConfirm("");
        setPhase("rotate");
        setLoading(false);
        return;
      }
      goNext(!!data.needsOnboarding);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
      setLoading(false);
    }
  };

  // Phase 2c — replace a password an admin reset. The session already exists,
  // so this is the ordinary change-password endpoint, which is also what
  // clears the flag.
  const submitRotate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) { setError("Password must be at least 8 characters"); return; }
    if (password !== confirm) { setError("Passwords do not match"); return; }
    if (password === tempPassword) {
      setError("Choose something other than the temporary password you were given.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: tempPassword, newPassword: password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(errMsg(data) || "Could not set your new password");
      setTempPassword("");
      goNext(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setLoading(false);
    }
  };

  // Phase 2b — set the initial password for a first-time / legacy account.
  const submitSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) { setError("Password must be at least 8 characters"); return; }
    if (password !== confirm) { setError("Passwords do not match"); return; }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/set-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(errMsg(data) || "Could not set password");
      goNext(!!data.needsOnboarding);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setLoading(false);
    }
  };

  const backToEmail = () => {
    setPhase("email");
    setPassword("");
    setConfirm("");
    setError(null);
  };

  const inputCls =
    "w-full px-4 py-3 text-sm rounded-xl bg-white/[0.04] border border-white/10 text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/60 focus:border-indigo-500";
  const btnCls =
    "auth-cta w-full flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold rounded-xl text-white transition disabled:opacity-60";
  const labelCls = "block text-xs font-medium text-slate-400 mb-1.5";

  return (
    <div className="auth-scene bg-slate-950 min-h-screen text-slate-100 flex flex-col lg:flex-row">
      {/* eslint-disable-next-line @next/next/no-img-element -- decorative backdrop */}
      <img src={BRAND.loginArt} alt="" aria-hidden="true" className="auth-art" />

      {/* ── Left: the pitch ── */}
      <div className="relative flex-1 flex flex-col justify-between p-6 sm:p-12 lg:p-16">
        <div className="flex items-center gap-3 text-white">
          {BRAND.id === "gloo" ? (
            <>
              <BrandLogoFull tone="onDark" className="h-9 w-auto" />
              <span className="pl-3 border-l border-white/15 text-[10px] font-semibold tracking-[0.25em] uppercase text-slate-400">
                {BRAND.product}
              </span>
            </>
          ) : (
            <>
              <BrandLogo className="w-10 h-10" />
              <div className="leading-tight">
                <p className="text-xl font-bold tracking-tight">{BRAND.company}</p>
                <p className="text-[10px] font-medium tracking-[0.25em] uppercase text-slate-400">{BRAND.product}</p>
              </div>
            </>
          )}
        </div>

        <div className="max-w-xl pt-10 pb-2 sm:py-12 lg:py-0">
          <p className="page-eyebrow rise">{COPY.eyebrow}</p>
          <h1 className="mt-4 text-4xl sm:text-[56px] font-semibold tracking-tight leading-[1.04] text-white rise rise-1">
            {COPY.headline}
            <span className="block auth-gradient-text">{COPY.accent}</span>
          </h1>
          <p className="mt-6 text-slate-400 text-base sm:text-lg leading-relaxed max-w-md rise rise-2">
            {COPY.lede}
          </p>

          <div className="mt-10 hidden sm:grid grid-cols-2 gap-2.5 rise rise-3">
            {COPY.features.map(({ icon: Icon, label, desc }) => (
              <div key={label} className="auth-feature flex items-start gap-3 rounded-2xl px-4 py-3">
                <span className="kpi-icon !w-8 !h-8 !rounded-lg flex-shrink-0"><Icon className="w-4 h-4" /></span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-100">{label}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="hidden lg:inline-flex self-start items-center gap-4 text-xs text-slate-400 rounded-full bg-black/50 backdrop-blur-md border border-white/[0.06] px-4 py-1.5">
          <span>© {new Date().getFullYear()} {BRAND.company} · {BRAND.product}{COPY.footer ? ` · ${COPY.footer}` : ""}</span>
          <DevelopedBy tone="dark" />
        </div>
      </div>

      {/* ── Right: sign-in card ── */}
      <div className="relative flex items-center justify-center p-4 pb-10 sm:p-12 lg:w-[540px]">
        <div className="auth-card glow-edge w-full max-w-[420px] rounded-[28px] p-7 sm:p-9 rise rise-2">
          <span className="kpi-icon !w-11 !h-11 !rounded-2xl"><BrandLogo className="w-6 h-6" /></span>
          <h2 className="mt-6 text-2xl font-semibold tracking-tight text-white">
            {phase === "setup" ? "Set your password" : phase === "rotate" ? "Choose a new password" : COPY.cardTitle}
          </h2>
          <p className="mt-2 text-sm text-slate-400">
            {phase === "email" && COPY.cardLede}
            {phase === "password" && (
              <>Signing in as <span className="text-slate-200 font-medium">{email}</span>.</>
            )}
            {phase === "rotate" && (
              <>Your password was reset by an admin. Pick one only you know.</>
            )}
            {phase === "setup" && (
              <>First time in? Create a password for <span className="text-slate-200 font-medium">{email}</span> to secure your account.</>
            )}
          </p>

          {error && (
            <p role="alert" className="mt-5 text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-xl px-3 py-2.5">
              {error}
            </p>
          )}

          {/* Phase 1 — email */}
          {phase === "email" && (
            <form onSubmit={submitEmail} className="mt-6 space-y-4">
              <div>
                <label htmlFor="email" className={labelCls}>Work email</label>
                <input
                  id="email" type="email" required autoFocus value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={COPY.placeholder}
                  className={inputCls}
                />
              </div>
              <div className="flex items-center justify-between gap-3">
              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => { setRemember(e.target.checked); if (!e.target.checked) { try { localStorage.removeItem(REMEMBER_KEY); } catch { /* ignore */ } } }}
                  className="w-4 h-4 rounded"
                />
                <span className="text-xs text-slate-400">Remember me</span>
              </label>
              <Link href="/forgot-password" className="text-xs text-slate-400 hover:text-white transition-colors whitespace-nowrap">
                Forgot password?
              </Link>
              </div>
              <button type="submit" disabled={loading} className={btnCls}>
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <>Continue <ArrowRight className="w-4 h-4" /></>}
              </button>
            </form>
          )}

          {/* Phase 2a — existing password */}
          {phase === "password" && (
            <form onSubmit={submitPassword} className="mt-6 space-y-4">
              <div>
                <label htmlFor="password" className={labelCls}>Password</label>
                <input
                  id="password" type="password" required autoFocus value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Your password"
                  className={inputCls}
                />
              </div>
              <button type="submit" disabled={loading} className={btnCls}>
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <>Sign in <ArrowRight className="w-4 h-4" /></>}
              </button>
              <div className="flex items-center justify-between text-xs">
                <button type="button" onClick={backToEmail} className="text-slate-500 hover:text-slate-300 transition-colors">
                  Use a different email
                </button>
                <Link href={`/forgot-password?email=${encodeURIComponent(email.trim())}`} className="text-slate-400 hover:text-white transition-colors">
                  Forgot password?
                </Link>
              </div>
            </form>
          )}

          {/* Phase 2b — set initial password */}
          {phase === "setup" && (
            <form onSubmit={submitSetup} className="mt-6 space-y-4">
              <div>
                <label htmlFor="new-password" className={labelCls}>New password</label>
                <input
                  id="new-password" type="password" required autoFocus value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  className={inputCls}
                />
              </div>
              <div>
                <label htmlFor="confirm-password" className={labelCls}>Confirm password</label>
                <input
                  id="confirm-password" type="password" required value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="Re-enter your password"
                  className={inputCls}
                />
              </div>
              <button type="submit" disabled={loading} className={btnCls}>
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <>Set password &amp; continue <ArrowRight className="w-4 h-4" /></>}
              </button>
              <button type="button" onClick={backToEmail} className="w-full text-center text-xs text-slate-500 hover:text-slate-300 transition-colors">
                Use a different email
              </button>
            </form>
          )}

          {phase === "rotate" && (
            <form onSubmit={submitRotate} className="mt-6 space-y-4">
              <div>
                <label htmlFor="rotate-password" className={labelCls}>New password</label>
                <input
                  id="rotate-password" type="password" required autoFocus value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  className={inputCls}
                />
              </div>
              <div>
                <label htmlFor="rotate-confirm" className={labelCls}>Confirm password</label>
                <input
                  id="rotate-confirm" type="password" required value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="Re-enter your password"
                  className={inputCls}
                />
              </div>
              <button type="submit" disabled={loading} className={btnCls}>
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <>Save &amp; continue <ArrowRight className="w-4 h-4" /></>}
              </button>
              {/* No "use a different email" here on purpose: they are already
                  signed in, and the only way out of this step is through it. */}
            </form>
          )}

          {phase === "email" && PORTAL && (
            <div className="mt-8 pt-6 border-t border-white/[0.08]">
              <p className="text-xs text-slate-500 leading-relaxed">
                New to the team, or can&apos;t find your account? Accounts are created by {BRAND.company} administrators.
              </p>
              <Link
                href="/request-access"
                className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:opacity-80 transition-opacity"
              >
                Request access from an administrator <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <p className="mt-5 flex items-center gap-1.5 text-[11px] text-slate-500">
                <Lock className="w-3 h-3" /> For authorised {BRAND.company} team members only.
              </p>
            </div>
          )}

          {phase === "email" && !PORTAL && (
            <div className="mt-8 pt-6 border-t border-white/[0.08]">
              <p className="text-xs text-slate-500 leading-relaxed">
                New agency? Workspaces are created by the {BRAND.company} team — once
                yours is set up, sign in here with your owner email to complete
                onboarding.
              </p>
              <a
                href="/request-access"
                className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:opacity-80 transition-opacity"
              >
                Contact us to start a free trial <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </div>
          )}
        </div>
        <DevelopedBy tone="dark" className="lg:hidden absolute bottom-3 left-1/2 -translate-x-1/2" />
      </div>
    </div>
  );
}
