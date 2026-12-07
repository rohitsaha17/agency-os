/**
 * The public base URL for links we send out of the app (emails).
 *
 * Never built from the request's Host header: a forgot-password request with
 * a forged Host would otherwise mail the real user a reset link pointing at
 * an attacker's domain. Order of preference:
 *   1. APP_URL — set explicitly per deployment (e.g. https://studio-floo.gloo.ae)
 *   2. VERCEL_PROJECT_PRODUCTION_URL — Vercel system env, the production domain
 *   3. http://localhost:3000 in development
 */
export function appUrl(path = ""): string {
  const explicit = process.env.APP_URL?.replace(/\/+$/, "");
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const base = explicit || (vercel ? `https://${vercel}` : "http://localhost:3000");
  return `${base}${path.startsWith("/") || !path ? path : `/${path}`}`;
}
