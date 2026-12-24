/**
 * Email sending through Resend (https://resend.com).
 *
 * Needs RESEND_API_KEY in the environment.
 * EMAIL_FROM is the sender, for example "QuoteDeck <quotes@yourdomain.com>".
 * Until a domain is verified in Resend, the default test sender
 * (onboarding@resend.dev) can only send to the Resend account owner.
 */

const RESEND_API_URL = "https://api.resend.com/emails";
const DEFAULT_FROM = "QuoteDeck <onboarding@resend.dev>";

export type MailResult = { ok: true } | { ok: false; error: string };

/** True when an email API key is set. */
export function isEmailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

export function getMailFrom(): string {
  return process.env.EMAIL_FROM?.trim() || DEFAULT_FROM;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Simple, email-client safe wrapper around the content of a message. */
export function emailLayout(inner: string): string {
  return `<!doctype html>
<html>
  <body style="margin:0;padding:0;background:#f3f4f6">
    <div style="max-width:640px;margin:0 auto;padding:24px 16px;font-family:ui-sans-serif,system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif;font-size:15px;line-height:1.55;color:#101828">
      ${inner}
    </div>
  </body>
</html>`;
}

/** Turns plain text (blank lines between paragraphs) into the HTML part. */
export function textToEmailHtml(text: string): string {
  const body = text
    .split(/\n{2,}/)
    .map(
      (paragraph) =>
        `<p style="margin:0 0 14px">${escapeHtml(paragraph).replace(
          /\n/g,
          "<br />"
        )}</p>`
    )
    .join("");
  return emailLayout(
    `<div style="background:#ffffff;border:1px solid #e4e7ec;border-radius:12px;padding:26px">${body}</div>`
  );
}

/** Sends one plain text + HTML email. Never throws. */
export async function sendEmail(input: {
  to: string;
  subject: string;
  text: string;
  html: string;
  replyTo?: string;
}): Promise<MailResult> {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) return { ok: false, error: "Email is not set up yet." };

  const to = input.to.trim();
  if (!to) return { ok: false, error: "There is no email address to send to." };

  try {
    const res = await fetch(RESEND_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: getMailFrom(),
        to: [to],
        subject: input.subject,
        text: input.text,
        html: input.html,
        ...(input.replyTo ? { reply_to: input.replyTo } : {}),
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (res.ok) return { ok: true };

    const detail = await res.text().catch(() => "");
    console.error("Email send failed:", res.status, detail.slice(0, 300));
    return { ok: false, error: "The email service did not accept the message." };
  } catch (err) {
    console.error("Email send error:", (err as Error).message);
    return { ok: false, error: "The email service could not be reached." };
  }
}
