"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useCurrentUser, signOut } from "@/lib/useCurrentUser";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Menu, X, Sun, LogOut, PanelLeftClose, PanelLeftOpen, Moon,
} from "lucide-react";
import { Glyph, glyph } from "@/components/ui/Glyph";
import { DevelopedBy } from "@/components/ui/DevelopedBy";

/** Module glyphs — the app's own icon set (see components/ui/Glyph). */
const G = {
  dashboard: glyph("dashboard"), clients: glyph("clients"), projects: glyph("projects"),
  tasks: glyph("tasks"), approvals: glyph("approvals"), myCalendar: glyph("my-calendar"),
  messages: glyph("messages"), teamCalendar: glyph("team-calendar"), files: glyph("files"),
  reports: glyph("reports"), activity: glyph("activity"), people: glyph("people"),
  expenses: glyph("expenses"), contracts: glyph("contracts"), invoices: glyph("invoices"),
};
import { ThemeToggle, ThemeToggleIcon } from "@/components/ui/ThemeToggle";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { useTheme } from "@/components/providers/ThemeProvider";
import { GlobalSearch, OPEN_SEARCH_EVENT } from "@/components/ui/GlobalSearch";
import { BRAND } from "@/lib/brand";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { can, isLimitedAccess, limitedAccessAllows, type Capability } from "@/lib/permissions";


/**
 * The dark-mode row. A <label> wrapping the switch, so tapping the word
 * "Dark mode" flips it too — the switch alone is 44px wide and 24px tall,
 * which is a small thing to hit with a thumb.
 */
function DarkModeRow() {
  const { isDark } = useTheme();
  return (
    <label className="rail-link gap-3 px-3 py-2 min-h-[44px] cursor-pointer justify-between">
      <span className="flex items-center gap-3">
        {isDark ? <Moon className="rail-icon w-4 h-4" /> : <Sun className="rail-icon w-4 h-4" />}
        {isDark ? "Dark mode" : "Light mode"}
      </span>
      <ThemeToggle />
    </label>
  );
}

