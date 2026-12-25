import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

// Build an EMPTY SQLite fixture from the checked-in schema. Never reads a real DB,
// runs migrations against a DB URL, generates a client, or changes node_modules.
const backend = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);
const directory = await mkdtemp(join(tmpdir(), 'tq-cookie-empty-'));
const fixture = join(directory, 'fixture.db');
const realFetch = globalThis.fetch;
try {
  const ddl = execFileSync(process.execPath, [require.resolve('prisma/build/index.js'),
    'migrate', 'diff', '--from-empty', '--to-schema-datamodel', join(backend, 'prisma/schema.prisma'), '--script',
  ], { cwd: backend, encoding: 'utf8' });
  execFileSync(process.env.TQ_SCHEDULE_TEST_PYTHON || 'python', ['-I', '-c',
    'import sqlite3,sys\ndb=sqlite3.connect(sys.argv[1])\ndb.executescript(sys.stdin.buffer.read().decode("utf-8"))\ndb.close()', fixture,
  ], { input: ddl, encoding: 'utf8' });
  Object.assign(process.env, {
    TQ_SCHEDULE_TEST_SOURCE: fixture,
    // The original cookie suite explicitly checks its legacy default preview CORS.
    // This process-local flag does not alter any deployment or the strict CORS test.
    ALLOW_VERCEL_PREVIEWS: 'true', ADMIN_INITIAL_PASSWORD: '',
    PREVIEW_DB_ATTESTATION_ENABLED: 'false', VERCEL_ENV: 'development',
  });
  globalThis.fetch = (input, init) => {
    const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
    assert.equal(url.protocol, 'http:');
    assert.equal(url.hostname, '127.0.0.1', 'Cookie test must use only local HTTP');
    return realFetch(input, init);
  };
  await import('../src/security/sessionCookie.test.js');
  console.log('PASS complete original cookie suite with empty local SQLite fixture and real Prisma client');
} finally {
  globalThis.fetch = realFetch;
  const target = resolve(directory);
  assert.ok(target.startsWith(resolve(tmpdir()) + sep) && target.split(sep).at(-1)?.startsWith('tq-cookie-empty-'));
  await rm(target, { recursive: true, force: true });
}
