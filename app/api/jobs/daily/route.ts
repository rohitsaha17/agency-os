import { NextRequest, NextResponse } from "next/server";
import { runDailyScan } from "@/lib/jobs";
import { apiError, handleApiError } from "@/lib/api-errors";
import { requireAuth, requireRole } from "@/lib/auth";
import { secureEquals } from "@/lib/secure-compare";

// The scan walks every workspace; give it room beyond the default timeout.
export const maxDuration = 60;
export const dynamic = "force-dynamic";

/**
 * GET /api/jobs/daily — the Vercel Cron entry point (vercel.json "crons").
 *
 * Vercel calls a cron path with GET and, when the project has a CRON_SECRET
 * env var, an `Authorization: Bearer <CRON_SECRET>` header. Without that
 * secret configured this refuses every call — the route must never be a
 * public "spam everyone" button. JOB_SECRET is accepted too, so an external
 * scheduler already set up for the POST hook can use either.
 */
export async function GET(req: NextRequest) {
  try {
    const auth = req.headers.get("authorization") ?? "";
    const bearer = auth.startsWith("Bearer ") ? auth.slice(7) : null;
    const ok =
      secureEquals(bearer, process.env.CRON_SECRET) ||
      secureEquals(bearer, process.env.JOB_SECRET);
    if (!ok) return apiError("Unauthorized", 401);
    const result = await runDailyScan(new Date(), false);
    console.log("[cron] daily scan", JSON.stringify(result));
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error, "GET /api/jobs/daily");
  }
}

// POST /api/jobs/daily — run the daily scan.
// Auth: EITHER x-job-secret = JOB_SECRET (cron, sweeps ALL tenants) OR an ADMIN
// session (the Settings "Run daily scan now" button, scoped to THAT admin's own
// org). Admin runs use force=true so the dev button works repeatedly;
// per-notification dedupe keeps it safe.
export async function POST(req: NextRequest) {
  try {
    // QA-022: constant-time compare, and never treat a missing secret as a match.
    const headerOk = secureEquals(req.headers.get("x-job-secret"), process.env.JOB_SECRET);
    if (headerOk) {
      // Trusted platform cron — sweep every tenant.
      const result = await runDailyScan(new Date(), false);
      return NextResponse.json(result);
    }
    // QA-022: a tenant admin may run it, but ONLY for their own org — the job
    // used to sweep all tenants, so one admin's click ran everyone's scan.
    const user = await requireAuth(req);
    requireRole(user, ["ADMIN"]);
    const result = await runDailyScan(new Date(), true, user.organizationId);
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error, "POST /api/jobs/daily");
  }
}
