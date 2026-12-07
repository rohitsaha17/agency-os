import React from "react";

/**
 * The app's own glyph set — module and action icons drawn for Studio Flow
 * (public/glyphs/*.png), used where an icon names a place or an action:
 * navigation, shortcuts, dashboard tiles. Small utility marks (chevrons,
 * close, arrows) stay lucide vectors.
 *
 * Each PNG is a white-on-transparent mask whose alpha carries the duotone
 * (primary shape opaque, secondary details ~45%). It is painted with
 * `currentColor` through mask-image, so a glyph takes whatever text colour
 * its parent sets — accent when active, muted when idle, the right colour in
 * every theme and in dark mode — exactly like the vector icons it replaces.
 */
export const GLYPHS = [
  "dashboard", "clients", "projects", "tasks", "approvals", "my-calendar",
  "messages", "team-calendar", "files", "reports", "activity", "people",
  "expenses", "contracts", "invoices", "settings", "search", "notifications",
  "upload", "wallet", "alert", "throughput", "add-client", "sparkle",
] as const;

export type GlyphName = (typeof GLYPHS)[number];

export function Glyph({
  name,
  className = "w-5 h-5",
  style,
  title,
}: {
  name: GlyphName;
  className?: string;
  style?: React.CSSProperties;
  /** Accessible name. Omit when the glyph sits beside a visible label. */
  title?: string;
}) {
  const url = `url(/glyphs/${name}.png)`;
  return (
    <span
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      className={`glyph ${className}`}
      style={{ WebkitMaskImage: url, maskImage: url, ...style }}
    />
  );
}

/**
 * A glyph as a component type, for places that take `icon: ElementType`
 * (the sidebar's nav table, quick-action lists) and pass it a className.
 */
const cache = new Map<GlyphName, React.FC<{ className?: string }>>();
export function glyph(name: GlyphName): React.FC<{ className?: string }> {
  let C = cache.get(name);
  if (!C) {
    C = function GlyphIcon({ className }: { className?: string }) {
      return <Glyph name={name} className={className} />;
    };
    C.displayName = `Glyph(${name})`;
    cache.set(name, C);
  }
  return C;
}
