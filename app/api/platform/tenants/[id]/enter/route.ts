import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleApiError, ApiError } from "@/lib/api-errors";
import { requirePlatformAdmin } from "@/lib/platform-admin";
import { signSession, sessionCookieOptions, SESSION_COOKIE } from "@/lib/session";
import { SUPPORT_COOKIE, signSupportMarker } from "@/lib/platform-session";
import { logStatus } from "@/lib/audit";

const SUPPORT_SESSION_S = 60 * 60 * 4; // 4 hours, then sign in again

/**
 * POST /api/platform/tenants/[id]/enter — platform operator only.
 *
 * Opens a workspace with full rights for maintenance and support, by signing
 * this browser in as the workspace's owner (or, failing that, its first
 * admin). No extra account is created, so nothing appears in the team's
 * people lists, assignee pickers or headcounts.
 *
 * Because it is the owner's identity, anything changed while inside is
 * recorded as theirs. Two things keep that honest: an audit row on the owner
 * ("Platform support sign-in") written before the session is issued, and a
 * signed vsf_support cookie that puts a "Support mode" banner on every page
 * until the operator exits.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    requirePlatformAdmin(req);
    const { id } = await params;

    const org = await prisma.organization.findUnique({ where: { id }, select: { id: true, name: true } });
    if (!org) throw new ApiError("Workspace not found", 404);

    const pick = (role: "OWNER" | "ADMIN") =>
      prisma.user.findFirst({
        where: { organizationId: id, role, isActive: true },
        select: { id: true, name: true, passwordSetAt: true },
        orderBy: { createdAt: "asc" },
      });
    const target = (await pick("OWNER")) ?? (await pick("ADMIN"));
    if (!target) throw new ApiError("This workspace has no active owner or admin to sign in as", 404);

    await logStatus({
      organizationId: org.id,
      entityType: "USER",
      entityId: target.id,
      to: "SUPPORT_SIGN_IN",
      note: "Platform support signed in to this workspace for maintenance",
    });

    const res = NextResponse.json({ ok: true, organization: org.name, as: target.name });
    res.cookies.set(
      SESSION_COOKIE,
      signSession(target.id, target.passwordSetAt, SUPPORT_SESSION_S),
      sessionCookieOptions(SUPPORT_SESSION_S),
    );
    // Signed marker bound to this exact session's user: the dashboard shows a
    // "Support mode" banner and skips the attendance check-in only when this
    // verifies AND names the signed-in user, so it can't be forged to dodge
    // check-in. It grants nothing by itself.
    res.cookies.set(SUPPORT_COOKIE, signSupportMarker(target.id, SUPPORT_SESSION_S), sessionCookieOptions(SUPPORT_SESSION_S));
    return res;
  } catch (error) {
    return handleApiError(error, "POST /api/platform/tenants/[id]/enter");
  }
}
