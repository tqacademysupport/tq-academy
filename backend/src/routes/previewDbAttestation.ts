import { Prisma } from '@prisma/client';
import type { PrismaClient } from '@prisma/client';
import type { Express, RequestHandler } from 'express';

export const PREVIEW_DB_ATTESTATION_PATH = '/api/admin/diagnostics/preview-db';

/** Query through the same Prisma client as application routes. No identity leaves DB. */
export async function queryPreviewDbAttestation(db: Pick<PrismaClient, '$queryRaw'>, env: NodeJS.ProcessEnv = process.env) {
  const role = env.PREVIEW_DB_EXPECTED_ROLE ?? 'lms33_runtime';
  const schema = env.PREVIEW_DB_EXPECTED_SCHEMA ?? 'lms33';
  // Restrict expectations to simple PostgreSQL identifiers (maximum 63 ASCII bytes).
  const identifier = /^[a-z_][a-z0-9_]{0,62}$(?![\s\S])/i;
  if (!identifier.test(role) || !identifier.test(schema)) {
    throw new Error('Invalid attestation configuration');
  }
  const rows = await db.$queryRaw<Array<{ roleMatches: boolean; schemaMatches: boolean }>>(
    Prisma.sql`SELECT current_user = ${role} AS "roleMatches",
      current_schema() = ${schema} AS "schemaMatches"`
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
      const result = await queryPreviewDbAttestation(deps.prisma, env);
      const sha = env.VERCEL_GIT_COMMIT_SHA;
      res.json({ ...result, deploymentSha: sha && /^[a-f0-9]{40}$/i.test(sha) ? sha : null });
    } catch {
      // Never serialize/log a Prisma error: it can contain connection details.
      res.status(503).json({ code: 'DB_ATTESTATION_UNAVAILABLE', error: 'Chưa thể kiểm tra DB.' });
    }
  });
}
