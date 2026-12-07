import type { Metadata, Viewport } from "next";
import { Manrope, Sora } from "next/font/google";
import "./globals.css";
import "./glow.css";
import { BRAND } from "@/lib/brand";
import { themeClass } from "@/lib/theme";

const sans = Manrope({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const display = Sora({ subsets: ["latin"], variable: "--font-display", display: "swap" });
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { ServiceWorkerProvider } from "@/components/providers/ServiceWorkerProvider";

export const metadata: Metadata = {
  // The installed app is "Studio Flow" — that is what fits under an icon and
  // what people call it. The full name is the title so a tab says whose it is.
  title: {
    default: BRAND.fullName,
    template: `%s · ${BRAND.fullName}`,
  },
  applicationName: BRAND.product,
  description:
    "Run your creative agency on one flow — clients, projects, tasks, invoices, files and more.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: `${BRAND.iconDir}/icon-192.png`, sizes: "192x192", type: "image/png" },
      { url: `${BRAND.iconDir}/icon-512.png`, sizes: "512x512", type: "image/png" },
    ],
    apple: `${BRAND.iconDir}/apple-touch-icon.png`,
  },
  appleWebApp: {
    capable: true,
    title: BRAND.product,
    // Translucent, so the app's own chrome runs up behind the clock.
    statusBarStyle: "black-translucent",
  },
  // A detected phone number turning into a link inside an invoice is worse
  // than useless.
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  // Matches the manifest and the sidebar chip, so the phone's status bar and
  // the splash screen are the same indigo the app opens into.
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: BRAND.themeColor },
    { media: "(prefers-color-scheme: dark)", color: "#07070b" },
  ],
  width: "device-width",
  initialScale: 1,
  // Edge to edge. The app bar, the drawer, the full-height panes and the
  // modals all pad themselves off --safe-* now (see globals.css), so the page
  // can paint into the notch and the home-indicator strip without anything
  // ending up underneath them.
  viewportFit: "cover",
};

/*
 * Inline script injected BEFORE React hydrates.
 * Reads localStorage and sets .dark on <html> immediately —
 * eliminates the "flash of wrong theme" on first load.
 */
const themeInitScript = `
try {
  var t = localStorage.getItem('theme');
  var p = window.matchMedia('(prefers-color-scheme: dark)').matches;
  if (t === 'dark' || (!t && p)) {
    document.documentElement.classList.add('dark');
  }
} catch(e) {}
`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    /*
     * suppressHydrationWarning: React will reconcile the server-rendered
     * HTML with the client even if .dark was added by the script above,
     * avoiding a mismatch warning.
     */
    <html lang="en" suppressHydrationWarning className={`${sans.variable} ${display.variable} ${themeClass(BRAND.defaultTheme)}`}>
      <head>
        {/*
          Next emits the standardised `mobile-web-app-capable`. iOS before
          16.4 only understands the legacy spelling, and without it "Add to
          Home Screen" opens the app in a Safari tab with the address bar
          rather than as an app. Costs one tag; nothing newer is harmed by it.
        */}
        <meta name="apple-mobile-web-app-capable" content="yes" />
        {/* eslint-disable-next-line @next/next/no-sync-scripts */}
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="antialiased">
        <ThemeProvider>{children}</ThemeProvider>
        <ServiceWorkerProvider />
      </body>
    </html>
  );
}
