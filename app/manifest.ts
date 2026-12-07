import type { MetadataRoute } from "next";
import { BRAND } from "@/lib/brand";

/**
 * Web app manifest — what a phone reads when someone installs Studio Flow.
 *
 * Served from /manifest.webmanifest; Next builds the route from this file, so
 * the icon paths and the name live in one typed place rather than in a JSON
 * blob nobody remembers to update.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: BRAND.fullName,
    // Home screens truncate at roughly 12 characters; "Studio Flow" is eleven.
    short_name: BRAND.product,
    description:
      "Run your creative agency on one flow — clients, projects, tasks, invoices, files and more.",
    id: "/",
    start_url: "/",
    // Where an install lands: the dashboard, not the marketing page. The
    // people who install this are signed in.
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    theme_color: BRAND.themeColor,
    background_color: "#07070b",
    categories: ["business", "productivity"],
    icons: [
      { src: `${BRAND.iconDir}/icon-192.png`, sizes: "192x192", type: "image/png", purpose: "any" },
      { src: `${BRAND.iconDir}/icon-512.png`, sizes: "512x512", type: "image/png", purpose: "any" },
      // Maskable is separate on purpose: launchers crop to a circle or a
      // squircle, and cropping the `any` icon would cut the mark.
      { src: `${BRAND.iconDir}/icon-192-maskable.png`, sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: `${BRAND.iconDir}/icon-512-maskable.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Today's tasks", url: "/tasks" },
      { name: "Approvals", url: "/approvals" },
      { name: "Team calendar", url: "/calendar" },
    ],
  };
}
