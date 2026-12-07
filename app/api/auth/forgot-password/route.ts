import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, rateLimit } from "@/lib/rate-limit";
import { apiError, handleApiError } from "@/lib/api-errors";
import { mintSetupToken } from "@/lib/setup-token";
import { isEmailConfigured, sendEmail, emailLayout } from "@/lib/email";
import { appUrl } from "@/lib/app-url";
import { notifyMany } from "@/lib/notify";
import { workspaceAdmins } from "@/lib/portal";
import { logStatus } from "@/lib/audit";
import { BRAND } from "@/lib/brand";

const RESET_TTL_MS = 1000 * 60 * 60; // 1 hour

/**
 * POST /api/auth/forgot-password — PUBLIC. "I can't sign in."
 *
 * With email configured (RESEND_API_KEY): mints a single-use, 1-hour token and
 * mails a reset link to the account's own address. Holding the inbox is the
 * proof, so this is safe on a live account in a way an email-only reset never
 * was. The token reuses the setup-token columns (no schema change): it is
 * hashed at rest, expires, and is consumed by POST /api/auth/reset-password.
 *
 * Without email: nothing can prove identity, so nothing about the account
 * changes. The workspace's owners/admins get an in-app notice instead and use
 * the existing admin reset in People › Staff.
 *
 * The response is identical whether or not the address exists; `channel`
 * describes this deployment's setup, never the account.
 */
export async function POST(req: NextRequest) {
  const rl = checkRateLimit(req, "auth:forgot-password", { limit: 5, windowSeconds: 60 });
  if (!rl.allowed) return apiError("Too many attempts, please wait a minute", 429);

  let email = "";
  try {
    email = String((await req.json())?.email ?? "").trim().toLowerCase();
  } catch {
    return apiError("Invalid request body", 400);
  }
  if (!email || !email.includes("@") || email.length > 200) {
    return apiError("Please enter a valid email address", 400);
  }

  const channel = isEmailConfigured() ? "email" : "admin";
  const reply = NextResponse.json({ ok: true, channel });

  // Per-address throttle, so the endpoint can't be used to flood an inbox or
  // an admin's notifications. Over the limit we still answer the same way.
  if (!rateLimit(`auth:forgot-password:addr:${email}`, { limit: 3, windowSeconds: 15 * 60 }).allowed) {
    return reply;
  }

  try {
    const user = await prisma.user.findFirst({
      where: { email: { equals: email, mode: "insensitive" }, isActive: true },
      select: { id: true, name: true, email: true, organizationId: true },
    });
    if (!user) return reply;

    if (channel === "email") {
      const { token, hash, expiresAt } = mintSetupToken(RESET_TTL_MS);
      await prisma.user.update({
        where: { id: user.id },
        data: { setupTokenHash: hash, setupTokenExpiresAt: expiresAt },
      });
      const link = appUrl(`/reset-password?token=${encodeURIComponent(token)}`);
      const { html, text } = emailLayout({
        heading: "Reset your password",
        paragraphs: [
          `Hi ${user.name.split(" ")[0] || "there"},`,
          `Someone (hopefully you) asked to reset the password for your ${BRAND.fullName} account. The link below works once and expires in one hour.`,
        ],
        cta: { label: "Choose a new password", url: link },
        footnote: "Didn't ask for this? You can ignore this email — your password stays the same.",
      });
      await sendEmail({ to: user.email, subject: `Reset your ${BRAND.fullName} password`, html, text });
    } else {
      const admins = (await workspaceAdmins(user.organizationId)).filter((a) => a.id !== user.id);
      await notifyMany(admins.map((a) => a.id), {
        organizationId: user.organizationId,
        type: "PASSWORD_HELP",
        title: `${user.name} can't sign in`,
        body: `${user.email} asked for a password reset. Reset it from People › Staff and share the temporary password with them directly.`,
        link: "/hr?tab=staff",
      });
    }

    await logStatus({
      organizationId: user.organizationId,
      entityType: "USER",
      entityId: user.id,
      to: "PASSWORD_RESET_REQUESTED",
      note: channel === "email" ? "Reset link emailed" : "Admins notified (email not configured)",
    });
    return reply;
  } catch (error) {
    return handleApiError(error, "POST /api/auth/forgot-password");
  }
}
