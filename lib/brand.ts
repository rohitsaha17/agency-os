/**
 * Which company this deployment is branded as.
 *
 * Deployment-level, not workspace-level: the login page has no workspace yet,
 * and the product name, icons and manifest are the same for everyone who
 * opens this URL. Set NEXT_PUBLIC_BRAND=gloo on the Gloo deployment; anything
 * else (including unset) is Vibrnd. Inlined at build time, so it is a constant
 * on both server and client.
 *
 * A workspace's own colour theme (Organization.theme) still applies on top of
 * the Vibrnd deployment; on the Gloo deployment every workspace defaults to
 * the Gloo theme.
 */

import type { WorkspaceTheme } from "@/lib/theme";

export type BrandId = "vibrnd" | "gloo";

export interface Brand {
  id: BrandId;
  company: string;
  product: string;
  fullName: string;
  contactEmail: string;
  /** Theme a workspace falls back to when its row names none. */
  defaultTheme: WorkspaceTheme;
  /** Wordmark for dark surfaces and for light surfaces. */
  logoOnDark: string;
  logoOnLight: string;
  /** Square-ish mark for tight spots (collapsed rail, loader). */
  mark: string;
  /** Whether `mark` is single-colour artwork that needs inverting on dark. */
  markInverts: boolean;
  iconDir: string;
  themeColor: string;
  heroArt: string;
  loginArt: string;
}

const BRANDS: Record<BrandId, Brand> = {
  vibrnd: {
    id: "vibrnd",
    company: "Vibrnd",
    product: "Studio Flow",
    fullName: "Vibrnd Studio Flow",
    contactEmail: "hello@vibrnd.studio",
    defaultTheme: "default",
    logoOnDark: "/logo-full.png",
    logoOnLight: "/logo-full.png",
    mark: "/logo-mark.png",
    markInverts: true,
    iconDir: "/icons",
    themeColor: "#4f46e5",
    heroArt: "/brand/vibrnd/hero.webp",
    loginArt: "/brand/vibrnd/login.webp",
  },
  gloo: {
    id: "gloo",
    company: "Gloo",
    product: "Studio Flow",
    fullName: "Gloo Studio Flow",
    contactEmail: "info@gloo.ae",
    defaultTheme: "glo",
    logoOnDark: "/brand/gloo/logo-light.png",
    logoOnLight: "/brand/gloo/logo-dark.png",
    mark: "/brand/gloo/star.png",
    markInverts: false,
    iconDir: "/brand/gloo/icons",
    themeColor: "#ff4d1d",
    heroArt: "/brand/gloo/hero.webp",
    loginArt: "/brand/gloo/login.webp",
  },
};

export const BRAND: Brand = BRANDS[process.env.NEXT_PUBLIC_BRAND === "gloo" ? "gloo" : "vibrnd"];
