import assert from 'node:assert/strict';
import { queryPreviewDbAttestation } from '../src/routes/previewDbAttestation.js';

// Test-only embedded PostgreSQL module installed outside application dependencies.
// Pass its absolute file URL in PGLITE_TEST_MODULE. No remote DB/credentials used.
if (!process.env.PGLITE_TEST_MODULE) throw new Error('Set PGLITE_TEST_MODULE to the installed PGlite module file URL');
const { PGlite } = await import(process.env.PGLITE_TEST_MODULE);
const pg = new PGlite();
let calls = 0;
const adapter = {
  $queryRaw: async (query: any) => {
    calls++;
    return (await pg.query(query.text, query.values)).rows;
  },
};
try {
  await pg.exec('CREATE SCHEMA lms33; CREATE ROLE lms33_runtime; GRANT USAGE ON SCHEMA lms33 TO lms33_runtime');
  assert.deepEqual(await queryPreviewDbAttestation(adapter as any), { roleMatches: false, schemaMatches: false });
  await pg.exec('SET ROLE lms33_runtime');
  assert.deepEqual(await queryPreviewDbAttestation(adapter as any), { roleMatches: true, schemaMatches: false });
  await pg.exec('SET search_path TO lms33');
  assert.deepEqual(await queryPreviewDbAttestation(adapter as any), { roleMatches: true, schemaMatches: true });
  await pg.exec('RESET ROLE');
  assert.deepEqual(await queryPreviewDbAttestation(adapter as any), { roleMatches: false, schemaMatches: true });
  assert.equal(calls, 4);
  console.log('PASS 4 real embedded PostgreSQL queries (same production SQL function; Prisma transport replaced by local adapter)');
} finally {
  await pg.close();
}
