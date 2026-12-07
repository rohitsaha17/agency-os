import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit";
import { apiError } from "@/lib/api-errors";
import {
  PLATFORM_COOKIE, SUPPORT_COOKIE, hasOperatorSession, verifyOperator,
  signOperatorSession, operatorCookieOptions,
} from "@/lib/platform-session";
import { SESSION_COOKIE } from "@/lib/session";

/**
 * Platform-operator sign-in for the console at /admin.
 *   GET    → { signedIn }
 *   POST   { email, password } → sets the operator cookie
 *   DELETE → signs the operator out (and out of any workspace they entered)
 */
export async function GET(req: NextRequest) {
  return NextResponse.json({ signedIn: hasOperatorSession(req) });
}

export async function POST(req: NextRequest) {
  const rl = checkRateLimit(req, "platform:session", { limit: 5, windowSeconds: 60 });
  if (!rl.allowed) return apiError("Too many attempts, please wait a minute", 429);

  let email = "";
  let password = "";
  try {
    const body = await req.json();
    email = String(body?.email ?? "");
    password = String(body?.password ?? "");
  } catch {
    return apiError("Invalid request body", 400);
  }
  if (!verifyOperator(email, password)) return apiError("Incorrect email or password", 401);

  const res = NextResponse.json({ ok: true });
  res.cookies.set(PLATFORM_COOKIE, signOperatorSession(), operatorCookieOptions());
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(PLATFORM_COOKIE, "", { path: "/", maxAge: 0 });
  res.cookies.set(SUPPORT_COOKIE, "", { path: "/", maxAge: 0 });
  res.cookies.set(SESSION_COOKIE, "", { path: "/", maxAge: 0 });
  return res;
}
