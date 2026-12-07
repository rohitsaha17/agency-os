"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { ArrowRight, Loader2, MailCheck, KeyRound } from "lucide-react";
import { AuthShell, authInputCls, authButtonCls, authLabelCls } from "@/components/auth/AuthShell";
import { BRAND } from "@/lib/brand";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [channel, setChannel] = useState<"email" | "admin" | null>(null);

  // Carry over the address typed on the sign-in screen, if any.
  useEffect(() => {
    const fromQuery = new URLSearchParams(window.location.search).get("email");
    if (fromQuery) setEmail(fromQuery);
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message || "Something went wrong");
      setChannel(data.channel === "email" ? "email" : "admin");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell>
      {channel ? (
        <div>
          <span className="kpi-icon !w-11 !h-11 !rounded-2xl"><MailCheck className="w-5 h-5" /></span>
          <h1 className="mt-6 text-2xl font-semibold tracking-tight text-white">
            {channel === "email" ? "Check your inbox" : "Your administrator has been told"}
          </h1>
          <p className="mt-3 text-sm text-slate-400 leading-relaxed">
            {channel === "email" ? (
              <>If <span className="text-slate-200">{email}</span> has an account, a reset link is on its way.
              It works once and expires in an hour. Check spam if it hasn&apos;t arrived in a few minutes.</>
            ) : (
              <>If <span className="text-slate-200">{email}</span> has an account, your {BRAND.company} administrators
              now have a notification to reset it. They&apos;ll share a temporary password with you directly —
              you&apos;ll choose your own the first time you use it.</>
            )}
          </p>
          <Link href="/login" className={`${authButtonCls} mt-7`}>
            Back to sign in <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      ) : (
        <>
          <span className="kpi-icon !w-11 !h-11 !rounded-2xl"><KeyRound className="w-5 h-5" /></span>
          <h1 className="mt-6 text-2xl font-semibold tracking-tight text-white">Forgot your password?</h1>
          <p className="mt-2 text-sm text-slate-400 leading-relaxed">
            Enter your work email and we&apos;ll help you get back in.
          </p>
          {error && (
            <p role="alert" className="mt-5 text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-xl px-3 py-2.5">
              {error}
            </p>
          )}
          <form onSubmit={submit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="fp-email" className={authLabelCls}>Work email</label>
              <input
                id="fp-email" type="email" required autoFocus value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={BRAND.id === "gloo" ? "name@gloo.ae" : "you@youragency.com"}
                className={authInputCls}
              />
            </div>
            <button type="submit" disabled={loading} className={authButtonCls}>
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <>Send reset help <ArrowRight className="w-4 h-4" /></>}
            </button>
          </form>
        </>
      )}
    </AuthShell>
  );
}
