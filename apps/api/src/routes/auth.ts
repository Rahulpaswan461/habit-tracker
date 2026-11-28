import { emailSchema } from '@zenith/core';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Deps } from '../app';
import type { AuthUser, Session } from '../backend/types';
import { badRequest } from '../errors';
import { toUserDto } from './me';

const strictLimit = (max: number) => ({ config: { rateLimit: { max, timeWindow: '15 minutes' } } });

/** Where a browser sign-in may send the user back to: Expo Go, the installed app, or local web preview. */
const redirectSchema = z
  .string()
  .max(300)
  .refine((u) => /^(exp|exps|zenith):\/\//.test(u) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(u), 'Unsupported redirect URL');

export async function authRoutes(app: FastifyInstance, { auth, data }: Deps) {
  /** Create the profile on first sign-in and return the session the app stores. */
  const finish = async (session: Session, user: AuthUser) => {
    const { profile, isNew } = await data.ensureProfile(user.id, user.name);
    return { ...session, user: toUserDto(user, profile), isNewUser: isNew };
  };

  app.get('/auth/providers', async () => auth.providers());

  app.post('/auth/email/start', strictLimit(20), async (req) => {
    const { email } = z.strictObject({ email: emailSchema }).parse(req.body);
    return auth.sendEmailCode(email);
  });

  app.post('/auth/email/verify', strictLimit(10), async (req) => {
    const { email, code } = z.strictObject({ email: emailSchema, code: z.string().regex(/^\d{6,10}$/) }).parse(req.body);
    const { session, user } = await auth.verifyEmailCode(email, code);
    return finish(session, user);
  });

  app.post('/auth/apple', strictLimit(20), async (req) => {
    const body = z.strictObject({ identityToken: z.string().min(10).max(4096), fullName: z.string().max(80).nullish() }).parse(req.body);
    const { session, user } = await auth.signInWithIdToken('apple', body.identityToken);
    return finish(session, { ...user, name: user.name ?? body.fullName ?? null });
  });

  /** Browser sign-in (Google): the app opens this URL and Supabase redirects back with a session. */
  app.post('/auth/oauth/url', strictLimit(30), async (req) => {
    const { provider, redirectTo } = z.strictObject({ provider: z.enum(['google', 'apple']), redirectTo: redirectSchema }).parse(req.body);
    const enabled = await auth.providers();
    if (!enabled[provider]) throw badRequest('provider_disabled', `${provider === 'google' ? 'Google' : 'Apple'} sign-in is not turned on yet.`);
    return { url: auth.oauthUrl(provider, redirectTo) };
  });

  /** Finish a browser sign-in: validate the Supabase session the redirect returned. */
  app.post('/auth/oauth', strictLimit(20), async (req) => {
    const body = z
      .strictObject({ accessToken: z.string().min(20).max(8192), refreshToken: z.string().min(6).max(512), expiresIn: z.number().int().positive().optional() })
      .parse(req.body);
    const user = await auth.getUser(body.accessToken);
    return finish({ accessToken: body.accessToken, refreshToken: body.refreshToken, expiresIn: body.expiresIn ?? 3600 }, user);
  });

  app.post('/auth/refresh', strictLimit(60), async (req) => {
    const { refreshToken } = z.strictObject({ refreshToken: z.string().min(6).max(512) }).parse(req.body);
    return auth.refresh(refreshToken);
  });
}
