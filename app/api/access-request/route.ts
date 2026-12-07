import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, handleApiError, ApiError } from "@/lib/api-errors";
import { checkRateLimit } from "@/lib/rate-limit";
import { BRAND } from "@/lib/brand";
import { notifyMany } from "@/lib/notify";
import { resolvePortalOrgId, workspaceAdmins } from "@/lib/portal";
import { isEmailConfigured, sendEmail, emailLayout } from "@/lib/email";
import { appUrl } from "@/lib/app-url";

/**
 * POST /api/access-request — PUBLIC. Internal-portal deployments only.
 *
 * Someone on the team who has no account yet asks an administrator for one.
 * Nothing is created: the request is recorded (trial_requests, so it also
 * shows in the platform console) and the workspace's owners/admins are told —
 * in-app, and by email when Resend is configured. An admin then adds the
 * person from People › Staff as usual.
 */
export async function POST(req: NextRequest) {
  if (BRAND.id !== "gloo") return apiError("Not found", 404);

  try {
    const rl = checkRateLimit(req, "access-request", { limit: 5, windowSeconds: 60 });
    if (!rl.allowed) return apiError("Too many requests, please try again shortly", 429);

    const body = await req.json();
    const clip = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
    const name = clip(body?.name, 200);
    const email = clip(body?.email, 200).toLowerCase();
    const team = clip(body?.team, 120);
    const reason = clip(body?.reason, 1000);

    if (!name) throw new ApiError("Your name is required", 400);
    if (!email.includes("@")) throw new ApiError("A valid work email is required", 400);

    await prisma.trialRequest.create({
      data: {
        agencyName: `${BRAND.company} · access request`,
        contactName: name,
        email,
        services: team || null,
        message: reason || null,
      },
    });

    const orgId = await resolvePortalOrgId();
    if (orgId) {
      const admins = await workspaceAdmins(orgId);
      await notifyMany(admins.map((a) => a.id), {
        organizationId: orgId,
        type: "ACCESS_REQUEST",
        title: `${name} is asking for access`,
        body: `${email}${team ? ` · ${team}` : ""}${reason ? ` — ${reason.slice(0, 140)}` : ""}`,
        link: "/hr?tab=staff",
      });

      const recipients = admins.map((a) => a.email).filter(Boolean);
      if (isEmailConfigured() && recipients.length) {
        const { html, text } = emailLayout({
          heading: `${name} is asking for access`,
          paragraphs: [
            `${name} (${email}) requested an account on ${BRAND.fullName}.`,
            ...(team ? [`Team / role: ${team}`] : []),
            ...(reason ? [`Note: ${reason}`] : []),
            "If they should have access, add them from People › Staff. If not, no action is needed.",
          ],
          cta: { label: "Open People › Staff", url: appUrl("/hr?tab=staff") },
        });
        await sendEmail({
          to: recipients,
          subject: `Access request: ${name}`,
          html, text,
          replyTo: email,
        });
      }
    }

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    return handleApiError(error, "POST /api/access-request");
  }
}
