"use client";

import { useState } from "react";
import { ShieldAlert, LogOut, Loader2 } from "lucide-react";

/**
 * Always-visible reminder that this session was opened by platform support,
 * and that changes made here are recorded under the owner's name. Rendered
 * by the dashboard layout only when the signed support marker verifies.
 * Exiting signs out of the workspace and returns to the platform console.
 */
export function SupportBanner({ organization, asName }: { organization: string; asName: string }) {
  const [leaving, setLeaving] = useState(false);

  const exit = async () => {
    setLeaving(true);
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    window.location.href = "/admin";
  };

  return (
    <div
      role="status"
      className="fixed z-[90] left-1/2 -translate-x-1/2 bottom-[calc(env(safe-area-inset-bottom)+84px)] lg:bottom-5 max-w-[calc(100vw-24px)]"
    >
      <div className="flex items-center gap-3 rounded-full bg-amber-500 text-amber-950 shadow-lg shadow-black/30 pl-3.5 pr-1.5 py-1.5 text-xs font-medium">
        <ShieldAlert className="w-4 h-4 flex-shrink-0" />
        <span className="truncate">
          Support mode · <strong>{organization}</strong> as {asName}. Changes are recorded under their name.
        </span>
        <button
          onClick={exit}
          disabled={leaving}
          className="flex-shrink-0 inline-flex items-center gap-1 rounded-full bg-amber-950 text-amber-50 px-3 py-1 font-semibold hover:bg-black transition-colors disabled:opacity-60"
        >
          {leaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogOut className="w-3.5 h-3.5" />} Exit
        </button>
      </div>
    </div>
  );
}