/** Opens the command palette — the same one Cmd/Ctrl+K opens. */
function SearchButton({ collapsed }: { collapsed?: boolean }) {
  const open = () => window.dispatchEvent(new Event(OPEN_SEARCH_EVENT));
  if (collapsed) {
    return (
      <button type="button" onClick={open} title="Search (⌘K)" aria-label="Search"
        className="rail-link justify-center w-full py-2.5">
        <Glyph name="search" className="rail-icon w-4 h-4" />
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={open}
      className="w-full flex items-center gap-2.5 h-10 px-3 rounded-xl text-sm text-gray-500 bg-gray-50 border border-gray-200 hover:border-gray-300 hover:text-gray-700 transition-colors"
    >
      <Glyph name="search" className="w-4 h-4" />
      <span className="flex-1 text-left">Search anything…</span>
      <kbd className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md border border-gray-200 bg-white text-gray-500">⌘K</kbd>
    </button>
  );
}

/* ─────────────────────────────────────────────────────────────
   Nav structure
   ───────────────────────────────────────────────────────────── */
// v3: every entry names the capability that reveals it, so the nav can't
// drift from what the API actually allows (docs/V3_CONTEXT.md §2). `need:
// null` means "anyone signed in". The server is still the real gate.
const navItems: {
  group: string;
  links: { href: string; label: string; icon: React.ElementType; need: Capability | null }[];
}[] = [
  {
    group: "Main",
    links: [
      { href: "/",          label: "Dashboard",    icon: G.dashboard, need: null              },
      { href: "/clients",   label: "Clients",      icon: G.clients,           need: "clients.manage"  },
      // Everyone works inside projects, so everyone gets the list. What you
      // see on a project is already scoped by role — an editor's board shows
      // their own tasks and none of the commercial tabs. Hiding the entry only
      // meant reaching a project you're on took a breadcrumb from somewhere else.
      { href: "/projects",  label: "Projects",     icon: G.projects,    need: null              },
    ],
  },
  {
    group: "Work",
    links: [
      { href: "/tasks",        label: "Tasks",        icon: G.tasks,   need: null                },
      // Reviewing is its own job with its own queue, so it gets its own entry
      // rather than hiding behind a button on the tasks page.
      { href: "/approvals",    label: "Approvals",    icon: G.approvals,   need: "tasks.review"      },
      { href: "/my-calendar",  label: "My Calendar",  icon: G.myCalendar, need: null                },
      // Team availability moved into People (/hr) as a tab, so it's no longer a
      // top-level nav entry.
      { href: "/messages",     label: "Messages",     icon: G.messages, need: null                },
      // "Calendar" next to "My Calendar" gave no clue which was which, so a
      // manager looking for the reel somebody else was scheduling opened the
      // personal one, found nothing, and concluded the calendar was broken.
      // Everybody's. The page and its endpoints were never gated — only this
      // link was — so a junior could always open the team calendar by typing
      // the URL and saw the whole schedule when they did. Hiding the way in
      // while leaving the door open is not a permission, it is a secret.
      { href: "/calendar",     label: "Team Calendar", icon: G.teamCalendar,     need: null                },
      { href: "/files",        label: "Files",        icon: G.files,     need: null                },
      { href: "/reports",      label: "Reports",      icon: G.reports,     need: "reports.delivery"  },
      // Who changed what. A place you go when something needs explaining,
      // so it sits at the end rather than among the day's work.
      { href: "/activity",     label: "Activity",     icon: G.activity,       need: "activity.view"     },
      // Everyone lands here to check in and ask for leave; the staff record,
      // the salary sheet and the advances are tabs inside, each behind its
      // own capability. `need: null` because checking in is for everybody.
      { href: "/hr",           label: "People",       icon: G.people,       need: null                },
    ],
  },
  {
    group: "Finance",
    links: [
      { href: "/expenses",  label: "Expenses",  icon: G.expenses, need: "expenses.create"  },
      { href: "/contracts", label: "Contracts", icon: G.contracts,       need: "financials.view"  },
      { href: "/invoices",  label: "Invoices",  icon: G.invoices,      need: "invoices.manage"  },
    ],
  },
];

/* ─────────────────────────────────────────────────────────────
   Shared nav item component — renders a single nav link
   ───────────────────────────────────────────────────────────── */
function NavItem({
  href,
  label,
  icon: Icon,
  soon,
  active,
  badge,
  collapsed,
  onClick,
}: {
  href: string;
  label: string;
  icon: React.ElementType;
  soon?: boolean;
  active: boolean;
  badge?: number;
  collapsed?: boolean;
  onClick?: () => void;
}) {
  return (
    <li>
      <Link
        href={soon ? "#" : href}
        onClick={onClick}
        title={collapsed ? label : undefined}
        aria-current={active ? "page" : undefined}
        data-tour={href === "/" ? "dashboard" : href.slice(1)}
        className={`rail-link group ${collapsed ? "justify-center px-0 py-2.5" : "gap-3 px-3 py-2.5"} ${soon ? "cursor-default opacity-60" : ""}`}
      >
        <span className="relative flex-shrink-0">
          <Icon className="rail-icon w-[18px] h-[18px]" />
          {collapsed && badge != null && badge > 0 && (
            <span className="absolute -top-1.5 -right-2 rail-badge !min-w-[16px] !h-4 !px-1 !text-[9px]">
              {badge > 9 ? "9+" : badge}
            </span>
          )}
        </span>

        {!collapsed && (
          <>
            <span className="flex-1 tracking-tight">{label}</span>
            {badge != null && badge > 0 && (
              <span className="rail-badge">{badge > 99 ? "99+" : badge}</span>
            )}
            {soon && (
              <span className="text-[10px] font-normal text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded-md">
                Soon
              </span>
            )}
          </>
        )}
      </Link>
    </li>
  );
}

/* ─────────────────────────────────────────────────────────────
   Shared nav content (desktop sidebar + mobile drawer)
   ───────────────────────────────────────────────────────────── */
function NavContent({
  pathname,
  onClose,
  appUser,
  unreadCount,
  collapsed,
}: {
  pathname: string;
  onClose?: () => void;
  appUser?: { name: string; email: string; role?: string; jobTitle?: { limitedAccess?: boolean | null } | null } | null;
  unreadCount: number;
  collapsed?: boolean;
}) {
  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  // v3: show a link only if the user holds its capability, and drop a whole
  // section once nothing in it survives — so an SMM sees no Finance heading
  // and a junior sees neither Finance nor Clients/Projects.
  //
  // Expenses is the one link that crosses the line: an SMM may record one
  // (expenses.create) but may not see money (financials.view). Filing an
  // expense under a FINANCE heading for someone with no financial access
  // reads wrong, so for them it moves up into Work instead.
  const seesMoney = can(appUser, "financials.view");
  // Only admin and manager run the agency's settings. Everyone else still
  // needs a way to their own password, so the same link becomes "My Account".
  const managesOrg = can(appUser, "settings.manage");
  const settingsHref = managesOrg ? "/settings" : "/settings?tab=account";
  const settingsLabel = managesOrg ? "Settings" : "My Account";
  // Shoot crew (limitedAccess job titles) get a cut-down rail — Dashboard,
  // Tasks, both calendars and People, nothing else. The page guard enforces the
  // same list, so this is honest scoping, not a hidden door.
  const limited = isLimitedAccess(appUser);
  const visibleNavItems = navItems
    .map((section) => {
      let links = section.links.filter((l) => l.need === null || can(appUser, l.need));
      if (!seesMoney) {
        if (section.group === "Finance") links = [];
        if (section.group === "Work" && can(appUser, "expenses.create")) {
          const expenses = navItems
            .find((s) => s.group === "Finance")!
            .links.find((l) => l.href === "/expenses")!;
          links = [...links, expenses];
        }
      }
      // Last, so it also strips the Expenses link the money logic just moved into
      // Work — a limited user keeps only the allowlist, whatever route it took.
      if (limited) links = links.filter((l) => limitedAccessAllows(l.href));
      return { ...section, links };
    })
    .filter((section) => section.links.length > 0);

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* Search stays mounted (hidden) so Cmd/Ctrl+K works everywhere; the
          button below is the visible way in. */}
      <GlobalSearch hideTrigger />
      <div className={`flex-shrink-0 pb-3 ${collapsed ? "px-3" : "px-3"}`}>
        <SearchButton collapsed={collapsed} />
      </div>

      <nav className={`flex-1 overflow-y-auto pb-3 space-y-5 ${collapsed ? "px-3" : "px-3"}`}>
        {visibleNavItems.map((section) => (
          <div key={section.group}>
            {collapsed ? (
              <div className="h-px bg-gray-200 mx-2 mb-2" />
            ) : (
              <p className="rail-section px-3 mb-1.5 select-none">{section.group}</p>
            )}
            <ul className="space-y-0.5">
              {section.links.map(({ href, label, icon, soon }: { href: string; label: string; icon: React.ElementType; soon?: boolean }) => (
                <NavItem
                  key={href}
                  href={href}
                  label={label}
                  icon={icon}
                  soon={soon}
                  collapsed={collapsed}
                  active={isActive(href)}
                  badge={href === "/messages" ? unreadCount : undefined}
                  onClick={onClose}
                />
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className={`pt-2 pb-3 border-t border-gray-100 space-y-0.5 flex-shrink-0 ${collapsed ? "px-3" : "px-3"}`}>
        {collapsed ? (
          <>
            <div className="flex justify-center py-1.5" title="Toggle dark mode">
              <ThemeToggleIcon />
            </div>
            <Link href={settingsHref} onClick={onClose} title={settingsLabel} data-tour="settings"
              className="rail-link justify-center py-2.5">
              <Glyph name="settings" className="rail-icon w-4 h-4" />
            </Link>
            <button onClick={signOut} title="Log out" className="rail-link justify-center w-full py-2.5 hover:!text-red-500">
              <LogOut className="rail-icon w-4 h-4" />
            </button>
          </>
        ) : (
          <>
            <DarkModeRow />
            <Link href={settingsHref} onClick={onClose} data-tour="settings" className="rail-link gap-3 px-3 py-2.5">
              <Glyph name="settings" className="rail-icon w-4 h-4" />
              {settingsLabel}
            </Link>
          </>
        )}
        <UserCard appUser={appUser} collapsed={collapsed} />
        {!collapsed && BRAND.id !== "vibrnd" && <div className="flex justify-center pt-1.5"><DevelopedBy /></div>}
      </div>
    </div>
  );
}

const ROLE_LABEL: Record<string, string> = {
  OWNER: "Owner", ADMIN: "Admin", MANAGER: "Manager",
  SMM: "SMM", TEAM: "Team", MEMBER: "Team",
};

/**
 * Who is signed in, at the top of the rail rather than buried in the footer.
 *
 * The name and what they are is the context for everything below it — an SMM
 * and an editor see different navs, and the card says which one you're
 * looking at.
 */
function UserCard({ appUser, collapsed }: {
  appUser?: { name: string; email: string; role?: string } | null;
  collapsed?: boolean;
}) {
  const initials = appUser
    ? appUser.name.split(" ").slice(0, 2).map((w) => w[0]).join("").toUpperCase()
    : "·";
  const role = appUser?.role ? ROLE_LABEL[appUser.role] ?? appUser.role : null;

  if (collapsed) {
    return (
      <div className="flex justify-center pt-2" title={appUser?.name ?? "Signed out"}>
        <Avatar initials={initials} />
      </div>
    );
  }

  return (
    <div className="mt-2 flex items-center gap-3 px-2.5 py-2.5 rounded-2xl bg-gray-50 border border-gray-100">
      <Avatar initials={initials} />
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-semibold text-gray-900 truncate leading-tight">
          {appUser?.name ?? "Signed out"}
        </p>
        <p className="text-[11px] text-gray-500 truncate leading-tight mt-0.5">
          {role ?? appUser?.email ?? BRAND.fullName}
        </p>
      </div>
      <button
        onClick={signOut}
        title="Log out"
        aria-label="Log out"
        className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors"
      >
        <LogOut className="w-4 h-4" />
      </button>
    </div>
  );
}

function Avatar({ initials }: { initials: string }) {
  return (
    <div className="relative w-9 h-9 flex-shrink-0">
      <div className="absolute inset-0 rounded-full bg-gradient-to-br from-indigo-400 to-indigo-600 blur-[6px] opacity-50" />
      <div className="relative w-9 h-9 rounded-full bg-gradient-to-br from-indigo-400 to-indigo-600 flex items-center justify-center text-white text-xs font-bold ring-2 ring-surface">
        {initials}
      </div>
    </div>
  );
}

/** Widen or narrow the rail. Lives in the header beside the bell. */
function CollapseToggle({ collapsed, onToggle }: { collapsed?: boolean; onToggle: () => void }) {
  const label = collapsed ? "Expand sidebar" : "Collapse sidebar";
  return (
    <button
      onClick={onToggle}
      title={label}
      aria-label={label}
      className="p-2 rounded-xl text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors"
    >
      {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
    </button>
  );
}

/** The rail's square mark when collapsed — same two states as Logo. */
function CollapsedMark() {
  const own = useOwnLogo();

  if (own) {
    // eslint-disable-next-line @next/next/no-img-element
    return (
      <img
        src={own.url}
        alt={own.name}
        title={own.name}
        draggable={false}
        className="w-11 h-11 object-contain select-none"
      />
    );
  }

  return <BrandTile size="lg" />;
}

/** The brand's mark on a lit tile. */
function BrandTile({ size = "sm" }: { size?: "sm" | "lg" }) {
  const box = size === "lg" ? "w-10 h-10 rounded-xl" : "w-8 h-8 rounded-[10px]";
  const glyph = size === "lg" ? "w-6 h-6" : "w-5 h-5";
  return (
    <div className={`relative ${box} flex items-center justify-center bg-gradient-to-br from-indigo-400 to-indigo-600 shadow-[0_6px_18px_-6px_rgb(var(--accent-rgb)/0.8)]`} title={BRAND.fullName}>
      {BRAND.markInverts ? (
        <BrandLogo className={`${glyph} text-white`} />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={BRAND.logoOnDark} alt="" aria-hidden="true" draggable={false} className={`${glyph} object-contain select-none`} />
      )}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   Logo mark
   ───────────────────────────────────────────────────────────── */
/**
 * The workspace's own logo, where we have granted them that.
 *
 * Two conditions, both required. whiteLabel is our decision, made in the
 * platform admin panel; logoUrl is theirs, set in their own settings. A
 * workspace that uploads a logo does not thereby rebrand the product, and a
 * workspace we have granted the flag to shows nothing different until they
 * actually have a logo — so neither side can produce a broken header alone.
 */
function useOwnLogo(): { url: string; name: string } | null {
  const { user } = useCurrentUser();
  const org = user?.organization;
  if (!org?.whiteLabel || !org.logoUrl) return null;
  return { url: org.logoUrl, name: org.name };
}

function Logo() {
  const own = useOwnLogo();

  if (own) {
    // Their mark replaces the whole lockup, wordmark included — a logo next
    // to somebody else's product name reads as a co-brand, which is not what
    // this is.
    //
    // Sized to the bar it sits in rather than to one number: 44px inside the
    // desktop rail's 64px header, 40px inside the 56px mobile app bar. The
    // width ceiling is what is actually free once the bell and the collapse
    // toggle have taken their side — about 150px of the 256px rail.
    // eslint-disable-next-line @next/next/no-img-element
    return (
      <img
        src={own.url}
        alt={own.name}
        draggable={false}
        className="h-10 lg:h-11 w-auto max-w-[150px] object-contain object-left select-none"
      />
    );
  }

  if (BRAND.id === "gloo") {
    // The wordmark itself carries the brand; it swaps with the theme because
    // the artwork is single-colour.
    return (
      <div className="flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={BRAND.logoOnLight} alt={BRAND.company} draggable={false} className="h-9 w-auto select-none dark:hidden" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={BRAND.logoOnDark} alt={BRAND.company} draggable={false} className="h-9 w-auto select-none hidden dark:block" />
        <span className="pl-3 border-l border-gray-200 text-[10px] font-semibold leading-tight tracking-[0.18em] uppercase text-gray-500">
          Studio<br />Flow
        </span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2.5">
      <BrandTile />
      <span className="font-display font-semibold text-[15px] tracking-tight leading-tight text-gray-900">
        {BRAND.company}
        <span className="block text-[9px] font-semibold tracking-[0.2em] uppercase text-gray-500">
          {BRAND.product}
        </span>
      </span>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
   Main Sidebar component
   ───────────────────────────────────────────────────────────── */

const COLLAPSE_KEY = "vsf_sidebar_collapsed";

export function Sidebar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  // Shared with the rest of the app rather than fetched again: this component
  // had its own copy of /api/users/me, which on a fresh load raced the three
  // other callers for the same row.
  const { user: appUser } = useCurrentUser();
  const [unreadCount, setUnreadCount] = useState(0);
  const [collapsed, setCollapsed] = useState(false);

  /* Restore the collapsed preference, then keep `body` in sync so the
     content pane (styled in globals.css) shifts with the rail. */
  useEffect(() => {
    try {
      if (localStorage.getItem(COLLAPSE_KEY) === "1") setCollapsed(true);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    document.body.classList.toggle("sidebar-collapsed", collapsed);
    try { localStorage.setItem(COLLAPSE_KEY, collapsed ? "1" : "0"); } catch { /* ignore */ }
    return () => document.body.classList.remove("sidebar-collapsed");
  }, [collapsed]);

  /* Fetch unread message count */
  const fetchUnread = useCallback(() => {
    fetch("/api/channels/unread-count")
      .then((r) => r.json())
      .then((data: { unreadCount?: number }) => {
        if (typeof data.unreadCount === "number") setUnreadCount(data.unreadCount);
      })
      .catch(() => {});
  }, []);

  /* Poll unread count on mount and every 60 seconds.
     TODO: replace polling with a WebSocket subscription once the realtime
     layer lands — this cuts request volume ~50% vs. the old 30s cadence. */
  useEffect(() => {
    fetchUnread();
    // Only while somebody is actually looking. This fired every 60s in every
    // background tab, forever — useLiveRefresh already gates its own poll on
    // visibility, and this one did not.
    const tick = () => { if (document.visibilityState === "visible") fetchUnread(); };
    const interval = setInterval(tick, 60_000);
    return () => clearInterval(interval);
  }, [fetchUnread]);

  /* Close drawer on route change */
  useEffect(() => { setOpen(false); }, [pathname]);

  /* Lock body scroll when mobile drawer is open */
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  /* Focus trap: when drawer opens, focus the close button; on close,
     restore focus to whatever triggered it. */
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (open) {
      openerRef.current = (document.activeElement as HTMLElement) ?? null;
      // Defer to after the drawer is rendered
      const t = setTimeout(() => closeBtnRef.current?.focus(), 30);
      return () => clearTimeout(t);
    } else if (openerRef.current) {
      openerRef.current.focus?.();
      openerRef.current = null;
    }
  }, [open]);

  // Mobile bottom nav. Shoot crew don't have Projects or Chat, so swap in the
  // modules they do have rather than show them dead-ends. Same allowlist as the
  // rail and the page guard.
  const limited = isLimitedAccess(appUser);
  const bottomNav = limited
    ? [
        { href: "/",            label: "Home",     icon: G.dashboard, badge: 0 },
        { href: "/tasks",       label: "Tasks",    icon: G.tasks,     badge: 0 },
        { href: "/calendar",    label: "Calendar", icon: G.teamCalendar,        badge: 0 },
        { href: "/hr",          label: "People",   icon: G.people,         badge: 0 },
      ]
    : [
        { href: "/",         label: "Home",     icon: G.dashboard, badge: 0 },
        { href: "/projects", label: "Projects", icon: G.projects,    badge: 0 },
        { href: "/tasks",    label: "Tasks",    icon: G.tasks,     badge: 0 },
        { href: "/messages", label: "Chat",     icon: G.messages,   badge: unreadCount },
      ];

  return (
    <>
      {/* ── Desktop rail (lg+): a floating glass panel ───────────── */}
      <aside
        // Inline width so the rail animates reliably regardless of which
        // Tailwind width utilities get generated.
        style={{ width: collapsed ? 72 : 256, transition: "width 220ms cubic-bezier(.2,.7,.2,1)" }}
        className="rail hidden lg:flex fixed top-3 bottom-3 left-3 flex-col z-30 rounded-[22px] overflow-hidden safe-top safe-bottom"
      >
        <div aria-hidden="true" className="pointer-events-none absolute -top-24 -left-16 w-56 h-56 rounded-full bg-indigo-500/20 blur-3xl" />

        <div className={`relative h-[68px] flex items-center flex-shrink-0 ${
          collapsed ? "justify-center px-2" : "justify-between pl-4 pr-2.5"
        }`}>
          {collapsed ? (
            <CollapsedMark />
          ) : (
            <>
              <Logo />
              <div className="flex items-center gap-0.5">
                <NotificationBell />
                <CollapseToggle collapsed={collapsed} onToggle={() => setCollapsed((c) => !c)} />
              </div>
            </>
          )}
        </div>

        {/* Collapsed: the two controls stack under the mark so both stay reachable */}
        {collapsed && (
          <div className="relative flex flex-col items-center gap-1 pb-2 flex-shrink-0">
            <NotificationBell />
            <CollapseToggle collapsed={collapsed} onToggle={() => setCollapsed((c) => !c)} />
          </div>
        )}

        <div className="relative flex flex-col flex-1 min-h-0">
          <NavContent pathname={pathname} appUser={appUser} unreadCount={unreadCount} collapsed={collapsed} />
        </div>
      </aside>

      {/* ── Mobile / tablet top bar ───────────────────────────── */}
      <div className="nav-chrome lg:hidden fixed top-0 inset-x-0 appbar flex items-center justify-between px-4 z-40 border-b">
        <Logo />
        <div className="flex items-center gap-1">
          <NotificationBell align="right" />
          <ThemeToggleIcon />
          {/* Full menu lives in the bottom nav's "More" now — no second
              hamburger up here. */}
        </div>
      </div>

      {/* ── Mobile backdrop ───────────────────────────────────── */}
      <div
        className={`
          lg:hidden fixed inset-0 z-40 bg-black/50 backdrop-blur-sm
          transition-opacity duration-300
          ${open ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"}
        `}
        onClick={() => setOpen(false)}
        aria-hidden="true"
      />

      {/* ── Mobile drawer ─────────────────────────────────────── */}
      <aside
        className={`
          rail lg:hidden fixed inset-y-0 left-0 w-72 flex flex-col z-50 safe-top safe-bottom !rounded-none !border-y-0 !border-l-0
          transform transition-transform duration-300 ease-in-out
          ${open ? "translate-x-0" : "-translate-x-full"}
        `}
        aria-label="Mobile navigation"
      >
        {/* Drawer header */}
        <div className="h-16 flex items-center justify-between px-4 flex-shrink-0">
          <Logo />
          <button
            ref={closeBtnRef}
            onClick={() => setOpen(false)}
            className="p-1.5 rounded-xl text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <NavContent pathname={pathname} onClose={() => setOpen(false)} appUser={appUser} unreadCount={unreadCount} />
      </aside>

      {/* ── Mobile bottom navigation ──────────────────────────────
          A floating pill, not a bar welded to the bottom edge: the active
          destination expands into a labelled accent pill, the rest stay as
          icons. The accent is the brand token (orange under Gloo, indigo
          otherwise) rather than a hard-coded indigo. Below lg only.

          The wrapper is pointer-events-none so taps in the gaps either side of
          the pill fall through to the page; the pill itself re-enables them.
          Reserved space is --bottomnav-h (set in globals.css to include the
          pill and its float gap), which the content padding and full-height
          panes read, so nothing hides behind it. */}
      <nav
        className="lg:hidden fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 pb-[calc(0.5rem+var(--safe-bottom))] pointer-events-none"
        aria-label="Primary"
      >
        <div className="bottomnav-bar pointer-events-auto flex items-center justify-between gap-1 w-full max-w-md px-2 py-2 rounded-full border">
          {bottomNav.map(({ href, label, icon: Icon, badge }) => {
            const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                title={label}
                className={`relative flex items-center justify-center gap-1.5 h-10 rounded-full transition-all duration-200 ${
                  active
                    ? "px-3.5 bottomnav-active shadow-sm"
                    : "w-10 bottomnav-idle"
                }`}
              >
                <span className="relative flex items-center justify-center flex-shrink-0">
                  <Icon className="w-5 h-5" />
                  {badge > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[15px] h-[15px] px-1 text-[9px] font-bold leading-none text-white bg-red-500 rounded-full flex items-center justify-center ring-2 ring-surface">
                      {badge > 9 ? "9+" : badge}
                    </span>
                  )}
                </span>
                {active && <span className="text-[13px] font-semibold leading-none whitespace-nowrap">{label}</span>}
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="More"
            title="More"
            className="flex items-center justify-center w-10 h-10 rounded-full bottomnav-idle transition-colors"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>
      </nav>
    </>
  );
}
