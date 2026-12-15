import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { Sidebar } from "@/components/layout/Sidebar";
import { ToastProvider } from "@/components/ui/Toast";
import { ConfirmProvider } from "@/components/ui/ConfirmDialog";
import { DateInputAutoOpen } from "@/components/ui/DateInputAutoOpen";
import { AppTour } from "@/components/onboarding/AppTour";
import { PushProvider } from "@/components/providers/PushProvider";
import { CurrentUserSeed } from "@/components/layout/CurrentUserSeed";
import { LimitedAccessGuard } from "@/components/layout/LimitedAccessGuard";
import type { CurrentUser } from "@/lib/useCurrentUser";
import { CheckInGate } from "@/components/hr/CheckInGate";
import { attendanceDay, dayString } from "@/lib/hr";
import { can } from "@/lib/permissions";
import { resolveTheme, type WorkspaceTheme } from "@/lib/theme";
import { BRAND } from "@/lib/brand";
import { WorkspaceThemeClass } from "@/components/layout/WorkspaceTheme";
import { verifySession, SESSION_COOKIE } from "@/lib/session";
import { isSupportSession, SUPPORT_COOKIE } from "@/lib/platform-session";
import { SupportBanner } from "@/components/layout/SupportBanner";
import { StickyHeads } from "@/components/layout/StickyHeads";

/*
  A window wide enough to contain whichever day "today" turns out to be once
  the timezone is known. Three days of one person's attendance is a handful of
  rows.
*/
const WINDOW_FROM = () => new Date(Date.now() - 36 * 3_600_000);
const WINDOW_TO = () => new Date(Date.now() + 36 * 3_600_000);

/**
 * Dashboard shell — server-gated.
 *
 * 1. No `userId` cookie → /login
 * 2. Cookie doesn't resolve to an active user → /login
 * 3. User's organization hasn't completed onboarding → /onboarding
 */
