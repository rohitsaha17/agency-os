/* eslint-disable @next/next/no-img-element */

import { BRAND } from "@/lib/brand";

/**
 * The deployment's brand mark (see lib/brand.ts).
 *
 * Vibrnd: public/logo-mark.png — a black glyph on transparent, so on dark
 * surfaces it is flipped white with a CSS invert (transparency survives).
 * Gloo: the orange star, which reads on both light and dark and is never
 * inverted (an inverted orange is blue).
 *
 * `tone="onDark"` (default) → mark for dark surfaces.
 * `tone="onLight"`          → mark for light surfaces.
 */
export function BrandLogo({
  className,
  tone = "onDark",
}: {
  className?: string;
  tone?: "onDark" | "onLight";
}) {
  const invert = BRAND.markInverts && tone === "onDark";
  return (
    <img
      src={BRAND.mark}
      alt=""
      aria-hidden="true"
      draggable={false}
      className={`object-contain select-none ${invert ? "invert" : ""} ${className ?? ""}`}
    />
  );
}

/**
 * For a mark drawn on a surface that follows the theme (light card in light
 * mode, dark card in dark mode): the classes that keep it legible in both.
 */
export const brandMarkThemeClass = BRAND.markInverts ? "dark:invert" : "";

/** Full logo lockup (mark + wordmark) — for marketing-style surfaces. */
export function BrandLogoFull({
  className,
  tone = "onDark",
}: {
  className?: string;
  tone?: "onDark" | "onLight";
}) {
  // A brand with separate light/dark artwork uses it as drawn; one with a
  // single black lockup inverts it for dark surfaces.
  const separate = BRAND.logoOnDark !== BRAND.logoOnLight;
  const src = tone === "onDark" ? BRAND.logoOnDark : BRAND.logoOnLight;
  const invert = !separate && tone === "onDark";
  return (
    <img
      src={src}
      alt={BRAND.fullName}
      draggable={false}
      className={`object-contain select-none ${invert ? "invert" : ""} ${className ?? ""}`}
    />
  );
}

/** Mark + text lockup used in app chrome (text stays crisp as HTML). */
export function BrandLockup({
  markClassName = "w-8 h-8",
  textClassName = "text-base",
}: {
  markClassName?: string;
  textClassName?: string;
}) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <BrandLogo className={markClassName} />
      <span className={`font-bold leading-none tracking-tight ${textClassName}`}>
        {BRAND.company}
        <span className="block text-[0.62em] font-medium tracking-widest uppercase opacity-70 mt-0.5">
          {BRAND.product}
        </span>
      </span>
    </span>
  );
}
