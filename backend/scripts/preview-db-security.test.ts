import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import jwt from 'jsonwebtoken';

const secret = 'local-preview-attestation-fixture-secret';
Object.assign(process.env, {
  VERCEL: '1', VERCEL_ENV: 'preview', NODE_ENV: 'test', JWT_SECRET: secret,
  PREVIEW_DB_ATTESTATION_ENABLED: 'true', VERCEL_GIT_COMMIT_SHA: '4f70e1fcb072e005c529915795ee08eae422f83f',
  ALLOW_VERCEL_PREVIEWS: 'false', CORS_ORIGINS: 'https://preview-alias.example.test',
  GROQ_API_KEY: 'local-fixture', RESEND_API_KEY: 'local-fixture', TELEGRAM_BOT_TOKEN: '',
});
const roles: Record<string, string> = { admin: 'ADMIN', teacher: 'INSTRUCTOR', student: 'HOC_VIEN' };
delete process.env.PREVIEW_DB_EXPECTED_ROLE;
delete process.env.PREVIEW_DB_EXPECTED_SCHEMA;
let expectedValues = ['lms33_runtime', 'lms33'];
let queryCalls = 0;
let roleReads = 0;
let result: unknown = [{ roleMatches: true, schemaMatches: true }];
let fail = false;
const db = {
  user: { findUnique: async ({ where }: any) => { roleReads++; return roles[where.id] ? { role: roles[where.id] } : null; } },
  $queryRaw: async (query: any) => {
    queryCalls++;
    assert.match(query.text, /SELECT current_user = \$1/);
    assert.match(query.text, /current_schema\(\) = \$2/);
    assert.deepEqual(query.values, expectedValues);
    if (fail) throw new Error('DO_NOT_EXPOSE_DB_CONNECTION');
    return result;
  },
};
(globalThis as any).__tqPrisma = db;
const realFetch = globalThis.fetch;
globalThis.fetch = (input, init) => {
  assert.ok(String(input).startsWith('http://127.0.0.1:'), 'No external network in local test');
  return realFetch(input, init);
};
const { default: app, httpServer, io } = await import('../src/server.js');
httpServer.listen(0, '127.0.0.1');
await once(httpServer, 'listening');
const base = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}`;
const path = '/api/admin/diagnostics/preview-db';
const token = (id: string, role = roles[id], extra = {}) => jwt.sign({ id, role, ...extra }, secret);
let checks = 0;
async function call(status: number, auth?: string, route = path, origin?: string, method = 'GET') {
  const headers: Record<string, string> = {};
  if (auth) headers.authorization = 'Bearer ' + auth;
  if (origin) headers.Origin = origin;
  if (method === 'OPTIONS') headers['Access-Control-Request-Method'] = 'GET';
  const response = await fetch(base + route, { headers, method });
  const text = await response.text();
  assert.equal(response.status, status, text);
  assert.ok(!text.includes('lms33_runtime') && !text.includes('DO_NOT_EXPOSE'));
  checks++;
  return { response, text };
}
try {
  for (const mode of ['production', 'development', '']) {
    process.env.VERCEL_ENV = mode;
    await call(404); await call(404, token('admin'));
  }
  process.env.VERCEL_ENV = 'preview';
  process.env.PREVIEW_DB_ATTESTATION_ENABLED = 'false';
  await call(404, token('admin'));
  process.env.PREVIEW_DB_ATTESTATION_ENABLED = 'true';
  await call(401);
  await call(403, 'invalid');
  await call(403, token('teacher')); await call(403, token('student'));
  // A forged/stale ADMIN claim cannot bypass the current role in DB.
  await call(403, token('student', 'ADMIN'));
  await call(403, token('missing', 'ADMIN'));
  await call(403, token('admin', 'ADMIN', { pending2FA: true }));
  await call(403, token('admin', 'ADMIN', { pendingEmail: true }));
  assert.equal(queryCalls, 0);
  const ok = await call(200, token('admin'));
  assert.equal(ok.response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(JSON.parse(ok.text), { roleMatches: true, schemaMatches: true, deploymentSha: process.env.VERCEL_GIT_COMMIT_SHA });
  process.env.PREVIEW_DB_EXPECTED_ROLE = 'lms4_runtime';
  process.env.PREVIEW_DB_EXPECTED_SCHEMA = 'lms4';
  expectedValues = ['lms4_runtime', 'lms4'];
  const configured = await call(200, token('admin'));
  assert.deepEqual(JSON.parse(configured.text), JSON.parse(ok.text));
  assert.ok(!configured.text.includes('lms4'));
  for (const key of ['PREVIEW_DB_EXPECTED_ROLE', 'PREVIEW_DB_EXPECTED_SCHEMA']) {
    const valid = process.env[key];
    for (const invalid of ['', 'x;DROP SCHEMA public', 'x.y', 'with space', '1invalid', 'é', 'a'.repeat(64), 'valid\n']) {
      process.env[key] = invalid;
      const before = queryCalls;
      const unavailable = await call(503, token('admin'));
      assert.equal(JSON.parse(unavailable.text).code, 'DB_ATTESTATION_UNAVAILABLE');
      assert.equal(queryCalls, before, 'Invalid configuration must not query DB');
    }
    process.env[key] = valid;
  }
  process.env.PREVIEW_DB_EXPECTED_ROLE = 'R' + 'a'.repeat(62);
  process.env.PREVIEW_DB_EXPECTED_SCHEMA = '_';
  expectedValues = [process.env.PREVIEW_DB_EXPECTED_ROLE, '_'];
  await call(200, token('admin'));
  delete process.env.PREVIEW_DB_EXPECTED_ROLE;
  delete process.env.PREVIEW_DB_EXPECTED_SCHEMA;
  expectedValues = ['lms33_runtime', 'lms33'];
  result = [{ roleMatches: false, schemaMatches: false }];
  assert.equal(JSON.parse((await call(200, token('admin'))).text).roleMatches, false);
  fail = true; await call(503, token('admin')); fail = false;
  for (const malformed of [[], [{ roleMatches: null, schemaMatches: true }], [{ roleMatches: true, schemaMatches: 'true' }]]) {
    result = malformed; await call(503, token('admin'));
  }
  const allowed = 'https://preview-alias.example.test';
  for (const method of ['GET', 'OPTIONS']) {
    const before = queryCalls;
    const denied = await call(403, token('admin'), '/api/health', 'https://unlisted.vercel.app', method);
    assert.equal(denied.response.headers.get('access-control-allow-origin'), null);
    assert.equal(JSON.parse(denied.text).code, 'ORIGIN_NOT_ALLOWED');
    const accepted = await call(method === 'GET' ? 200 : 204, undefined, '/api/health', allowed, method);
    assert.equal(accepted.response.headers.get('access-control-allow-origin'), allowed);
    assert.equal(queryCalls, before);
  }
  await call(200, undefined, '/api/health');
  const before = queryCalls;
  await call(403, token('admin'), path, 'https://unlisted.vercel.app');
  assert.equal(queryCalls, before);
  assert.ok(roleReads > 0);
  console.log(`PASS ${checks} HTTP checks using real server auth/ADMIN/CORS, DB query stubbed`);
} finally {
  io.close();
  httpServer.closeAllConnections();
  await new Promise<void>(resolve => httpServer.close(() => resolve()));
  globalThis.fetch = realFetch;
}