export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookieStore = await cookies();
  // Verify the signed session before trusting the id (QA-002); a tampered,
  // forged or expired cookie sends the visitor to /login.
  const session = verifySession(cookieStore.get(SESSION_COOKIE)?.value);
  if (!session) redirect("/login");
  const userId = session.uid;
  /** Opened by platform support from /admin — see api/platform/tenants/[id]/enter. */
  const support = isSupportSession(cookieStore.get(SUPPORT_COOKIE)?.value, userId);

  let gate: "login" | "onboarding" | "set-password" | "trial-ended" | null = null;
  let seed: CurrentUser | null = null;
  /** Nothing else on the dashboard renders until this is false. */
  let needsCheckIn = false;
  /*
    The workspace's theme, decided here and nowhere else.

    Defaults to "default" and stays there if anything at all goes wrong — an
    unreachable database, a row from a newer deploy naming a theme this build
    has never heard of. Every existing workspace is on "default", so the
    failure mode is the app everybody already knows rather than a half-styled
    one.
  */
  let theme: WorkspaceTheme = BRAND.defaultTheme;
  try {
    // Widened from the four gate fields to the whole shape the client needs.
    // It is the same round trip either way, and it saves the browser asking
    // /api/users/me for a user the server has already resolved.
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true, name: true, email: true, role: true, designation: true,
        avatarUrl: true, organizationId: true,
        // Seeded to the client too — the availability page asks whether this
        // person blocks their own days on first render, before any fetch.
        jobTitle: {
          select: { id: true, name: true, slug: true, blocksOwnDays: true, canBeAssignedWork: true, limitedAccess: true },
        },
        isActive: true,
        passwordHash: true,
        passwordSetAt: true,
        organization: {
          select: {
            id: true, name: true, slug: true, logoUrl: true, currency: true,
            whiteLabel: true, permissions: true,
            timezone: true, dateFormat: true,
            onboardingCompleted: true, plan: true, trialEndsAt: true,
            // One more column on a row this query already reads.
            theme: true,
          },
        },
        // Three days either side of now, because which day counts as "today"
        // depends on the org's timezone and the 6am rule — and the timezone
        // arrives in this same query. Fetching a small window and choosing
        // afterwards costs nothing; a second query to find out what day it is
        // would cost a round trip on every page load.
        attendance: {
          where: { date: { gte: WINDOW_FROM(), lt: WINDOW_TO() } },
          select: { date: true },
        },
        leaveRequests: {
          where: {
            status: "APPROVED",
            startDate: { lt: WINDOW_TO() },
            endDate: { gte: WINDOW_FROM() },
          },
          select: { startDate: true, endDate: true },
        },
      },
    });
    if (user?.organization) theme = resolveTheme(user.organization.theme);
    // Session bound to the credential: a password change/reset since the token
    // was minted (passwordSetAt moved on), or a deactivated account, is a login.
    const pwaOk = user
      ? session.pwa === (user.passwordSetAt ? user.passwordSetAt.getTime() : 0)
      : false;
    if (!user || !user.isActive || !pwaOk) gate = "login";
    else if (!user.organization.onboardingCompleted) gate = "onboarding";
    // Support signs in as the owner; never make them choose the owner's password.
    else if (!user.passwordHash && !support) gate = "set-password";
    else if (
      user.organization.plan === "TRIAL" &&
      user.organization.trialEndsAt &&
      user.organization.trialEndsAt.getTime() < Date.now()
    ) {
      gate = "trial-ended";
    }

    /*
      The day starts with checking in.

      Everything else is behind it on purpose: the point of the board is that
      "who is in today" is true, and it stops being true the moment people can
      get on with their work without saying so. One button, once a day.

      Owners and admins are excused — they review attendance rather than
      record it, and stopping an admin at 7am to ask about their own presence
      would be asking the wrong person.

      Somebody on approved leave passes too. They are not expected in, and
      making them claim they are in order to look something up would put a
      false day into the very record this exists to keep honest.
    */
    if (user && gate === null && !support && !can({ id: user.id, role: user.role }, "attendance.exempt")) {
      const tz = user.organization.timezone || "UTC";
      const today = attendanceDay(new Date(), tz);
      const checkedIn = user.attendance.some((a) => dayString(a.date) === today);
      const onLeave = user.leaveRequests.some(
        (l) => dayString(l.startDate) <= today && dayString(l.endDate) >= today,
      );
      needsCheckIn = !checkedIn && !onLeave;
    }

    // Everything the client's useCurrentUser would have gone and fetched.
    // `plan` and `trialEndsAt` are gate-only and stay on the server.
    if (user && gate === null) {
      const {
        isActive: _a, passwordHash, organization: org,
        attendance: _att, leaveRequests: _lv, ...rest
      } = user;
      const { plan: _plan, trialEndsAt: _t, ...orgSafe } = org;
      seed = { ...rest, hasPassword: !!passwordHash, organization: orgSafe } as CurrentUser;
    }
  } catch {
    // DB unreachable — let the page render; individual API calls will
    // surface their own errors rather than trapping the user in a loop.
  }
  if (gate === "login") redirect("/login");
  if (gate === "onboarding") redirect("/onboarding");
  if (gate === "set-password") redirect("/set-password");
  if (gate === "trial-ended") redirect("/trial-ended");

  return (
    <ToastProvider>
      <ConfirmProvider>
        {/* First thing in the subtree: the class lands before anything
            below it paints. See components/layout/WorkspaceTheme. */}
        <WorkspaceThemeClass theme={theme} />
        <CurrentUserSeed user={seed} />
        {/* Shoot crew (limitedAccess) only reach their few modules — this bounces
            them off any other page they land on directly. */}
        <LimitedAccessGuard />
        {needsCheckIn && <CheckInGate name={seed?.name ?? ""} />}
        <DateInputAutoOpen />
        <StickyHeads />
        {support && (
          <SupportBanner organization={seed?.organization?.name ?? "this workspace"} asName={seed?.name ?? "the owner"} />
        )}
        <div className="min-h-screen app-canvas">
          <Sidebar />
          {/* min-w-0 lets flex children shrink instead of forcing the page
              wider than the phone; overflow-x-clip is the backstop that kills
              any horizontal PAGE scroll without breaking position:sticky. */}
          <main className="lg:ml-[280px] min-h-screen flex flex-col min-w-0 overflow-x-clip appbar-offset bottomnav-offset lg:pt-0 safe-x">
            {children}
          </main>
          <AppTour />
          <PushProvider />
        </div>
      </ConfirmProvider>
    </ToastProvider>
  );
}
