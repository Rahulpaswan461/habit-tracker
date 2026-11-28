import { SYNC_BATCH_LIMIT, syncRequestSchema } from '@zenith/core';
import type { FastifyInstance } from 'fastify';
import type { Deps } from '../app';
import type { PulledRow } from '../backend/types';

type TableName = 'habits' | 'entries' | 'shieldEvents';
const TABLES: TableName[] = ['habits', 'entries', 'shieldEvents'];

export async function syncRoutes(app: FastifyInstance, { data }: Deps) {
  app.post('/sync', { bodyLimit: 1024 * 1024 }, async (req) => {
    const { cursor, changes } = syncRequestSchema.parse(req.body);
    const rejected = await data.push(req.userId, changes);
    const pulled = await data.pull(req.userId, cursor, SYNC_BATCH_LIMIT);

    // Page consistently across tables: stop at the lowest "last row" of any full table.
    let ceiling = Number.POSITIVE_INFINITY;
    for (const t of TABLES) {
      const rows = pulled[t];
      if (rows.length === SYNC_BATCH_LIMIT) ceiling = Math.min(ceiling, rows[rows.length - 1]!.serverSeq);
    }
    let next = cursor;
    const out = {} as Record<TableName, Omit<PulledRow, 'serverSeq'>[]>;
    for (const t of TABLES) {
      const kept = pulled[t].filter((r) => r.serverSeq <= ceiling);
      for (const r of kept) next = Math.max(next, r.serverSeq);
      out[t] = kept.map(({ serverSeq: _s, ...row }) => row);
    }
    return { cursor: next, hasMore: Number.isFinite(ceiling), changes: out, rejected };
  });
}
