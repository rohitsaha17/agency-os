"use client";

import { Glyph } from "@/components/ui/Glyph";
import { useState, useEffect, useCallback, useRef, useLayoutEffect } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { CheckCheck } from "lucide-react";
import { useNotifications, patchNotifications, type NotificationItem } from "@/lib/useNotifications";

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/**
 * Sidebar notification bell: unread badge + dropdown listing recent
 * notifications. Polls /api/notifications on the same 60s cadence the
 * sidebar already uses for message unread counts.
 */
export function NotificationBell({ align = "left" }: { align?: "left" | "right" }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  /*
    The panel is portalled to <body> and positioned from the bell. The desktop
    sidebar's glass rail is overflow-hidden (and its backdrop-filter traps
    fixed children), so a panel rendered in place was clipped to the rail's
    256px — the bell counted notifications nobody could open.
  */
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const PANEL_W = 320;

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const r = rootRef.current?.getBoundingClientRect();
      if (!r) return;
      const want = align === "right" ? r.right - PANEL_W : r.left;
      const left = Math.max(8, Math.min(want, window.innerWidth - PANEL_W - 8));
      setPos({ top: r.bottom + 8, left });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, align]);
  // Shared across every mounted bell — the sidebar renders three of them.
  const { items, unreadCount } = useNotifications();

  /* Close on outside click */
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      const t = e.target as Node;
      if (rootRef.current?.contains(t) || panelRef.current?.contains(t)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  const markRead = useCallback(
    async (n: NotificationItem) => {
      if (!n.readAt) {
        patchNotifications((s) => ({
          items: s.items.map((x) => (x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x)),
          unreadCount: Math.max(0, s.unreadCount - 1),
        }));
        try { await fetch(`/api/notifications/${n.id}/read`, { method: "PATCH" }); } catch { /* ignore */ }
      }
    },
    [],
  );

  const markAllRead = useCallback(async () => {
    patchNotifications((s) => ({
      items: s.items.map((x) => (x.readAt ? x : { ...x, readAt: new Date().toISOString() })),
      unreadCount: 0,
    }));
    try { await fetch("/api/notifications/read-all", { method: "POST" }); } catch { /* ignore */ }
  }, []);

  /**
   * Open what a notification points at.
   *
   * Every notification — an assignment included — links straight to the thing
   * it is about (a task opens its drawer via `?task=<id>`). An unanswered
   * assignment shows its Accept / Not-available banner at the top of that
   * drawer (see AcceptanceBanner), so the person reads the full task and then
   * decides, rather than accepting a title-and-summary popup blind. One place
   * to answer it, with all the context, instead of a decision split across a
   * modal here and the work over there.
   */
  const follow = useCallback((n: NotificationItem) => {
    if (!n.link) return;
    setOpen(false);
    router.push(n.link);
  }, [router]);

  return (
    <div ref={rootRef} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="relative p-2 rounded-xl text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors"
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"}
      >
        <Glyph name="notifications" className="w-[18px] h-[18px]" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] flex items-center justify-center px-1 text-[10px] font-semibold leading-none text-white bg-indigo-500 rounded-full ring-2 ring-surface">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && pos && createPortal(
        <div
          ref={panelRef}
          style={{ top: pos.top, left: pos.left, width: PANEL_W, maxHeight: `min(420px, calc(100vh - ${pos.top + 12}px))` }}
          className="fixed flex flex-col rounded-2xl bg-white shadow-2xl border border-gray-200 z-[70] overflow-hidden backdrop-blur-xl"
        >
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-gray-100">
            <span className="text-sm font-semibold text-gray-900">Notifications</span>
            <div className="flex items-center gap-3">
              {unreadCount > 0 && (
                <button
                  onClick={markAllRead}
                  className="flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Mark all read
                </button>
              )}
              <button
                onClick={() => { setOpen(false); router.push("/notifications"); }}
                className="text-xs font-medium text-gray-500 hover:underline"
              >
                View all
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto">
            {items.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-gray-400">
                Nothing here yet — you&apos;ll see task updates and mentions.
              </p>
            ) : (
              <ul className="divide-y divide-gray-100">
                {items.map((n) => (
                  <li key={n.id}>
                    <button
                      onClick={() => { markRead(n); follow(n); }}
                      className={`w-full text-left px-4 py-3 hover:bg-gray-50 transition-colors ${
                        n.readAt ? "opacity-70" : ""
                      }`}
                    >
                      <span className="flex items-start gap-2.5">
                        {!n.readAt && (
                          <span className="w-2 h-2 rounded-full bg-indigo-500 flex-shrink-0 mt-1.5" />
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block text-[13px] font-medium text-gray-900 leading-snug">
                            {n.title}
                          </span>
                          {n.body && (
                            <span className="block text-xs text-gray-500 mt-0.5 leading-snug">
                              {n.body}
                            </span>
                          )}
                          <span className="block text-[11px] text-gray-400 mt-1">
                            {timeAgo(n.createdAt)}
                          </span>
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
