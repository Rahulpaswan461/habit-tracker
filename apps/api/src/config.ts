import { z } from 'zod';

/** Railway and .env editors sometimes keep surrounding quotes or spaces; drop them. */
const clean = (v: string | undefined) => v?.trim().replace(/^(['"])(.*)\1$/, '$2').trim() || undefined;

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(4000),
  HOST: z.string().default('0.0.0.0'),
  // Supabase → Project Settings → API. The secret key stays on this server only.
  SUPABASE_URL: z.string().optional().transform((v) => (v ? v.replace(/\/$/, '') : undefined)),
  SUPABASE_SERVICE_KEY: z.string().optional().transform((v) => v || undefined),
  // Resend → API Keys, and a sender on a domain verified in Resend.
  RESEND_API_KEY: z.string().optional().transform((v) => v || undefined),
  EMAIL_FROM: z.string().optional().transform((v) => v || undefined),
  // Optional: shown on the privacy policy and account-deletion pages.
  SUPPORT_EMAIL: z.string().optional().transform(clean),
  // Optional: one account for app store reviewers that signs in with a fixed code instead of an email.
  REVIEW_EMAIL: z.string().optional().transform((v) => clean(v)?.toLowerCase()),
  REVIEW_CODE: z.string().optional().transform(clean),
});

export type Config = {
  env: 'development' | 'test' | 'production';
  port: number;
  host: string;
  supabaseUrl: string;
  supabaseServiceKey: string;
  resendApiKey: string;
  emailFrom: string;
  supportEmail?: string;
  /** Store review account: signs in with `code` and never gets an email. */
  review?: { email: string; code: string };
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const e = envSchema.parse(env);
  if (e.NODE_ENV !== 'test') {
    const missing = (['SUPABASE_URL', 'SUPABASE_SERVICE_KEY', 'RESEND_API_KEY', 'EMAIL_FROM'] as const).filter((k) => !e[k]);
    if (missing.length) {
      throw new Error(`Missing ${missing.join(', ')} in apps/api/.env. See docs/SETUP.md.`);
    }
    if (!e.RESEND_API_KEY!.startsWith('re_')) throw new Error('RESEND_API_KEY should start with re_ (Resend → API Keys).');
    if (!/@/.test(e.EMAIL_FROM!)) throw new Error('EMAIL_FROM must be an address, e.g. "Zenith <login@yourdomain.com>".');
    if (!!e.REVIEW_EMAIL !== !!e.REVIEW_CODE) throw new Error('Set both REVIEW_EMAIL and REVIEW_CODE, or neither.');
    if (e.REVIEW_EMAIL && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.REVIEW_EMAIL)) throw new Error('REVIEW_EMAIL must be a plain address, e.g. review@yourdomain.com.');
    if (e.REVIEW_CODE && !/^\d{6,10}$/.test(e.REVIEW_CODE)) throw new Error('REVIEW_CODE must be 6 to 10 digits.');
    if (e.SUPPORT_EMAIL && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.SUPPORT_EMAIL)) throw new Error('SUPPORT_EMAIL must be a plain address, e.g. help@yourdomain.com.');
    if (!/^https:\/\/.+/.test(e.SUPABASE_URL!)) throw new Error('SUPABASE_URL must start with https://');
    if (e.SUPABASE_SERVICE_KEY!.startsWith('sb_publishable_')) {
      throw new Error('SUPABASE_SERVICE_KEY must be the secret key (sb_secret_…), not the publishable key.');
    }
  }
  return {
    env: e.NODE_ENV,
    port: e.PORT,
    host: e.HOST,
    supabaseUrl: e.SUPABASE_URL ?? 'https://test.supabase.co',
    supabaseServiceKey: e.SUPABASE_SERVICE_KEY ?? 'test-key',
    resendApiKey: e.RESEND_API_KEY ?? 're_test',
    emailFrom: e.EMAIL_FROM ?? 'Zenith <test@example.com>',
    supportEmail: e.SUPPORT_EMAIL,
    review: e.REVIEW_EMAIL && e.REVIEW_CODE ? { email: e.REVIEW_EMAIL, code: e.REVIEW_CODE } : undefined,
  };
}
