"use client";

/**
 * The first thing in the day, and nothing else until it is done.
 *
 * A full cover rather than a card on the dashboard, because a card is
 * something you can scroll past — and a board that says "3 people in" while
 * eleven are working is worse than no board. One button, once a day, and then
 * it is gone until tomorrow.
 *
 * Deliberately not a route. Sending people to /check-in would mean a redirect
 * on every page, a URL to bookmark past, and a way back into the app while
 * still un-checked-in. This renders over whatever they asked for, so they
 * land where they were going the moment they press it.
 *
 * It covers the UI, not the API. Attendance is a working agreement, not a
 * permission — somebody with the URL of an endpoint could still call it, and
 * that is fine. This exists so the morning has an obvious first step, not to
 * defend anything.
 */

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Sun, Loader2, ArrowRight } from "lucide-react";
import { broadcastChange } from "@/lib/live";
import { BRAND } from "@/lib/brand";

export function CheckInGate({ name }: { name: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /*
    Make the app underneath unreachable, not just covered: `inert` takes it
    out of tab order and pointer/assistive reach (so Tab can't walk into the
    sidebar behind this screen), and the body stops scrolling.
  */
  useEffect(() => {
    const app = document.querySelector<HTMLElement>(".app-canvas");
    app?.setAttribute("inert", "");
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      app?.removeAttribute("inert");
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  const first = name.trim().split(" ")[0];
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  const checkIn = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/hr/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => null);
        throw new Error(d?.error?.message ?? "Couldn't record that");
      }
      setDone(true);
      /*
        Two things have to hear about this, and refresh() only reaches one.

        The gate is decided on the server, so the page is re-rendered to learn
        it has gone — refresh() keeps them on the URL they asked for rather
        than bouncing them to the dashboard.

        But the dashboard's check-in card is a CLIENT component that mounted
        under the gate and asked /api/hr/today before any of this happened.
        A server refresh does not re-run its effect, so it sat there still
        saying "Start your day" to somebody who had just checked in. The
        broadcast is what tells it.
      */
      broadcastChange("attendance");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
      setBusy(false);
    }
  };

  return (
    <div
      /*
        Opaque on purpose, in both themes. The redesign's colour remap turns
        bg-gray-50 into a 3% tint, which left this screen see-through with the
        app showing underneath. bg-slate-950 is the solid chrome colour in every
        theme. z-[80] keeps it above the sidebar (z-30), app bar and drawer
        (z-40/50); only toasts, confirm dialogs and the support banner sit higher.
      */
      className="fixed inset-0 z-[80] overflow-y-auto bg-slate-950 text-slate-100"
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkin-heading"
    >
      <div className="auth-scene min-h-full flex items-center justify-center p-6">
        {/* eslint-disable-next-line @next/next/no-img-element -- decorative backdrop */}
        <img src={BRAND.loginArt} alt="" aria-hidden="true" className="auth-art" />
        <div className="auth-card glow-edge w-full max-w-sm rounded-[28px] p-7 sm:p-9 text-center rise">
          <div className="kpi-icon !w-14 !h-14 !rounded-2xl mx-auto mb-5">
            {done
              ? <CheckCircle2 className="w-7 h-7 text-emerald-400" />
              : <Sun className="w-7 h-7" />}
          </div>

          <h1 id="checkin-heading" className="text-2xl font-semibold tracking-tight text-white">
            {greeting}{first ? `, ${first}` : ""}
          </h1>
          <p className="text-sm text-slate-400 mt-2 leading-relaxed">
            {done
              ? "You're in. Opening your work…"
              : "Check in to start your day. Your team sees who's available, so this is worth the one tap."}
          </p>

          {!done && (
            <button
              type="button"
              onClick={checkIn}
              disabled={busy}
              autoFocus
              className="auth-cta mt-7 w-full flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold rounded-xl text-white transition disabled:opacity-60"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <>Check in <ArrowRight className="w-4 h-4" /></>}
            </button>
          )}

          {error && (
            <p role="alert" className="text-xs text-red-300 bg-red-500/10 border border-red-500/30 rounded-xl px-3 py-2.5 mt-4">
              {error}
            </p>
          )}

          <p className="text-[11px] text-slate-500 mt-6">
            A new day opens at 6am.
          </p>
        </div>
      </div>
    </div>
  );
}
