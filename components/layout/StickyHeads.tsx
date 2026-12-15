"use client";

import { useEffect } from "react";

/**
 * Keeps each page's title and tab bar pinned to the top while it scrolls.
 *
 * A page marks the strips that should stay in view with `data-sticky-head`
 * (usually the title strip and the tab bar). They are often separate
 * siblings — a project page has a title strip, a team strip that is allowed
 * to scroll away, and a tab strip — so a fixed `top` in CSS can't stack
 * them. This measures them in order and gives each its `top`, so they sit
 * one under another below the mobile app bar (or at 0 on desktop).
 *
 * It also publishes the total height as `--page-head-h`, which the sticky
 * table boxes (.sticky-head) and list header rows (.sticky-row) use so they
 * stop just under the pinned header instead of sliding beneath it.
 *
 * Only on screens with room to spare (see STICKY_QUERY, mirrored in
 * glow.css): on a phone a pinned title + tabs would eat a third of the
 * screen, so there the header scrolls away as before.
 */
const STICKY_QUERY = "(min-width: 768px) and (min-height: 600px)";

export function StickyHeads() {
  useEffect(() => {
    const root = document.documentElement;
    const main = document.querySelector("main");
    if (!main) return;
    const mq = window.matchMedia(STICKY_QUERY);
    let frame = 0;
    const observed = new Set<Element>();
    const ro = new ResizeObserver(() => schedule());

    function layout() {
      frame = 0;
      const heads = Array.from(main!.querySelectorAll<HTMLElement>("[data-sticky-head]"))
        .filter((el) => el.offsetParent !== null);

      // Watch the heads we have for size changes (tabs wrapping, a banner…).
      for (const el of heads) if (!observed.has(el)) { ro.observe(el); observed.add(el); }
      for (const el of observed) if (!heads.includes(el as HTMLElement)) { ro.unobserve(el); observed.delete(el); }

      // The app bar's height is exactly main's top padding (0 on desktop).
      const base = parseFloat(getComputedStyle(main!).paddingTop) || 0;
      let acc = 0;
      if (!mq.matches || heads.length === 0) {
        for (const el of heads) el.style.top = "";
      } else {
        for (const el of heads) {
          el.style.top = `${base + acc}px`;
          acc += el.offsetHeight;
        }
      }
      root.style.setProperty("--page-head-h", `${acc}px`);
      fitTables(base + acc);
    }

    /**
     * Size each table box (.sticky-head) so that, scrolled to the end of the
     * page, it sits entirely below the pinned header — otherwise whatever is
     * under the table (padding, the tablet bottom nav) lets the page scroll
     * a little further and the table's own header slides under the title.
     * glow.css carries a CSS-only max-height as the fallback.
     */
    function fitTables(top: number) {
      const boxes = Array.from(main!.querySelectorAll<HTMLElement>("div.sticky-head"))
        .filter((el) => el.offsetParent !== null);
      for (const box of boxes) {
        if (window.innerWidth < 640) { box.style.maxHeight = ""; continue; }
        const below = spaceBelow(box);
        // A table with a lot of page after it is scrolled past, not to; it
        // only needs to fit the screen.
        const reserve = below < window.innerHeight * 0.4 ? below : 16;
        box.style.maxHeight = `${Math.max(256, Math.floor(window.innerHeight - top - reserve - 16))}px`;
      }
    }

    /** In-flow content + padding between the bottom of `el` and the end of main. */
    function spaceBelow(el: HTMLElement): number {
      let total = 0;
      let node: HTMLElement = el;
      while (node !== main && node.parentElement) {
        const parent = node.parentElement;
        const last = parent.lastElementChild as HTMLElement | null;
        if (last) {
          total += Math.max(0, last.getBoundingClientRect().bottom - node.getBoundingClientRect().bottom);
          total += parseFloat(getComputedStyle(last).marginBottom) || 0;
        }
        const pcs = getComputedStyle(parent);
        total += (parseFloat(pcs.paddingBottom) || 0) + (parseFloat(pcs.borderBottomWidth) || 0);
        node = parent;
      }
      return total;
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(layout);
    }

    // Pages render and swap their headers client-side; re-measure when the
    // tree changes. Batched to one measure per frame, and the work is a
    // handful of offsetHeight reads.
    const mo = new MutationObserver(schedule);
    mo.observe(main, { childList: true, subtree: true });
    mq.addEventListener("change", schedule);
    window.addEventListener("resize", schedule);
    schedule();

    return () => {
      mo.disconnect();
      ro.disconnect();
      mq.removeEventListener("change", schedule);
      window.removeEventListener("resize", schedule);
      if (frame) cancelAnimationFrame(frame);
      root.style.setProperty("--page-head-h", "0px");
    };
  }, []);

  return null;
}
