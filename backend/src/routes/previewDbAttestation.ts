import { Prisma } from '@prisma/client';
import type { PrismaClient } from '@prisma/client';
import type { Express, RequestHandler } from 'express';

export const PREVIEW_DB_ATTESTATION_PATH = '/api/admin/diagnostics/preview-db';

/** Query through the same Prisma client as application routes. No identity leaves DB. */
export async function queryPreviewDbAttestation(db: Pick<PrismaClient, '$queryRaw'>) {
  const rows = await db.$queryRaw<Array<{ roleMatches: boolean; schemaMatches: boolean }>>(
    Prisma.sql`SELECT current_user = ${'lms33_runtime'} AS "roleMatches",
      current_schema() = ${'lms33'} AS "schemaMatches"`
  );
  if (rows.length !== 1 || typeof rows[0].roleMatches !== 'boolean' || typeof rows[0].schemaMatches !== 'boolean') {
    throw new Error('Invalid attestation result');
  }
  return { roleMatches: rows[0].roleMatches, schemaMatches: rows[0].schemaMatches };
}

export function registerPreviewDbAttestation(app: Express, deps: {
  prisma: Pick<PrismaClient, '$queryRaw'>;
  auth: RequestHandler;
  admin: RequestHandler;
  env?: NodeJS.ProcessEnv;
}) {
  const env = deps.env ?? process.env;
  app.get(PREVIEW_DB_ATTESTATION_PATH, (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    if (env.VERCEL_ENV !== 'preview' || env.PREVIEW_DB_ATTESTATION_ENABLED !== 'true') {
      res.status(404).json({ error: 'Không tìm thấy.' });
      return;
    }
    next();
  }, deps.auth, deps.admin, async (_req, res) => {
    try {
      const result = await queryPreviewDbAttestation(deps.prisma);
      const sha = env.VERCEL_GIT_COMMIT_SHA;
      res.json({ ...result, deploymentSha: sha && /^[a-f0-9]{40}$/i.test(sha) ? sha : null });
    } catch {
      // Never serialize/log a Prisma error: it can contain connection details.
      res.status(503).json({ code: 'DB_ATTESTATION_UNAVAILABLE', error: 'Chưa thể kiểm tra DB.' });
    }
  });
}
