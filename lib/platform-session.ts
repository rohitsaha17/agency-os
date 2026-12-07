import { createHash } from "node:crypto";
import { verifyPassword } from "@/lib/password";
import { signSession, verifySession, sessionCookieOptions } from "@/lib/session";
import { secureEquals } from "@/lib/secure-compare";

/**
 * The platform operator — the app owner / maintenance team — signs in with an
 * email and password that live in the deployment's environment, not in any
 * workspace:
 *
 *   PLATFORM_OPERATOR_EMAIL           the sign-in email
 *   PLATFORM_OPERATOR_PASSWORD_HASH   output of `npm run hash-password`
 *
 * Only the hash is stored, so the password itself is never in Vercel, the
 * database, or the repo. Unset either variable and operator sign-in is off.
 *
 * A signed-in operator gets a short-lived httpOnly cookie that unlocks the
 * platform console (/admin) exactly like PLATFORM_ADMIN_KEY does. Changing the
 * hash (a new password) invalidates every outstanding operator cookie.
 */

export const PLATFORM_COOKIE = "vsf_platform";
export const SUPPORT_COOKIE = "vsf_support";
const OPERATOR_UID = "platform:operator";
const EIGHT_HOURS_S = 60 * 60 * 8;

function operatorConfig(): { email: string; hash: string } | null {
  const email = process.env.PLATFORM_OPERATOR_EMAIL?.trim().toLowerCase();
  // Stored as scrypt:<salt>:<hash> — colons rather than the usual `$`, which
  // .env loaders (Next's included) would try to expand as variables.
  const hash = process.env.PLATFORM_OPERATOR_PASSWORD_HASH?.trim().replace(/^scrypt:([0-9a-f]+):([0-9a-f]+)$/, "scrypt$$$1$$$2");
  return email && hash ? { email, hash } : null;
}

/** Binds a cookie to the current password hash without revealing it. */
function hashFingerprint(hash: string): Date {
  return new Date(parseInt(createHash("sha256").update(hash).digest("hex").slice(0, 12), 16));
}

export function isOperatorEmail(email: string): boolean {
  const cfg = operatorConfig();
  return !!cfg && secureEquals(email.trim().toLowerCase(), cfg.email);
}

export function verifyOperator(email: string, password: string): boolean {
  const cfg = operatorConfig();
  if (!cfg || !secureEquals(email.trim().toLowerCase(), cfg.email)) return false;
  return verifyPassword(password, cfg.hash);
}

export function signOperatorSession(): string {
  const cfg = operatorConfig();
  if (!cfg) throw new Error("Platform operator is not configured");
  return signSession(OPERATOR_UID, hashFingerprint(cfg.hash), EIGHT_HOURS_S);
}

export function operatorCookieOptions() {
  return sessionCookieOptions(EIGHT_HOURS_S);
}

/** True when the request carries a valid, current operator cookie. */
export function hasOperatorSession(req: Request): boolean {
  const cfg = operatorConfig();
  if (!cfg) return false;
  const raw = req.headers.get("cookie") ?? "";
  const token = raw.split(/;\s*/).find((c) => c.startsWith(`${PLATFORM_COOKIE}=`))?.slice(PLATFORM_COOKIE.length + 1);
  const payload = verifySession(token ? decodeURIComponent(token) : null);
  return !!payload && payload.uid === OPERATOR_UID && payload.pwa === hashFingerprint(cfg.hash).getTime();
}

/** Marker that the session for `userId` was opened by platform support. */
export function signSupportMarker(userId: string, maxAgeSeconds: number): string {
  return signSession(`support:${userId}`, null, maxAgeSeconds);
}

/** True when `marker` is a valid support marker for exactly this user. */
export function isSupportSession(marker: string | null | undefined, userId: string): boolean {
  const payload = verifySession(marker);
  return !!payload && payload.uid === `support:${userId}`;
}
