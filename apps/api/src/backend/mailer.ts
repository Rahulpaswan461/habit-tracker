import { HttpError } from '../errors';

export interface Mailer {
  sendSignInCode(to: string, code: string): Promise<void>;
}

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** The sign-in email: plain text plus a simple, accessible HTML version. */
export function signInEmail(code: string) {
  const subject = `${code} is your Zenith sign-in code`;
  const text = [
    `Your Zenith sign-in code is ${code}`,
    '',
    'Enter it in the app to continue. It expires in 1 hour.',
    'If you did not ask for this, you can ignore this email.',
  ].join('\n');
  const spaced = escape(code).split('').join('&#8202;');
  const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:0;background:#f4f5f7;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#111419;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:440px;background:#ffffff;border-radius:16px;padding:32px;">
          <tr><td style="font-size:18px;font-weight:700;padding-bottom:24px;">Zenith</td></tr>
          <tr><td style="font-size:16px;line-height:24px;padding-bottom:16px;">Your sign-in code:</td></tr>
          <tr><td style="font-size:32px;font-weight:700;letter-spacing:6px;padding:16px 0;background:#f1edfe;border-radius:12px;text-align:center;color:#5b3fd6;">${spaced}</td></tr>
          <tr><td style="font-size:14px;line-height:22px;color:#565c69;padding-top:20px;">Enter it in the app to continue. It expires in 1 hour.<br>If you did not ask for this, you can ignore this email.</td></tr>
        </table>
        <p style="font-size:12px;color:#7e8595;margin-top:16px;">Zenith · the habit tracker that forgives a bad day</p>
      </td></tr>
    </table>
  </body>
</html>`;
  return { subject, text, html };
}

/** Sends email through the Resend API (https://resend.com/docs/api-reference/emails/send-email). */
export class ResendMailer implements Mailer {
  constructor(
    private apiKey: string,
    private from: string,
    private fetchImpl: typeof fetch = fetch,
  ) {}

  async sendSignInCode(to: string, code: string) {
    const { subject, text, html } = signInEmail(code);
    let res: Response;
    try {
      res = await this.fetchImpl('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: this.from, to: [to], subject, text, html }),
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new HttpError(503, 'email_unavailable', 'We could not send the email right now. Try again in a minute.', { status: 0, message: 'Resend unreachable' });
    }
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { name?: string; message?: string };
      // Resend explains failures (unverified domain, invalid key, bad recipient). Logged on the server only.
      const detail = { status: res.status, code: body.name, message: `Resend: ${body.message ?? res.statusText}` };
      if (res.status === 422 && /email|to/i.test(body.message ?? '')) {
        throw new HttpError(400, 'invalid_email', 'That email address cannot receive email. Check it for typos.', detail);
      }
      if (res.status === 429) throw new HttpError(429, 'email_limit', 'Too many emails right now. Try again in a minute.', detail);
      throw new HttpError(503, 'email_unavailable', 'We could not send the email right now. Try again in a minute.', detail);
    }
  }
}

/**
 * Per-address limits for sign-in emails (Supabase's own email limits no longer apply):
 * one code per minute, at most five per 15 minutes. In-memory, per server instance.
 */
export class CodeThrottle {
  private sent = new Map<string, number[]>();

  constructor(
    private minGapMs = 60_000,
    private windowMs = 15 * 60_000,
    private maxPerWindow = 5,
    private now: () => number = Date.now,
  ) {}

  /** Throws 429 when this address asked too recently or too often; otherwise records the send. */
  take(email: string) {
    const t = this.now();
    const recent = (this.sent.get(email) ?? []).filter((x) => t - x < this.windowMs);
    const last = recent[recent.length - 1];
    if (last !== undefined && t - last < this.minGapMs) {
      const wait = Math.ceil((this.minGapMs - (t - last)) / 1000);
      throw new HttpError(429, 'code_cooldown', `A code was just sent. You can ask for a new one in ${wait} seconds.`);
    }
    if (recent.length >= this.maxPerWindow) {
      throw new HttpError(429, 'email_limit', 'Too many codes for this email. Try again in 15 minutes.');
    }
    recent.push(t);
    this.sent.set(email, recent);
    if (this.sent.size > 10_000) this.sent.clear();
  }
}
