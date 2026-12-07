import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { BrandLogo, BrandLogoFull } from "@/components/ui/BrandLogo";
import { BRAND } from "@/lib/brand";
import { DevelopedBy } from "@/components/ui/DevelopedBy";

/**
 * The single-card auth scene shared by the smaller sign-in side pages
 * (forgot password, request access): brand backdrop, lockup, card, a way
 * back to sign-in, and the footer credit.
 */
export function AuthShell({ children, wide = false }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="auth-scene min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center px-4 py-10 sm:px-6">
      {/* eslint-disable-next-line @next/next/no-img-element -- decorative backdrop */}
      <img src={BRAND.loginArt} alt="" aria-hidden="true" className="auth-art" />
      <div className={`relative w-full ${wide ? "max-w-lg" : "max-w-[420px]"}`}>
        <div className="flex items-center justify-between mb-6">
          <Link href="/login" className="flex items-center gap-3 text-white">
            {BRAND.id === "gloo" ? (
              <>
                <BrandLogoFull tone="onDark" className="h-8 w-auto" />
                <span className="pl-3 border-l border-white/15 text-[10px] font-semibold tracking-[0.25em] uppercase text-slate-400">
                  {BRAND.product}
                </span>
              </>
            ) : (
              <>
                <BrandLogo className="w-9 h-9" />
                <span className="leading-tight">
                  <span className="block text-lg font-bold tracking-tight">{BRAND.company}</span>
                  <span className="block text-[10px] font-medium tracking-[0.25em] uppercase text-slate-400">{BRAND.product}</span>
                </span>
              </>
            )}
          </Link>
          <Link href="/login" className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-white transition-colors">
            <ArrowLeft className="w-3.5 h-3.5" /> Sign in
          </Link>
        </div>
        <div className="auth-card glow-edge rounded-[28px] p-7 sm:p-9 rise">{children}</div>
        <div className="mt-6 flex justify-center">
          <DevelopedBy tone="dark" />
        </div>
      </div>
    </div>
  );
}

export const authInputCls =
  "w-full px-4 py-3 text-sm rounded-xl bg-white/[0.04] border border-white/10 text-slate-100 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/60 focus:border-indigo-500";
export const authButtonCls =
  "auth-cta w-full flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold rounded-xl text-white transition disabled:opacity-60";
export const authLabelCls = "block text-xs font-medium text-slate-400 mb-1.5";
