import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rate-limit";
import { apiError, handleApiError } from "@/lib/api-errors";
import { hashPassword, validatePassword } from "@/lib/password";
import { signSession, sessionCookieOptions, SESSION_COOKIE } from "@/lib/session";
import { hashSetupToken } from "@/lib/setup-token";
import { logStatus } from "@/lib/audit";

/**
 * POST /api/auth/reset-password — PUBLIC, token-gated. { token, password }
 *
 * Consumes the single-use token from a forgot-password email (or an invite
 * link — both live in the setup-token columns) and sets a new password, on an
 * account that may already have one. Stamping passwordSetAt signs out every
 * other session for the account (QA-002), which is what you want after "I
 * think someone knows my password". Signs the caller in on success.
 */
export async function POST(req: NextRequest) {
  const rl = checkRateLimit(req, "auth:reset-password", { limit: 10, windowSeconds: 60 });
  if (!rl.allowed) return apiError("Too many attempts, please wait a minute", 429);

  let token: unknown;
  let password: unknown;
  try {
    const body = await req.json();
    token = body?.token;
    password = body?.password;
  } catch {
    return apiError("Invalid request body", 400);
  }

  const pwError = validatePassword(password);
  if (pwError) return apiError(pwError, 400);

  const INVALID = "This reset link is invalid or has expired. Request a new one from the sign-in page.";
  if (!token || typeof token !== "string") return apiError(INVALID, 400);

  try {
    const user = await prisma.user.findFirst({
      where: { setupTokenHash: hashSetupToken(token), isActive: true },
      select: {
        id: true, organizationId: true, setupTokenExpiresAt: true,
        organization: { select: { onboardingCompleted: true } },
      },
    });
    if (!user || !user.setupTokenExpiresAt || user.setupTokenExpiresAt.getTime() < Date.now()) {
      return apiError(INVALID, 400);
    }

    const passwordSetAt = new Date();
    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: hashPassword(String(password)),
        passwordSetAt,
        mustChangePassword: false,
        setupTokenHash: null,
        setupTokenExpiresAt: null,
      },
    });

    await logStatus({
      organizationId: user.organizationId,
      entityType: "USER",
      entityId: user.id,
      to: "PASSWORD_RESET",
      userId: user.id,
      note: "Password reset via emailed link",
    });

    const res = NextResponse.json({ ok: true, needsOnboarding: !user.organization.onboardingCompleted });
    res.cookies.set(SESSION_COOKIE, signSession(user.id, passwordSetAt), sessionCookieOptions());
    return res;
  } catch (error) {
    return handleApiError(error, "POST /api/auth/reset-password");
  }
}
