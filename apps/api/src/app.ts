import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import { ZodError } from 'zod';
import { ResendMailer } from './backend/mailer';
import { SupabaseAuth, SupabaseClient, SupabaseData, SupabaseError } from './backend/supabase';
import type { AuthBackend, AuthUser, DataStore } from './backend/types';
import type { Config } from './config';
import { HttpError, unauthorized } from './errors';
import { authRoutes } from './routes/auth';
import { meRoutes } from './routes/me';
import { pageRoutes } from './routes/pages';
import { syncRoutes } from './routes/sync';

declare module 'fastify' {
  interface FastifyRequest {
    userId: string;
    authUser: AuthUser;
    accessToken: string;
  }
}

export interface Deps {
  config: Config;
  auth: AuthBackend;
  data: DataStore;
}

export interface BuildOptions {
  config: Config;
  /** Override for tests; defaults to Supabase. */
  auth?: AuthBackend;
  data?: DataStore;
  logger?: FastifyServerOptions['logger'];
}

export async function buildApp(opts: BuildOptions): Promise<FastifyInstance> {
  const app = Fastify({
    logger: opts.logger ?? {
      level: opts.config.env === 'production' ? 'info' : 'debug',
      redact: ['req.headers.authorization', 'req.body.code', 'req.body.refreshToken', 'req.body.identityToken', 'req.body.accessToken'],
    },
    bodyLimit: 1024 * 1024,
    trustProxy: opts.config.env === 'production',
    genReqId: () => crypto.randomUUID(),
  });

  const sb = new SupabaseClient(opts.config.supabaseUrl, opts.config.supabaseServiceKey);
  const deps: Deps = {
    config: opts.config,
    auth: opts.auth ?? new SupabaseAuth(sb, opts.config.supabaseUrl, new ResendMailer(opts.config.resendApiKey, opts.config.emailFrom)),
    data: opts.data ?? new SupabaseData(sb),
  };

  // Clients may send Content-Type: application/json with no body (DELETE, logout). Treat that as "no body".
  app.removeContentTypeParser('application/json');
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body, done) => {
    const text = typeof body === 'string' ? body : body.toString('utf8');
    if (text.trim() === '') return done(null, undefined);
    try {
      done(null, JSON.parse(text));
    } catch {
      const err = new Error('Request body is not valid JSON.') as Error & { statusCode: number };
      err.statusCode = 400;
      done(err, undefined);
    }
  });

  await app.register(helmet, { crossOriginResourcePolicy: { policy: opts.config.env === 'development' ? 'cross-origin' : 'same-origin' } });
  await app.register(rateLimit, { max: 300, timeWindow: '1 minute' });
  // The phone app needs no CORS. Development only: allow the Expo web preview (localhost).
  if (opts.config.env === 'development') {
    await app.register(cors, { methods: ['GET', 'POST', 'PATCH', 'DELETE'], origin: [/^http:\/\/localhost:\d+$/, /^http:\/\/127\.0\.0\.1:\d+$/] });
  }

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof ZodError) {
      return reply.code(400).send({
        error: { code: 'validation_error', message: err.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; ') },
        requestId: req.id,
      });
    }
    if (err instanceof HttpError) {
      // Log what Supabase actually said, so the terminal shows the real cause.
      if (err.detail) req.log.warn({ supabase: err.detail, mapped: err.code }, `auth: ${err.detail.code ?? err.detail.status} ${err.detail.message}`);
      return reply.code(err.status).send({ error: { code: err.code, message: err.message }, requestId: req.id });
    }
    if (err instanceof SupabaseError) {
      // Database/Auth problem we did not map: log details, return a generic message.
      req.log.error({ status: err.status, code: err.code, msg: err.message }, 'supabase error');
      const hint = err.code === 'PGRST205' || err.code === 'PGRST202' ? 'Database tables are missing. Run supabase/schema.sql in the Supabase SQL Editor.' : 'Something went wrong.';
      return reply.code(500).send({ error: { code: 'internal', message: opts.config.env === 'production' ? 'Something went wrong.' : hint }, requestId: req.id });
    }
    const e = err as { statusCode?: number; message?: string };
    if (e.statusCode && e.statusCode < 500) {
      return reply.code(e.statusCode).send({ error: { code: 'bad_request', message: e.message }, requestId: req.id });
    }
    req.log.error(err);
    return reply.code(500).send({ error: { code: 'internal', message: 'Something went wrong.' }, requestId: req.id });
  });

  app.get('/health', async () => ({ ok: true }));
  await pageRoutes(app, opts.config);

  await app.register(
    async (v1) => {
      await authRoutes(v1, deps);

      await v1.register(async (authed) => {
        authed.decorateRequest('userId', '');
        authed.decorateRequest('accessToken', '');
        authed.decorateRequest('authUser', null as unknown as AuthUser);
        authed.addHook('onRequest', async (req) => {
          const header = req.headers.authorization;
          if (!header?.startsWith('Bearer ')) throw unauthorized();
          const token = header.slice(7);
          const user = await deps.auth.getUser(token);
          req.userId = user.id;
          req.authUser = user;
          req.accessToken = token;
        });
        await meRoutes(authed, deps);
        await syncRoutes(authed, deps);
        authed.post('/auth/logout', async (req, reply) => {
          await deps.auth.signOut(req.accessToken);
          return reply.code(204).send();
        });
      });
    },
    { prefix: '/v1' },
  );

  return app;
}
