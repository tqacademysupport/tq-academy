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
import { signPayosData } from '../src/payments/payos.js';

const backend = fileURLToPath(new URL('../', import.meta.url));
const source = process.env.TQ_SCHEDULE_TEST_SOURCE || join(backend, 'prisma', 'dev.db');
const migrations = [
  '20261210094500_schedule_dates_and_attendance',
  '20261210103500_academic_portal_v2',
  '20261210110000_session_completion',
  '20261219120000_class_teacher_delivery_mode',
].map((name) => join(backend, 'prisma', 'migrations', name, 'migration.sql'));

const directory = await mkdtemp(join(tmpdir(), 'tq-p07-payos-'));
const database = join(directory, 'payos.db');
const jwtSecret = 'local-p07-payos-fixture-secret';
const checksumKey = 'test-payos-checksum-key-1234567890';
let prisma: PrismaClient | undefined;
let httpServer: typeof import('../src/server.js').httpServer | undefined;
let io: typeof import('../src/server.js').io | undefined;

try {
  execFileSync(process.env.TQ_SCHEDULE_TEST_PYTHON || 'python', ['-I', '-c', [
    'import pathlib, sqlite3, sys',
    'source = sqlite3.connect(pathlib.Path(sys.argv[1]).resolve().as_uri() + "?mode=ro", uri=True)',
    'target = sqlite3.connect(sys.argv[2])',
    'source.backup(target)',
    'has = lambda name: target.execute("SELECT 1 FROM sqlite_master WHERE name = ?", (name,)).fetchone()',
    'for marker, script in zip(("SessionAttendance", "ClassSession", "SessionCompletion"), sys.argv[3:6]):',
    '    if not has(marker): target.executescript(pathlib.Path(script).read_text(encoding="utf-8-sig"))',
    'if not any(c[1] == "teacherId" for c in target.execute("PRAGMA table_info(Schedule)")): target.executescript(pathlib.Path(sys.argv[6]).read_text(encoding="utf-8-sig"))',
    'target.commit(); target.close(); source.close()',
  ].join('\n'), resolve(source), database, ...migrations], { stdio: 'inherit' });

  Object.assign(process.env, {
    VERCEL: '1', NODE_ENV: 'test', JWT_SECRET: jwtSecret, TURNSTILE_SECRET_KEY: '',
    RESEND_API_KEY: '', SMTP_HOST: '', TELEGRAM_BOT_TOKEN: '', GROQ_API_KEY: '',
    PAYOS_CLIENT_ID: 'test-client', PAYOS_API_KEY: 'test-api-key', PAYOS_CHECKSUM_KEY: checksumKey,
  });
  console.log = () => {};

  const db = new PrismaClient({ datasourceUrl: 'file:' + database.replaceAll('\\', '/') });
  prisma = db;
  (globalThis as typeof globalThis & { __tqPrisma: PrismaClient }).__tqPrisma = db;
  const server = await import('../src/server.js');
  httpServer = server.httpServer;
  io = server.io;
  httpServer.listen(0, '127.0.0.1');
  await once(httpServer, 'listening');
  const baseUrl = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}`;

  const student = await prisma.user.create({
    data: { email: 'student.p07@test.local', name: 'HV P07', password: 'x', role: 'HOC_VIEN' },
  });
  const other = await prisma.user.create({
    data: { email: 'other.p07@test.local', name: 'HV Khac', password: 'x', role: 'HOC_VIEN' },
  });
  const course = await prisma.course.create({
    data: {
      title: 'Khóa P07 PayOS',
      instructor: 'GV P07',
      type: 'ONLINE',
      tag: 'P07',
      tagColor: '#000000',
      thumbnail: '',
      curriculum: '[]',
      originalPrice: 600000,
      salePrice: 500000,
      status: 'active',
      deliveryMode: 'SELF_PACED',
    },
  });

  const sToken = jwt.sign({ id: student.id, role: student.role }, jwtSecret, { expiresIn: '1h' });
  const orderRes = await fetch(baseUrl + '/api/course-orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sToken}` },
    body: JSON.stringify({ courseId: course.id }),
  });
  const orderBody = await orderRes.json() as any;
  assert.equal(orderRes.status, 201, JSON.stringify(orderBody));
  const paymentCode: number = orderBody.order.paymentCode;
  assert.ok(Number.isSafeInteger(paymentCode) && paymentCode > 0);

  // 0. Tạo link thanh toán payOS: người khác -> 404, chủ đơn -> 200 trả checkoutUrl
  const otherToken = jwt.sign({ id: other.id, role: other.role }, jwtSecret, { expiresIn: '1h' });
  const linkOther = await fetch(baseUrl + `/api/course-orders/${orderBody.order.id}/payos-link`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${otherToken}` },
  });
  assert.equal(linkOther.status, 404);

  const origFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input).startsWith('https://api-merchant.payos.vn/')) {
      return new Response(JSON.stringify({
        code: '00',
        data: { checkoutUrl: 'https://pay.payos.vn/web/mock-checkout', qrCode: 'mock-qr', paymentLinkId: 'pl-123' },
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return origFetch(input, init);
  }) as typeof fetch;
  try {
    const linkOk = await origFetch(baseUrl + `/api/course-orders/${orderBody.order.id}/payos-link`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${sToken}` },
    });
    const linkBody = await linkOk.json() as any;
    assert.equal(linkOk.status, 200, JSON.stringify(linkBody));
    assert.equal(linkBody.checkoutUrl, 'https://pay.payos.vn/web/mock-checkout');
    assert.equal(linkBody.paymentCode, paymentCode);
  } finally {
    globalThis.fetch = origFetch;
  }
  process.stdout.write('PASS POST /api/course-orders/:id/payos-link kiểm quyền chủ đơn và tạo link payOS\n');

  // 1. Sai chữ ký -> 401
  const badSig = await fetch(baseUrl + '/api/payments/payos/webhook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: '00', success: true, data: { orderCode: paymentCode, amount: 500000 }, signature: '0'.repeat(64) }),
  });
  assert.equal(badSig.status, 401);
  process.stdout.write('PASS chặn webhook payOS sai chữ ký (401)\n');

  // 2. Đúng chữ ký nhưng thiếu tiền -> 400, không cấp quyền
  const underpayData = { orderCode: paymentCode, amount: 100000, description: 'Thanh toan thieu' };
  const underpay = await fetch(baseUrl + '/api/payments/payos/webhook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: '00', success: true, data: underpayData, signature: signPayosData(underpayData, checksumKey) }),
  });
  assert.equal(underpay.status, 400);
  const enr0 = await prisma.enrollment.findUnique({ where: { courseId_userId: { courseId: course.id, userId: student.id } } });
  assert.equal(enr0, null);
  process.stdout.write('PASS chặn webhook payOS thanh toán thiếu tiền (400)\n');

  // 3. Đúng chữ ký + đủ tiền -> 200, tự động cấp quyền học
  const okData = { orderCode: paymentCode, amount: 500000, description: 'Thanh toan khoa hoc' };
  const okSig = signPayosData(okData, checksumKey);
  const ok1 = await fetch(baseUrl + '/api/payments/payos/webhook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: '00', success: true, data: okData, signature: okSig }),
  });
  const ok1Body = await ok1.json() as any;
  assert.equal(ok1.status, 200, JSON.stringify(ok1Body));
  assert.equal(ok1Body.success, true);
  assert.equal(ok1Body.orderId, orderBody.order.id);
  const enr1 = await prisma.enrollment.findUnique({ where: { courseId_userId: { courseId: course.id, userId: student.id } } });
  assert.ok(enr1, 'Phải tự động tạo Enrollment sau webhook hợp lệ');
  process.stdout.write('PASS webhook payOS hợp lệ tự động duyệt đơn và cấp quyền học\n');

  // 4. Gửi lại cùng webhook lần 2 (idempotency) -> 200 alreadyProcessed: true
  const ok2 = await fetch(baseUrl + '/api/payments/payos/webhook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: '00', success: true, data: okData, signature: okSig }),
  });
  const ok2Body = await ok2.json() as any;
  assert.equal(ok2.status, 200);
  assert.equal(ok2Body.alreadyProcessed, true);
  process.stdout.write('PASS webhook payOS lặp lại được xử lý idempotent, không cấp quyền trùng\n');

  // 5. Đơn đã completed không cho tạo lại link payOS -> 409
  const linkAfter = await fetch(baseUrl + `/api/course-orders/${orderBody.order.id}/payos-link`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${sToken}` },
  });
  assert.equal(linkAfter.status, 409);
  process.stdout.write('PASS chặn tạo link payOS cho đơn đã hoàn tất (409)\n');
} finally {
  if (io) await io.close().catch(() => {});
  if (httpServer?.listening) await new Promise<void>((r) => httpServer!.close(() => r()));
  await prisma?.$disconnect().catch(() => {});
  await rm(directory, { recursive: true, force: true }).catch(() => {});
}
