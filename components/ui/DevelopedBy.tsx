/* eslint-disable @next/next/no-img-element */

import { BRAND } from "@/lib/brand";

/**
 * "Developed by Vibrnd.in" — the builder's credit, shown on deployments
 * branded for someone else (Gloo). On Vibrnd's own deployment the whole app
 * already carries the Vibrnd name, so the line would only repeat it.
 *
 * `tone` follows the surface: "auto" for theme-following chrome (the rail),
 * "dark" for the always-dark auth scenes.
 */
export function DevelopedBy({
  className = "",
  tone = "auto",
}: {
  className?: string;
  tone?: "auto" | "dark";
}) {
  if (BRAND.id === "vibrnd") return null;
  // The Vibrnd mark is black artwork: invert it on dark surfaces.
  const markInvert = tone === "dark" ? "invert" : "dark:invert";
  const text = tone === "dark" ? "text-slate-400 hover:text-white" : "text-gray-400 hover:text-gray-600";
  return (
    <a
      href="https://vibrnd.in"
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex items-center gap-1.5 text-[11px] font-medium transition-colors ${text} ${className}`}
    >
      Developed by
      <img src="/logo-mark.png" alt="" aria-hidden="true" draggable={false} className={`w-3.5 h-3.5 object-contain opacity-80 ${markInvert}`} />
      <span className="font-semibold">Vibrnd.in</span>
    </a>
  );
}
