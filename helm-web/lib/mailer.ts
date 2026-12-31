// Email notifications. Uses Resend's free tier when RESEND_API_KEY is set
// (100 emails/day, no card); otherwise returns false so the UI says plainly
// that nothing was sent.

/** Words from a meeting or a person are text in an email, never markup. */
export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export async function sendEmail(to: string, subject: string, body: string): Promise<boolean> {
  if (!to || to.endsWith(".example")) return false; // demo people have no inbox

  if (process.env.RESEND_API_KEY) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        },
        body: JSON.stringify({
          from: process.env.RESEND_FROM || "Helm <onboarding@resend.dev>",
          to: [to],
          subject,
          html: body,
        }),
      });
      if (!res.ok) {
        console.error(`[EMAIL] Resend error ${res.status}: ${await res.text().catch(() => "")}`);
        return false;
      }
      return true;
    } catch (e) {
      console.error("[EMAIL] Resend request failed:", e);
      return false;
    }
  }

  console.warn("[EMAIL] RESEND_API_KEY is not set, so no email was sent.");
  return false;
}
