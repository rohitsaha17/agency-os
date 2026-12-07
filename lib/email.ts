import { BRAND } from "@/lib/brand";

/**
 * Transactional email via Resend (https://resend.com).
 *
 * Talks to Resend's REST API with fetch — no SDK dependency for one POST.
 * Configured entirely by environment:
 *
 *   RESEND_API_KEY   re_…  (required to send anything)
 *   EMAIL_FROM       e.g. "Gloo Studio Flow <studio@notify.gloo.ae>" — must be
 *                    on a domain verified in Resend. Defaults to Resend's
 *                    shared test sender, which only delivers to the Resend
 *                    account's own address.
 *   EMAIL_REPLY_TO   optional reply-to address
 *
 * When RESEND_API_KEY is unset the app still works: callers check
 * `isEmailConfigured()` and fall back to in-app notifications. sendEmail never
 * throws — an email failure must not break the request that triggered it.
 */

const RESEND_ENDPOINT = "https://api.resend.com/emails";

export function isEmailConfigured(): boolean {
  return !!process.env.RESEND_API_KEY;
}

export interface SendEmailArgs {
  to: string | string[];
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
}

export type SendEmailResult = { ok: true; id: string } | { ok: false; error: string };

export async function sendEmail(args: SendEmailArgs): Promise<SendEmailResult> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { ok: false, error: "Email is not configured (RESEND_API_KEY unset)" };

  const from = process.env.EMAIL_FROM || `${BRAND.fullName} <onboarding@resend.dev>`;
  const replyTo = args.replyTo || process.env.EMAIL_REPLY_TO || undefined;

  try {
    const res = await fetch(RESEND_ENDPOINT, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: Array.isArray(args.to) ? args.to : [args.to],
        subject: args.subject,
        html: args.html,
        text: args.text,
        ...(replyTo && { reply_to: replyTo }),
      }),
    });
    const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok || !data.id) {
      const error = data.message || `Resend responded ${res.status}`;
      console.error("[email] send failed:", error);
      return { ok: false, error };
    }
    return { ok: true, id: data.id };
  } catch (err) {
    console.error("[email] send failed:", err);
    return { ok: false, error: err instanceof Error ? err.message : "Network error" };
  }
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * One branded, table-based layout every email shares (email clients ignore
 * most modern CSS). `paragraphs` are plain text and get escaped here.
 */
export function emailLayout(opts: {
  heading: string;
  paragraphs: string[];
  cta?: { label: string; url: string };
  footnote?: string;
}): { html: string; text: string } {
  const accent = BRAND.themeColor;
  const body = opts.paragraphs
    .map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#334155">${esc(p)}</p>`)
    .join("");
  const cta = opts.cta
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 18px"><tr><td style="border-radius:10px;background:${accent}">
         <a href="${esc(opts.cta.url)}" style="display:inline-block;padding:12px 22px;font-size:14px;font-weight:600;color:#ffffff;text-decoration:none">${esc(opts.cta.label)}</a>
       </td></tr></table>
       <p style="margin:0 0 14px;font-size:12px;line-height:1.5;color:#64748b">Or paste this link into your browser:<br><span style="word-break:break-all;color:#475569">${esc(opts.cta.url)}</span></p>`
    : "";
  const foot = opts.footnote
    ? `<p style="margin:18px 0 0;font-size:12px;line-height:1.5;color:#94a3b8">${esc(opts.footnote)}</p>`
    : "";

  const html = `<!doctype html><html><body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td style="height:4px;background:${accent}"></td></tr>
<tr><td style="padding:28px 32px 8px;font-size:12px;font-weight:700;letter-spacing:.18em;text-transform:uppercase;color:${accent}">${esc(BRAND.fullName)}</td></tr>
<tr><td style="padding:4px 32px 28px">
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#0f172a">${esc(opts.heading)}</h1>
${body}${cta}${foot}
</td></tr></table>
<p style="margin:16px 0 0;font-size:11px;color:#94a3b8">${esc(BRAND.fullName)} · automated message, please don't reply unless asked.</p>
</td></tr></table></body></html>`;

  const text = [
    opts.heading,
    "",
    ...opts.paragraphs,
    ...(opts.cta ? ["", `${opts.cta.label}: ${opts.cta.url}`] : []),
    ...(opts.footnote ? ["", opts.footnote] : []),
    "",
    `— ${BRAND.fullName}`,
  ].join("\n");

  return { html, text };
}
