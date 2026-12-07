"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/providers/ThemeProvider";

/* ─────────────────────────────────────────────────────────────
   Full pill toggle — used in desktop sidebar footer
   ───────────────────────────────────────────────────────────── */
export function ThemeToggle() {
  const { isDark, toggleTheme } = useTheme();

  return (
    <button
      onClick={toggleTheme}
      type="button"
      aria-label={`Switch to ${isDark ? "light" : "dark"} mode`}
      title={`Switch to ${isDark ? "light" : "dark"} mode`}
      /* Opts out of the 44px coarse-pointer minimum in globals.css. A switch
         is 24px tall by design, and stretching it to 44 turned it into a fat
         rectangle with the knob floating in the middle. The row around it is
         the tap target instead — see Sidebar's dark-mode row. */
      data-fixed-size
      className={`
        relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full
        cursor-pointer transition-colors duration-300
        focus-visible:outline-none focus-visible:ring-2
        focus-visible:ring-indigo-500 focus-visible:ring-offset-2
        ${isDark
          ? "bg-indigo-600 shadow-[0_0_12px_rgb(var(--accent-rgb)/0.55)]"
          : "bg-gray-300 hover:bg-gray-400"
        }
      `}
    >
      {/* Sliding knob */}
      <span
        className={`
          pointer-events-none absolute inline-flex h-5 w-5 items-center justify-center
          rounded-full bg-[#fff] shadow-md
          transition-transform duration-300 ease-in-out
          ${isDark ? "translate-x-[22px]" : "translate-x-0.5"}
        `}
      >
        {isDark ? (
          <Moon className="h-2.5 w-2.5 text-indigo-600" />
        ) : (
          <Sun className="h-2.5 w-2.5 text-amber-500" />
        )}
      </span>
    </button>
  );
}

/* ─────────────────────────────────────────────────────────────
   Icon-only button — used in mobile top bar
   ───────────────────────────────────────────────────────────── */
export function ThemeToggleIcon({ className = "" }: { className?: string }) {
  const { isDark, toggleTheme } = useTheme();

  return (
    <button
      onClick={toggleTheme}
      type="button"
      aria-label={`Switch to ${isDark ? "light" : "dark"} mode`}
      title={`Switch to ${isDark ? "light" : "dark"} mode`}
      className={`
        p-2 rounded-lg transition-colors
        text-gray-500 hover:text-gray-900 hover:bg-gray-100
        focus-visible:outline-none focus-visible:ring-2
        focus-visible:ring-indigo-500
        ${className}
      `}
    >
      {isDark ? (
        <Sun className="h-4 w-4 transition-transform duration-300 rotate-0" />
      ) : (
        <Moon className="h-4 w-4 transition-transform duration-300 rotate-0" />
      )}
    </button>
  );
}
