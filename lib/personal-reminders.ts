/**
 * Reminders for personal to-dos that have a time ("Call the printer · 17:00").
 *
 * There's no minute-by-minute scheduler on the hosting plan (Vercel Hobby
 * crons run at most once a day), so the reminder is raised lazily: whenever
 * the person's own app checks its notifications (every minute while it's
 * open, and on returning to the tab), anything of theirs that has come due
 * today is turned into a notification plus a push. A reminder that came due
 * while the app was closed fires the next time they open it, the same day.
 *
 * Cheap by design: one indexed query on (userId, date) for the caller alone.
 * Each reminder carries a dedupeKey that includes the day and the time, so
 * two tabs polling at once can't send it twice, and moving an item to a new
 * time arms it again.
 */
import { prisma } from "@/lib/prisma";
import { sendPushInBackground } from "@/lib/push";

/** "YYYY-MM-DD HH:MM" for an instant, on the workspace's wall clock. */
function wallClock(d: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")}`;
}

function validTimeZone(tz: string | null | undefined): string {
  if (!tz) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    return "UTC";
  }
}

/** Normalise "9:5", "09:05", "9:05 " to "09:05"; null if it isn't a time. */
function normaliseTime(raw: string | null): string | null {
  const m = raw?.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]), min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

/**
 * Raise any of this user's personal reminders that are due now.
 * Never throws: a reminder must never break the notifications feed.
 */
export async function firePersonalReminders(
  user: { id: string; organizationId: string; organization?: { timezone?: string | null } | null },
  now: Date = new Date(),
): Promise<number> {
  try {
    const tz = validTimeZone(user.organization?.timezone);
    const nowLocal = wallClock(now, tz);
    const today = nowLocal.slice(0, 10);

    // Personal items are dates, stored at UTC midnight of the chosen day.
    const dayStart = new Date(`${today}T00:00:00.000Z`);
    const items = await prisma.personalItem.findMany({
      where: {
        userId: user.id,
        done: false,
        time: { not: null },
        date: { gte: dayStart, lt: new Date(dayStart.getTime() + 86_400_000) },
      },
      select: { id: true, title: true, note: true, time: true, createdAt: true },
      take: 100,
    });

    let fired = 0;
    for (const item of items) {
      const time = normaliseTime(item.time);
      if (!time) continue;
      const dueAt = `${today} ${time}`;
      if (nowLocal < dueAt) continue; // not yet
      // Added after its own time had already passed — the person knows; a
      // reminder for something they just typed in would only be noise.
      if (wallClock(item.createdAt, tz) >= dueAt) continue;

      try {
        await prisma.notification.create({
          data: {
            organizationId: user.organizationId,
            userId: user.id,
            type: "PERSONAL_REMINDER",
            title: `Reminder · ${time} — ${item.title}`,
            body: item.note ?? null,
            link: "/my-calendar",
            dedupeKey: `personal:${item.id}:${today}:${time}`,
          },
        });
      } catch {
        continue; // already sent (unique dedupeKey) — or a race with another tab
      }
      sendPushInBackground(user.id, {
        title: `Reminder · ${time}`,
        body: item.title,
        link: "/my-calendar",
      });
      fired++;
    }
    return fired;
  } catch (err) {
    console.error("[personal-reminders] failed:", err);
    return 0;
  }
}
