"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useCurrentUser } from "@/lib/useCurrentUser";
import { can, isLimitedAccess, limitedAccessAllows, type Capability } from "@/lib/permissions";
import { RoleBlocks } from "@/components/dashboard/RoleBlocks";
import { MyTasksCard } from "@/components/dashboard/MyTasksCard";
import { CheckInCard } from "@/components/hr/CheckInCard";
import { CelebrationsCard } from "@/components/dashboard/CelebrationsCard";
import { HolidaysCard } from "@/components/dashboard/HolidaysCard";
import { Sparkline, AreaTrend, Donut } from "@/components/dashboard/charts";
import { formatMoney } from "@/lib/money";
import { BRAND } from "@/lib/brand";
import { Glyph } from "@/components/ui/Glyph";
import {
  AlertCircle, Clock, CheckCircle2, Ban, HardDrive, ArrowRight, ArrowUpRight, ArrowDownRight, RefreshCw, ChevronRight, Zap, MessageSquare, Upload,
} from "lucide-react";

// ── Types ─────────────────────────────────────────────────────

interface DashboardStats {
  activeProjects: number;
  totalProjects: number;
  overdueTasksCount: number;
  blockedTasksCount: number;
  filesInReview: number;
  activeClients: number;
  completionRate: number;
  monthCompletionRate: number;
  completedThisMonth: number;
  expensesThisMonth?: number | null; // absent when the caller lacks financials.view
  expenseCount: number;
  pendingExpenses: number;
}

interface TaskStats {
  todo: number; inProgress: number; inReview: number;
  done: number; blocked: number; total: number;
}

interface UrgentItem {
  type: string; id: string; title: string;
  subtitle: string; link: string;
  severity: "high" | "medium" | "low";
  daysOverdue?: number;
}

interface ProjectHealth {
  id: string; name: string; status: string;
  client: { id: string; name: string } | null;
  progress: number; total: number; done: number;
  blocked: number; overdue: number;
  daysLeft: number | null; risk: "red" | "amber" | "green";
  endDate: string | null;
}

interface DeadlineTask {
  id: string; title: string; dueDate: string;
  priority: string; status: string;
  project: { id: string; name: string } | null;
}

interface DeadlineProject {
  id: string; name: string; endDate: string; status: string;
  client: { id: string; name: string } | null;
}

interface FeedItem {
  type: string; id: string; title: string;
  subtitle: string; time: string; link: string;
}

/** One week of the 12-week trend. `revenue` only for financials.view. */
interface TrendWeek {
  week: string; created: number; completed: number; revenue?: number;
}

interface DashboardData {
  generatedAt: string;
  currency?: string;
  stats: DashboardStats;
  taskStats: TaskStats;
  urgentItems: UrgentItem[];
  projectHealth: ProjectHealth[];
  upcomingDeadlines: { tasks: DeadlineTask[]; projects: DeadlineProject[] };
  recentActivity: FeedItem[];
  trend?: TrendWeek[];
}

// ── Helpers ───────────────────────────────────────────────────

function fmt(n: number, currency = "USD") {
  // Compact notation keeps the correct currency symbol (₹1.2L stays ₹, not $)
  return formatMoney(n, currency, {
    compact: n >= 1_000,
    precision: n >= 1_000 ? 1 : 0,
  });
}

