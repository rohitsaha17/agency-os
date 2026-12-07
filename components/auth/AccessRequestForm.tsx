"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Loader2, CheckCircle2, UserPlus } from "lucide-react";
import { AuthShell, authInputCls, authButtonCls, authLabelCls } from "@/components/auth/AuthShell";
import { BRAND } from "@/lib/brand";

/**
 * Internal-portal version of /request-access: a team member without an
 * account asks the workspace administrators for one. Nothing is created —
 * the admins are notified and add the person from People › Staff.
 */
export function AccessRequestForm() {
  const [form, setForm] = useState({ name: "", email: "", team: "", reason: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!form.name.trim() || !form.email.trim()) {
      setError("Please add your name and work email.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/access-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message || "Could not send your request");
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell>
      {done ? (
        <div>
          <span className="kpi-icon !w-11 !h-11 !rounded-2xl"><CheckCircle2 className="w-5 h-5" /></span>
          <h1 className="mt-6 text-2xl font-semibold tracking-tight text-white">Request sent</h1>
          <p className="mt-3 text-sm text-slate-400 leading-relaxed">
            Thanks, {form.name.split(" ")[0]}. Your {BRAND.company} administrators have been notified. Once
            they&apos;ve added you, you&apos;ll get your sign-in details from them — then sign in
            with <span className="text-slate-200">{form.email}</span>.
          </p>
          <Link href="/login" className={`${authButtonCls} mt-7`}>
            Back to sign in <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      ) : (
        <>
          <span className="kpi-icon !w-11 !h-11 !rounded-2xl"><UserPlus className="w-5 h-5" /></span>
          <h1 className="mt-6 text-2xl font-semibold tracking-tight text-white">Request access</h1>
          <p className="mt-2 text-sm text-slate-400 leading-relaxed">
            {BRAND.fullName} is for the {BRAND.company} team. Accounts are created by an
            administrator — send a request and they&apos;ll set you up.
          </p>
          {error && (
            <p role="alert" className="mt-5 text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-xl px-3 py-2.5">
              {error}
            </p>
          )}
          <form onSubmit={submit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="ar-name" className={authLabelCls}>Full name *</label>
              <input id="ar-name" className={authInputCls} value={form.name} autoFocus
                onChange={(e) => set("name", e.target.value)} placeholder="Your name" />
            </div>
            <div>
              <label htmlFor="ar-email" className={authLabelCls}>Work email *</label>
              <input id="ar-email" type="email" className={authInputCls} value={form.email}
                onChange={(e) => set("email", e.target.value)} placeholder="name@gloo.ae" />
            </div>
            <div>
              <label htmlFor="ar-team" className={authLabelCls}>Team / role</label>
              <input id="ar-team" className={authInputCls} value={form.team}
                onChange={(e) => set("team", e.target.value)} placeholder="e.g. Social media, Video, Design" />
            </div>
            <div>
              <label htmlFor="ar-reason" className={authLabelCls}>Note for the admin (optional)</label>
              <textarea id="ar-reason" className={`${authInputCls} min-h-[76px] resize-y`} value={form.reason}
                onChange={(e) => set("reason", e.target.value)} placeholder="Who you report to, or anything that helps" />
            </div>
            <button type="submit" disabled={loading} className={authButtonCls}>
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <>Send request <ArrowRight className="w-4 h-4" /></>}
            </button>
          </form>
        </>
      )}
    </AuthShell>
  );
}
