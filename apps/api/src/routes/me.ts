import { DEFAULT_PREFS, prefsSchema, type User } from '@zenith/core';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Deps } from '../app';
import type { AuthUser, Profile } from '../backend/types';

export function toUserDto(user: AuthUser, profile: Profile): User {
  return {
    id: user.id,
    email: user.email,
    displayName: profile.displayName,
    createdAt: profile.createdAt ?? user.createdAt,
    prefs: { ...DEFAULT_PREFS, ...profile.prefs },
  };
}

export async function meRoutes(app: FastifyInstance, { auth, data }: Deps) {
  const profileOf = async (user: AuthUser) => (await data.getProfile(user.id)) ?? (await data.ensureProfile(user.id, user.name)).profile;

  app.get('/me', async (req) => ({ user: toUserDto(req.authUser, await profileOf(req.authUser)) }));

  app.patch('/me', async (req) => {
    const body = z
      .strictObject({
        displayName: z.string().trim().min(1).max(60).nullable().optional(),
        prefs: prefsSchema.partial().optional(),
      })
      .parse(req.body);
    const current = await profileOf(req.authUser);
    const prefs = body.prefs ? prefsSchema.parse({ ...DEFAULT_PREFS, ...current.prefs, ...body.prefs }) : undefined;
    const updated = await data.updateProfile(req.userId, { displayName: body.displayName, prefs });
    return { user: toUserDto(req.authUser, updated) };
  });

  /** Deletes the Supabase user; the database cascades to profile, habits, entries and shields. */
  app.delete('/me', async (req, reply) => {
    await auth.deleteUser(req.userId);
    return reply.code(204).send();
  });
}
