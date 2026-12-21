import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaClient } from '@prisma/client';
import jwt from 'jsonwebtoken';

/** Khởi động server in-process trên BẢN SAO tạm của dev.db (không bao giờ đụng DB thật). */
export async function bootLms3(name: string) {
  const backend = fileURLToPath(new URL('../', import.meta.url));
  const source = process.env.TQ_SCHEDULE_TEST_SOURCE || join(backend, 'prisma', 'dev.db');
  const directory = await mkdtemp(join(tmpdir(), `tq-${name}-`));
  const database = join(directory, `${name}.db`);
  const jwtSecret = `local-${name}-fixture-secret-without-external-access`;
  const w1Migration = join(backend, 'prisma', 'migrations', '20261221183000_lms32_wave1_smart_learning_room', 'migration.sql');
  const w2Migration = join(backend, 'prisma', 'migrations', '20261221190000_lms32_wave2_lesson_builder', 'migration.sql');
  const w3Migration = join(backend, 'prisma', 'migrations', '20261221200000_lms32_wave3_teaching_cockpit', 'migration.sql');
  const w33Migration = join(backend, 'prisma', 'migrations', '20261221210000_lms33_wave1_advanced_question_bank', 'migration.sql');
  const w33w2Migration = join(backend, 'prisma', 'migrations', '20261221213000_lms33_wave2_exam_design_studio', 'migration.sql');
  const w33w3Migration = join(backend, 'prisma', 'migrations', '20261221220000_lms33_wave3_exam_room_resilience', 'migration.sql');
  const w33w4Migration = join(backend, 'prisma', 'migrations', '20261221223000_lms33_wave4_personalized_practice', 'migration.sql');
  const w33w5Migration = join(backend, 'prisma', 'migrations', '20261221230000_lms33_wave5_grading_competency_analytics', 'migration.sql');
  execFileSync(process.env.TQ_SCHEDULE_TEST_PYTHON || 'python', ['-I', '-c', [
    'import pathlib, sqlite3, sys',
    'source = sqlite3.connect(pathlib.Path(sys.argv[1]).resolve().as_uri() + "?mode=ro", uri=True)',
    'target = sqlite3.connect(sys.argv[2])',
    'source.backup(target)',
    'if not any(c[1] == "accessStatus" for c in target.execute("PRAGMA table_info(Enrollment)")): target.executescript("ALTER TABLE Enrollment ADD COLUMN accessStatus TEXT NOT NULL DEFAULT \'ACTIVE\'; ALTER TABLE Enrollment ADD COLUMN revokedAt DATETIME; ALTER TABLE Enrollment ADD COLUMN revokedReason TEXT NOT NULL DEFAULT \'\'; CREATE INDEX IF NOT EXISTS Enrollment_userId_accessStatus_idx ON Enrollment(userId, accessStatus); CREATE INDEX IF NOT EXISTS Enrollment_courseId_accessStatus_idx ON Enrollment(courseId, accessStatus);")',
    'if not any(c[1] == "chaptersJson" for c in target.execute("PRAGMA table_info(Lesson)")): target.executescript(pathlib.Path(sys.argv[3]).read_text(encoding="utf-8-sig"))',
    'if not any(c[1] == "draftBlocksJson" for c in target.execute("PRAGMA table_info(Lesson)")): target.executescript(pathlib.Path(sys.argv[4]).read_text(encoding="utf-8-sig"))',
    'if not any(True for _ in target.execute("SELECT name FROM sqlite_master WHERE type=\'table\' AND name=\'LiveSessionNote\'")): target.executescript(pathlib.Path(sys.argv[5]).read_text(encoding="utf-8-sig"))',
    'if not any(c[1] == "bloomLevel" for c in target.execute("PRAGMA table_info(Question)")): target.executescript(pathlib.Path(sys.argv[6]).read_text(encoding="utf-8-sig"))',
    'if not any(c[1] == "publishedVersion" for c in target.execute("PRAGMA table_info(Exam)")): target.executescript(pathlib.Path(sys.argv[7]).read_text(encoding="utf-8-sig"))',
    'if not any(c[1] == "activeSessionId" for c in target.execute("PRAGMA table_info(ExamAttempt)")): target.executescript(pathlib.Path(sys.argv[8]).read_text(encoding="utf-8-sig"))',
    'if not any(True for _ in target.execute("SELECT name FROM sqlite_master WHERE type=\'table\' AND name=\'PracticeSession\'")): target.executescript(pathlib.Path(sys.argv[9]).read_text(encoding="utf-8-sig"))',
    'if not any(c[1] == "assessmentStage" for c in target.execute("PRAGMA table_info(Exam)")): target.executescript(pathlib.Path(sys.argv[10]).read_text(encoding="utf-8-sig"))',
    'target.commit(); target.close(); source.close()',
  ].join('\n'), resolve(source), database, resolve(w1Migration), resolve(w2Migration), resolve(w3Migration), resolve(w33Migration), resolve(w33w2Migration), resolve(w33w3Migration), resolve(w33w4Migration), resolve(w33w5Migration)], { stdio: 'inherit' });

  Object.assign(process.env, {
    VERCEL: '1', NODE_ENV: 'test', JWT_SECRET: jwtSecret, TURNSTILE_SECRET_KEY: '',
    RESEND_API_KEY: 'fixture-key', RESEND_FROM_EMAIL: 'fixture@example.test',
    SMTP_HOST: '', SMTP_EMAIL: '', SMTP_USER: '', SMTP_PASSWORD: '',
    TELEGRAM_BOT_TOKEN: '', TELEGRAM_CHAT_ID: '', GROQ_API_KEY: '',
  });
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    if (String(input).startsWith('http://127.0.0.1:')) return originalFetch(input, init);
    return Response.json({ id: 'fixture-mail' });
  };
  const log = console.log;
  console.log = () => {};
  const db = new PrismaClient({ datasourceUrl: 'file:' + database.replaceAll('\\', '/') });
  (globalThis as typeof globalThis & { __tqPrisma: PrismaClient }).__tqPrisma = db;
  const server = await import('../src/server.js');
  server.httpServer.listen(0, '127.0.0.1');
  await once(server.httpServer, 'listening');
  const origin = `http://127.0.0.1:${(server.httpServer.address() as AddressInfo).port}`;

  type User = { id: string; role: string };
  let serial = 0;
  const actor = (role = 'HOC_VIEN') => {
    serial += 1;
    return db.user.create({
      data: { name: `${name} ${role} ${serial}`, role, email: `${name}-${serial}@example.test`, password: 'fixture', isEmailVerified: true },
    });
  };
  const raw = async (method: string, path: string, user: User | null, body?: unknown) => {
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (user) headers.authorization = 'Bearer ' + jwt.sign({ id: user.id, role: user.role }, jwtSecret);
    return fetch(origin + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  };
  const call = async (method: string, path: string, user: User | null, body?: unknown, expect = 200): Promise<any> => {
    const response = await raw(method, path, user, body);
    const payload: any = await response.json();
    assert.equal(response.status, expect, `${method} ${path} ${JSON.stringify(payload)}`);
    return payload;
  };
  const pass = (label: string) => process.stdout.write(`PASS ${label}\n`);
  const close = async () => {
    globalThis.fetch = originalFetch;
    console.log = log;
    await server.io.close();
    server.httpServer.close();
    await db.$disconnect();
    await rm(directory, { recursive: true, force: true }).catch(() => {});
  };
  return { db, call, raw, actor, pass, close, origin };
}