function timeAgo(d: string) {
  const diff = Date.now() - new Date(d).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

/** "2026-11-16" → "Nov 16", read as a calendar date (no timezone shift). */
function weekLabel(iso: string) {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

/** Percent change, or null when there is no base to compare against. */
function change(now: number, before: number): number | null {
  if (before === 0) return now === 0 ? 0 : null;
  return Math.round(((now - before) / before) * 100);
}

// ── Building blocks ───────────────────────────────────────────

function Delta({ value, invert = false }: { value: number | null; invert?: boolean }) {
  if (value === null) return null;
  const good = invert ? value < 0 : value > 0;
  const cls = value === 0 ? "delta-flat" : good ? "delta-up" : "delta-down";
  const Icon = value >= 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={`delta ${cls}`}>
      {value !== 0 && <Icon className="w-3 h-3" aria-hidden="true" />}
      {value > 0 ? "+" : ""}{value}%
    </span>
  );
}

function Kpi({
  icon, label, value, sub, href, delta, danger = false, children, className = "",
}: {
  icon: React.ReactNode; label: string; value: string | number; sub?: string;
  href?: string; delta?: React.ReactNode; danger?: boolean;
  children?: React.ReactNode; className?: string;
}) {
  const body = (
    <>
      <div className="relative flex items-start justify-between gap-3">
        <div className={`kpi-icon ${danger ? "kpi-icon-danger" : ""}`}>{icon}</div>
        {delta}
      </div>
      <p className="relative mt-4 text-[13px] font-medium text-gray-500">{label}</p>
      <p className="relative font-display text-[28px] leading-tight font-semibold text-gray-900 tabular-nums truncate">{value}</p>
      {sub && <p className="relative text-xs text-gray-400 mt-0.5 truncate">{sub}</p>}
      <div className="relative mt-3 h-9">{children}</div>
    </>
  );
  const cls = `kpi ${danger ? "kpi-danger" : ""} ${className}`;
  return href ? <Link href={href} className={`${cls} block`}>{body}</Link> : <div className={cls}>{body}</div>;
}

function DashPanel({
  title, subtitle, icon, action, children, className = "", bodyClass = "",
}: {
  title: string; subtitle?: string; icon?: React.ReactNode;
  action?: { label: string; href: string } | React.ReactNode;
  children: React.ReactNode; className?: string; bodyClass?: string;
}) {
  const link = action && typeof action === "object" && "href" in (action as object)
    ? (action as { label: string; href: string })
    : null;
  return (
    <section className={`dash-panel ${className}`}>
      <header className="dash-panel-head">
        {icon && <span className="kpi-icon !w-9 !h-9 !rounded-xl" aria-hidden="true">{icon}</span>}
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-semibold text-gray-900 truncate">{title}</h2>
          {subtitle && <p className="text-xs text-gray-400 mt-0.5 truncate">{subtitle}</p>}
        </div>
        {link ? (
          <Link href={link.href} className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700 flex-shrink-0">
            {link.label} <ArrowRight className="w-3 h-3" aria-hidden="true" />
          </Link>
        ) : (action as React.ReactNode)}
      </header>
      <div className={bodyClass}>{children}</div>
    </section>
  );
}

function NeedsAttention({ items }: { items: UrgentItem[] }) {
  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center text-center px-6 py-12">
        <div className="sev-tile !w-14 !h-14 !rounded-2xl" style={{ color: "var(--ok)", background: "var(--ok-bg)", boxShadow: "inset 0 0 0 1px var(--ok-line), 0 10px 30px -10px rgba(16,185,129,.6)" }}>
          <CheckCircle2 className="w-7 h-7" />
        </div>
        <p className="mt-4 text-sm font-semibold text-gray-900">All clear</p>
        <p className="text-xs text-gray-400 mt-1">Nothing overdue, blocked or waiting on review.</p>
      </div>
    );
  }
  const ICON = {
    high: <AlertCircle className="w-4 h-4" />,
    medium: <Clock className="w-4 h-4" />,
    low: <Zap className="w-4 h-4" />,
  };
  const TYPE_LABELS: Record<string, string> = {
    task_overdue: "Overdue",
    task_blocked: "Blocked",
    files_review: "In review",
  };
  return (
    <ul className="px-2 pb-2 max-h-[318px] overflow-y-auto">
      {items.map((item, idx) => (
        <li key={`${item.type}-${item.id}-${idx}`}>
          <Link href={item.link} className="attn-row flex items-center gap-3 rounded-2xl px-3 py-2.5">
            <span className={`sev-tile sev-${item.severity}`}>{ICON[item.severity]}</span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-gray-900 truncate">{item.title}</p>
              <p className="text-xs text-gray-400 truncate">
                <span className={`font-semibold ${item.severity === "high" ? "text-red-600" : item.severity === "medium" ? "text-amber-600" : "text-sky-600"}`}>
                  {TYPE_LABELS[item.type] ?? item.type}
                </span>
                {" · "}{item.subtitle}
              </p>
            </div>
            <ChevronRight className="w-4 h-4 text-gray-300 flex-shrink-0" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

const PROJECT_STATUS: Record<string, { label: string; cls: string }> = {
  ACTIVE: { label: "Active", cls: "pill-accent" },
  ON_HOLD: { label: "On hold", cls: "pill-warn" },
  COMPLETED: { label: "Completed", cls: "pill-ok" },
  DRAFT: { label: "Draft", cls: "pill-muted" },
  CANCELLED: { label: "Cancelled", cls: "pill-muted" },
};

function ProjectsTable({ projects }: { projects: ProjectHealth[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="dash-table min-w-[680px]">
        <thead>
          <tr>
            <th>Project</th>
            <th>Status</th>
            <th className="w-[32%]">Progress</th>
            <th>Tasks</th>
            <th className="text-right">Timeline</th>
          </tr>
        </thead>
        <tbody>
          {projects.map((p) => {
            const st = PROJECT_STATUS[p.status] ?? { label: p.status.replace(/_/g, " ").toLowerCase(), cls: "pill-muted" };
            const fill = p.risk === "red" ? "bar-fill-danger" : p.risk === "amber" ? "bar-fill-warn" : "";
            return (
              <tr key={p.id}>
                <td>
                  <Link href={`/projects/${p.id}`} className="flex items-center gap-3 min-w-0 group">
                    <span
                      className={`w-2 h-2 rounded-full flex-shrink-0 ${p.risk === "red" ? "bg-red-500" : p.risk === "amber" ? "bg-amber-400" : "bg-emerald-500"}`}
                      style={{ boxShadow: `0 0 8px ${p.risk === "red" ? "#f43f5e" : p.risk === "amber" ? "#f59e0b" : "#10b981"}` }}
                      aria-label={p.risk === "red" ? "Critical" : p.risk === "amber" ? "At risk" : "On track"}
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-gray-900 truncate group-hover:text-indigo-600 transition-colors">{p.name}</span>
                      <span className="block text-xs text-gray-400 truncate">{p.client?.name ?? "No client"}</span>
                    </span>
                  </Link>
                </td>
                <td><span className={`chip ${st.cls}`}>{st.label}</span></td>
                <td>
                  <div className="flex items-center gap-3">
                    <div className="bar-track flex-1"><div className={`bar-fill ${fill}`} style={{ width: `${Math.min(100, Math.max(0, p.progress))}%` }} /></div>
                    <span className="text-xs font-semibold text-gray-700 tabular-nums w-9 text-right">{p.progress}%</span>
                  </div>
                </td>
                <td>
                  <span className="text-sm text-gray-700 tabular-nums">{p.done}<span className="text-gray-400">/{p.total}</span></span>
                  {(p.blocked > 0 || p.overdue > 0) && (
                    <span className="ml-2 inline-flex items-center gap-1 text-[11px] font-medium text-red-600">
                      {p.blocked > 0 && <><Ban className="w-3 h-3" />{p.blocked}</>}
                      {p.overdue > 0 && <><AlertCircle className="w-3 h-3 ml-1" />{p.overdue}</>}
                    </span>
                  )}
                </td>
                <td className="text-right whitespace-nowrap">
                  {p.daysLeft === null ? (
                    <span className="text-xs text-gray-400">No end date</span>
                  ) : (
                    <span className={`text-xs font-medium ${p.daysLeft < 0 ? "text-red-600" : p.daysLeft <= 3 ? "text-amber-600" : "text-gray-500"}`}>
                      {p.daysLeft < 0 ? `${Math.abs(p.daysLeft)}d overdue` : p.daysLeft === 0 ? "Due today" : `${p.daysLeft}d left`}
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function TaskMix({ stats }: { stats: TaskStats }) {
  const segs = [
    { label: "Done", value: stats.done, color: "#10b981" },
    { label: "In progress", value: stats.inProgress, color: "rgb(var(--accent-rgb))" },
    { label: "In review", value: stats.inReview, color: "#f59e0b" },
    { label: "To do", value: stats.todo, color: "var(--ui-text-fainter)" },
    { label: "Blocked", value: stats.blocked, color: "#f43f5e" },
  ];
  const rate = stats.total > 0 ? Math.round((stats.done / stats.total) * 100) : 0;
  return (
    <div className="px-5 sm:px-6 pb-6 flex flex-col sm:flex-row xl:flex-col 2xl:flex-row items-center gap-6">
      <Donut segments={segs}>
        <span className="font-display text-3xl font-semibold text-gray-900 tabular-nums">{rate}%</span>
        <span className="text-[11px] text-gray-400 mt-0.5">complete</span>
      </Donut>
      <ul className="w-full flex-1 space-y-2.5">
        {segs.map((s) => (
          <li key={s.label} className="flex items-center gap-2.5 text-sm">
            <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: s.color, boxShadow: `0 0 8px ${s.color}` }} />
            <span className="text-gray-600 flex-1">{s.label}</span>
            <span className="font-semibold text-gray-900 tabular-nums">{s.value}</span>
            <span className="text-xs text-gray-400 tabular-nums w-9 text-right">
              {stats.total > 0 ? Math.round((s.value / stats.total) * 100) : 0}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Ring({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex flex-col items-center gap-2">
      <Donut segments={[{ label, value: Math.min(100, value), color: "rgb(var(--accent-rgb))" }, { label: "rest", value: 100 - Math.min(100, value), color: "transparent" }]} size={76} thickness={7}>
        <span className="font-display text-sm font-semibold text-gray-900 tabular-nums">{value}%</span>
      </Donut>
      <span className="text-[11px] text-gray-500 font-medium text-center leading-tight">{label}</span>
    </div>
  );
}

function ActivityTimeline({ items }: { items: FeedItem[] }) {
  if (items.length === 0) {
    return <p className="px-6 pb-6 text-sm text-gray-400">No recent activity yet.</p>;
  }
  const ICONS: Record<string, React.ReactNode> = {
    task_completed: <CheckCircle2 className="w-4 h-4 text-emerald-500" />,
    file_uploaded: <Upload className="w-4 h-4 text-sky-500" />,
    comment_added: <MessageSquare className="w-4 h-4 text-indigo-500" />,
  };
  return (
    <ul className="timeline px-4 sm:px-5 pb-4">
      {items.map((item, i) => (
        <li key={`${item.id}-${i}`}>
          <Link href={item.link} className="attn-row flex items-start gap-3 rounded-2xl px-1 py-2">
            <span className="timeline-node">{ICONS[item.type] ?? <Zap className="w-4 h-4 text-gray-400" />}</span>
            <div className="min-w-0 flex-1 pt-0.5">
              <p className="text-sm font-medium text-gray-900 truncate">{item.title}</p>
              <p className="text-xs text-gray-400 truncate">{item.subtitle}</p>
            </div>
            <span className="text-[11px] text-gray-400 flex-shrink-0 pt-1 tabular-nums">{timeAgo(item.time)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

// ── Quick actions ─────────────────────────────────────────────

type QuickAction = { label: string; href: string; icon: React.ReactNode; need: Capability | null };

/**
 * Shortcuts to the things this person can actually do.
 *
 * Every entry names the capability that reveals it, the same way the sidebar
 * does — this grid was unconditional, so an editor was offered New Project,
 * Add Client, New Invoice, Contracts and Expenses, every one of which the API
 * refuses. A shortcut to a 403 isn't a shortcut.
 */
function useQuickActions(): QuickAction[] {
  const { user } = useCurrentUser();
  const all: QuickAction[] = [
    { label: "New Project",  href: "/projects/new", icon: <Glyph name="projects" />, need: "projects.manage" },
    { label: "My Tasks",     href: "/tasks",        icon: <Glyph name="tasks" />, need: null },
    { label: "Add Client",   href: "/clients",      icon: <Glyph name="add-client" />, need: "clients.manage" },
    { label: "New Invoice",  href: "/invoices",     icon: <Glyph name="invoices" />, need: "invoices.manage" },
    { label: "Upload Files", href: "/files",        icon: <Glyph name="upload" />, need: null },
    { label: "My Calendar",  href: "/my-calendar",  icon: <Glyph name="my-calendar" />, need: null },
    { label: "Contracts",    href: "/contracts",    icon: <Glyph name="contracts" />, need: "financials.view" },
    { label: "Expenses",     href: "/expenses",     icon: <Glyph name="expenses" />, need: "expenses.create" },
  ];
  return all
    .filter((a) => a.need === null || can(user, a.need))
    // Shoot crew only get shortcuts to modules they actually have — otherwise a
    // tile like "Upload Files" or "Expenses" just bounces them to Tasks.
    .filter((a) => !isLimitedAccess(user) || limitedAccessAllows(a.href));
}

function HeroActions() {
  const actions = useQuickActions();
  return (
    <div className="flex gap-2 overflow-x-auto -mx-1 px-1 pb-1 sm:flex-wrap sm:overflow-visible">
      {actions.map((a, i) => (
        <Link key={a.label} href={a.href} className={`hero-action ${i === 0 ? "hero-action-primary" : ""}`}>
          {a.icon}{a.label}
        </Link>
      ))}
    </div>
  );
}

// ── Hero ──────────────────────────────────────────────────────

function Hero({
  name, chips, headline, ok, refreshing, lastRefresh, onRefresh,
}: {
  name: string; chips: { label: string; color: string }[];
  headline: string; ok: boolean;
  refreshing: boolean; lastRefresh: Date | null; onRefresh: () => void;
}) {
  const today = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  return (
    <section className="hero-banner bg-slate-950 rise">
      {/* eslint-disable-next-line @next/next/no-img-element -- decorative, sized by CSS */}
      <img src={BRAND.heroArt} alt="" aria-hidden="true" className="hero-art" />
      <div className="relative px-5 py-6 sm:px-8 sm:py-8 lg:px-10 lg:py-10 max-w-3xl">
        <p className="page-eyebrow">{today}</p>
        <h1 className="mt-2 text-[28px] sm:text-4xl lg:text-[44px] leading-[1.08] font-semibold tracking-tight text-gray-900">
          {greeting()}, <span className="text-accent">{name}</span>
        </h1>
        <p className={`mt-3 text-sm sm:text-[15px] flex items-center gap-2 ${ok ? "text-gray-500" : "text-gray-600"}`}>
          {ok ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <AlertCircle className="w-4 h-4 text-amber-400" />}
          {headline}
        </p>
        {chips.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {chips.map((c) => (
              <span key={c.label} className="hero-chip">
                <span className="hero-chip-dot" style={{ background: c.color, boxShadow: `0 0 8px ${c.color}` }} />
                {c.label}
              </span>
            ))}
          </div>
        )}
        <div className="mt-6"><HeroActions /></div>
      </div>
      <button
        onClick={onRefresh}
        disabled={refreshing}
        className="absolute z-10 top-4 right-4 sm:top-5 sm:right-5 hero-chip hover:bg-white/10 transition-colors"
        aria-label="Refresh dashboard"
      >
        <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
        <span className="hidden sm:inline">
          {refreshing ? "Refreshing…" : lastRefresh ? `Updated ${timeAgo(lastRefresh.toISOString())}` : "Refresh"}
        </span>
      </button>
    </section>
  );
}

// ── Main Page ─────────────────────────────────────────────────

export default function DashboardPage() {
  const { user: currentUser } = useCurrentUser();
  // v3: money cards need financials.view. The API strips the values too, so
  // hiding them here is the second layer, never the only one.
  const canSeeMoney = can(currentUser, "financials.view");
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const fetchDashboard = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    setError(null);
    try {
      const res = await fetch("/api/dashboard");
      const json = await res.json();
      if (!res.ok) {
        // API errors are shaped as { error: { message, code } };
        // fall back to a plain string for older callers or unexpected shapes.
        const errObj = json?.error;
        const msg = typeof errObj === "string"
          ? errObj
          : (errObj?.message ?? `Request failed (${res.status})`);
        throw new Error(msg);
      }
      setData(json);
      setLastRefresh(new Date());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
    // Auto-refresh every 2 minutes — but only while the tab is actually being
    // looked at (PERF-003). A hidden tab skips the tick and refreshes once when
    // the viewer returns to it.
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") fetchDashboard(true);
    }, 120000);
    const onVisible = () => {
      if (document.visibilityState === "visible") fetchDashboard(true);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [fetchDashboard]);

  const firstName = currentUser?.name?.split(" ")[0] ?? "there";
  const wrap = "flex-1 px-3 sm:px-6 lg:px-8 pt-4 sm:pt-6 pb-10 space-y-5 sm:space-y-6 overflow-auto";

  // ── Loading skeleton ──────────────────────────────────────

  if (loading) {
    return (
      <div className={wrap} aria-busy="true">
        <div className="skeleton rounded-[28px] h-[260px] sm:h-[300px]" />
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-5">
          {[1, 2, 3, 4].map((i) => <div key={i} className="skeleton rounded-[22px] h-[170px]" />)}
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          <div className="skeleton rounded-3xl h-[360px] xl:col-span-2" />
          <div className="skeleton rounded-3xl h-[360px]" />
        </div>
      </div>
    );
  }

  // ── Error / DB not connected ──────────────────────────────

  if (error || !data) {
    return (
      <div className={wrap}>
        <Hero
          name={firstName}
          chips={[]}
          headline="We couldn't load your numbers just now."
          ok={false}
          refreshing={refreshing}
          lastRefresh={lastRefresh}
          onRefresh={() => fetchDashboard()}
        />
        <div className="dash-panel p-5 flex items-start gap-4" role="alert">
          <span className="sev-tile sev-high"><AlertCircle className="w-4 h-4" /></span>
          <div>
            <p className="text-sm font-semibold text-gray-900">Failed to load dashboard</p>
            <p className="text-sm text-gray-500 mt-0.5">{error ?? "No data returned."}</p>
            <button onClick={() => fetchDashboard()} className="mt-2 text-xs font-semibold text-indigo-600 hover:text-indigo-700">
              Try again
            </button>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[
            { icon: <Glyph name="projects" className="w-5 h-5" />, label: "Projects", desc: "Manage client projects, tasks, timelines", href: "/projects" },
            { icon: <Glyph name="clients" className="w-5 h-5" />, label: "Clients", desc: "CRM, brand assets, contacts, tax info", href: "/clients" },
            { icon: <Glyph name="tasks" className="w-5 h-5" />, label: "Tasks", desc: "Hierarchical tasks with Kanban + list view", href: "/tasks" },
            { icon: <Glyph name="invoices" className="w-5 h-5" />, label: "Invoices", desc: "Bill clients and track what is outstanding", href: "/invoices" },
            { icon: <Glyph name="files" className="w-5 h-5" />, label: "Files", desc: "Review and asset management", href: "/files" },
            { icon: <Glyph name="team-calendar" className="w-5 h-5" />, label: "Calendar", desc: "Deadlines and project timelines at a glance", href: "/calendar" },
          ].map((m) => (
            <Link key={m.label} href={m.href} className="kpi block">
              <div className="kpi-icon">{m.icon}</div>
              <p className="mt-4 text-sm font-semibold text-gray-900">{m.label}</p>
              <p className="text-xs text-gray-500 mt-1 leading-relaxed">{m.desc}</p>
              <p className="flex items-center gap-1 mt-3 mb-1 text-xs text-indigo-600 font-semibold">
                Open module <ArrowRight className="w-3 h-3" />
              </p>
            </Link>
          ))}
        </div>
      </div>
    );
  }

  const { stats, taskStats, urgentItems, projectHealth, recentActivity } = data;

  /**
   * Who gets the agency-wide picture.
   *
   * financials.view is the line: admin and manager run the business and need
   * totals, revenue and everyone's overdue work. An SMM and a junior get the
   * role blocks — their own work, their own queue — because org counts are
   * neither theirs to act on nor theirs to see.
   */
  const seesOrgOverview = can(currentUser, "financials.view");

  // Headline + chips
  const alertCount = seesOrgOverview
    ? (stats.overdueTasksCount + stats.blockedTasksCount + stats.filesInReview)
    : 0;
  const headlineMsg = alertCount > 0
    ? `You have ${alertCount} item${alertCount !== 1 ? "s" : ""} to act on today.`
    : "Everything is on track — great work!";
  const chips = !seesOrgOverview ? [] : alertCount === 0
    ? [{ label: `${stats.activeProjects} active projects`, color: "#10b981" }]
    : [
        stats.overdueTasksCount > 0 && { label: `${stats.overdueTasksCount} overdue`, color: "#f43f5e" },
        stats.blockedTasksCount > 0 && { label: `${stats.blockedTasksCount} blocked`, color: "#f59e0b" },
        stats.filesInReview > 0 && { label: `${stats.filesInReview} files in review`, color: "#38bdf8" },
      ].filter(Boolean) as { label: string; color: string }[];

  // ── Trend maths ──
  const trend = data.trend ?? [];
  const completedSeries = trend.map((t) => t.completed);
  // Like-for-like: the last 4 COMPLETE weeks against the 4 before them. The
  // current week is still filling, so including it made the change arrow lean
  // negative every Monday.
  const done4 = sum(completedSeries.slice(-5, -1));
  const donePrev4 = sum(completedSeries.slice(-9, -5));
  const hasRevenue = canSeeMoney && trend.length > 0 && trend.every((t) => typeof t.revenue === "number");
  const revenueSeries = hasRevenue ? trend.map((t) => t.revenue as number) : [];
  const collected12 = sum(revenueSeries);
  const rev4 = sum(revenueSeries.slice(-5, -1));
  const revPrev4 = sum(revenueSeries.slice(-9, -5));

  const onTrack = projectHealth.filter((p) => p.risk === "green").length;
  const atRisk = projectHealth.filter((p) => p.risk === "amber").length;
  const critical = projectHealth.filter((p) => p.risk === "red").length;
  const onTrackPct = projectHealth.length > 0 ? Math.round((onTrack / projectHealth.length) * 100) : 0;
  const attention = stats.overdueTasksCount + stats.blockedTasksCount;

  return (
    <div className={wrap}>
      <Hero
        name={firstName}
        chips={chips}
        headline={headlineMsg}
        ok={alertCount === 0}
        refreshing={refreshing}
        lastRefresh={lastRefresh}
        onRefresh={() => fetchDashboard(true)}
      />

      {/* First personal thing of the day. */}
      <CheckInCard timezone={currentUser?.organization?.timezone} />

      {/*
        The AGENCY's position: totals, org-wide overdue, revenue, completion
        across everyone. A manager's view of the business — a junior's
        dashboard is the role blocks and their own tasks below.
      */}
      {seesOrgOverview && (<>
        {/* ── KPIs ─────────────────────────────────────────── */}
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-5">
          <Kpi
            className="rise rise-1"
            icon={<Glyph name="tasks" className="w-5 h-5" />}
            label="Tasks completed"
            value={done4}
            sub="Last 4 full weeks"
            href="/tasks"
            delta={<Delta value={change(done4, donePrev4)} />}
          >
            <Sparkline values={completedSeries} className="w-full h-9" />
          </Kpi>

          <Kpi
            className="rise rise-2"
            icon={<Glyph name="projects" className="w-5 h-5" />}
            label="Active projects"
            value={stats.activeProjects}
            sub={`${stats.totalProjects} total · ${onTrackPct}% on track`}
            href="/projects"
          >
            {projectHealth.length > 0 && (
              <div className="pt-4">
                <div className="flex h-2 rounded-full overflow-hidden gap-0.5">
                  {onTrack > 0 && <div className="bar-fill-ok" style={{ flex: onTrack }} title={`${onTrack} on track`} />}
                  {atRisk > 0 && <div className="bar-fill-warn" style={{ flex: atRisk }} title={`${atRisk} at risk`} />}
                  {critical > 0 && <div className="bar-fill-danger" style={{ flex: critical }} title={`${critical} critical`} />}
                </div>
                <p className="mt-1.5 text-[11px] text-gray-400 hidden sm:flex gap-3">
                  <span>{onTrack} on track</span><span>{atRisk} at risk</span><span>{critical} critical</span>
                </p>
              </div>
            )}
          </Kpi>

          <Kpi
            className="rise rise-3"
            icon={<Glyph name="alert" className="w-5 h-5" />}
            label="Overdue & blocked"
            value={attention}
            sub={`${stats.overdueTasksCount} overdue · ${stats.blockedTasksCount} blocked`}
            href="/tasks"
            danger={attention > 0}
          >
            <div className="pt-4 flex items-center gap-2 text-[11px] text-gray-400 min-w-0">
              <HardDrive className="w-3.5 h-3.5 flex-shrink-0" />
              <span className="truncate">{stats.filesInReview} file{stats.filesInReview === 1 ? "" : "s"} in review</span>
            </div>
          </Kpi>

          {/* v3: money needs financials.view — the API strips it too. */}
          {hasRevenue ? (
            <Kpi
              className="rise rise-4"
              icon={<Glyph name="wallet" className="w-5 h-5" />}
              label="Collected"
              value={fmt(collected12, data.currency)}
              sub="Received · last 12 weeks"
              href="/invoices"
              delta={<Delta value={change(rev4, revPrev4)} />}
            >
              <Sparkline values={revenueSeries} className="w-full h-9" tone="ok" />
            </Kpi>
          ) : (
            <Kpi
              className="rise rise-4"
              icon={<Glyph name="clients" className="w-5 h-5" />}
              label="Active clients"
              value={stats.activeClients}
              sub="Currently engaged"
              href="/clients"
            />
          )}
        </div>

        {/* ── Throughput + what's on fire ─────────────────── */}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          <DashPanel
            className="xl:col-span-2 rise rise-2"
            icon={<Glyph name="throughput" className="w-[18px] h-[18px]" />}
            title="Studio throughput"
            subtitle="Tasks created vs. completed, last 12 weeks"
            action={
              <div className="hidden sm:flex items-center gap-4 text-xs text-gray-500">
                <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full accent-dot" />Completed</span>
                <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full" style={{ background: "rgb(var(--accent-2-rgb))" }} />Created</span>
              </div>
            }
            bodyClass="px-4 sm:px-6 pb-5 pt-3"
          >
            {trend.length > 0 ? (
              <AreaTrend
                points={trend.map((t, i) => ({
                  // The last week is the one in progress — say so, so its
                  // smaller numbers don't read as a drop.
                  label: i === trend.length - 1 ? "This wk" : weekLabel(t.week),
                  a: t.completed,
                  b: t.created,
                }))}
                aLabel="Completed"
                bLabel="Created"
                height={250}
              />
            ) : (
              <p className="py-16 text-center text-sm text-gray-400">No task history yet.</p>
            )}
          </DashPanel>

          <DashPanel
            className="rise rise-3"
            icon={<Glyph name="alert" className="w-[18px] h-[18px]" />}
            title="Needs attention"
            subtitle={urgentItems.length > 0 ? `${urgentItems.length} item${urgentItems.length === 1 ? "" : "s"}, most urgent first` : "Nothing waiting"}
            action={{ label: "Tasks", href: "/tasks" }}
          >
            <NeedsAttention items={urgentItems} />
          </DashPanel>
        </div>
      </>)}

      {/* v3: the blocks THIS role needs — a junior lands on their work, an
          SMM on their review queue, a manager on the money. */}
      <RoleBlocks currency={data.currency} />

      {/* Your own assigned work, listed in full. Everybody gets it. */}
      <MyTasksCard />

      {seesOrgOverview && (<>
        {/* ── Projects + task mix ─────────────────────────── */}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          {projectHealth.length > 0 && (
            <DashPanel
              className="xl:col-span-2 overflow-hidden"
              icon={<Glyph name="projects" className="w-[18px] h-[18px]" />}
              title="Project health"
              subtitle="Active projects by recent activity"
              action={{ label: "All projects", href: "/projects" }}
            >
              <ProjectsTable projects={projectHealth} />
            </DashPanel>
          )}
          <DashPanel
            className={projectHealth.length > 0 ? "" : "xl:col-span-3"}
            icon={<Glyph name="tasks" className="w-[18px] h-[18px]" />}
            title="Task mix"
            subtitle={`${taskStats.total} tasks across the studio`}
            action={{ label: "All tasks", href: "/tasks" }}
          >
            <TaskMix stats={taskStats} />
          </DashPanel>
        </div>

        {/* ── Activity + this month ───────────────────────── */}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          <DashPanel
            className="xl:col-span-2"
            icon={<Glyph name="activity" className="w-[18px] h-[18px]" />}
            title="Recent activity"
            subtitle="Latest updates across the studio"
            action={{ label: "Files", href: "/files" }}
          >
            <ActivityTimeline items={recentActivity} />
          </DashPanel>

          <DashPanel icon={<Glyph name="team-calendar" className="w-[18px] h-[18px]" />} title="This month" subtitle="Performance at a glance">
            <div className="px-5 sm:px-6 pb-6">
              <div className="flex items-start justify-around gap-2">
                <Ring value={stats.monthCompletionRate} label="Task completion" />
                <Ring value={stats.completionRate} label="Overall done" />
                <Ring value={onTrackPct} label="Projects on track" />
              </div>
              <dl className="mt-6 text-sm [&>div+div]:border-t [&>div+div]:border-gray-100">
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-gray-500">Tasks completed</dt>
                  <dd className="font-semibold text-gray-900 tabular-nums">{stats.completedThisMonth}</dd>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-gray-500">Active clients</dt>
                  <dd className="font-semibold text-gray-900 tabular-nums">{stats.activeClients}</dd>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <dt><Link href="/files" className="text-gray-500 hover:text-indigo-600">Files in review</Link></dt>
                  <dd className="font-semibold text-gray-900 tabular-nums">{stats.filesInReview}</dd>
                </div>
                {canSeeMoney && (
                  <div className="flex items-center justify-between py-2.5">
                    <dt><Link href="/expenses" className="text-gray-500 hover:text-indigo-600">Expenses</Link></dt>
                    <dd className="font-semibold text-gray-900 tabular-nums">
                      {fmt(stats.expensesThisMonth ?? 0, data.currency)}
                      {stats.pendingExpenses > 0 && (
                        <span className="ml-2 chip pill-warn !h-5">{stats.pendingExpenses} pending</span>
                      )}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          </DashPanel>
        </div>
      </>)}

      {/* Reference panels — whose day it is, which days the office is shut.
          Below the work because neither asks you to do anything. */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <CelebrationsCard />
        <HolidaysCard />
      </div>
    </div>
  );
}
